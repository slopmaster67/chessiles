// Rook, queen, king and knight as a modeller would build them: a cage of quads that follows the form, split once, every point pulled exactly onto the exact shape from bake.mjs
const { hypot, min, max, abs, PI, sqrt, cos, sin, acos, round } = Math
const LITE = !!process.env.LITE, PHI = (1 + sqrt(5)) / 2, g = n => PHI ** -n, tall = n => PHI ** (n / 5), RIM = g(2) - g(7)
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), polar = (r, a, y) => [r * cos(a), y, r * sin(a)]
const slopeOf = (f, p, e = 0.004) => unit([0, 1, 2].map(a => { const u = [...p], v = [...p]; u[a] += e; v[a] -= e; return f(...u) - f(...v) }))
const onto = (f, p, n = 6) => { for (let i = 0; i < n; i++) { const d = max(-0.04, min(0.04, f(...p))); if (abs(d) < 1e-6) break; p = add(p, slopeOf(f, p, 0.002), -d) } return p }

class Mesh { // points that meet are one point
  v = []; q = []; free = []; #at = new Map()
  point(p, free = false) { const k = p.map(x => round(x * 2e4)).join(); let i = this.#at.get(k); if (i === undefined) { i = this.v.push(p) - 1; this.free.push(free); this.#at.set(k, i) } return i }
  quad(...ps) { this.q.push(ps.map(p => typeof p === 'number' ? p : this.point(p))) }
}
function open(m) { // edges with a face on one side only, as directed loops
  const e = new Map(); for (const q of m.q) q.forEach((a, i) => { const b = q[(i + 1) % q.length], k = b + '_' + a; if (e.has(k)) e.delete(k); else e.set(a + '_' + b, [a, b]) })
  const next = new Map([...e.values()]), loops = []; while (next.size) { const [s] = next.keys(), l = []; let c = s; while (next.has(c)) { l.push(c); const n = next.get(c); next.delete(c); c = n } loops.push(l) } return loops
}
function split(m, f) { // every quad becomes four
  const o = new Mesh(), n = m.v.map((p, i) => { o.v.push(p); o.free.push(m.free[i]); return i }), mids = new Map(), put = (p, free) => { o.v.push(onto(f, p)); o.free.push(free); return o.v.length - 1 }
  const mid = (a, b) => { const k = min(a, b) + '_' + max(a, b); if (!mids.has(k)) mids.set(k, put(mix(m.v[a], m.v[b], 0.5), m.free[a] || m.free[b])); return mids.get(k) }
  for (const q of m.q) { const e = q.map((a, i) => mid(a, q[(i + 1) % 4])), c = put([0, 1, 2].map(a => q.reduce((s, i) => s + m.v[i][a], 0) / 4), q.some(i => m.free[i])); q.forEach((a, i) => o.q.push([n[a], e[i], c, e[(i + 3) % 4]])) }
  return o
}
function relax(m, f, turns, k = 0.5) { // evens out the spacing where parts were joined. The shape itself cannot change: every point goes back onto it
  const near = m.v.map(() => new Set()); for (const q of m.q) q.forEach((a, i) => { near[a].add(q[(i + 1) % q.length]); near[q[(i + 1) % q.length]].add(a) }); const rim = new Set(open(m).flat())
  for (let t = 0; t < turns; t++) { const v = m.v.map((p, i) => { if (!m.free[i] || rim.has(i)) return p; const s = [0, 0, 0]; for (const j of near[i]) for (let a = 0; a < 3; a++) s[a] += m.v[j][a] / near[i].size; return onto(f, mix(p, s, k), 4) }); m.v = v }
}
function close(m, f) { for (const l of open(m)) { const c = onto(f, [0, 1, 2].map(a => l.reduce((s, i) => s + m.v[i][a], 0) / l.length)), i = m.v.push(c) - 1; m.free.push(false); l.forEach((a, n) => m.q.push([l[(n + 1) % l.length], a, i])) } }
// the outline at one angle, from under the foot upwards. Rows sit close together where it bends
function outline(f, angle, until, turn = 15, step = 0.12, cols = 0) { // cols: when given, a row is never taller than a cell is wide (the rook)
  const c = cos(angle), s = sin(angle), F = (r, y) => f(r * c, y, r * s), way = (r, y, e = 0.003) => { const a = F(r + e, y) - F(r - e, y), b = F(r, y + e) - F(r, y - e), l = hypot(a, b) || 1; return [a / l, b / l] }, line = []
  let r = 0.27, y = 0; for (let i = 0; i < 12000; i++) { for (let k = 0; k < 4; k++) { const w = way(r, y), d = F(r, y); r -= w[0] * d; y -= w[1] * d } const w = way(r, y); line.push({ r, y, w }); if (i > 50 && until(r, y)) break; r -= w[1] * 0.0008; y += w[0] * 0.0008 }
  const rows = [line[0]]; let sum = 0; for (let i = 15; i < line.length; i += 15) { const a = line[i - 15], b = line[i]; sum += acos(max(-1, min(1, a.w[0] * b.w[0] + a.w[1] * b.w[1]))) / (turn * PI / 180) + hypot(a.r - b.r, a.y - b.y) / (cols ? Math.min(step, Math.max(0.02, 2 * PI * (a.r + b.r) / 2 / cols * 1.1)) : step); if (sum >= 1) { rows.push(b); sum = 0 } }
  if (sum < 0.4 && rows.length > 2) rows.pop(); rows.push(line.at(-1)); rows.line = line; return rows
}
const lathe = (m, rows, A, skip = () => false, at = (i, j) => polar(rows[i].r, A[j], rows[i].y)) => { for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < A.length; j++) { const k = (j + 1) % A.length; if (!skip(i, j)) m.quad(at(i, j), at(i + 1, j), at(i + 1, k), at(i, k)) } }
function blocks(m, has, size, at, under = false) { // little building blocks: only their outside becomes surface
  const [X, Y, Z] = size, P = (x, y, z) => m.point(at(x, y, z), true)
  for (let x = 0; x < X; x++) for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) { if (!has(x, y, z)) continue
    if (!has(x + 1, y, z)) m.quad(P(x + 1, y, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)); if (!has(x - 1, y, z)) m.quad(P(x, y, z), P(x, y, z + 1), P(x, y + 1, z + 1), P(x, y + 1, z))
    if (!has(x, y + 1, z)) m.quad(P(x, y + 1, z), P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z)); if (y > 0 && !has(x, y - 1, z)) m.quad(P(x, y, z), P(x + 1, y, z), P(x + 1, y, z + 1), P(x, y, z + 1))
    if (!has(x, y, z + 1)) m.quad(P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)); if (!has(x, y, z - 1)) m.quad(P(x, y, z), P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y, z)) }
}
const BUILD = {
  r(f) {
    const m = new Mesh(), H = tall(0), floor = H - g(4) - g(8), inner = RIM - g(4) + g(8), h = (g(4) + g(7)) / 2 / RIM, quarter = [-h, -h * 0.6, 0, h * 0.6, h, h + 0.1, h + 0.37, PI / 2 - h - 0.37, PI / 2 - h - 0.1], A = [0, 1, 2, 3].flatMap(k => quarter.map(a => a + k * PI / 2)), n = A.length, gap = j => j % 9 < 4
    const rows = outline(f, PI / 4, (r, y) => y >= floor, 15, 0.12, n), R = [inner, inner + 0.034, RIM - 0.034, rows.at(-1).r], Y = [rows.at(-1).y, floor + 0.034, floor + 0.09, H - 0.034, H]
    lathe(m, rows, A)
    const P = (j, y, r) => polar(R[r], A[(j + n) % n], Y[y])
    for (let j = 0; j < n; j++) if (gap(j)) for (let r = 0; r < 3; r++) m.quad(m.point(P(j, 0, r), true), m.point(P(j + 1, 0, r), true), m.point(P(j + 1, 0, r + 1), true), m.point(P(j, 0, r + 1), true)) // the way through
    const flip = new Mesh(); blocks(flip, (x, y, z) => x >= 0 && x < n && y >= 0 && y < 4 && z >= 0 && z < 3 && !gap(x), [n, 4, 3], (x, y, z) => P(x, y, z)); for (const q of flip.q) m.quad(...[...q].reverse().map(i => m.point(flip.v[i], true)))
    const bowl = [[inner, Y[0]], [inner, floor - 0.024], [inner - 0.012, floor - 0.046], [inner - 0.036, floor - g(6)], [inner * 0.6, floor - g(6)], [inner * 0.3, floor - g(6)]].map(([r, y]) => ({ r, y })); lathe(m, bowl, A)
    return m
  },
  k(f) {
    const m = new Mesh(), H = tall(6), head = H * g(2), h = head * g(2), arm = g(5) + g(8), mid = H - h * g(2) - arm * 0.12, w = arm / 2, far = (g(3) + g(6)) / 2, A = range(PI / 4, PI / 4 + 2 * PI, 32).slice(0, 32)
    const rows = outline(f, PI / 4, (r, y) => y > 1 && r <= 0.15), top = rows.at(-1), rimAt = (i, j) => { const k = j === 4 ? 4 - i : i === -4 ? 8 + 4 - j : j === -4 ? 16 + i + 4 : 24 + j + 4; return polar(top.r, A[k % 32], top.y) } // the last ring, walked around a square
    lathe(m, rows, A)
    const T = [top.y, 0, 0], Y = [top.y + 0.004, top.y + 0.036, mid - w - 0.03, ...range(mid - w, mid + w, 4), (mid + w + H) / 2, H], ring = (i, j) => { const a = max(abs(i), abs(j)); if (a === 4) return rimAt(i, j); if (a <= 2) return [i / 2 * w * 1.06, Y[0], j / 2 * w * 1.06]; const s = 4 / 3, o = rimAt(...[i * s, j * s].map(v => max(-4, min(4, round(v))))), n = [i * 2 / 3, j * 2 / 3].map(v => v / 2 * w); return mix([n[0], Y[0], n[1]], o, 0.5) }
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if (!(i >= -2 && i < 2 && j >= -2 && j < 2)) m.quad(...[[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => m.point(ring(a, b), true)))
    const X = [-far, -(far + w * 2) / 3 * 1, -w - (far - w) / 3 * 0.75, -w, -w / 2, 0, w / 2, w, w + (far - w) / 3 * 0.75, (far + w * 2) / 3, far].sort((a, b) => a - b), Z = [-w, -w / 2, 0, w / 2, w]
    blocks(m, (x, y, z) => z >= 0 && z < 4 && y >= 0 && y < Y.length - 1 && x >= 0 && x < 10 && (x >= 3 && x < 7 || y >= 3 && y < 7), [10, Y.length - 1, 4], (x, y, z) => y === 0 ? ring(x - 5, z - 2) : [X[x], Y[y], Z[z]])
    return m
  },
  q(f) {
    const m = new Mesh(), H = tall(4), y1 = H - g(3) - g(7), top = y1 + g(5), r = g(4) / 2 + g(8) / 2, R = RIM - g(6), C = [R, top + g(7)], wide = 0.232, turn = [-wide, -wide / 3, wide / 3, wide, PI / 8], A = range(0, 7, 7).flatMap(k => turn.map(a => a + k * PI / 4)), n = A.length
    const rows = outline(f, PI / 8, (r0, y) => y > 1 && r0 <= 0.035), inside = p => hypot(p.r - C[0], p.y - C[1]) < r * 0.98, l = rows.line, a = l.findIndex(inside), b = l.findLastIndex(inside), four = [0, 1, 2, 3].map(k => l[round(a + (b - a) * k / 3)])
    const all0 = [...rows.filter(p => l.indexOf(p) < a - 25), ...four, ...rows.filter(p => l.indexOf(p) > b + 25)], i0 = all0.indexOf(four[0])
    // the centre ball: the spun rows stop part way up it (52 degrees from the top), and a square grid finishes it, as on the king, so the cells stay even all the way to the pole
    const mB = g(3) / 2, cyB = H - mB, ringB = { r: mB * sin(52 * PI / 180), y: cyB + mB * cos(52 * PI / 180) }, cutB = all0.findIndex((p, i) => i > i0 + 3 && p.y > ringB.y - 0.012), all = [...all0.slice(0, cutB), ringB]
    const pearl = (k, i, j, z) => { // i: over the band, j: around, z: up. A cube blown up to a ball
      const u = 1 - i * 2 / 3, v = j * 2 / 3 - 1, d = unit([Math.tan(u * PI / 4), Math.tan(z * PI / 4), Math.tan(v * PI / 4)]), a0 = k * PI / 4, out = R + d[0] * r, side = d[2] * r; return [out * cos(a0) - side * sin(a0), C[1] + d[1] * r, out * sin(a0) + side * cos(a0)] }
    const foot = (k, i, j) => { const p = pearl(k, i, j, -0.42); return onto(f, p) }, hole = (i, j) => { const c = j % 5; return i >= i0 && i <= i0 + 3 && c <= 3 && (i === i0 || i === i0 + 3 || c === 0 || c === 3) ? foot(Math.floor(j / 5), i - i0, c) : polar(all[i].r, A[j], all[i].y) }
    lathe(m, all, A, (i, j) => i >= i0 && i < i0 + 3 && j % 5 < 3, (i, j) => { const p = hole(i, j); return p })
    { const S = n / 4 / 2, edgeAt = (i, j) => { const k = j === S ? S - i : i === -S ? 2 * S + S - j : j === -S ? 4 * S + i + S : 6 * S + j + S; return polar(ringB.r, A[k % n], ringB.y) }, pole = [0, H, 0]
      const grid = (i, j) => { const a = Math.max(abs(i), abs(j)); if (a === S) return edgeAt(i, j); if (!a) return pole; return mix(pole, edgeAt(...[i, j].map(v => max(-S, min(S, round(v * S / a))))), a / S) }
      for (let i = -S; i < S; i++) for (let j = -S; j < S; j++) m.quad(...[[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([x, z]) => m.point(grid(x, z), true))) }
    for (let k = 0; k < 8; k++) { const Z = [0, 0.16, 1], P = (i, y, j) => m.point(y ? pearl(k, i, j, Z[y]) : foot(k, i, j), true), t = new Mesh(); blocks(t, (x, y, z) => x >= 0 && x < 3 && y >= 0 && y < 2 && z >= 0 && z < 3, [3, 2, 3], (x, y, z) => [x, y, z]); for (const q of t.q) m.quad(...[...q].reverse().map(i => P(...t.v[i]))) }
    return m
  },
  n(f0, bare0) { // drawn looking along +x like the outline in bake.mjs, turned at the end. Loops climb the neck, fan around the throat and run out over the muzzle
    const f = (x, y, z) => f0(-z, y, x), bare = (x, y, z) => bare0(-z, y, x), m = new Mesh(), N = 32
    const cast = (o, d) => { let t = 0; for (let i = 0; i < 260; i++) { const v = -bare(...add(o, d, t)); if (v < 1e-5) break; t += min(v, 0.02) * 0.7 } return add(o, d, t) }
    const flat = y => ({ c: [0, y, 0], u: [1, 0, 0] }), P = [0.225, 0.555, 0], fan = deg => { const d = [cos(deg * PI / 180), sin(deg * PI / 180), 0]; let a = 0; while (a < 0.6 && bare(...add(P, d, a)) > 0) a += 0.001; let b = a + 0.02; while (b < 1.2 && bare(...add(P, d, b)) < 0) b += 0.001; return { c: add(P, d, (a + b) / 2), u: d.map(v => -v) } }
    const loops = [0.006, 0.022, 0.05, 0.085, 0.115, 0.136, 0.152, 0.172, 0.21, 0.27, 0.34, 0.41, 0.48].map(flat).concat([180, 168, 156, 144, 132, 121, 110, 100, 90, 80, 70, 60].map(fan)), at = loops.map(({ c, u }) => range(0, 2 * PI, N).slice(0, N).map(a => cast(c, unit([u[0] * cos(a), u[1] * cos(a), sin(a)]))))
    for (let i = 0; i + 1 < at.length; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N; m.quad(...[at[i][j], at[i + 1][j], at[i + 1][k], at[i][k]].map(p => m.point(p, true)).reverse()) }
    const last = at.at(-1), Q = loops.at(-1).c, e = unit([0.93, -0.3, 0]), dirs = last.map(p => unit(sub(p, Q))), cap = (i, j) => { const a = max(abs(i), abs(j)); if (a === 4) { const k = j === 4 ? 4 - i : i === -4 ? 8 + 4 - j : j === -4 ? 16 + i + 4 : 24 + j + 4; return last[(k + 28) % 32] } if (!a) return cast(Q, e); const s = 4 / a, I = i * s, J = j * s, K = J === 4 ? 4 - I : I === -4 ? 12 - J : J === -4 ? 20 + I : 28 + J, k0 = Math.floor(K), d = mix(dirs[(k0 + 28) % 32], dirs[(k0 + 29) % 32], K - k0); return cast(Q, unit(mix(e, d, a / 4))) }
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) m.quad(...[[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => m.point(cap(a, b), true)))
    let s = split(m, bare); relax(s, bare, 6)
    for (const side of [-1, 1]) { // an ear grows out of the quads it stands on
      const mid = q => [0, 1, 2].map(a => q.reduce((t, i) => t + s.v[i][a], 0) / 4), top = tall(2), tip = onto(f, [0.03, top, side * 0.097]), on = s.q.filter(q => { const c = mid(q); return c[1] > 0.85 && c[2] * side > 0.012 && q.every(i => f(...s.v[i]) < -0.006 || abs(s.v[i][2]) < 0.012) && f(...c) < -0.012 }); if (!on.length) throw Error('no ear')
      const ids = [...new Set(on.flat())], c0 = [0, 1, 2].map(a => ids.reduce((t, i) => t + s.v[i][a], 0) / ids.length), up = sub(tip, c0), L = 9, copy = new Map(ids.map(i => [i, [i]])); for (let l = 1; l <= L; l++) for (const i of ids) { const t = l / L, p = s.v[i], o = sub(p, c0), n = add(add(c0, up, t * 0.97), [o[0], o[1] * (1 - t), o[2]], 1 - 0.72 * t); s.v.push(n); s.free.push(true); copy.get(i).push(s.v.length - 1) }
      const sides = new Map(); for (const q of on) q.forEach((a, i) => { const b = q[(i + 1) % 4], k = b + '_' + a; if (sides.has(k)) sides.delete(k); else sides.set(a + '_' + b, [a, b]) }); const set = new Set(on); s.q = s.q.filter(q => !set.has(q)); for (const q of on) s.q.push(q.map(i => copy.get(i)[L]))
      for (const [a, b] of sides.values()) for (let l = 0; l < L; l++) s.q.push([copy.get(a)[l], copy.get(b)[l], copy.get(b)[l + 1], copy.get(a)[l + 1]])
      const used = new Set(s.q.flat()), to = []; const v = [], fr = []; s.v.forEach((p, i) => { if (used.has(i)) { to[i] = v.length; v.push(p); fr.push(s.free[i]) } }); s.v = v; s.free = fr; s.q = s.q.map(q => q.map(i => to[i]))
    }
    s.v = s.v.map(p => onto(f, p, 12)); relax(s, f, 14, 0.45); s.v = s.v.map(([x, y, z]) => [-z, y, x]); s.done = true; return s
  },
}
export function model(k, f, bare) {
  let m = BUILD[k](f, bare); if (!m.done) { m.v = m.v.map(p => onto(f, p)); m = split(m, f); relax(m, f, 5) } close(m, f)
  // which way is out: the first face tells
  let vote = 0; const idx = []; for (const q of m.q) { const [a, b, c] = q.map(i => m.v[i]), u = sub(b, a), w = sub(c, a), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = slopeOf(f, a); vote += Math.sign(n[0] * s[0] + n[1] * s[1] + n[2] * s[2]) }
  const quads = vote < 0 ? m.q.map(q => [...q].reverse()) : m.q, D = (a, b) => hypot(...sub(m.v[a], m.v[b]))
  for (const q of quads) if (q.length === 3) idx.push(...q); else if (D(q[0], q[2]) <= D(q[1], q[3])) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[1], q[2], q[3], q[1], q[3], q[0])
  const nor = m.v.map(p => slopeOf(f, p, 0.007)), shade = m.v.map((p, i) => { const n = nor[i], ao = max(0, min(1, [0.05, 0.12, 0.2].reduce((s, d) => s + f(...add(p, n, d)) / d / 3, 0))), t = max(0, min(1, p[1] / 0.38)); return (0.62 + 0.38 * t * t * (3 - 2 * t)) * (0.8 + 0.2 * ao) })
  return { n: m.v.length, pos: m.v.flat(), nor: nor.flat(), shade, idx, quads: quads.length, aside: vote / quads.length }
}
