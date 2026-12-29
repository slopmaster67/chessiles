// Makes the pieces: every piece is one closed skin, its parts melted together. Run after changing a shape: node bake.mjs
// Writes pieces.bin (few triangles) and pieces.webp (the fine surface direction, baked from the exact shape; alpha: shade). The game only loads those.
import fs from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { MeshoptSimplifier as Simplifier } from './lib/meshopt_simplifier.js' // MIT, github.com/zeux/meshoptimizer
const { hypot, min, max, abs, PI, sqrt, atan2 } = Math

// ---------- distance to simple solids (minus = inside) ----------
function rounded(points, r, steps = 7) {
  const out = []
  points.forEach((p, i) => {
    const a = points[i - 1], b = points[i + 1], rad = p[2] ?? r
    if (!a || !b || !rad) { out.push([p[0], p[1]]); return }
    const cut = q => { const d = hypot(q[0] - p[0], q[1] - p[1]), k = min(rad, d / 2) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] }
    const s = cut(a), e = cut(b)
    for (let n = 0; n <= steps; n++) { const t = n / steps, u = 1 - t; out.push([0, 1].map(k => u * u * s[k] + 2 * u * t * p[k] + t * t * e[k])) }
  })
  return out
}
const turned = (pts, r = 0.03) => { // an outline spun around the middle
  const l = rounded(pts, r)
  return (x, y, z) => {
    const q = hypot(x, z); let d = 1e9, inside = false
    for (let i = 0, n = l.length; i < n; i++) {
      const a = l[i], b = l[(i + 1) % n]
      if ((a[1] > y) !== (b[1] > y) && q < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) inside = !inside
      if (i === n - 1) break // the closing edge runs along the middle: not a surface
      const ex = b[0] - a[0], ey = b[1] - a[1], t = max(0, min(1, ((q - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1)))
      d = min(d, hypot(q - a[0] - ex * t, y - a[1] - ey * t))
    }
    return inside ? -d : d
  }
}
const ball = (r, cx, cy, cz = 0) => (x, y, z) => hypot(x - cx, y - cy, z - cz) - r
const limb = (a, ra, b, rb) => (x, y, z) => { // thick line whose width goes from ra to rb
  const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = max(0, min(1, ((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2)))
  return hypot(x - a[0] - e[0] * t, y - a[1] - e[1] * t, z - a[2] - e[2] * t) - ra - (rb - ra) * t
}
const brick = (qx, qy, qz, r) => { const a = max(qx + r, 0), b = max(qy + r, 0), c = max(qz + r, 0); return hypot(a, b, c) + min(max(qx, qy, qz) + r, 0) - r }
const box = (w, h, d, cy, r = 0.035) => (x, y, z) => brick(abs(x) - w / 2, abs(y - cy) - h / 2, abs(z) - d / 2, r)
const melt = (k, ...f) => (x, y, z) => { // union with a soft fillet of about k where parts meet
  let d = f[0](x, y, z)
  for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z), h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * h * k / 6 }
  return d
}

// ---------- the golden system. A square is 1 and every size is a golden step of it ----------
const PHI = (1 + sqrt(5)) / 2, g = n => PHI ** -n // g(1) .618, g(2) .382, g(3) .236, g(4) .146, g(5) .090, g(6) .056, g(7) .034, g(8) .021
const JOIN = g(6) // the one melt, the same wherever two parts of any piece meet
const carve = (k, f, hole) => (x, y, z) => { const a = f(x, y, z), c = -hole(x, y, z), h = max(k - abs(a - c), 0) / k; return max(a, c) + h * h * h * k / 6 } // cut away, with the same soft edge
const bevel = h => h * g(2) // the one edge rule: rounded by .382 of the part's height
const tall = n => PHI ** (n / 5) // equal golden steps: pawn .908, rook 1, knight 1.212, bishop 1.335, queen 1.470, king 1.781 (one step more, it is the one to protect)
const bend = (a, c1, c2, b, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k]).concat(0) })
const drum = (r, y0, y1, e = bevel(y1 - y0)) => turned([[0, y0], [r, y0, e], [r, y1, e], [0, y1]])
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i * 2 * PI / n))
const base = r => drum(r, 0, g(4)) // same height and edge under every piece
function body(r, waist, H) { // base, one shared sweep up to the waist, and a collar whose top is the golden cut
  const y0 = g(4), top = H * g(1), L = top - y0, rim = r - g(6)
  return melt(JOIN, base(r), turned([[0, y0 / 2], [rim, y0 / 2, 0], ...bend([rim, y0], [rim, y0 + L * g(2)], [waist, y0 + L * g(2)], [waist, top]), [0, top]]), drum(waist + g(5), top - g(5), top))
}
const RIM = g(2) - g(7) // every crown (rook, queen, king) is this wide and ends in the same band, .09 high like the collars
const BASE = g(2), SMALL = g(1) / 2 // base radius; only the pawn has the small one
const S = {}
{ const H = tall(-1), r = g(3) - g(8); S.p = melt(JOIN, body(SMALL, g(3) / 2, H), ball(r, 0, H - r)) }
{ // rook: one solid crown. The gaps are carved out of it, so the four blocks grow from the body
  const H = tall(0), waist = g(3) + g(6), cut = H * g(1), y0 = g(4), L = cut - y0, rim = BASE - g(6), e = bevel(g(5)), floor = H - g(4) - g(8), inner = RIM - g(4) + g(8)
  const wall = turned([[0, y0 / 2], [rim, y0 / 2, 0], ...bend([rim, y0], [rim, y0 + L * g(2)], [waist, y0 + L * g(2)], [waist, cut - g(5)]), ...bend([waist, cut - g(5)], [waist, cut - g(8)], [RIM, cut - g(6)], [RIM, cut + g(5)]).slice(1), [RIM, H, e], [inner, H, e], [inner, floor - g(6), e], [0, floor - g(6)]])
  const half = (g(4) + g(7)) / 2 / RIM, gap = (x, y, z) => { const a = abs(atan2(z, x)) % (PI / 2); return max((min(a, PI / 2 - a) - half) * hypot(x, z), floor - y) } // the gaps point at the middle, so every block is a piece of one ring
  S.r = melt(JOIN, base(BASE), carve(JOIN, wall, gap))
}
{ // bishop: slim, a mitre widest at its own golden point, one ball
  const H = tall(3), cut = H * g(1), r = g(4) / 2, top = H - g(4), L = top - cut, w = g(2) / 2 + g(8)
  S.b = melt(JOIN, body(BASE, g(4), H), turned([[0, cut - g(6)], [g(5), cut - g(6), 0], [g(5), cut, 0], ...bend([g(5), cut], [w * 1.1, cut + L * g(4)], [w * 1.28, cut + L * g(1)], [g(6), top + g(8)], 24), [0, top + g(8)]]), ball(r, 0, H - r))
}
const cup = (neck, y0, y1) => [[0, y0 - g(6)], [neck, y0 - g(6), 0], [neck, y0, 0], ...bend([neck, y0], [neck + g(6), y0 + (y1 - y0) * g(1)], [RIM * g(1), y0 + (y1 - y0) * g(1)], [RIM, y1]), [RIM, y1 + g(5), bevel(g(5))]] // the shared crown curve, up to the top of its band
{ // queen: an open cup with eight pearls sitting on the band
  const H = tall(4), cut = H * g(1), m = g(3) / 2, y1 = H - g(3) - g(7), top = y1 + g(5), r = g(4) / 2 + g(8) / 2, R = RIM - g(6)
  S.q = melt(JOIN, body(BASE, g(4), H), turned([...cup(g(5) + g(8), cut, y1), [g(3), top, bevel(g(5))], [g(4), top - g(8), g(7)], [0, top - g(8)]]), ball(m, 0, H - m), ...ring(8, a => ball(r, Math.cos(a) * R, top + g(7), Math.sin(a) * R)))
}
{ // king: a full cup closed by a low dome. Above the golden cut, .618 is crown and .382 is cross
  const H = tall(6), cut = H * g(1), head = H - cut, top = cut + head * g(1), y1 = top - g(4) - g(7), n = g(4), arm = g(5) + g(8), h = head * g(2), rise = y1 - cut, r = RIM - g(6), r2 = arm * g(2)
  const crown = turned([[0, cut - g(6)], [n, cut - g(6), 0], ...bend([n, cut], [n, cut + rise * g(2)], [RIM, cut + rise * g(1)], [RIM, y1]), [RIM, y1 + g(5), bevel(g(5))], ...bend([r, y1 + g(5)], [r * g(1) + g(6), y1 + g(5)], [r * g(1), top], [0.01, top]), [0, top]])
  const mid = H - h * g(2) - arm * 0.12, cross = (x, y, z) => { const X = abs(x), dy = y - mid, d = min(max(X - arm / 2, y - H, H - h - g(6) - y), max(abs(dy) - arm / 2, X - (g(3) + g(6)) / 2)) + r2, q = abs(z) - arm / 2 + r2; return hypot(max(d, 0), max(q, 0)) + min(max(d, q), 0) - r2 }
  S.k = melt(JOIN, body(BASE, g(4) + g(6), H), crown, cross)
}
{ // knight, drawn looking along +x: one closed curve through a few points, pillowed to both sides, a cheek, a muzzle and two leaf ears
  const HN = tall(2), POLL = HN - g(4), THROAT = POLL * g(1), REACH = g(2) + g(7), BACK = BASE - g(6) // ears .146 tall; the head leaves the neck at the golden cut
  function outline(front, back, low = g(4)) { // front: chest up to the poll, the throat marked with a third value; back: poll down to the base
    const t = front.find(p => p[2])[1], top = max(...front.map(p => p[1])), nose = max(...front.map(p => p[0])), rear = min(...back.map(p => p[0]))
    const fit = ([x, y]) => [x > 0 ? x * REACH / nose : x * -BACK / rear, y <= t ? low + (y - low) * (THROAT - low) / (t - low) : THROAT + (y - t) * (POLL - THROAT) / (top - t)]
    return [...front.map(fit), ...back.map(fit)]
  }
  function curve(p, n = 8) { // smooth closed curve through the points
    const out = []; for (let i = 0; i < p.length; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => p[(i + k + p.length) % p.length]), t = [0]; for (const [u, v] of [[a, b], [b, c], [c, d]]) t.push(t.at(-1) + sqrt(hypot(v[0] - u[0], v[1] - u[1])) + 1e-6)
      for (let s = 0; s < n; s++) { const x = t[1] + (t[2] - t[1]) * s / n, mix = (p, q, i, j) => [0, 1].map(k => (p[k] * (t[j] - x) + q[k] * (x - t[i])) / (t[j] - t[i])), A = mix(a, b, 0, 1), B = mix(b, c, 1, 2), C = mix(c, d, 2, 3); out.push(mix(mix(A, B, 0, 2), mix(B, C, 1, 3), 1, 2)) } } return out }
  const plan = poly => { const n = poly.length; return (x, y) => { let d = 1e9, inside = false; for (let i = 0; i < n; i++) { const a = poly[i], c = poly[(i + 1) % n], ex = c[0] - a[0], ey = c[1] - a[1], t = max(0, min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))); d = min(d, hypot(x - a[0] - ex * t, y - a[1] - ey * t)); if ((a[1] > y) !== (c[1] > y) && x < a[0] + (y - a[1]) / (c[1] - a[1]) * ex) inside = !inside } return inside ? -d : d } }
  const ease = (a, c, v) => { const t = max(0, min(1, (v - a) / (c - a))); return t * t * (3 - 2 * t) }
  const slab = (poly, thick, low, round = 0.95) => { const f = plan(poly); return (x, y, z) => { const h = thick(x, y), R = h * round, a = f(x, y) + R, c = abs(z) - h + R; return max(hypot(max(a, 0), max(c, 0)) + min(max(a, c), 0) - R, low - y) } }
  const leaf = (x, z, { w = g(5) + g(8), tip = g(7), tilt = 0, out = 0.012, flat = 0.72 }) => s => { // a broad cone, thin from front to back; its tip is exactly on the full height
    const f = limb([0, 0, 0], w, [0, g(4) + g(5) - tip, 0], tip); return (px, py, pz) => { const y = py - (POLL - g(5)); return f((px - x - tilt * y / g(3)) / flat, y, pz * s - z - out * y / g(4)) * flat } }
  const lump = (x, y, r, z) => () => { const [cx, cy] = [x, y]; return (px, py, pz) => { const a = [(px - cx) / r, (py - cy) / r, pz / z], k = hypot(...a), q = hypot(a[0] / r, a[1] / r, a[2] / z); return k * (k - 1) / (q || 1e-6) } } // cheek or muzzle
  const front = [[0.27, 0.33], [0.13, 0.53], [0.125, 0.645, 1], [0.2, 0.665], [0.3, 0.61], [0.39, 0.605], [0.43, 0.69], [0.35, 0.84], [0.22, 0.99], [0.07, 1.08]], back = [[-0.08, 1.06], [-0.24, 0.88], [-0.3, 0.62], [-0.27, 0.36]]
  const poly = curve([[BACK, -0.5], [BACK, 0.12], ...outline(front, back), [-BACK, 0.12], [-BACK, -0.5]]), chest = g(3) + g(6), brow = 0.18, nose = 0.118 // half thicknesses
  const thick = (x, y) => chest + (brow - chest) * ease(g(4), THROAT, y) + (nose - brow) * ease(g(5), REACH - g(6), x) * ease(g(2), THROAT - g(6), y), ear = leaf(0, 0.085, { tilt: 0.03 })
  const head = melt(JOIN, slab(poly, thick, g(6)), ear(1), ear(-1), lump(0.1, 0.83, 0.17, 0.225)(), lump(0.335, 0.715, 0.09, 0.135)())
  const horse = melt(JOIN, base(BASE), (x, y, z) => max(head(x, y, z), g(6) - y))
  S.n = (x, y, z) => horse(z, y, -x) // the game's forward is +z
}
export { S }

// ---------- skin: one point per grid cell the surface crosses, pulled exactly onto it ----------
function skin(f, cell) {
  const lo = [-0.52, -0.06, -0.52], n = [1.04, 2.08, 1.04].map(v => Math.ceil(v / cell) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), D = new Float32Array(n[0] * n[1] * n[2]), Q = 8, far = Q * cell * 1.3
  for (let K = 0; K < n[2]; K += Q) for (let J = 0; J < n[1]; J += Q) for (let I = 0; I < n[0]; I += Q) { // blocks far from the surface need only one look
    const mid = f(lo[0] + (I + Q / 2) * cell, lo[1] + (J + Q / 2) * cell, lo[2] + (K + Q / 2) * cell), skip = abs(mid) > far
    for (let k = K; k < min(K + Q, n[2]); k++) for (let j = J; j < min(J + Q, n[1]); j++) for (let i = I; i < min(I + Q, n[0]); i++) D[at(i, j, k)] = skip ? mid : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)
  }
  const slope = (p, e = 0.004) => { const g = [0, 1, 2].map(a => { const u = [...p], v = [...p]; u[a] += e; v[a] -= e; return f(...u) - f(...v) }), l = hypot(...g) || 1; return g.map(v => v / l) }
  const id = new Map(), pos = [], nor = [], ao = [], idx = []
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0; const s = [0, 0, 0], v = q => D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) if (!(q & b)) { const a0 = v(q), a1 = v(q | b); if ((a0 < 0) !== (a1 < 0)) { const t = a0 / (a0 - a1); c++; for (let a = 0; a < 3; a++) s[a] += (q >> a & 1) + (b === 1 << a ? t : 0) } }
    if (!c) continue
    let p = s.map((v, a) => lo[a] + ([i, j, k][a] + v / c) * cell)
    for (let r = 0; r < 4; r++) { const g = slope(p), d = max(-cell / 2, min(cell / 2, f(...p))); p = p.map((v, a) => v - g[a] * d) }
    const g = slope(p, 0.005); id.set(at(i, j, k), pos.length / 3); pos.push(...p); nor.push(...g)
    ao.push(max(0, min(1, [0.05, 0.12, 0.2].reduce((s, d) => s + f(p[0] + g[0] * d, p[1] + g[1] * d, p[2] + g[2] * d) / d / 3, 0))))
  }
  const step = [1, n[0], n[0] * n[1]]
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let a = 0; a < 3; a++) {
    const o = at(i, j, k), A = D[o] < 0, B = D[o + step[a]] < 0; if (A === B) continue
    const u = step[(a + 1) % 3], w = step[(a + 2) % 3], q = [o - u - w, o - w, o, o - u].map(c => id.get(c)); if (!A) q.reverse()
    const far = (x, y) => hypot(...[0, 1, 2].map(c => pos[q[x] * 3 + c] - pos[q[y] * 3 + c]))
    idx.push(...(far(0, 2) < far(1, 3) ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[1], q[2], q[3], q[1], q[3], q[0]]))
  }
  return { pos, nor, ao, idx, slope }
}
// Sampled very finely, then triangles are taken away for as long as the outline allows it.
function thin(m, triangles) {
  const pos = Float32Array.from(m.pos), [idx, off] = Simplifier.simplify(Uint32Array.from(m.idx), pos, 3, triangles * 3, 0.05, [])
  const [map, n] = Simplifier.compactMesh(idx), out = { n, off, idx, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3) }
  map.forEach((to, from) => { if (to === 0xffffffff) return; for (let a = 0; a < 3; a++) { out.pos[to * 3 + a] = m.pos[from * 3 + a]; out.nor[to * 3 + a] = m.nor[from * 3 + a] } })
  return out
}
// ---------- flat pieces of the skin, packed into a square picture ----------
const SIDE = 560, GAP = 5
function unwrap(m) {
  const T = m.idx.length / 3, P = i => [0, 1, 2].map(a => m.pos[i * 3 + a]), cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l) }
  const big = [], face = [], edge = new Map(); for (let t = 0; t < T; t++) { const [a, b, c] = [0, 1, 2].map(e => P(m.idx[t * 3 + e])), n = cross(sub(b, a), sub(c, a)); big.push(hypot(...n)); face.push(unit(n)); for (let e = 0; e < 3; e++) edge.set(m.idx[t * 3 + e] * 65536 + m.idx[t * 3 + (e + 1) % 3], t) }
  const beside = t => [0, 1, 2].map(e => edge.get(m.idx[t * 3 + (e + 1) % 3] * 65536 + m.idx[t * 3 + e])).filter(x => x !== undefined)
  const apart = (A, B) => { // two flat triangles that at most touch
    for (const [X, Y] of [[A, B], [B, A]]) for (let e = 0; e < 3; e++) { const p = X[e], q = X[(e + 1) % 3], nx = q[1] - p[1], ny = p[0] - q[0], l = hypot(nx, ny) || 1; if (Y.every(r => ((r[0] - p[0]) * nx + (r[1] - p[1]) * ny) / l > -1e-5)) return true }
    return false
  }
  const done = new Uint8Array(T), charts = []
  for (const seed of big.map((v, t) => [v, t]).sort((a, b) => b[0] - a[0]).map(x => x[1])) {
    if (done[seed]) continue
    const up = face[seed], u = unit(cross(abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], up)), v = cross(up, u), flat = t => [0, 1, 2].map(e => { const p = P(m.idx[t * 3 + e]); return [dot(p, u), dot(p, v)] })
    const chart = { t: [], at: [] }, todo = [seed], tried = new Set([seed])
    while (todo.length) { const t = todo.shift(), q = flat(t); if (done[t] || dot(face[t], up) < 0.55 || chart.at.some(o => !apart(o, q))) continue; done[t] = 1; chart.t.push(t); chart.at.push(q); for (const o of beside(t)) if (!tried.has(o)) { tried.add(o); todo.push(o) } }
    let best = null; for (let r = 0; r < 90; r += 5) { const c = Math.cos(r * PI / 180), s = Math.sin(r * PI / 180), at = chart.at.map(q => q.map(([x, y]) => [x * c - y * s, x * s + y * c])), xs = at.flat().map(p => p[0]), ys = at.flat().map(p => p[1]), x = xs.reduce((a, b) => min(a, b)), y = ys.reduce((a, b) => min(a, b)), w = xs.reduce((a, b) => max(a, b)) - x, h = ys.reduce((a, b) => max(a, b)) - y; if (!best || w * h < best.w * best.h) best = { t: chart.t, at: at.map(q => q.map(p => [p[0] - x, p[1] - y])), w, h } }
    if (best.h > best.w) best = { ...best, w: best.h, h: best.w, at: best.at.map(q => q.map(([x, y]) => [y, best.w - x])) }
    charts.push(best)
  }
  charts.sort((a, b) => b.h - a.h)
  const place = k => { // skyline: each one as high up as it fits
    const sky = new Int32Array(SIDE); return charts.every(c => {
      const w = Math.ceil(c.w * k) + GAP * 2, h = Math.ceil(c.h * k) + GAP * 2; let bx = -1, by = 1e9
      for (let x = 0; x + w <= SIDE; x += 2) { let y = 0; for (let i = x; i < x + w && y < by; i++) y = max(y, sky[i]); if (y < by) { by = y; bx = x } }
      if (bx < 0 || by + h > SIDE) return false
      sky.fill(by + h, bx, bx + w); c.x = bx + GAP; c.y = by + GAP; return true
    })
  }
  let lo = 20, hi = 2000; for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if (place(k)) lo = k; else hi = k } place(lo)
  const out = { off: m.off, idx: [], pos: [], nor: [], uv: [], tri: [], charts: charts.length, scale: lo }
  for (const c of charts) { const known = new Map(); c.t.forEach((t, n) => { const at = c.at[n].map(p => [p[0] * lo + c.x, p[1] * lo + c.y]); out.tri.push([t, at]); for (let e = 0; e < 3; e++) { const i = m.idx[t * 3 + e]; if (!known.has(i)) { known.set(i, out.pos.length / 3); out.pos.push(...P(i)); out.nor.push(...[0, 1, 2].map(a => m.nor[i * 3 + a])); out.uv.push(...at[e]) } out.idx.push(known.get(i)) } }) }
  out.n = out.pos.length / 3; return out
}
function paint(m, w, f, slope) { // every pixel looks up its spot on the exact shape
  const pic = new Uint8Array(SIDE * SIDE * 4), near = new Float32Array(SIDE * SIDE).fill(1e9), spot = new Float32Array(SIDE * SIDE * 3), flat = new Float32Array(SIDE * SIDE * 3)
  for (const [t, q] of w.tri) {
    const p = [0, 1, 2].map(e => [0, 1, 2].map(a => m.pos[m.idx[t * 3 + e] * 3 + a])), N = [0, 1, 2].map(e => [0, 1, 2].map(a => m.nor[m.idx[t * 3 + e] * 3 + a])), area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (abs(area) < 1e-9) continue
    for (let y = max(0, Math.floor(min(...q.map(v => v[1])) - GAP)); y <= min(SIDE - 1, max(...q.map(v => v[1])) + GAP); y++) for (let x = max(0, Math.floor(min(...q.map(v => v[0])) - GAP)); x <= min(SIDE - 1, max(...q.map(v => v[0])) + GAP); x++) {
      const X = x + 0.5, Y = y + 0.5, i = y * SIDE + x; let far = 0, cx = X, cy = Y, k = [0, 1, 2].map(e => { const a = q[(e + 1) % 3], b = q[(e + 2) % 3]; return ((a[0] - X) * (b[1] - Y) - (a[1] - Y) * (b[0] - X)) / area })
      if (min(...k) < 0) { far = 1e9; for (let e = 0; e < 3; e++) { const a = q[e], b = q[(e + 1) % 3], ex = b[0] - a[0], ey = b[1] - a[1], s = max(0, min(1, ((X - a[0]) * ex + (Y - a[1]) * ey) / (ex * ex + ey * ey || 1))), d = hypot(X - a[0] - ex * s, Y - a[1] - ey * s); if (d < far) { far = d; cx = a[0] + ex * s; cy = a[1] + ey * s } } }
      if (far >= near[i] || far > GAP) continue
      if (far > 1.5) k = [0, 1, 2].map(e => { const a = q[(e + 1) % 3], b = q[(e + 2) % 3]; return ((a[0] - cx) * (b[1] - cy) - (a[1] - cy) * (b[0] - cx)) / area })
      near[i] = far; for (let a = 0; a < 3; a++) { spot[i * 3 + a] = k[0] * p[0][a] + k[1] * p[1][a] + k[2] * p[2][a]; flat[i * 3 + a] = k[0] * N[0][a] + k[1] * N[1][a] + k[2] * N[2][a] }
    }
  }
  let used = 0
  for (let i = 0; i < near.length; i++) { if (near[i] > 1e8) continue; used++
    let p = [...spot.subarray(i * 3, i * 3 + 3)]; for (let r = 0; r < 2; r++) { const g = slope(p), d = max(-0.02, min(0.02, f(...p))); p = p.map((v, a) => v - g[a] * d) }
    const g = slope(p, 0.005), ao = max(0, min(1, [0.05, 0.12, 0.2].reduce((s, d) => s + f(p[0] + g[0] * d, p[1] + g[1] * d, p[2] + g[2] * d) / d / 3, 0))), t = max(0, min(1, p[1] / 0.38))
    const l = hypot(...flat.subarray(i * 3, i * 3 + 3)) || 1; for (let a = 0; a < 3; a++) { const d = max(-1, min(1, (g[a] - flat[i * 3 + a] / l) / 2)); pic[i * 4 + a] = Math.round(Math.sign(d) * sqrt(abs(d)) * 127 + 128) } // only what the triangles miss, with most precision for the smallest bends
    pic[i * 4 + 3] = Math.round(255 * (0.62 + 0.38 * t * t * (3 - 2 * t)) * (0.8 + 0.2 * ao)) // a little darker at the foot and in the creases
  }
  for (let r = 0; r < 24; r++) { const add = []; for (let i = 0; i < near.length; i++) if (near[i] > 1e8) for (const o of [i - 1, i + 1, i - SIDE, i + SIDE]) if (near[o] < 1e8) { add.push([i, o]); break } for (const [i, o] of add) { pic.copyWithin(i * 4, o * 4, o * 4 + 4); near[i] = 0 } } // the empty rest: no foreign colour may bleed in from far away
  return { pic, used: used / near.length }
}
function pack({ n, pos, nor, uv, idx }, slot) { // counts, then points, directions, picture spots, triangles
  const whole = (list, k) => Buffer.from(Int16Array.from(list, v => Math.round(v * k)).buffer), even = b => b.length % 4 ? Buffer.concat([b, Buffer.alloc(2)]) : b
  return Buffer.concat([Buffer.from(new Uint32Array([n, idx.length]).buffer), even(whole(pos, 8192)), even(whole(nor, 32767)), Buffer.from(Uint16Array.from(uv, (v, i) => Math.round((v + (i % 2 ? Math.floor(slot / 3) : slot % 3) * SIDE) / (SIDE * (i % 2 ? 2 : 3)) * 65535)).buffer), even(Buffer.from(new Uint16Array(idx).buffer))])
}
function sound(m) { // is it one closed body?
  const use = new Map(), next = new Map(), seen = new Set(); let bodies = 0, back = 0
  for (let i = 0; i < m.idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = m.idx[i + e], b = m.idx[i + (e + 1) % 3]; use.set(a * 65536 + b, (use.get(a * 65536 + b) || 0) + 1); next.has(a) ? next.get(a).push(b) : next.set(a, [b]) }
  const open = [...use].filter(([e, c]) => use.get(e % 65536 * 65536 + Math.floor(e / 65536)) !== c).length
  for (const a of next.keys()) if (!seen.has(a)) { bodies++; const todo = [a]; seen.add(a); while (todo.length) for (const b of next.get(todo.pop())) if (!seen.has(b)) { seen.add(b); todo.push(b) } }
  for (let i = 0; i < m.idx.length; i += 3) { const [p, q, r] = [0, 1, 2].map(e => [0, 1, 2].map(a => m.pos[m.idx[i + e] * 3 + a])), u = q.map((v, a) => v - p[a]), w = r.map((v, a) => v - p[a]), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (let e = 0; e < 3; e++) if (c.reduce((s, v, a) => s + v * m.nor[m.idx[i + e] * 3 + a], 0) < -1e-9) { back++; break } }
  return m.n + ' points, ' + m.idx.length / 3 + ' triangles, open edges ' + open + ', bodies ' + bodies + ', folded ' + back + ', off by ' + m.off.toFixed(5)
}
const WANT = { p: 2600, n: 2600, b: 2600, r: 2800, q: 4600, k: 3200 }
if (import.meta.filename === process.argv[1]) { // each piece in its own process, then joined
  await Simplifier.ready; const k = process.argv[2], all = [...'pnbrqk']
  if (k) { const m = skin(S[k], 0.0095), t = thin(m, WANT[k]), w = unwrap(t), { pic, used } = paint(t, w, S[k], m.slope); console.error(k, sound(t), '| parts', w.charts, 'pixels per unit', Math.round(w.scale), 'filled', used.toFixed(2)); process.stdout.write(pack(w, all.indexOf(k)).toString('base64') + '\n' + Buffer.from(pic).toString('base64')) } else {
    const done = await Promise.all(all.map(k => new Promise(d => { const c = spawn(process.execPath, [import.meta.filename, k], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', x => t += x); c.on('close', () => d(t.split('\n').map(x => Buffer.from(x, 'base64')))) })))
    const big = Buffer.alloc(SIDE * SIDE * 24); done.forEach(([, pic], n) => { for (let y = 0; y < SIDE; y++) pic.copy(big, ((Math.floor(n / 3) * SIDE + y) * SIDE * 3 + n % 3 * SIDE) * 4, y * SIDE * 4, (y + 1) * SIDE * 4) })
    fs.writeFileSync(new URL('pieces.bin', import.meta.url), Buffer.concat(done.map(d => d[0]))); const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', SIDE * 3 + 'x' + SIDE * 2, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', '-pix_fmt', 'bgra', 'pieces.webp'], { input: big, cwd: import.meta.dirname }); if (r.status !== 0) throw Error('ffmpeg: ' + (r.error || r.stderr))
  }
}
