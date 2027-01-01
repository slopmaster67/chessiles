// Rule checks. Run: node test.mjs
import { MODES, boardFor, newGame, movesFrom, allMoves, play, resign, inCheck, botMove, kingOf, sight, threats, seatOf, TWISTS } from './rules.js'
let bad = 0
const ok = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) bad++; console.log(a === b ? 'ok  ' : 'FAIL', name, a === b ? '' : `got ${a} want ${b}`) }
const X = boardFor('duo'), T = boardFor('ffa3')
const x = (a, b) => X.cells.findIndex(c => c.x === a && c.z === b)
const t = (s, f, r) => T.cells.findIndex(c => c.seat === s && c.f === f && c.r === r)
const sort = a => [...a].sort((p, q) => p - q)
const empty = (mode, put, more = {}) => { const g = newGame(mode); g.at.fill(null); put.forEach(([i, s, k, m = 1], id) => g.at[i] = { id, s, k, m }); return { ...g, ...more } }
const to = (g, i) => sort(movesFrom(g, i).map(m => m.to))

ok('cross has 160 cells', X.cells.length, 160)
ok('tri has 96 cells', T.cells.length, 96)
for (const [n, B] of [['cross', X], ['tri', T]]) {
  ok(n + ': every neighbour flips colour', B.cells.every(c => c.side.every(s => !s || B.cells[s.c].dark !== c.dark)), true)
  ok(n + ': neighbours agree both ways', B.cells.every((c, i) => c.side.every(s => !s || B.cells[s.c].side[s.e]?.c === i)), true)
  ok(n + ': knights change colour, both ways', B.cells.every((c, i) => c.knight.every(j => B.cells[j].dark !== c.dark && B.cells[j].knight.includes(i))), true)
}
// control: the same engine on the plain middle of the cross board must give ordinary chess counts
ok('knight in open board: 8', X.cells[x(6, 6)].knight.length, 8)
ok('knight matches dx,dz table', sort(X.cells[x(6, 6)].knight), sort([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([a, b]) => x(6 + a, 6 + b))))
ok('rook lines from 6,6', X.cells[x(6, 6)].rook.map(p => p.length).sort(), [6, 6, 7, 7])
ok('king: 8', X.cells[x(6, 6)].king.length, 8)
// three-player board, worked out by hand
ok('tri: d4 touches e4 and the cell across', sort(T.cells[t(0, 3, 3)].side.map(s => s.c)), sort([t(0, 3, 2), t(0, 2, 3), t(0, 4, 3), t(1, 4, 3)]))
ok('tri: rook file a runs into the neighbour file h', T.cells[t(0, 0, 0)].rook.find(p => p.length === 7 && p[0] === t(0, 0, 1)).at(-1), t(1, 7, 0))
ok('tri: bishop splits in two at the middle', T.cells[t(0, 3, 3)].corner.map(c => c.length).sort(), [1, 1, 1, 2])
ok('tri: pawn d4 can take two ways through the middle, plus one more diagonal, ahead and both sides', T.pawnStep[0][t(0, 3, 3)].take.length, 6)
ok('tri: pawn walks to the far edge', (() => { let i = t(0, 0, 1), n = 0; while (T.pawnStep[0][i].to >= 0) { i = T.pawnStep[0][i].to; n++ } return [n, i === t(1, 7, 0)] })(), [6, true])
ok('tri: every square is a true unit square', T.cells.every(c => c.pts.every((p, i) => Math.abs(Math.hypot(p[0] - c.pts[(i + 1) % 4][0], p[1] - c.pts[(i + 1) % 4][1]) - 1) < 1e-9 && Math.abs(Math.hypot(p[0] - c.pts[(i + 2) % 4][0], p[1] - c.pts[(i + 2) % 4][1]) - Math.SQRT2) < 1e-9)), true)
ok('tri: all three seats see the same board', [1, 2].every(s => T.cells.every((c, i) => { const j = T.cells.findIndex(d => d.seat === (c.seat + s) % 3 && d.f === c.f && d.r === c.r), move = l => sort(l.map(n => (n + 32 * s) % 96)); return j === (i + 32 * s) % 96 && JSON.stringify(move(c.knight)) === JSON.stringify(sort(T.cells[j].knight)) && JSON.stringify(move(c.king)) === JSON.stringify(sort(T.cells[j].king)) })), true)
{ const { BOARDS, EFFECTS, WORTH, priceOf, owned, tidy } = await import('./stuff.js?new'); ok('a new player starts with four boards', owned().boards.length, 4); ok('all six effects can be worn, nothing unknown', ['hole', 'fire', 'ice', 'blast', 'bolt', 'beam', 'nope'].map(e => tidy({ effect: e }).effect), ['hole', 'fire', 'ice', 'blast', 'bolt', 'beam', ''])
  ok('every board has its place on the price line', [...WORTH].sort(), Object.keys(BOARDS).sort()); const P = WORTH.slice(4).map(priceOf); ok('prices rise from 50 to 750 in steps of 50, never more than two boards at one price', [P[0], P.at(-1), P.every((p, i) => p % 50 === 0 && (!i || p >= P[i - 1] && p <= P[i - 1] + 50) && (i < 2 || p > P[i - 2]))], [50, 750, true]); console.log('     ' + WORTH.slice(4).map((b, i) => b + ' ' + P[i]).join(', ')) }
{ const { unbox, chance, rivalSetup } = await import('./stuff.js?luck'), pc = () => Math.round(chance() * 100), seen = []; for (let i = 0; i < 7; i++) { seen.push(pc()); unbox(rivalSetup(900), false, () => 0) }
  ok('Solo: the first win is sure, over five wins it goes down to 50%', seen, [100, 90, 80, 70, 60, 50, 50]); const miss = []; for (let i = 0; i < 2; i++) { const p = unbox(rivalSetup(2000), false, () => 0.99); miss.push(p, pc()) } miss.push(!!unbox(rivalSetup(2000), false, () => 0.99), pc()); ok('Solo: every miss adds 25%, then it starts again at 50%', miss, [null, 75, null, 100, true, 50]) }
{ const { BOARDS, EFFECTS, WORTH, owned, unbox, rivalSetup } = await import('./stuff.js?long'), got = [], odd = [], place = { weak: 0, strong: 0, master: 0 }
  for (const [k, elo] of [['weak', 1000], ['strong', 1600], ['master', 2500]]) for (let i = 0; i < 4000; i++) place[k] += WORTH.indexOf(rivalSetup(elo).board) / 4000
  for (let i = 0; i < 4000; i++) { const before = [...owned().boards, ...owned().effects], f = rivalSetup([900, 1600, 2500][i % 3]), p = unbox(f); if (p) { got.push(p.id); if (before.includes(p.id) || p.id !== f.board && p.id !== f.effect) odd.push(p.id) } }
  ok('Solo: what you win is what the opponent plays with, and never twice', [odd, new Set(got).size === got.length], [[], true]); ok('Solo: in the end you have everything but the lawn', [owned().boards.length, owned().effects.length], [Object.keys(BOARDS).length - 1, Object.keys(EFFECTS).length]); ok('with everything there is nothing left to win', [unbox(rivalSetup(900)), unbox(null, false, () => 0.9), unbox(null, true)], [null, null, null])
  ok('the stronger the opponent, the grander the board', [place.weak + 3 < place.strong, place.strong + 3 < place.master], [true, true]); console.log('     average place on the price line:', JSON.stringify(place)) }
{ const { record, counted, finished } = await import('./record.js?metal'), n = () => record().proud, had = n(); for (let i = 0; i < 9; i++) counted(0, 4); const bots = n() - had; for (let i = 0; i < 9; i++) counted(1, 9); const quick = n() - had - bots; for (let i = 0; i < 9; i++) counted(2, 10); const friends = n() - had - bots; finished(1)
  ok('wins for silver and gold: all against the computer, three a day against people, none that were given away', [bots, quick, friends, n() - had], [9, 0, 3, 12]) }
{ const { owned, earn, buy, unbox, WORTH, priceOf } = await import('./stuff.js?shop'); earn(priceOf('onyx') - 1); const poor = buy('onyx'); earn(1); ok('the shop: not without the coins, then once, and the coins are gone', [poor, buy('onyx'), owned().coins, owned().board, buy('onyx')], [false, true, 0, 'onyx', false]); earn(5000); { const { EFFECTS } = await import('./stuff.js?shop'), had = owned().coins, cost = Object.keys(EFFECTS).map(priceOf); ok('every effect has a price, 200 and up in steps of 50', cost.every(c => c >= 200 && c % 50 === 0), true); ok('an effect: bought once, paid, and worn', [buy('fire'), had - owned().coins, owned().effect, owned().effects, buy('fire')], [true, 250, 'fire', ['fire'], false]) } ok('the shop: what you have, or what does not exist, is not for sale', [buy('onyx'), buy('swamp'), buy('nope'), buy('lawn')], [false, false, false, true]); ok('a special opponent always pays, with one of the four grandest', WORTH.slice(-4).includes(unbox(null, true).id), true) }
{ const { BOARDS } = await import('./stuff.js'), { existsSync } = await import('node:fs'); ok('every board has its two pictures for the picker', Object.keys(BOARDS).flatMap(b => [b, b + '-night']).filter(f => !existsSync(new URL('./boards/' + f + '.webp', import.meta.url))), []); ok('every board has its surface files', Object.values(BOARDS).flatMap(b => (b.real || []).filter(Boolean).map(r => r[0])).concat('foam', 'waves').filter(f => !existsSync(new URL('./scans/' + f + '.webp', import.meta.url))), []) }
{ const { EFFECTS } = await import('./stuff.js'), { layLooks } = await import('./vault.js'), { game, picks } = layLooks(EFFECTS), takes = picks.filter(p => !p.tint)
  ok('picker: every effect, and none, has a piece to take', takes.map(p => p.effect).sort(), ['', ...Object.keys(EFFECTS)].sort())
  ok('picker: every one of those is a legal take', takes.filter(p => game.at[p.to]?.s !== 1 || !movesFrom(game, p.from).some(m => m.to === p.to)).map(p => p.label), []) }
for (const m of Object.keys(MODES)) ok(m + ': first moves', allMoves(newGame(m)).length, MODES[m].plain ? 20 : 34)

// team and capture rules
const kings2 = [[x(7, 13), 0, 'k'], [x(0, 7), 1, 'k'], [x(6, 0), 2, 'k'], [x(13, 6), 3, 'k']]
let g = empty('duo', [...kings2, [x(5, 8), 0, 'r'], [x(5, 5), 2, 'n'], [x(8, 8), 1, 'n']])
ok('2v2: cannot take partner', to(g, x(5, 8)).includes(x(5, 5)), false)
ok('2v2: can take enemy', to(g, x(5, 8)).includes(x(8, 8)), true)
ok('1v1v1v1: the same capture is allowed', to({ ...g, mode: 'ffa4' }, x(5, 8)).includes(x(5, 5)), true)
ok('2v2: partner gives no check', inCheck(empty('duo', [...kings2, [x(7, 5), 2, 'r']]), 0), false)
ok('1v1v1v1: the same rook does', inCheck(empty('ffa4', [...kings2, [x(7, 5), 2, 'r']]), 0), true)
g = empty('ffa4', [...kings2, [x(7, 10), 0, 'r'], [x(7, 5), 2, 'r']])
ok('pinned rook stays on its line', movesFrom(g, x(7, 10)).every(m => X.cells[m.to].x === 7), true)
// castling
g = empty('ffa4', [[x(7, 13), 0, 'k', 0], [x(10, 13), 0, 'r', 0], [x(3, 13), 0, 'r', 0], ...kings2.slice(1)])
ok('castles both sides', [x(9, 13), x(5, 13)].every(c => to(g, x(7, 13)).includes(c)), true)
let h = play(g, { from: x(7, 13), to: x(9, 13) }); ok('rook lands beside king', h.at[x(8, 13)]?.k, 'r')
g.at[x(8, 5)] = { id: 90, s: 2, k: 'r', m: 1 }
ok('no castling through attack', to(g, x(7, 13)).includes(x(9, 13)), false)
// pawns: mini queens that never go back
g = empty('ffa4', [...kings2, [x(5, 8), 0, 'p'], [x(5, 7), 2, 'n'], [x(4, 8), 1, 'n'], [x(5, 9), 3, 'n']])
ok('pawn: ahead, sides, both diagonals, takes, not back', to(g, x(5, 8)), sort([x(5, 7), x(4, 7), x(6, 7), x(4, 8), x(6, 8)]))
ok('west pawn cannot go back west', to({ ...empty('ffa4', [...kings2, [x(5, 8), 1, 'p']]), turn: 1 }, x(5, 8)), sort([x(6, 8), x(6, 7), x(6, 9), x(5, 7), x(5, 9)]))
ok('used pawn has no double step', to(empty('ffa4', [...kings2, [x(5, 12), 0, 'p']]), x(5, 12)).includes(x(5, 10)), false)
ok('sideways pawn step is not progress', play(empty('ffa4', [...kings2, [x(5, 8), 0, 'p']], { quiet: 9 }), { from: x(5, 8), to: x(6, 8) }).quiet, 10)
// en passant: open to every enemy for one round, never to a partner
g = empty('ffa4', [...kings2, [x(5, 12), 0, 'p', 0], [x(4, 11), 1, 'p'], [x(6, 10), 2, 'p']])
h = play(g, { from: x(5, 12), to: x(5, 10) })
let took = play(h, { from: x(4, 11), to: x(5, 11) })
ok('en passant takes the jumping pawn', [took.at[x(5, 10)], took.at[x(5, 11)].s], [null, 1])
let later = play(h, { from: x(0, 7), to: x(0, 8) })
ok('the next player may use it too', movesFrom(later, x(6, 10)).find(m => m.to === x(5, 11))?.ep, x(5, 10))
for (const [a, b] of [[x(6, 0), x(6, 1)], [x(13, 6), x(13, 7)], [x(7, 13), x(7, 12)]]) later = play(later, { from: a, to: b })
ok('gone after a full round', movesFrom(later, x(4, 11)).find(m => m.to === x(5, 11)), { from: x(4, 11), to: x(5, 11) })
const team2 = { ...play({ ...g, mode: 'duo' }, { from: x(5, 12), to: x(5, 10) }), turn: 2 }
ok('2v2: partner cannot use it', movesFrom(team2, x(6, 10)).some(m => m.ep !== undefined), false)
ok('a single step gives no en passant', play(g, { from: x(5, 12), to: x(5, 11) }).ep, [])
// promotion
g = empty('ffa4', [...kings2, [x(5, 7), 0, 'p']]); ok('1v1v1v1 promotes on rank 8', play(g, { from: x(5, 7), to: x(5, 6), promo: 'n' }).at[x(5, 6)].k, 'n')
g = { ...g, mode: 'duo' }; ok('2v2 does not yet', play(g, { from: x(5, 7), to: x(5, 6) }).at[x(5, 6)].k, 'p')
ok('bad promotion choice becomes a queen', play({ ...g, mode: 'ffa4' }, { from: x(5, 7), to: x(5, 6), promo: 'k' }).at[x(5, 6)].k, 'q')
// sight lines
g = empty('ffa4', [...kings2, [x(3, 7), 1, 'r'], [x(8, 7), 0, 'n'], [x(5, 10), 0, 'p'], [x(6, 11), 0, 'q']])
ok('loose knight is in danger, line runs along the row', threats(g, 0).map(t => [t.s, t.path]), [[1, [3, 4, 5, 6, 7, 8].map(a => x(a, 7))]])
ok('sight stops on the first enemy', sight(g, x(3, 7)).some(p => p.includes(x(9, 7))), false)
g.at[x(8, 10)] = { id: 70, s: 0, k: 'r', m: 1 }
ok('guarded knight against a rook: no warning', threats(g, 0), [])
ok('partner is never a danger', threats({ ...empty('duo', [...kings2, [x(3, 7), 2, 'r'], [x(8, 7), 0, 'n']]) }, 0), [])
// mate and falling
g = empty('ffa4', [[x(3, 0), 1, 'k'], [x(7, 13), 0, 'k'], [x(13, 6), 3, 'k'], [x(10, 0), 2, 'k'], [x(5, 1), 0, 'r'], [x(6, 5), 0, 'r'], [x(12, 3), 2, 'p']], {})
h = play(g, { from: x(6, 5), to: x(6, 5) }); ok('standing still is illegal', h, null)
g = empty('ffa3', [[t(0, 4, 0), 0, 'k'], [t(1, 0, 0), 1, 'k'], [t(2, 4, 0), 2, 'k'], [t(1, 7, 1), 0, 'r'], [t(1, 6, 2), 0, 'r']])
h = play(g, { from: t(1, 6, 2), to: t(1, 6, 0) })
ok('1v1v1: ladder mate drops one player, game goes on', [h.alive, h.turn, h.over, h.events], [[true, false, true], 2, null, [{ why: 'mate', seat: 1 }]])
ok('fallen king can be taken, stops nobody', inCheck(h, 2), false)
h = resign(h, 2); ok('last one standing wins', h.over, { team: 0 })
ok('2v2: one resigns, other team wins', resign(newGame('duo'), 2).over, { team: 1 })
ok('wrong player cannot move', movesFrom(newGame('ffa4'), X.pawns[1][3]), [])

// shared 2v2: one ordinary board, partners take turns with the same army
const S = boardFor('pair'), sq = (a, b) => b * 8 + a
ok('square board: rook 14, corner knight 2, white corner right', [S.cells[sq(3, 3)].rook.flat().length, S.cells[0].knight.length, S.cells[sq(7, 7)].dark], [14, 2, false])
g = newGame('pair'); ok('20 first moves: ordinary pawns on the ordinary board', allMoves(g).length, 20)
{ const order = [], armies = []; for (let i = 0; i < 5; i++) { order.push(seatOf(g)); armies.push(g.turn); g = play(g, allMoves(g)[0]) } ok('red, blue, orange, aqua, red', [order, armies], [[0, 1, 2, 3, 0], [0, 1, 0, 1, 0]]) }
g = empty('pair', [[sq(0, 0), 1, 'k'], [sq(7, 7), 0, 'k'], [sq(7, 1), 0, 'r'], [sq(6, 2), 0, 'r']]); h = play(g, { from: sq(6, 2), to: sq(6, 0) }); ok('mate wins for the pair', h.over, { team: 0 })
g = empty('pair', [[sq(0, 0), 1, 'k'], [sq(7, 7), 0, 'k'], [sq(1, 7), 0, 'r'], [sq(7, 2), 0, 'r']]); h = play(g, { from: sq(7, 2), to: sq(7, 1) }); ok('stalemate is a draw', h.over, { team: -1 })
g = empty('pair', [[sq(4, 7), 0, 'k', 0], [sq(7, 7), 0, 'r', 0], [sq(0, 0), 1, 'k'], [sq(3, 1), 0, 'p']]); ok('castling and promotion', [movesFrom(g, sq(4, 7)).some(m => m.to === sq(6, 7) && m.rook), movesFrom(g, sq(3, 1)).find(m => m.to === sq(3, 0))?.promo], [true, 'q'])

// move marks (shared board, ordinary chess shapes)
const far = [[sq(0, 0), 1, 'k'], [sq(7, 7), 0, 'k']]
{
  const { grade } = await import('./bot.js'), { LINES, read } = await import('./book.js'), G = (g, a, b, ms = 700) => grade(g, { from: a, to: b }, ms), line = t => { let g = newGame('solo'), prev; for (const m of t.split(' ')) { prev = g; g = play(g, read(g, m)) } return [prev, g.last.from, g.last.to] }
  const home = [[sq(0, 6), 0, 'p'], [sq(1, 6), 0, 'p'], [sq(6, 1), 1, 'p'], [sq(7, 1), 1, 'p'], [sq(5, 7), 0, 'r'], [sq(5, 0), 1, 'r']]
  ok('queen put next to a pawn: blunder', G(empty('solo', [...far, ...home, [sq(3, 7), 0, 'q'], [sq(0, 1), 1, 'q'], [sq(4, 1), 1, 'p'], [sq(2, 1), 1, 'p']]), sq(3, 7), sq(3, 2)), '??')
  ok('known openings are never marked', LINES.filter(l => { let g = newGame('solo'); return l.moves.some(t => { const m = read(g, t), r = m ? grade(g, m, 1) : 'illegal'; g = m ? play(g, m) : g; return r }) }).map(l => l.name), [])
  ok("walking into Scholar's mate: blunder", G(...line('e4 e5 Bc4 Nc6 Qh5 Nf6')), '??')
  ok('stopping it: no blame', [null, '!'].includes(G(...line('e4 e5 Bc4 Nc6 Qh5 g6'))), true)
  ok('hanging the queen in the opening: blunder', G(...line('e4 e5 Qh5 Nc6 Qxe5+')), '??')
  ok("Legal's sacrifice: brilliant", G(...line('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5'), 1500), '!!')
  ok('quiet developing: nothing', G(...line('e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Bc5 h3')), null)
  ok('opening moves get no mark', ['ffa4', 'duo', 'pair', 'ffa3'].flatMap(m => { const g = newGame(m), all = allMoves(g); return [0, 5, 9, 14].map(i => grade(g, all[i % all.length], 500)) }).filter(Boolean).length, 0)
}

// whole bot games: nothing may break and every game must end
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
for (const m of Object.keys(MODES)) {
  const ends = {}, t0 = performance.now(); let plies = 0
  for (let i = 0; i < 3; i++) {
    let g = newGame(m)
    while (!g.over && g.n < 3000 && performance.now() - t0 < 12000) {
      const mv = botMove(g, rnd); g = mv && play(g, mv); plies++
      if (!g) { bad++; console.log('FAIL bot made an illegal move'); break }
      if (g.alive.some((a, s) => a && kingOf(g, s) < 0) || !g.over && inCheckAfter(g)) { bad++; console.log('FAIL broken position'); break }
    }
    const e = !g?.over ? 'time' : g.over.team < 0 ? 'draw' : 'won'; ends[e] = (ends[e] || 0) + 1
  }
  console.log('    ', m, ends, plies + ' moves', ((performance.now() - t0) / plies).toFixed(1) + ' ms each')
}
function inCheckAfter(g) { return !g.alive[g.turn] }
// climb plays ordinary chess: the number of positions after 1, 2 and 3 moves is known exactly
{
  const count = (g, d) => d ? allMoves(g).reduce((n, m) => n + (d === 1 ? 1 : count(play(g, m), d - 1)), 0) : 1
  ok('plain chess: 20, 400, 8902 positions', [1, 2, 3].map(d => count(newGame('solo'), d)), [20, 400, 8902])
}
// chaos: every twist starts fair and can be played
for (const m of Object.keys(MODES)) for (const t of Object.keys(TWISTS)) if (!TWISTS[t].on || TWISTS[t].on.includes(MODES[m].board)) {
  const g = newGame(m, t), sets = g.alive.map((_, s) => boardFor(m).home[s].concat(boardFor(m).pawns[s]).map(i => g.at[i].k).join(''))
  if (new Set(sets).size > 1 || g.alive.some((_, s) => inCheck(g, s)) || allMoves(g).some(x => play(g, x).events.length)) ok(m + ' ' + t + ': starts fair', false, true)
}
{
  const sq = (a, b) => b * 8 + a, kings = [[sq(7, 7), 0, 'k'], [sq(7, 0), 1, 'k']], after = (twist, put, a, b) => { const g = empty('pair', [...kings, ...put], { twist }), n = play(g, { from: a, to: b }); return n && n.at.map((p, i) => p && p.k !== 'k' ? i + ':' + p.s + p.k : 0).filter(Boolean) }
  ok('eat: rook takes a knight and becomes one', after('eat', [[sq(0, 4), 0, 'r'], [sq(0, 2), 1, 'n']], sq(0, 4), sq(0, 2)), [sq(0, 2) + ':0n'])
  ok('crown: knight takes and becomes a queen', after('crown', [[sq(2, 4), 0, 'n'], [sq(3, 2), 1, 'p']], sq(2, 4), sq(3, 2)), [sq(3, 2) + ':0q'])
  ok('jump: rook lands behind the piece it takes', after('jump', [[sq(0, 5), 0, 'r'], [sq(0, 3), 1, 'b']], sq(0, 5), sq(0, 2)), [sq(0, 2) + ':0r'])
  ok('jump: cannot take by landing on it', after('jump', [[sq(0, 5), 0, 'r'], [sq(0, 3), 1, 'b']], sq(0, 5), sq(0, 3)), null)
  ok('jump: no room behind, no taking', after('jump', [[sq(0, 5), 0, 'r'], [sq(0, 3), 1, 'b'], [sq(0, 2), 1, 'p']], sq(0, 5), sq(0, 2)), null)
  ok('hooves: rook jumps like a horse', after('hooves', [[sq(2, 5), 0, 'r']], sq(2, 5), sq(3, 3)), [sq(3, 3) + ':0r'])
  ok('without a twist it cannot', after(undefined, [[sq(2, 5), 0, 'r']], sq(2, 5), sq(3, 3)), null)
}
// climb: the computer player and the rating
{
  const { think, strength, STYLES } = await import('./bot.js'), { settle, rival, expected, wildChance } = await import('./climb.js')
  const eye = { depth: 2, blur: 0, style: 'Balanced' }, sq = (a, b) => b * 8 + a, one = (put, more) => empty('solo', put, more), pick = (g, how = eye) => { const m = think(g, how); return m && [m.from, m.to] }
  ok('bot takes a free queen', pick(one([[sq(4, 7), 0, 'k'], [sq(0, 7), 0, 'r'], [sq(0, 2), 1, 'q'], [sq(7, 0), 1, 'k']])), [sq(0, 7), sq(0, 2)])
  ok('bot does not take a guarded pawn with its queen', pick(one([[sq(4, 7), 0, 'k'], [sq(3, 7), 0, 'q'], [sq(3, 3), 1, 'p'], [sq(3, 0), 1, 'r'], [sq(7, 0), 1, 'k'], [sq(0, 6), 0, 'p'], [sq(2, 2), 1, 'p']]))?.join() !== [sq(3, 7), sq(3, 3)].join(), true)
  { const g = one([[sq(6, 5), 0, 'k'], [sq(0, 6), 0, 'r'], [sq(1, 5), 0, 'r'], [sq(6, 0), 1, 'k'], [sq(0, 1), 0, 'r']]), m = think(g, eye); ok('bot mates in one', !!play(g, m).over, true) }
  { const { worst } = await import('./bot.js'), { deal, nondescript, machine } = await import('./climb.js'), { bend, commit } = await import('./rules.js'), who = (g, s) => g.at.filter(p => p?.s === s).map(p => p.k).sort().join('')
    ok('Nondescript: seven queens and a king', [who(deal(nondescript(), 1), 1), who(deal(nondescript(), 1), 0)], ['kppppppppqqqqqqq', 'bbkknnppppppppqrr'.replace('kk', 'k')])
    const g1 = one([[sq(4, 0), 1, 'k'], [sq(3, 0), 1, 'q'], [sq(3, 5), 0, 'n'], [sq(6, 7), 0, 'k']]), m1 = worst({ ...g1, turn: 1 }, () => 0); ok('Nondescript: takes a free knight', [m1.from, m1.to], [sq(3, 0), sq(3, 5)])
    let kinds = new Set(), bad = 0, sent = 0, early = 0; for (let n = 0; n < 12; n++) { let g = newGame('solo'); while (!g.over && g.n < 90) { const b = g.turn && g.n > 4 && bend(g); if (b) { kinds.add(b.bent); if (b.bent !== 'crown' && play(g, b)) sent++; const h = commit(g, b), row = x => x.at.filter(p => p?.k === 'k').length; if (row(h) !== 2 || inCheck(h, 1)) bad++; if (h.over && g.n < 24) early++; g = h } else g = play(g, botMove(g)) } }
    ok('Advanced AI: every trick, both kings stay, no early end, and nobody can send one', [[...kinds].sort(), bad, early, sent], [['blink', 'borrow', 'crown', 'phase'], 0, 0, 0]) }
  let legal = true; for (const style of Object.keys(STYLES)) { let g = newGame('solo'); for (let n = 0; n < 30 && !g.over; n++) { const h = play(g, think(g, { ...strength(1000), style })); if (!h) { legal = false; break } g = h } }
  ok('every style plays legal moves', legal, true)
  ok('stronger looks further', [strength(400, () => 0.99).depth, strength(9999, () => 0).depth >= 4], [1, true])
  ok('equal players: a win and a loss weigh the same', [settle(1200, 1200, 1, 9) - 1200, settle(1200, 1200, 0, 9) - 1200, settle(1200, 1200, 0.5, 9) - 1200], [16, -16, 0])
  ok('beating a stronger one gives more', settle(1200, 1400, 1, 9) > settle(1200, 1000, 1, 9), true)
  ok('placement moves in bigger steps', settle(1000, 1000, 1, 0) - 1000 > 100, true)
  ok('400 above wins about 10 of 11', Math.round(expected(1400, 1000) * 11), 10)
  const foes = Array.from({ length: 400 }, (_, i) => rival(1200, 9, '', i % 2 ? 19 : 0)); ok('rivals: within 250 or a master, all styles', [foes.every(f => f.legend ? f.elo === 9999 && f.name === 'Jerome Winston' : f.unrated ? !!f.color : f.boss ? f.elo >= 2450 : Math.abs(f.elo - 1200) <= 255), new Set(foes.filter(f => !f.legend && !f.unrated).map(f => f.style)).size], [true, 6])
  { const run = has => { const gaps = [], who = {}; for (let k = 0, calm = 0, n = 0; k < 6000;) { const f = rival(1200, 9, '', calm, has); n++; if (!f.boss) { calm++; continue } gaps.push(n); who[f.legend ? 'jerome' : f.worst ? 'smoke' : f.bends ? 'rift' : 'master'] = (who[f.legend ? 'jerome' : f.worst ? 'smoke' : f.bends ? 'rift' : 'master'] || 0) + 1; n = calm = 0; k++ } return { min: Math.min(...gaps), max: Math.max(...gaps), mean: gaps.reduce((a, b) => a + b) / gaps.length, who } }
    const fresh = run({}), done = run({ rainbow: true, gloom: true, rift: true }); console.log('     somebody special every', fresh.mean.toFixed(1), 'games.', JSON.stringify(fresh.who), 'all beaten:', JSON.stringify(done.who))
    ok('somebody special comes every 10 to 20 games', [fresh.min, fresh.max <= 20, fresh.mean > 11.5 && fresh.mean < 15], [10, true, true]); ok('the longer it takes, the likelier', Array.from({ length: 12 }, (_, i) => wildChance(i + 8)).every((p, i, all) => !i || p > all[i - 1]) && wildChance(19), 1)
    ok('Jerome comes most until he is beaten, then hardly ever', [fresh.who.jerome > fresh.who.smoke * 2, fresh.who.smoke > 700 && fresh.who.rift > 700, (done.who.jerome || 0) < 150, done.who.master > 4800], [true, true, true, true]) }
  ok('losing to a master costs next to nothing', [1000 - settle(1000, 2500, 0, 9), 1800 - settle(1800, 2500, 0, 9)], [0, 1])
}
// the ticker around Instant Check
{
  const { SAY, remark, praise, columns } = await import('./ticker.js'), at = n => (8 - n[1]) * 8 + 'abcdefgh'.indexOf(n[0]), lines = Object.values(SAY).flat()
  const say = (moves, you = 0, o = {}) => { let a = null, g = newGame('duel'), r = null; for (const m of moves.split(' ')) { a = g; g = play(a, { from: at(m), to: at(m.slice(2)), promo: m[4] }); if (!g) return 'illegal ' + m; r = remark(a, g, you, { rnd: () => 0, ...o }) } return r && Object.keys(SAY).find(k => SAY[k].includes(r[0])) }
  ok('ticker: every line can be written', lines.every(l => columns(l).length < 900), true)
  ok('ticker: quiet after an ordinary move', [say('e2e4'), say('e2e4 e7e5 g1f3')], [null, null])
  ok('ticker: castling', say('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1'), 'castle')
  ok('ticker: en passant', say('e2e4 a7a6 e4e5 d7d5 e5d6'), 'passant')
  ok('ticker: a queen falls, seen from both sides', [say('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5'), say('e2e4 d7d5 e4d5 d8d5 b1c3 a7a6 c3d5', 1)], ['queenFree', 'queenLost'])
  ok('ticker: no London for black, no bongcloud sideways', [say('a2a3 d7d5 a3a4 c8f5'), say('d2d4 e7e5 e1d2')], [null, null])
  ok('ticker: every check is called', [0, 0.9].map(x => say('e2e4 f7f6 d2d4 g7g6 f1b5 a7a6 b5d7', 0, { rnd: () => x })), ['check', 'check'])
  ok('ticker: fool is not scholar', say('f2f3 e7e5 g2g4 d8h4'), 'fool')
  { const g = newGame('duel'), end = resign(g, 1); ok('ticker: giving up is not checkmate', [remark(g, end, 0, { rnd: () => 0 })[0], remark(g, end, 1, { rnd: () => 0 })[0]], ['THEY GAVE UP. GG *', 'GG. ONE MORE GAME ?']) }
  ok('ticker: bongcloud, for either side', [say('e2e4 e7e5 e1e2'), say('e2e4 e7e5 g1f3 e8e7')], ['bongcloud', 'bongcloud'])
  ok('ticker: London', say('d2d4 d7d5 c1f4'), 'london')
  ok('ticker: rook to the knee', say('b2b3 g7g6 c1b2 a7a6 b2h8', 1), 'rookLost')
  ok('ticker: scholar', say('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'), 'scholar')
  ok('ticker: a pawn grows up', say('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q'), 'queened')
  ok('ticker: only your own fast moves', [say('e2e4 e7e5 d2d3', 0, { fast: 4 }), say('e2e4 e7e5 d2d3', 1, { fast: 4 })], ['hikaru', null])
  ok('ticker: great moves', [praise('!!', true, 'n', () => 0)[0], praise('!!', false, 'r', () => 0)[0], praise('?', true, 'n')], ['OKAY MAGNUS', 'AND HE SACRIFICES... THE ROOK !!!', null])
}
{
  const { OPENINGS, TRAPS, GAMES, MODERN, FACTS } = await import('./exhibits.js'), { replay } = await import('./museum.js'), shows = [...OPENINGS, ...TRAPS, ...GAMES, ...MODERN, ...FACTS], stuck = g => !allMoves({ ...g, turn: 1 }).length, held = g => inCheck(g, 1)
  const wrong = shows.filter(([, , m]) => { try { const g = replay(m); return m.includes('/') ? m.split('/').length !== 8 || m.split('/').some(r => [...r.replace(/[#=]/, '')].reduce((n, c) => n + (+c || 1), 0) !== 8) || /[#=]$/.test(m) && !(stuck(g) && held(g) === m.endsWith('#')) : !!g.over !== /[#=]$/.test(m) } catch { return true } }).map(r => r[0])
  { const { ALL, daily } = await import('./daily.js'), all = g => allMoves(g).map(m => play(g, m)).filter(Boolean), mated = g => all(g).some(n => n.over?.team === g.turn)
    ok('daily: every position is an exact mate', ALL.map((t, i) => { const d = daily(i); if (d.title !== t || d.g.turn !== d.you) return t; if (d.moves === 1) return mated(d.g) ? '' : t; return !mated(d.g) && all(d.g).some(n => !n.over && all(n).every(k => !k.over && mated(k))) ? '' : t }).filter(Boolean), [])
    const { onward } = await import('./museum.js'), X1 = await import('./exhibits.js'), on1 = [X1.OPENINGS, X1.TRAPS, X1.GAMES, X1.MODERN, X1.FACTS].flat().map(r => [r[0], onward(r[2])]); ok('museum: whatever can be played on has a move', on1.filter(([, p]) => p && (p.g.over || !allMoves(p.g).length)).map(p => p[0]), []); console.log('     can be played on:', on1.filter(p => p[1]).length, 'of', on1.length) }
  ok("museum: every title is there once", [...shows, ...(await import("./exhibits.js")).LIFE].map(r => r[0]).filter((t, i, l) => l.indexOf(t) !== i), [])
  ok('museum: every game can be played, every mate is one', wrong, [])
}
// Gumpherd: his judgement comes from the game's own engine, so these check the engine does what a coach needs, and that what he says is right
{
  globalThis.localStorage ??= { _: {}, getItem(k) { return this._[k] ?? null }, setItem(k, v) { this._[k] = v } }
  const { replay } = await import('./museum.js'), { think, grade } = await import('./bot.js'), { advise, why, idea } = await import('./coach.js')
  const name = i => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)), cell = n => (8 - n[1]) * 8 + 'abcdefgh'.indexOf(n[0]), G = (p, n = 30) => ({ ...replay(p), mode: 'solo', n })
  const move = (g, ms = 700) => { const m = think(g, { depth: 7, ms, blur: 0, slip: 0, know: 0 }); return name(m.from) + name(m.to) }
  ok('coach: the engine takes a free queen', move(G('3q3k/8/2p5/8/8/8/8/3R2K1')), 'd1d8')
  ok('coach: the engine finds a mate in one', ['g5g7', 'g5h5', 'g5h6', 'g5h4'].includes(move(G('7k/5K2/8/6Q1/8/8/8/8'))), true)
  ok('coach: a rook that hangs for nothing is a blunder', grade(G('3q3k/8/2p5/8/8/8/8/3R2K1'), { from: cell('d1'), to: cell('d5') }, 200), '??')
  ok('coach: taking the queen is not a mistake', grade(G('3q3k/8/2p5/8/8/8/8/3R2K1'), { from: cell('d1'), to: cell('d8') }, 200), null)
  ok('coach: bishop takes knight, pawn takes back, is an even trade and no mistake', grade(G('e4 Na6'), { from: cell('f1'), to: cell('a6') }, 200), null)
  ok('coach: he says it before a stalemate, and only then', [advise(G('7k/5K2/8/6Q1/8/8/8/8'), { from: cell('g5'), to: cell('g6') }) !== null, advise(G('7k/5K2/8/6Q1/8/8/8/8'), { from: cell('g5'), to: cell('h5') })], [true, null])
  ok('coach: he names the piece that would be lost, and no square', [/rook/, /[a-h][1-8]/].map(r => r.test(why(G('3q3k/8/2p5/8/8/8/8/3R2K1'), { from: cell('d1'), to: cell('d5') }))), [true, false])
  ok('coach: he points at a fork without giving the move', idea(G('r3k3/8/8/3N4/8/8/8/6K1'), { from: cell('d5'), to: cell('c7') }), 'Look for a king check that leads to a safe piece capture.')
  ok('coach: a quiet move is no reason to speak', idea(G('4k3/8/8/8/8/8/R7/6K1'), { from: cell('a2'), to: cell('b2') }), null)
}
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0)
