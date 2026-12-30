// Makes the pieces: every piece is one closed skin, its parts melted together. Run after changing a shape: node bake.mjs
// Writes pieces.bin (few triangles) and pieces.webp (the fine surface direction, baked from the exact shape; alpha: shade). The game only loads those.
import fs from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { model } from './cage.mjs'
const { hypot, min, max, abs, PI, sqrt, atan2 } = Math

// ---------- distance to simple solids (minus = inside) ----------
function rounded(points, r, steps = 14) {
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
const bend = (a, c1, c2, b, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k]).concat(0) })
const drum = (r, y0, y1, e = bevel(y1 - y0)) => turned([[0, y0], [r, y0, e], [r, y1, e], [0, y1]])
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i * 2 * PI / n))
const base = r => drum(r, 0, g(4)) // same height and edge under every piece
function body(r, waist, H) { // base, one shared sweep up to the waist, and a collar whose top is the golden cut
  const y0 = g(4), top = H * g(1), L = top - y0, rim = r - g(6)
  return melt(JOIN, base(r), turned([[0, y0 / 2], [rim, y0 / 2, 0], ...bend([rim, y0], [rim, y0 + L * g(2)], [waist, y0 + L * g(2)], [waist, top]), [0, top]]), drum(waist + g(5), top - g(5), top))
}
const RIM = g(2) - g(7) // every crown (rook, queen, king) is this wide and ends in the same band, .09 high like the collars
const BASE = g(2), SMALL = g(1) / 2 // base radius; only the pawn has the small one
const S = {}, BARE = {}
{ const H = tall(-1), r = g(3) - g(8); S.p = melt(JOIN, body(SMALL, g(3) / 2, H), ball(r, 0, H - r)) }
{ // rook: one solid crown. The gaps are carved out of it, so the four blocks grow from the body
  const H = tall(0), waist = g(3) + g(6), cut = H * g(1), y0 = g(4), L = cut - y0, rim = BASE - g(6), e = bevel(g(5)), floor = H - g(4) - g(8), inner = RIM - g(4) + g(8)
  const wall = turned([[0, y0 / 2], [rim, y0 / 2, 0], ...bend([rim, y0], [rim, y0 + L * g(2)], [waist, y0 + L * g(2)], [waist, cut - g(5)]), ...bend([waist, cut - g(5)], [waist, cut - g(8)], [RIM, cut - g(6)], [RIM, cut + g(5)]).slice(1), [RIM, H, e], [inner, H, e], [inner, floor - g(6), e], [0, floor - g(6)]])
  const half = (g(4) + g(7)) / 2 / RIM, gap = (x, y, z) => { const a = abs(atan2(z, x)) % (PI / 2); return max((min(a, PI / 2 - a) - half) * hypot(x, z), floor - y) } // the gaps point at the middle, so every block is a piece of one ring
  S.r = melt(JOIN, base(BASE), carve(JOIN, wall, gap))
}
{ // bishop: slim, a mitre widest at its own golden point, one ball
  const H = tall(3), cut = H * g(1), r = g(4) / 2, top = H - g(4), L = top - cut, w = g(2) / 2 + g(8)
  S.b = melt(JOIN, body(BASE, g(4), H), turned([[0, cut - g(6)], [g(5), cut - g(6), 0], [g(5), cut, 0], ...bend([g(5), cut], [w * 1.1, cut + L * g(4)], [w * 1.28, cut + L * g(1)], [g(6), top + g(8)]), [0, top + g(8)]]), ball(r, 0, H - r))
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
  const calm = melt(JOIN, slab(poly, thick, g(6)), lump(0.1, 0.83, 0.17, 0.225)(), lump(0.335, 0.715, 0.09, 0.135)()), earless = melt(JOIN, base(BASE), (x, y, z) => max(calm(x, y, z), g(6) - y)); BARE.n = (x, y, z) => earless(z, y, -x) // the ears are added to the finished head
}
export { S }

const LITE = !!process.env.LITE // LITE=1 node bake.mjs: the light set for phones, pieces-lite.bin and pieces-lite.webp, a tenth of the triangles
const SIDE = 560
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
  return m.n + ' points, ' + m.idx.length / 3 + ' triangles, open edges ' + open + ', bodies ' + bodies + ', folded ' + back 
}
// Pawn and bishop are round all the way: their outline is followed once and spun, so every point carries the exact direction and the picture has nothing to correct
const ROUND = LITE ? { p: 32, b: 32 } : { p: 72, b: 72 }
function spin(f, H, turns) {
  const slope = (r, y, e = 0.004) => { const a = f(r + e, y, 0) - f(r - e, y, 0), b = f(r, y + e, 0) - f(r, y - e, 0), l = hypot(a, b) || 1; return [a / l, b / l] }
  const line = []; let r = 0, y = H; for (let i = 0; i < 9000; i++) { // from the top down, always along the skin
    for (let k = 0; k < 4; k++) { const g = slope(r, y), d = f(r, y, 0); r -= g[0] * d; y -= g[1] * d }
    const g = i ? slope(r, y) : [0, 1]; line.push({ r: i ? max(r, 0) : 0, y, g }); if (i > 50 && y < 0.02 && g[1] < -0.999) break
    r += g[1] * 0.001; y -= g[0] * 0.001
  }
  const rows = [line[0]]; let sum = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; sum += Math.acos(max(-1, min(1, a.g[0] * b.g[0] + a.g[1] * b.g[1]))) / ((LITE ? 14 : 8) * PI / 180) + hypot(a.r - b.r, a.y - b.y) / (LITE ? 0.085 : 0.09); if (sum >= 1) { rows.push(b); sum = 0 } } if (rows.at(-1) !== line.at(-1)) rows.push(line.at(-1))
  const foot = { r: 0, y: line.at(-1).y, g: [0, -1] }, all = [...rows, foot], pos = [], nor = [], uv = [], idx = [], at = (i, j) => i * (turns + 1) + j
  all.forEach((q, i) => { for (let j = 0; j <= turns; j++) { const a = j % turns * 2 * PI / turns, c = Math.cos(a), d = Math.sin(a); pos.push(q.r * c, q.y, q.r * d); nor.push(q.g[0] * c, q.g[1], q.g[0] * d); uv.push(SIDE / 2, 4 + (SIDE - 8) * i / (all.length - 1)) } })
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < turns; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); if (all[i].r > 0) idx.push(a, b, d); if (all[i + 1].r > 0) idx.push(a, d, c) }
  const pic = Buffer.alloc(SIDE * SIDE * 4, 128); for (let v = 0; v < SIDE; v++) { const x = max(0, min(all.length - 1.001, (v + 0.5 - 4) / (SIDE - 8) * (all.length - 1))), i = Math.floor(x), k = x - i, [a, b] = [all[i], all[i + 1]], R = a.r + (b.r - a.r) * k, Y = a.y + (b.y - a.y) * k, n = slope(R, Y, 0.005), ao = max(0, min(1, [0.05, 0.12, 0.2].reduce((s, d) => s + f(R + n[0] * d, Y + n[1] * d, 0) / d / 3, 0))), t = max(0, min(1, Y / 0.38)), dim = Math.round(255 * (0.62 + 0.38 * t * t * (3 - 2 * t)) * (0.8 + 0.2 * ao)); for (let u = 0; u < SIDE; u++) pic[(v * SIDE + u) * 4 + 3] = dim }
  return { n: pos.length / 3, pos, nor, uv, idx, pic, rows: all.length }
}
function built(k) { // the four with corners, pearls, a cross or a face: see cage.mjs. Their points carry the exact direction too; the picture only holds the shade, as a ramp
  const m = model(k, S[k], BARE[k]), LO = 0.45, uv = m.shade.flatMap(s => [4 + (SIDE - 8) * (max(LO, min(1, s)) - LO) / (1 - LO), SIDE / 2]), pic = Buffer.alloc(SIDE * SIDE * 4, 128)
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) pic[(y * SIDE + x) * 4 + 3] = Math.round(255 * (LO + (1 - LO) * max(0, min(1, (x + 0.5 - 4) / (SIDE - 8))))); return { ...m, uv, pic }
}
const TOP = { p: tall(-1), b: tall(3) }
const BUILT = 'rnqk'
if (import.meta.filename === process.argv[1]) { // each piece in its own process, then joined
  const k = process.argv[2], all = [...'pnbrqk']
  if (ROUND[k]) { const w = spin(S[k], TOP[k], ROUND[k]); console.error(k, w.n + ' points, ' + w.idx.length / 3 + ' triangles, spun in ' + w.rows + ' rows'); process.stdout.write(pack(w, all.indexOf(k)).toString('base64') + '\n' + w.pic.toString('base64')) } else if (BUILT.includes(k)) { const w = built(k); console.error(k, sound(w), '| quads', w.quads, 'facing', w.aside.toFixed(3)); process.stdout.write(pack(w, all.indexOf(k)).toString('base64') + '\n' + w.pic.toString('base64')) } else {
    const done = await Promise.all(all.map(k => new Promise(d => { const c = spawn(process.execPath, [import.meta.filename, k], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; c.stdout.on('data', x => t += x); c.on('close', () => d(t.split('\n').map(x => Buffer.from(x, 'base64')))) })))
    const big = Buffer.alloc(SIDE * SIDE * 24); done.forEach(([, pic], n) => { for (let y = 0; y < SIDE; y++) pic.copy(big, ((Math.floor(n / 3) * SIDE + y) * SIDE * 3 + n % 3 * SIDE) * 4, y * SIDE * 4, (y + 1) * SIDE * 4) })
    fs.writeFileSync(new URL(LITE ? 'pieces-lite.bin' : 'pieces.bin', import.meta.url), Buffer.concat(done.map(d => d[0]))); const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', SIDE * 3 + 'x' + SIDE * 2, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', '-pix_fmt', 'bgra', LITE ? 'pieces-lite.webp' : 'pieces.webp'], { input: big, cwd: import.meta.dirname }); if (r.status !== 0) throw Error('ffmpeg: ' + (r.error || r.stderr))
  }
}
