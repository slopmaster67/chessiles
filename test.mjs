// Rule checks. Run: node test.mjs
import { MODES, boardFor, newGame, movesFrom, allMoves, play, resign, inCheck, botMove, kingOf, sight, threats } from './rules.js'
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
for (const m of Object.keys(MODES)) ok(m + ': 34 first moves', allMoves(newGame(m)).length, 34)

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
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0)
