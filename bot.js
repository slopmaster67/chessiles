// The computer player of climb mode: looks a few moves ahead by our own rules. Runs in a worker, so the picture never waits for it.
import { boardFor, allMoves, play } from './rules.js'

const KIND = 'pnbrqk', VAL = [0, 160, 310, 330, 500, 920, 0], MATE = 1e6 // pawns walk five ways here, so they are worth more than in plain chess
// how much each style likes: closing in on the king, guarding its own, swapping pieces off, pushing pawns, wandering
export const STYLES = {
  Attacker: { hunt: 2.4, guard: 0, swap: -0.5, push: 0.4, stray: 0 },
  Defender: { hunt: 0, guard: 2.6, swap: 0, push: -0.3, stray: 0 },
  Trader: { hunt: 0.3, guard: 0.6, swap: 1.6, push: 0, stray: 0 },
  Marcher: { hunt: 0.4, guard: 0, swap: 0, push: 2.2, stray: 0 },
  Balanced: { hunt: 0.5, guard: 0.7, swap: 0, push: 0.3, stray: 0 },
  Wildcard: { hunt: 1.2, guard: 0, swap: -0.8, push: 0.8, stray: 45 },
}
// strength: moves looked ahead, and how blurry it sees (in hundredths of a pawn). Ratings measured by playing the levels against each other.
export const LEVELS = [[400, 1, 420], [630, 1, 230], [965, 1, 120], [1205, 1, 40], [1485, 2, 35], [1670, 3, 45], [2015, 3, 8], [2110, 4, 8]]
export function strength(elo, rnd = Math.random) { // between two levels it plays like either, the nearer one more often
  const i = Math.max(0, LEVELS.findLastIndex(l => l[0] <= elo)), a = LEVELS[i], b = LEVELS[i + 1], up = b && rnd() < (elo - a[0]) / (b[0] - a[0]), l = up ? b : a
  return { depth: l[1], blur: l[2] }
}

const B = boardFor('solo'), C = B.cells, near = C.map(a => C.map(b => 7 - Math.max(Math.abs(a.mid[0] - b.mid[0]), Math.abs(a.mid[1] - b.mid[1]))))
const mid = C.map(c => 3.5 - Math.max(Math.abs(c.mid[0]), Math.abs(c.mid[1]))), rank = [C.map(c => 3.5 - c.mid[1]), C.map(c => 3.5 + c.mid[1])].map(r => r.map(Math.round)) // 0 at the rim to 3 in the centre; rows from each player's side

function reader(g, style) {
  const at = new Int8Array(64), me = g.turn, first = g.at.map(p => p?.k === 'p' && !p.m) // +: seat 0, -: seat 1
  g.at.forEach((p, i) => { if (p) at[i] = (KIND.indexOf(p.k) + 1) * (p.s ? -1 : 1) })
  let nodes = 0
  function value(side) { // from the side to move
    const k = [0, 0], sum = [0, 0], big = [0, 0], hunt = [0, 0], guard = [0, 0], push = [0, 0]
    for (let i = 0; i < 64; i++) if (at[i] === 6) k[0] = i; else if (at[i] === -6) k[1] = i
    for (let i = 0; i < 64; i++) {
      const v = at[i]; if (!v) continue
      const s = v > 0 ? 0 : 1, t = v > 0 ? v : -v; if (t === 6) continue
      sum[s] += VAL[t]
      if (t === 1) { const r = rank[s][i]; sum[s] += r * r * 2.6 + mid[i] * 5; push[s] += r } else { big[s] += VAL[t]; sum[s] += mid[i] * (t === 2 ? 13 : t === 3 ? 8 : 3); if (t < 4 && !rank[s][i]) sum[s] -= 13; hunt[s] += near[i][k[1 - s]] }
      guard[s] += near[i][k[s]]
    }
    for (const s of [0, 1]) if (big[1 - s] > 1100) sum[s] -= rank[s][k[s]] * 21 + mid[k[s]] * 8; else { sum[s] += mid[k[s]] * 8; if (sum[s] > sum[1 - s] + 300) sum[s] += near[k[0]][k[1]] * 8 - mid[k[1 - s]] * 21 } // the king hides early, and helps to finish late
    sum[me] += style.hunt * hunt[me] * 3 + style.guard * guard[me] * 1.6 + style.push * push[me] * 4 - style.swap * (big[0] + big[1]) * 0.03
    return side ? sum[1] - sum[0] : sum[0] - sum[1]
  }
  function moves(side, taking) { // [from, to, order] as one number each, best first
    const out = [], own = side ? -1 : 1, step = B.pawnStep[side]
    const add = (i, j, t) => { const v = at[j] * own; if (v > 0 || (taking && !v)) return; out.push((v ? 4096 * (-v * 8 - t + 64) : 0) + i * 64 + j) }
    for (let i = 0; i < 64; i++) {
      const t = at[i] * own; if (t <= 0) continue
      const c = C[i]
      if (t === 1) { for (const j of step[i].take) add(i, j, t); if (first[i] && !taking && step[i].to >= 0 && !at[step[i].to]) { const j = step[step[i].to].to; if (j >= 0 && !at[j]) add(i, j, t) } } else if (t === 2) for (const j of c.knight) add(i, j, t)
      else if (t === 6) for (const j of c.king) add(i, j, t)
      else { if (t !== 3) for (const p of c.rook) for (const j of p) { add(i, j, t); if (at[j]) break } if (t !== 4) for (const p of c.bishop) for (const j of p) { add(i, j, t); if (at[j]) break } }
    }
    return out.sort((a, b) => b - a)
  }
  const last = [rank[0].map(r => r === 7), rank[1].map(r => r === 7)]
  function search(side, depth, lo, hi, ply) {
    nodes++
    let best = -MATE * 2
    if (depth <= 0) { best = value(side); if (best >= hi || depth < -5 || nodes > 9e5) return best; if (best > lo) lo = best }
    for (const m of moves(side, depth <= 0)) {
      const i = m >> 6 & 63, j = m & 63, a = at[i], b = at[j]
      if (b === 6 || b === -6) return MATE - ply
      at[i] = 0; at[j] = (a === 1 || a === -1) && last[side][j] ? a * 5 : a
      const v = -search(1 - side, depth - 1, -hi, -lo, ply + 1)
      at[i] = a; at[j] = b
      if (v > best) best = v
      if (best > lo) lo = best
      if (lo >= hi) return best
    }
    if (depth > 0 && best < 2 - MATE + ply + 1 && !moves(1 - side, true).some(m => Math.abs(at[m & 63]) === 6)) return 0 // nowhere to go, but not in check: a draw
    return best
  }
  return { value, after(n, depth) { n.at.forEach((p, i) => { at[i] = p ? (KIND.indexOf(p.k) + 1) * (p.s ? -1 : 1) : 0 }); return -search(1 - me, depth - 1, -MATE * 2, MATE * 2, 1) } }
}
export function think(g, { depth, blur, style }, rnd = Math.random) {
  const how = STYLES[style] || STYLES.Balanced, R = reader(g, how), haze = () => (blur + (g.n < 12 ? how.stray : 0)) * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd())
  let best = null, top = -Infinity
  for (const m of allMoves(g)) {
    const n = play(g, m), v = (n.over ? (n.over.team < 0 ? 0 : MATE) : R.after(n, depth)) + haze() + rnd() * 3
    if (v > top) { top = v; best = m }
  }
  return best && { from: best.from, to: best.to, promo: best.promo }
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => postMessage({ n: e.data.g.n, m: think(e.data.g, e.data.how) })
