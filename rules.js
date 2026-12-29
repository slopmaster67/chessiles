// Chess rules for three and four players. No drawing, no network: runs in the browser and in Node (test.mjs).
// A board is a set of four-sided cells. Moves follow shared edges and corners, so one engine runs both boards.

export const MODES = {
  ffa4: { name: '1v1v1v1', seats: 4, board: 'cross', teams: [0, 1, 2, 3], promoRank: 7 },
  duo: { name: '2v2', seats: 4, board: 'cross', teams: [0, 1, 0, 1], promoRank: 10 },
  pair: { name: '2v2 Shared', seats: 4, armies: 2, board: 'square', teams: [0, 1, 0, 1], promoRank: 7 }, // partners share an army and take turns moving it
  ffa3: { name: '1v1v1', seats: 3, board: 'tri', teams: [0, 1, 2], promoRank: 7 },
  solo: { name: 'Climb', seats: 2, board: 'square', teams: [0, 1], promoRank: 7 }, // one player against the computer, see climb.js
}
export const armyOf = (mode, seat) => MODES[mode].armies ? seat % 2 : seat // g.turn and p.s are armies
export const seatOf = g => MODES[g.mode].armies ? g.n % 4 : g.turn // the player to move
export const VALUE = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 100 }
const BACK = 'rnbqkbnr'
const QUIET_ROUNDS = 40 // rounds without a capture or pawn move before a draw

// ---------- boards ----------
function crossCells() {
  const cells = []
  for (let z = 0; z < 14; z++) for (let x = 0; x < 14; x++) {
    if ((x < 3 || x > 10) && (z < 3 || z > 10)) continue
    const X = x - 7, Z = z - 7
    cells.push({ pts: [[X, Z], [X + 1, Z], [X + 1, Z + 1], [X, Z + 1]], dark: (x + z) % 2 === 0, x, z })
  }
  const at = (x, z) => cells.findIndex(c => c.x === x && c.z === z)
  const line = [0, 1, 2, 3, 4, 5, 6, 7]
  const rows = n => [
    line.map(f => at(3 + f, 13 - n)), line.map(f => at(n, 3 + f)),
    line.map(f => at(10 - f, n)), line.map(f => at(13 - n, 10 - f)),
  ]
  return {
    cells, home: rows(0), pawns: rows(1),
    forward: seat => seat, // edges are listed north, east, south, west and seat 0 looks north
    rank: (seat, c) => [13 - c.z, c.x, c.z, 13 - c.x][seat],
  }
}
function squareCells() {
  const cells = [], line = [0, 1, 2, 3, 4, 5, 6, 7]
  for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) cells.push({ pts: [[x - 4, z - 4], [x - 3, z - 4], [x - 3, z - 3], [x - 4, z - 3]], dark: (x + z) % 2 === 1, x, z })
  const row = z => line.map(x => z * 8 + x)
  return { cells, home: [row(7), row(0)], pawns: [row(6), row(1)], forward: seat => seat * 2, rank: (seat, c) => seat ? c.z : 7 - c.z }
}
export const HEXAGON = !!globalThis.location?.search.includes('hexagon') // draw the three-player board as one hexagon instead of three half boards
function triCells() { // three half boards. My left four columns run on into the right four of the player on my left
  const cells = [], home = [], pawns = [], H = 4 + 4 / Math.sqrt(3)
  const hex = deg => [8 * Math.cos(deg * Math.PI / 180), 8 * Math.sin(deg * Math.PI / 180)], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const mix = (q, u, v) => [0, 1].map(i => q[0][i] * (1 - u) * (1 - v) + q[1][i] * u * (1 - v) + q[2][i] * u * v + q[3][i] * (1 - u) * v)
  for (let seat = 0; seat < 3; seat++) {
    const a = 90 + 120 * seat, A = hex(a + 30), E = hex(a - 30), N = mid(A, E), O = [0, 0], c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180)
    const left = [A, N, O, mid(A, hex(a + 90))], right = [N, E, mid(E, hex(a - 90)), O]
    const four = [[0, 0], [1, 0], [1, 1], [0, 1]], square = (f, r) => four.map(([u, v]) => { const x = f + u - 4, y = H - r - v; return [x * s + y * c, y * s - x * c] })
    home.push([]); pawns.push([])
    for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) {
      if (r === 0) home[seat].push(cells.length)
      if (r === 1) pawns[seat].push(cells.length)
      const link = four.map(([u, v]) => mix(f < 4 ? left : right, (f % 4 + u) / 4, (r + v) / 4)) // on the hexagon neighbours share corners, which is how the engine finds them
      cells.push({ pts: HEXAGON ? link : square(f, r), link, dark: (f + r) % 2 === 0, seat, f, r })
    }
  }
  return { cells, home, pawns, forward: (seat, c) => c.seat === seat ? 2 : 0, rank: (seat, c) => c.seat === seat ? c.r : 7 - c.r }
}

const built = {}
export function boardFor(mode) {
  const kind = MODES[mode].board
  if (built[kind]) return built[kind]
  const B = { cross: crossCells, tri: triCells, square: squareCells }[kind](), cells = B.cells
  const key = p => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000)
  const corners = new Map()
  cells.forEach((c, i) => {
    c.keys = (c.link || c.pts).map(key)
    c.keys.forEach(k => corners.set(k, [...(corners.get(k) || []), i]))
  })
  for (const c of cells) c.mid = [0, 1].map(a => c.pts.reduce((s, p) => s + p[a], 0) / 4)
  cells.forEach((c, i) => {
    // side[e]: the cell across edge e, and which of its edges we come in through
    c.side = c.keys.map((k, e) => {
      const k2 = c.keys[(e + 1) % 4]
      const j = corners.get(k).find(n => n !== i && cells[n].keys.includes(k2))
      if (j === undefined) return null
      const e2 = cells[j].keys.findIndex((q, n) => (q === k2 && cells[j].keys[(n + 1) % 4] === k) || (q === k && cells[j].keys[(n + 1) % 4] === k2))
      return { c: j, e: e2 }
    })
  })
  cells.forEach((c, i) => {
    // corner[v]: same-colour cells touching only at corner v. The middle of the three-player board has two of them.
    c.corner = c.keys.map(k => corners.get(k)
      .filter(j => j !== i && cells[j].dark === c.dark && !c.side.some(s => s && s.c === j))
      .map(j => ({ c: j, v: cells[j].keys.indexOf(k) })))
  })
  const straight = (i, e) => {
    const path = [], seen = new Set([i])
    let step = cells[i].side[e]
    while (step && !seen.has(step.c)) { path.push(step.c); seen.add(step.c); step = cells[step.c].side[(step.e + 2) % 4] }
    return path
  }
  const slant = (i, v, seen) => {
    const next = cells[i].corner[v].filter(s => !seen.includes(s.c))
    return next.flatMap(s => {
      const rest = slant(s.c, (s.v + 2) % 4, [...seen, s.c])
      return rest.length ? rest.map(p => [s.c, ...p]) : [[s.c]]
    })
  }
  cells.forEach((c, i) => {
    c.rook = [0, 1, 2, 3].map(e => straight(i, e)).filter(p => p.length)
    c.bishop = [0, 1, 2, 3].flatMap(v => slant(i, v, [i]))
    c.king = [...new Set([...c.rook, ...c.bishop].map(p => p[0]))]
    const jump = new Set()
    const go = (from, turns) => { // turns: how to leave each cell, relative to the edge we came in through
      let at = from
      for (const t of turns) { at = at && cells[at.c].side[(at.e + t) % 4] }
      if (at && at.c !== i) jump.add(at.c)
    }
    for (const s of c.side) for (const t of [1, 3]) { go(s, [2, t]); go(s, [t, 2]) }
    c.knight = [...jump]
  })
  // pawns are mini queens: one step forward, sideways or diagonally forward, moving and taking alike, never back
  B.pawnStep = MODES[mode] && Array.from({ length: B.home.length }, (_, seat) => cells.map(c => {
    const e = B.forward(seat, c), s = c.side[e]
    return { to: s ? s.c : -1, take: [...new Set([...c.corner[e], ...c.corner[(e + 1) % 4], s, c.side[(e + 1) % 4], c.side[(e + 3) % 4]].filter(Boolean).map(x => x.c))] }
  }))
  return built[kind] = B
}

// ---------- game state (plain data, sent to every player) ----------
export function newGame(mode) {
  const B = boardFor(mode), at = Array(B.cells.length).fill(null)
  let id = 0
  for (let s = 0; s < B.home.length; s++) for (let f = 0; f < 8; f++) {
    at[B.home[s][f]] = { id: id++, s, k: BACK[f] }
    at[B.pawns[s][f]] = { id: id++, s, k: 'p' }
  }
  return { mode, at, turn: 0, alive: Array(B.home.length).fill(true), ep: [], last: null, quiet: 0, n: 0, events: [], over: null }
}
const team = (g, s) => MODES[g.mode].teams[s]
const foe = (g, s, p) => !g.alive[p.s] || team(g, p.s) !== team(g, s) // fallen armies are obstacles anyone can take

function attacks(g, i) { // every cell the piece on i attacks
  const B = boardFor(g.mode), p = g.at[i], c = B.cells[i]
  if (p.k === 'p') return B.pawnStep[p.s][i].take
  if (p.k === 'n') return c.knight
  if (p.k === 'k') return c.king
  const out = new Set()
  for (const path of [...(p.k !== 'b' ? c.rook : []), ...(p.k !== 'r' ? c.bishop : [])])
    for (const j of path) { out.add(j); if (g.at[j]) break }
  return [...out]
}
export function attackersOf(g, i, seat) { // living enemies of `seat` that attack cell i
  const out = []
  g.at.forEach((p, j) => {
    if (p && g.alive[p.s] && team(g, p.s) !== team(g, seat) && attacks(g, j).includes(i)) out.push(j)
  })
  return out
}
export function sight(g, i) { // what a piece can reach, as paths of cells starting at the piece
  const p = g.at[i], c = boardFor(g.mode).cells[i], open = j => !g.at[j] || foe(g, p.s, g.at[j])
  if ('pnk'.includes(p.k)) return attacks(g, i).filter(open).map(j => [i, j])
  return [...(p.k !== 'b' ? c.rook : []), ...(p.k !== 'r' ? c.bishop : [])].map(path => {
    const stop = path.findIndex(j => g.at[j])
    return [i, ...(stop < 0 ? path : path.slice(0, stop + (open(path[stop]) ? 1 : 0)))]
  }).filter(p => p.length > 1)
}
export function watchers(g, i, seat = g.at[i]?.s) { // every enemy piece that could take what stands on i, as paths that end there
  return attackersOf(g, i, seat).map(a => ({ s: g.at[a].s, path: sight(g, a).find(p => p.at(-1) === i) })).filter(w => w.path)
}
export function threats(g, seat) { // enemy pieces that could take one of yours at a loss to you: the cheapest attacker of each
  const out = []
  if (g.over || !g.alive[seat]) return out
  g.at.forEach((p, i) => {
    if (!p || p.s !== seat || p.k === 'p') return
    const by = attackersOf(g, i, seat).sort((a, b) => VALUE[g.at[a].k] - VALUE[g.at[b].k])[0]
    if (by === undefined) return
    const guarded = p.k !== 'k' && g.at.some((q, j) => q && j !== i && g.alive[q.s] && team(g, q.s) === team(g, seat) && attacks(g, j).includes(i))
    if (guarded && VALUE[g.at[by].k] >= VALUE[p.k]) return
    const path = sight(g, by).find(path => path.includes(i))
    if (path) out.push({ s: g.at[by].s, path: path.slice(0, path.indexOf(i) + 1), worth: VALUE[p.k] })
  })
  return out.sort((a, b) => b.worth - a.worth).slice(0, 2) // a hint, not a full analysis
}
export const kingOf = (g, seat) => g.at.findIndex(p => p && p.k === 'k' && p.s === seat)
export function inCheck(g, seat) {
  const k = kingOf(g, seat)
  return k >= 0 && g.alive[seat] && attackersOf(g, k, seat).length > 0
}
function promotes(g, p, to) {
  const B = boardFor(g.mode), c = B.cells[to]
  if (p.k !== 'p') return false
  return B.rank(p.s, c) >= MODES[g.mode].promoRank
}
function place(g, m) { // moves the pieces only
  const at = g.at.slice(), p = at[m.from]
  const taken = at[m.ep ?? m.to]
  at[m.from] = null
  if (m.ep !== undefined) at[m.ep] = null
  at[m.to] = { ...p, k: m.promo || p.k, m: 1 }
  if (m.rook) { at[m.rook[1]] = { ...at[m.rook[0]], m: 1 }; at[m.rook[0]] = null }
  return { at, taken }
}
export function movesFrom(g, i) { // legal moves of the piece on i, for the player to move
  const p = g.at[i], B = boardFor(g.mode)
  if (!p || p.s !== g.turn || g.over) return []
  const out = []
  if (p.k === 'p') {
    const step = B.pawnStep[p.s]
    const one = step[i].to
    if (one >= 0 && !g.at[one]) {
      const two = step[one].to
      if (B.pawns[p.s].includes(i) && !p.m && two >= 0 && !g.at[two]) out.push({ from: i, to: two, skip: one })
    }
    for (const j of step[i].take) if (!g.at[j] || foe(g, p.s, g.at[j])) {
      // en passant: stepping onto the square an enemy pawn just jumped over takes that pawn
      const e = !g.at[j] && g.ep.find(e => e.skip === j && g.at[e.pawn]?.id === e.id && foe(g, p.s, g.at[e.pawn]))
      out.push(e ? { from: i, to: j, ep: e.pawn } : { from: i, to: j })
    }
    for (const m of out) if (promotes(g, p, m.to)) m.promo = 'q'
  } else {
    for (const j of attacks(g, i)) if (!g.at[j] || foe(g, p.s, g.at[j])) out.push({ from: i, to: j })
    const h = B.home[p.s]
    if (p.k === 'k' && !p.m && i === h[4] && !attackersOf(g, i, p.s).length) {
      for (const [r, empty, walk] of [[7, [5, 6], [5, 6]], [0, [1, 2, 3], [3, 2]]]) {
        const rook = g.at[h[r]]
        if (rook?.k === 'r' && rook.s === p.s && !rook.m && empty.every(f => !g.at[h[f]]) &&
          walk.every(f => !attackersOf(g, h[f], p.s).length)) out.push({ from: i, to: h[walk[1]], rook: [h[r], h[walk[0]]] })
      }
    }
  }
  return out.filter(m => !inCheck({ ...g, at: place(g, m).at }, p.s))
}
export function allMoves(g) {
  return g.over ? [] : g.at.flatMap((p, i) => p && p.s === g.turn ? movesFrom(g, i) : [])
}
const sides = g => [...new Set(g.alive.map((a, s) => a ? team(g, s) : -1).filter(t => t >= 0))]

function fall(g, seat, why) {
  g.alive[seat] = false
  g.events.push({ why, seat })
  if (MODES[g.mode].seats > new Set(MODES[g.mode].teams).size) g.over = { team: 1 - team(g, seat) } // 2v2: one king falls, the team loses
  else if (sides(g).length === 1) g.over = { team: sides(g)[0] }
}
function nextTurn(g) {
  for (let passed = 0; !g.over;) {
    do g.turn = (g.turn + 1) % g.alive.length; while (!g.alive[g.turn])
    g.ep = g.ep.filter(e => e.s !== g.turn) // lasts until its owner moves again
    if (allMoves(g).length) return
    if (inCheck(g, g.turn)) fall(g, g.turn, 'mate')
    else if (sides(g).length === 2 && g.alive.filter(Boolean).length === 2) g.over = { team: -1 }
    else if (++passed >= g.alive.length) g.over = { team: -1 }
    else g.events.push({ why: 'pass', seat: g.turn })
  }
}
export function play(g, want) { // returns the next state, or null if the move is not legal
  const m = movesFrom(g, want.from).find(m => m.to === want.to)
  if (!m) return null
  if (m.promo && 'qrbn'.includes(want.promo) && want.promo?.length === 1) m.promo = want.promo
  const step = boardFor(g.mode).pawnStep[g.turn][m.from], c = boardFor(g.mode).cells
  const pawn = g.at[m.from].k === 'p' && !c[m.from].side.some((s, e) => s?.c === m.to && s.c !== step.to) // sideways steps do not count as progress
  const { at, taken } = place(g, m)
  const n = { ...g, at, alive: g.alive.slice(), ep: g.ep.slice(), events: [], n: g.n + 1, last: { from: m.from, to: m.to, s: g.turn }, quiet: pawn || taken ? 0 : g.quiet + 1 }
  if (m.skip !== undefined) n.ep.push({ s: g.turn, skip: m.skip, pawn: m.to, id: at[m.to].id })
  if (taken?.k === 'k' && g.alive[taken.s]) fall(n, taken.s, 'taken')
  if (!n.over && (n.quiet >= QUIET_ROUNDS * n.alive.filter(Boolean).length || at.every(p => !p || !n.alive[p.s] || p.k === 'k'))) n.over = { team: -1 }
  nextTurn(n)
  return n
}
export function resign(g, seat, why = 'resign') { // also used when a clock runs out
  if (g.over || !g.alive[seat]) return g
  const n = { ...g, alive: g.alive.slice(), events: [], n: g.n + 1 }
  fall(n, seat, why)
  if (!n.over && n.turn === seat) nextTurn(n)
  return n
}

// ---------- how good was that move? ----------
// Compares it with every other legal move by material and mate, a few captures deep. It does not judge plans or position.
const gives = (g, m, me) => m && g.events.some(e => e.why === 'mate' && team(g, e.seat) !== team(g, me))
function swap(g, i, side) { // what the attackers win on cell i if both sides trade there, cheapest piece first
  const p = g.at[i]; let by = -1
  g.at.forEach((q, j) => { if (q && j !== i && g.alive[q.s] && (team(g, q.s) === team(g, side)) === false && (by < 0 || VALUE[q.k] < VALUE[g.at[by].k]) && attacks(g, j).includes(i)) by = j })
  if (by < 0) return 0
  const at = g.at.slice(); at[i] = g.at[by]; at[by] = null
  // the answer comes from the other camp: everyone on the victim's team
  let back = -1
  at.forEach((q, j) => { if (q && j !== i && g.alive[q.s] && team(g, q.s) === team(g, side) && (back < 0 || VALUE[q.k] < VALUE[at[back].k]) && attacks({ ...g, at }, j).includes(i)) back = j })
  if (back < 0) return VALUE[p.k]
  const at2 = at.slice(); at2[i] = at[back]; at2[back] = null
  return Math.max(0, VALUE[p.k] - VALUE[at[i].k] + swap({ ...g, at: at2 }, i, side))
}
function worth(g, m, me) { // material won now, minus the most that can be won back
  const { at, taken } = place(g, m), after = { ...g, at }, hit = new Set()
  at.forEach((q, i) => { if (q && g.alive[q.s] && team(g, q.s) !== team(g, me)) for (const j of attacks(after, i)) if (at[j]?.s === me && at[j].k !== 'k') hit.add(j) })
  let loss = 0, risk = 0
  for (const j of hit) { const l = swap(after, j, me); loss = Math.max(loss, l); if (j === m.to) risk = l }
  return { m, risk, v: (taken ? VALUE[taken.k] * (g.alive[taken.s] ? 1 : 0.15) : 0) + (m.promo ? VALUE[m.promo] - 1 : 0) - loss }
}
const matedNext = (g, me) => !g.over && allMoves(g).some(r => inCheck({ ...g, at: place(g, r).at }, me) && play(g, r).events.some(e => e.why === 'mate' && e.seat === me))
export function rate(g, want) { // '!!', '!', '?', '??' or null for an ordinary move
  const me = g.turn, all = allMoves(g), m = all.find(m => m.from === want.from && m.to === want.to)
  if (!m || all.length < 2) return null
  if (m.promo && want.promo) m.promo = want.promo
  const list = all.map(m => worth(g, m, me)).sort((a, b) => b.v - a.v), mine = list.find(x => x.m === m), best = list[0].v, next = play(g, m)
  const mates = gives(next, m, me)
  if (mine.risk >= 2 && !mates) { // offered a piece: brilliant if every way of taking it costs them more
    const takes = next.over ? [] : next.at.flatMap((q, i) => q && next.alive[q.s] && team(g, q.s) !== team(g, me) ? movesFrom({ ...next, turn: q.s }, i).filter(r => r.to === m.to).map(r => ({ r, s: q.s })) : [])
    if (takes.length && takes.every(({ r, s }) => { const h = { ...next, at: place(next, r).at, turn: me }; return allMoves(h).some(x => worth(h, x, me).v >= mine.risk + 1 || gives(play(h, x), x, me)) })) return '!!'
  }
  if (mates) return '!'
  if (matedNext(next, me) && list.filter(x => x !== mine).slice(0, 12).some(x => !matedNext(play(g, x.m), me))) return '??'
  const off = best - mine.v
  if (off >= 4.5) return '??'
  if (off >= 2) return '?'
  const retake = g.last?.to === m.to && g.at[m.to]
  if (off < 0.3 && !retake && list.filter(x => best - x.v < 2).length <= 2) return '!'
  return null
}

// ---------- stand-in player for empty or absent seats ----------
export function botMove(g, rnd = Math.random) {
  const me = g.turn, B = boardFor(g.mode)
  let best = null, top = -Infinity
  for (const m of allMoves(g)) {
    const { at, taken } = place(g, m), after = { ...g, at }
    let score = rnd() * 0.3
    if (taken) score += VALUE[taken.k] * (g.alive[taken.s] ? 1 : 0.15)
    if (m.promo) score += 8
    if (m.rook) score += 0.6
    const p = at[m.to], [x, z] = B.cells[m.to].mid, [x0, z0] = B.cells[m.from].mid
    if (p.k !== 'k') score += (Math.hypot(x0, z0) - Math.hypot(x, z)) * (p.k === 'p' ? 0.09 : p.k === 'q' ? 0.02 : 0.12)
    else if (!m.rook) score -= 0.4
    // what could be lost next: attacked pieces, weighed by the cheapest attacker and by whether they are guarded
    const hits = new Map(), guard = new Set()
    at.forEach((q, i) => {
      if (!q || !g.alive[q.s]) return
      const ally = team(g, q.s) === team(g, me)
      for (const j of attacks(after, i)) if (ally) guard.add(j); else hits.set(j, Math.min(hits.get(j) ?? 99, VALUE[q.k]))
    })
    let worst = 0
    at.forEach((q, i) => {
      if (!q || q.s !== me || q.k === 'k' || !hits.has(i)) return
      worst = Math.max(worst, guard.has(i) ? Math.max(0, VALUE[q.k] - hits.get(i)) : VALUE[q.k])
    })
    score -= worst * 0.9
    at.forEach((q, i) => { if (q?.k === 'k' && g.alive[q.s] && team(g, q.s) !== team(g, me) && attacks(after, m.to).includes(i)) score += play(g, m).events.some(e => e.why === 'mate') ? 50 : 0.4 })
    if (score > top) { top = score; best = m }
  }
  return best
}
