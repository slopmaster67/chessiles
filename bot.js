// The computer player, for every board and every chaos twist. Looks ahead by our own rules, in a worker, so the picture never waits for it.
// With several enemies it uses best-reply search (Schadd & Winands, 2011): after each of its moves only the strongest answer of all enemies counts.
import { fromBook, opening } from './book.js'
import { boardFor, allMoves, play, inCheck, stepsOf, offered, stamp, attackersOf, MODES } from './rules.js'

const KIND = 'pnbrqk', VAL = [0, 160, 310, 330, 500, 920, 900], MATE = 1e6, PART = 2 ** 24 // pawns walk five ways here, so they are worth more than in plain chess
// how much each style likes: closing in on the king, guarding its own, swapping pieces off, pushing pawns, wandering
export const STYLES = {
  Attacker: { hunt: 2.4, guard: 0, swap: -0.5, push: 0.4, stray: 0 },
  Defender: { hunt: 0.4, guard: 2.6, swap: 0, push: -0.3, stray: 0 },
  Trader: { hunt: 0.7, guard: 0.6, swap: 1.6, push: 0, stray: 0 },
  Marcher: { hunt: 0.8, guard: 0, swap: 0, push: 2.2, stray: 0 },
  Balanced: { hunt: 1, guard: 0.7, swap: 0, push: 0.3, stray: 0 },
  Wildcard: { hunt: 1.2, guard: 0, swap: -0.8, push: 0.8, stray: 15 },
}
// climb levels: rating, moves looked ahead, how blurry it sees, the worst slip it can make (both in hundredths of a pawn), how often it overlooks something, and its thinking time if limited. Set by counting mistakes per game against what people of that rating make.
export const LEVELS = [[500, 1, 130, 260, 0.3], [750, 2, 120, 180, 0.24], [1000, 2, 85, 140, 0.19], [1250, 2, 60, 120, 0.14], [1500, 3, 45, 95, 0.1], [1800, 4, 20, 60, 0.05], [2100, 5, 0, 0, 0.02, 300], [2450, 14, 0, 0, 0, 1200]]
// ordinary chess, measured on 4,400 moves of real people (Lichess, June 2025): rating, how often they forget something, how far their judgement wanders (hundredths of a pawn)
export const PEOPLE = [[500, 0.24, 62], [800, 0.21, 58], [1000, 0.17, 52], [1200, 0.11, 42], [1500, 0.08, 34], [1800, 0.055, 24], [2100, 0.025, 9], [2450, 0, 0]]
const between = (elo, k) => { const i = Math.min(PEOPLE.length - 2, Math.max(0, PEOPLE.findLastIndex(l => l[0] <= elo))), a = PEOPLE[i], b = PEOPLE[i + 1]; return a[k] + (b[k] - a[k]) * Math.min(1, Math.max(0, (elo - a[0]) / (b[0] - a[0]))) }
export function strength(elo, rnd = Math.random) { // between two levels it plays like either, the nearer one more often
  const i = Math.max(0, LEVELS.findLastIndex(l => l[0] <= elo)), a = LEVELS[i], b = LEVELS[i + 1], l = b && rnd() < (elo - a[0]) / (b[0] - a[0]) ? b : a
  return { depth: l[1], blur: l[2], slip: l[3], miss: l[4], ms: elo > 5000 ? 2600 : l[5], know: Math.min(0.98, Math.max(0.5, 0.62 + elo / 5200)), see: Math.min(1, Math.max(0.08, (elo - 250) / 1850)), forget: between(elo, 1), wander: between(elo, 2), drop: elo < 900 ? 560 : 380 } // know: how often it remembers the next move of an opening. see: how often it sees what follows a move, further than what stands there to be taken
}
// Where pieces like to stand in ordinary chess, from their own side, back row last (Michniewski's well known tables)
const SPOT = [null, `0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 10 10 20 30 30 20 10 10 5 5 10 25 25 10 5 5 0 0 0 20 20 0 0 0 5 -5 -10 0 0 -10 -5 5 5 10 10 -20 -20 10 10 5 0 0 0 0 0 0 0 0`, `-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 10 15 15 10 0 -30 -30 5 15 20 20 15 5 -30 -30 0 15 20 20 15 0 -30 -30 5 10 15 15 10 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -40 -30 -30 -30 -30 -40 -50`,
  `-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 10 10 5 0 -10 -10 5 5 10 10 5 5 -10 -10 0 10 10 10 10 0 -10 -10 10 10 10 10 10 10 -10 -10 5 0 0 0 0 5 -10 -20 -10 -10 -10 -10 -10 -10 -20`, `0 0 0 0 0 0 0 0 5 10 10 10 10 10 10 5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 0 0 0 5 5 0 0 0`,
  `-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 0 0 5 5 5 5 0 -5 -10 5 5 5 5 5 0 -10 -10 0 5 0 0 0 0 -10 -20 -10 -10 -5 -5 -10 -10 -20`, `-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -20 -20 -20 -20 -10 20 20 0 0 0 0 20 20 20 30 10 0 0 10 30 20`].map(t => t && t.split(' ').map(Number))
export const PARTY = { depth: 8, blur: 8, slip: 20, ms: 600, know: 0.95 } // the one that fills empty seats

const FAIR = { hunt: 0.6, guard: 0.4, swap: 0, push: 0, stray: 0 } // the judge has no taste
const before = [] // each seat's own last move
const maps = {}
function mapOf(mode) { // distances, centre and rows of a board, worked out once
  const kind = MODES[mode].board + MODES[mode].promoRank; if (maps[kind]) return maps[kind]
  const B = boardFor(mode), C = B.cells, n = C.length, wide = Math.max(...C.map(c => Math.max(Math.abs(c.mid[0]), Math.abs(c.mid[1])))), near = new Int8Array(n * n)
  C.forEach((a, i) => C.forEach((b, j) => { near[i * n + j] = Math.max(0, 7 - Math.round(Math.max(Math.abs(a.mid[0] - b.mid[0]), Math.abs(a.mid[1] - b.mid[1])))) }))
  const top = MODES[mode].promoRank, row = B.home.map((_, s) => C.map(c => B.rank(s, c)))
  const beyond = C.map(c => new Map([...c.rook, ...c.bishop].map(p => [p[0], p[1] ?? -1])))
  return maps[kind] = { B, C, n, near, beyond, mid: C.map(c => 3 * (1 - Math.max(Math.abs(c.mid[0]), Math.abs(c.mid[1])) / wide)), rank: row.map(r => r.map(v => Math.min(7, v * 7 / top))), last: row.map(r => r.map(v => v >= top)) }
}

export function think(g, how, rnd = Math.random) { // how.judge: { from, to, promo } = do not choose, say how good that move is
  const { B, C, n, near, beyond, mid, rank, last } = mapOf(g.mode), T = MODES[g.mode].teams, me = g.turn, style = how.judge ? FAIR : STYLES[how.style] || STYLES.Balanced, began = performance.now()
  let end = began + (how.ms || 1500); const human = !!MODES[g.mode].plain && how.see !== undefined && !how.judge, deepest = human ? Math.max(3, how.depth) : how.depth
  if (!how.judge && rnd() < (how.know || 0)) { const m = opening(g, how.style || 'Balanced', rnd); if (m) return { from: m.from, to: m.to, promo: undefined } }
  const plain = !!MODES[g.mode].plain, homely = plain && !how.judge, steps = stepsOf(g.mode), PAWN = plain ? 100 : VAL[1]
  const K = new Int8Array(n), O = new Int8Array(n).fill(-1), sides = g.alive.length, live = g.alive.map((a, s) => a ? s : -1).filter(s => s >= 0), foes = live.filter(s => T[s] !== T[me]), duel = new Set(foes.map(s => T[s])).size === 1, jump = g.twist === 'jump', hooves = g.twist === 'hooves', eat = g.twist === 'eat', crown = g.twist === 'crown'
  const fresh = g.at.map(p => p?.k === 'p' && !p.m), weigh = foes.length < 2 ? 1 : duel ? 0.8 : foes.length === 2 ? 0.55 : 0.4
  const load = at => at.forEach((p, i) => { K[i] = p ? KIND.indexOf(p.k) + 1 : 0; O[i] = p ? p.s : -1 })
  const front = [new Int8Array(8), new Int8Array(8)] // the last pawn of each side on every file
  const sum = new Float64Array(sides), big = new Float64Array(sides), king = new Int16Array(sides)
  function value() { // good for me, bad for the others
    sum.fill(0); big.fill(0); king.fill(-1); for (let i = 0; i < n; i++) if (K[i] === 6) king[O[i]] = i
    let hunt = 0, guard = 0, push = 0, all = 0
    for (let i = 0; i < n; i++) {
      const t = K[i], s = O[i]; if (!t || !g.alive[s]) continue
      if (t === 6) { sum[s] += VAL[6]; continue }
      sum[s] += t === 1 ? PAWN : VAL[t]; const r = rank[s][i]
      if (homely) sum[s] += SPOT[t][(7 - r) * 8 + (i & 7)]
      if (t === 1) { sum[s] += homely ? r * r * 0.8 : r * r * 2.6 + mid[i] * 5; if (s === me) push += r } else {
        big[s] += VAL[t]; all += VAL[t]; if (!homely) { sum[s] += mid[i] * (t === 2 ? 13 : t === 3 ? 8 : 3); if (t < 4 && r < 1) sum[s] -= 13 }
        if (s === me) { let h = 0; for (const f of foes) if (king[f] >= 0) h = Math.max(h, near[i * n + king[f]]); hunt += h }
      }
      if (s === me && king[me] >= 0) guard += near[i * n + king[me]]
    }
    for (const s of live) { const k = king[s]; if (k < 0) continue; let other = 0; for (const f of live) if (T[f] !== T[s]) other = Math.max(other, big[f]); sum[s] += other > 1100 ? homely ? SPOT[6][(7 - rank[s][k]) * 8 + (k & 7)] : -rank[s][k] * 21 - mid[k] * 8 : mid[k] * 8 }
    if (homely) { // a pawn nobody can stop any more is worth more with every step, most of all when few pieces are left
      front[0].fill(9); front[1].fill(9); for (let i = 0; i < n; i++) if (K[i] === 1) { const s = O[i], r = rank[s][i], f = i & 7; if (r < front[s][f]) front[s][f] = r }
      for (let i = 0; i < n; i++) if (K[i] === 1) { const s = O[i], r = rank[s][i], f = i & 7, e = front[1 - s]; let open = true; for (let x = Math.max(0, f - 1); x <= Math.min(7, f + 1); x++) if (e[x] < 9 && e[x] < 7 - r) open = false; if (open) sum[s] += r * r * (all < 2600 ? 3.4 : 1.4) }
    }
    let v = 0; for (const s of live) v += T[s] === T[me] ? sum[s] * (s === me ? 1 : 0.9) : -sum[s] * weigh
    if (foes.length === 1 && big[foes[0]] < 1100 && sum[me] > sum[foes[0]] + 300 && king[foes[0]] >= 0 && king[me] >= 0) v += near[king[me] * n + king[foes[0]]] * 8 - mid[king[foes[0]]] * 21 // ahead: go and finish it
    return v + style.hunt * hunt * 3 + style.guard * guard * 1.6 + style.push * push * 4 - style.swap * all * 0.03
  }
  function gather(s, taking, out) { // each move is one number: order, taken cell, from, to
    const own = T[s], step = steps[s]
    const put = (i, j, t, over) => { const v = K[over]; out.push((v ? 256 + (g.alive[O[over]] ? VAL[v] : 40) - t : 0) * PART + (v ? over : 255) * 65536 + i * 256 + j) }
    const free = j => !K[j] || !g.alive[O[j]] || T[O[j]] !== own
    const go = (i, j, t, after) => { // after: the cell behind j on this line, -1 if none
      if (!K[j]) { if (!taking || (t === 1 && last[s][j])) put(i, j, t, j); return }
      if (!free(j)) return
      if (!jump || t === 2 || K[j] === 6) put(i, j, t, j); else if (after >= 0 && !K[after]) put(i, after, t, j)
    }
    for (let i = 0; i < n; i++) {
      const t = K[i]; if (!t || O[i] !== s) continue
      const c = C[i]
      if (t === 1) { if (plain) { const j = step[i].to; if (j >= 0 && !K[j] && (!taking || last[s][j])) put(i, j, 1, j) } for (const j of step[i].take) if (!plain || K[j]) go(i, j, 1, jump ? beyond[i].get(j) ?? -1 : -1); if (!taking && fresh[i] && step[i].to >= 0 && !K[step[i].to]) { const j = step[step[i].to].to; if (j >= 0 && !K[j]) put(i, j, 1, j) } } else if (t === 2) for (const j of c.knight) go(i, j, 2, -1)
      else if (t === 6) for (const j of c.king) go(i, j, 6, jump ? beyond[i].get(j) ?? -1 : -1)
      else {
        if (t !== 3) for (const p of c.rook) for (let x = 0; x < p.length; x++) { go(i, p[x], t, p[x + 1] ?? -1); if (K[p[x]]) break }
        if (t !== 4) for (const p of c.bishop) for (let x = 0; x < p.length; x++) { go(i, p[x], t, p[x + 1] ?? -1); if (K[p[x]]) break }
        if (hooves) for (const j of c.knight) if (!jump) go(i, j, t, -1)
      }
    }
  }
  let nodes = 0, late = false
  function search(mine, depth, lo, hi, ply) { // mine: my move, otherwise the best answer of any enemy
    if (!(++nodes & 511) && performance.now() > end) late = true
    if (late) return 0
    let best = -Infinity
    if (depth <= 0) { best = mine ? value() : -value(); if (best >= hi || depth < -5) return best; if (best > lo) lo = best }
    const list = []; if (mine) gather(me, depth <= 0, list); else for (const f of foes) gather(f, depth <= 0, list)
    list.sort((a, b) => b - a)
    for (const m of list) {
      const code = m % PART, over = code >> 16, i = code >> 8 & 255, j = code & 255, a = K[i], s = O[i], took = over !== 255 && K[over], who = took ? O[over] : -1
      if (took === 6 && g.alive[who] && (!mine ? T[who] === T[me] : duel)) return MATE - ply
      const kj = K[j], oj = O[j], ko = took, oo = who
      if (took) { K[over] = 0; O[over] = -1 }
      K[i] = 0; O[i] = -1; let k = a
      if (took && a !== 6) { if (crown) k = 5; else if (eat && took !== 6) k = took }
      if (k === 1 && last[s][j]) k = 5
      K[j] = k; O[j] = s
      const v = -search(!mine, depth - 1, -hi, -lo, ply + 1)
      K[j] = kj; O[j] = oj; if (took) { K[over] = ko; O[over] = oo }
      K[i] = a; O[i] = s
      if (late) return 0
      if (v > best) best = v
      if (best > lo) lo = best
      if (lo >= hi) return best
    }
    if (best === -Infinity) return 0
    if (depth > 0 && best < 2 - MATE + ply + 1) { // every move loses the king: mate if it is attacked now, otherwise a draw
      const now = []; for (const f of mine ? foes : [me]) gather(f, true, now)
      if (!now.some(m => { const o = m % PART >> 16; return o !== 255 && K[o] === 6 && (mine ? T[O[o]] === T[me] : true) })) return 0
    }
    return best
  }
  const threats = new Set(); let alarm = false // alarm: the piece that just moved attacks something of ours. Everybody sees that
  if (homely && (human || g.n < 24)) for (const m of allMoves({ ...g, turn: 1 - g.turn })) { threats.add(m.to); if (m.from === g.last?.to && g.at[m.to] && g.at[m.to].k !== 'p') alarm = true }
  const threatened = i => threats.has(i)
  const root = allMoves(g).map(m => { // legal moves only; one that ends the game or beats a player is found at once
    const at = g.at.slice(), p = at[m.from], over = m.ep ?? m.to, took = at[over]; at[m.from] = null; at[over] = null
    let k = p.k; if (took && k !== 'k') { if (crown) k = 'q'; else if (eat && took.k !== 'k') k = took.k }
    at[m.to] = { ...p, k: m.promo || (k === 'p' && last[p.s][m.to] ? 'q' : k) }; if (m.rook) { at[m.rook[1]] = at[m.rook[0]]; at[m.rook[0]] = null }
    let bonus = 0; const p0 = !how.judge && before[me]; if (p0 && p0.from === m.to && p0.to === m.from) bonus = -30 // no walking back and forth
    if (!how.judge && m.rook) bonus += human ? 55 : 34 // a king in safety and a rook in play
    if (homely && g.n < 24 && !took) { // what everyone learns first: bring the pieces out, one after the other, and keep the king able to castle
      const r = rank[me][m.to], file = m.from & 7, hit = p.k !== 'k' && p.k !== 'p' && threatened(m.from)
      if (p.k === 'k' && !m.rook) bonus -= 55; if (p.k === 'r' && !p.m) bonus -= 24; if (p.k === 'q' && g.n < 14 && !hit) bonus -= 24
      if (p.k === 'p' && (file < 1 || file > 6)) bonus -= 22; if (p.k === 'p' && file === 5 && g.n < 12) bonus -= 14
      if ('nb'.includes(p.k) && !hit) { if (p.m) bonus -= 24; if (r < 1) bonus -= 30; if (p.k === 'n' && ((m.to & 7) < 1 || (m.to & 7) > 6)) bonus -= 14 }
    }
    if (foes.some(f => inCheck({ ...g, at }, f))) { const next = play(g, m); bonus = next.over ? (next.over.team === T[me] ? MATE : 0) : next.events.some(e => e.why === 'mate' && T[e.seat] !== T[me]) ? 900 : how.judge ? 0 : bonus + 12 + 14 * style.hunt } // likes to give check
    return { m, at, bonus, v: 0 }
  })
  if (how.judge) return verdict(how.judge)
  if (root.length < 2) return root[0] && { from: root[0].m.from, to: root[0].m.to, promo: root[0].m.promo }
  // How good was a move: what it does to the chance of winning, against the best move there was, the way chess.com and Lichess do it.
  function verdict(want) {
    const mine = root.find(r => r.m.from === want.from && r.m.to === want.to); if (!mine || root.length < 2) return null
    if (mine.bonus >= 900) return '!' // mate, or a player out of the game
    const chance = v => 1 / (1 + Math.exp(-0.0037 * v)), gift = offered(g, mine.m) >= 2 && !crown && !eat && !jump, retake = g.last?.to === mine.m.to && g.at[mine.m.to], marks = []; let plainly = false, top = 0, second = 0, far = 0
    for (let depth = 1; depth <= 12; depth++) {
      let best = -Infinity; const now = []
      for (const r of root) { load(r.at); fresh[r.m.to] = false; const was = fresh[r.m.from]; fresh[r.m.from] = false; const v = r.bonus >= MATE ? MATE : -search(false, depth - 1, -MATE * 2, -(best - 460), 1); fresh[r.m.from] = was; if (late) break; now.push(v); if (v > best) best = v }
      if (late) break
      root.forEach((r, i) => { r.v = now[i] }); root.sort((a, b) => b.v - a.v)
      const other = root.find(r => r !== mine).v, loss = chance(best) - chance(mine.v), ahead = chance(mine.v) - chance(other)
      top = best; second = other; far = depth
      if (depth === 1) plainly = ahead >= 0.1 // anyone sees that one: no praise for it
      marks.push(loss >= 0.2 ? '??' : loss >= 0.1 ? '?' : loss < 0.02 && gift && depth > 2 && chance(mine.v) > 0.45 && chance(other) < 0.95 ? '!!' : loss <= 0 && ahead >= 0.12 && !plainly && !retake && chance(mine.v) > 0.3 ? '!' : '')
      if (performance.now() > end - (how.ms || 0) * 0.55) break
    }
    const [a, b] = marks.slice(-2); if (marks.length < 3) return null // too little seen to say anything
    if (gift || (a && b && a[0] === '?' && b[0] === '?')) { // before blaming, or praising a sacrifice: follow this one move further than all the others
      late = false; end = performance.now() + (how.ms || 0); let v = mine.v
      for (let depth = far + 1; depth <= far + 6; depth++) { load(mine.at); fresh[mine.m.to] = false; const was = fresh[mine.m.from]; fresh[mine.m.from] = false; const x = -search(false, depth - 1, -MATE * 2, MATE * 2, 1); fresh[mine.m.from] = was; if (late) break; v = x }
      const loss = chance(top) - chance(v); return loss >= 0.2 ? '??' : loss >= 0.1 ? '?' : gift && loss < 0.02 && chance(v) > 0.45 && chance(second) < 0.95 ? '!!' : null
    }
    return a === b ? a || null : a?.[0] === '?' && b?.[0] === '?' ? '?' : a?.[0] === '!' && b?.[0] === '!' ? '!' : null // both last looks have to agree
  }
  const slack = human ? 420 : how.blur * 3 + (how.slip || 0), been = human ? g.past || [] : []
  for (let depth = 1; depth <= deepest; depth++) {
    let best = -Infinity; const now = []
    for (const r of root) { load(r.at); fresh[r.m.to] = false; const was = fresh[r.m.from]; fresh[r.m.from] = false; const v = r.bonus >= MATE ? MATE : r.bonus - search(false, depth - 1, -MATE * 2, -(best - slack - r.bonus - 1), 1); fresh[r.m.from] = was; if (late) break; now.push(v); if (v > best) best = v }
    if (late && depth > 1) { if (now.length) { now.forEach((v, i) => { root[i].deep = v }); const top = root.slice(0, now.length).sort((a, b) => b.deep - a.deep)[0]; if (top.deep >= root[0].v - 60) root.forEach(r => { if (r === top) r.v = Math.max(r.v, root[0].v) + 1 }) } break }
    root.forEach((r, i) => { r.v = now[i] ?? r.v; if (depth === 1) r.plain = r.v }); root.sort((a, b) => b.v - a.v)
    if (best >= MATE - 20 || performance.now() > end - (how.ms || 0) * 0.55) break
  }
  if (human) { // what stands there to be taken is plain to see, for both sides. What comes after that is seen now and then, more often by better players: that is where the mistakes come from
    const top = root[0].v, calm = root.reduce((a, b) => a.plain > b.plain ? a : b).plain, sd = how.wander ?? 0
    for (const r of root) {
      const past = been.filter(x => x === stamp({ at: r.at, turn: 1 - me })).length, deeper = Math.max(-900, Math.min(900, r.v - r.plain))
      r.seems = r.v >= MATE - 20 && (r.bonus >= MATE || rnd() < 0.35 + how.see * 0.65) ? r.v : Math.min(r.plain, 5000) + deeper * (rnd() < how.see ? 1 : rnd() * 0.3) + sd * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd()) + rnd() * 3
      if (past) r.seems = top < -200 ? past > 1 ? 0 : r.seems * 0.4 : r.seems - (top > 80 ? 90 : 12) // the same position again: a way out when losing, a waste when winning
      else if (top < -250 && r.bonus > 0 && r.v > top - 120) r.seems += 45 // losing: keep giving check
    }
    let field = root; if (rnd() < (how.forget || 0) && top < MATE - 20) { // and sometimes it forgets, the way people do. At every rating a third of real mistakes leave a threat unseen that was there already, a quarter put a piece where it can be taken, the rest miss something a few moves deep or a gift
      const odds = v => 1 / (1 + Math.exp(-0.0037 * v)), now = root.find(r => r.plain === calm).m, gift = g.at[now.ep ?? now.to] && now.to !== g.last?.to, back = g.at[now.to] && now.to === g.last?.to
      const thrown = r => 'rq'.includes(g.at[r.m.from].k) && threatened(r.m.to) && !g.at[r.m.to] // nobody forgets so badly that a rook or a queen is put where it can simply be taken
      const costs = root.filter(r => !thrown(r) && calm - r.plain < how.drop && odds(calm) - odds(r.plain) > 0.07), quiet = r => !g.at[r.m.ep ?? r.m.to] || VAL[KIND.indexOf(g.at[r.m.from].k) + 1] < 400
      const deep = root.filter(r => !thrown(r) && odds(calm) - odds(r.plain) < 0.05 && odds(top) - odds(r.v) > 0.07 && top - r.v < 950)
      const kinds = alarm || back ? [[1, deep]] : gift ? [[0.3, costs.filter(quiet)], [0.7, deep]] : [[0.33, costs.filter(r => !threatened(r.m.to) && !threatened(r.m.from) && quiet(r))], [0.25, costs.filter(r => threatened(r.m.to) && quiet(r))], [0.42, deep]]
      let k = rnd() * kinds.reduce((n, x) => n + (x[1].length ? x[0] : 0), 0); for (const [w, l] of kinds) if (l.length && (k -= w) <= 0) { field = l; break }
      if (field !== root) for (const r of field) { load(r.at); r.seems = value() + r.bonus + rnd() * 50 } // the one that looks best at first glance
    }
    const m = field.reduce((a, b) => b.seems > a.seems ? b : a).m; before[me] = { from: m.from, to: m.to }; return { from: m.from, to: m.to, promo: m.promo }
  }
  if (rnd() < (how.miss || 0) && root[0].v < MATE - 20) { // overlooks something, like people do: a sensible looking move that loses a little or a piece, never the queen, never a silly capture
    const v = root[0].v, slips = root.filter(r => r.v <= v - 80 && r.v >= v - 360 && !g.at[r.m.ep ?? r.m.to] && g.at[r.m.from].k !== 'k')
    if (slips.length) { for (const r of slips) { load(r.at); r.look = value() + rnd() * 40 } const m = slips.sort((a, b) => b.look - a.look)[0].m; before[me] = { from: m.from, to: m.to }; return { from: m.from, to: m.to, promo: m.promo } }
  }
  const blur = how.blur + (g.n < 12 ? style.stray * (how.blur ? 1 : 0) : 0), top = Math.max(...root.map(r => r.v)), haze = () => blur * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd()) + rnd() * 3
  const pick = root.filter(r => r.v >= top - (how.slip || 0) - 3).map(r => ({ m: r.m, v: top >= MATE - 20 ? r.v : r.v + haze() })).sort((a, b) => b.v - a.v)[0].m
  before[me] = { from: pick.from, to: pick.to }
  return { from: pick.from, to: pick.to, promo: pick.promo }
}

// ---------- Nondescript: seven queens and no idea. Takes what stands there for free, otherwise plays the worst move it can find ----------
const LOSS = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 }
export function worst(g, rnd = Math.random) {
  const me = g.turn, B = boardFor(g.mode), all = allMoves(g).map(m => ({ m, n: play(g, m), took: LOSS[g.at[m.ep ?? m.to]?.k] || 0 })), out = m => m && { from: m.from, to: m.to, promo: m.promo }
  const free = all.filter(a => a.took && !attackersOf(a.n, a.m.to, me).length).sort((a, b) => b.took - a.took)[0]; if (free && rnd() < 0.85) return out(free.m)
  let pick = null, low = Infinity
  for (const { m, n, took } of all) {
    let v = took + rnd() * 0.02
    if (n.over) v += n.over.team === me ? 1e6 : n.over.team < 0 ? 500 : -1e6 // winning is the last thing it wants, a draw the second last
    else {
      if (inCheck(n, n.turn)) v += 2
      const gifts = new Map(); for (const r of allMoves(n)) { const t = n.at[r.ep ?? r.to]; if (t) gifts.set(r.ep ?? r.to, LOSS[t.k]) }
      const list = [...gifts.values()].sort((a, b) => b - a); v -= (list[0] || 0) + 0.15 * list.slice(1).reduce((a, b) => a + b, 0) + (B.rank(me, B.cells[m.to]) - B.rank(me, B.cells[m.from])) * 0.1
    }
    if (v < low) { low = v; pick = m }
  }
  return out(pick)
}

// ---------- asking it from the page ----------
function helper() { // a worker that answers one question at a time: a promise of the answer, or null if it could not think
  let mind = null, ticket = 0; const asked = new Map()
  return (g, how) => new Promise(done => {
    const id = ++ticket, fail = () => { for (const d of asked.values()) d(null); asked.clear(); mind = null }
    try {
      if (!mind) { mind = new Worker(import.meta.url, { type: 'module' }); mind.onmessage = e => { asked.get(e.data.id)?.(e.data.m); asked.delete(e.data.id) }; mind.onerror = fail }
      asked.set(id, done); mind.postMessage({ id, g, how })
    } catch { asked.set(id, done); fail() }
  })
}
export const ask = helper() // the opponent
const judge = helper() // the judge has its own, so neither waits for the other
export function grade(g, move, ms = 700, rnd) { // '!!', '!', '?', '??' or null. Moves from known openings are never marked
  return fromBook(g, move) ? null : think(g, { judge: move, ms, blur: 0 }, rnd)
}
export const askGrade = (g, move, ms) => judge(g, { grade: move, ms }) // ms: how long it may think about it, 700 if not said
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => { let m = null; try { const { g, how } = e.data; m = how.worst ? worst(g) : how.grade ? grade(g, how.grade, how.ms) : think(g, how) } catch {} postMessage({ id: e.data.id, m }) }
