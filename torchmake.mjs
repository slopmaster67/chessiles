// node torchmake.mjs -> scans/torch.webp: the oxide on the Satellite's titanium ring. Heat piles up where the torch stays: it runs fast along the straights, which stay bare, and slow with a short stop at each corner, which take on every colour.
// The physics and constants of the owner's weld simulation (E:/metals_rough/ti/s/sim.py): heat flow in a thin sheet under a moving source, a gas cover going with the torch,
// oxide growing by temperature and time (Q 205.3 kJ/mol, 2 nm2/s at 600 C, limited by the air supply). Lengths mm, time s, temperatures C, oxide nm.
// The map is the border unrolled: 1024 along (contour() of surface.js, wraps) by 128 across (outward(), 0 at the seam to 0.5 squares). Red: thickness / 128, stored as sRGB.
import { execFileSync } from 'node:child_process'
const RHO = 4.5e-3, CP = 0.65, LAM = 0.020, SHEET = 1.2, Q = 205.3e3, R = 8.314, AL = LAM / (RHO * CP)
const MM = +(process.env.MM || 32) // one square of the board in mm: the ring is then 12 mm wide
const half = 4, bend = 0.38, side = half - bend, qd = 1.5708 * bend, P = 8 * side + 4 * qd // the border of the board, in squares, as contour() measures it
const LEN = P * MM, WIDE = 0.5 * MM, NX = 1000, NY = 34, DX = LEN / NX, DY = WIDE / NY
const set = { q: +(process.env.Q || 305), fast: +(process.env.V || 17), slow: +(process.env.VS || 3), stay: +(process.env.STAY || 0), air: +(process.env.AIR || 7), loss: +(process.env.LOSS || 0.06), sig: 1.6, k600: 2 }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const noise = step => { const n = Math.round(LEN / step), v = Array.from({ length: n }, () => rnd() * 2 - 1); return s => { const t = (((s / LEN) % 1) + 1) % 1 * n, i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return v[i % n] * (1 - u) + v[(i + 1) % n] * u } }
const slow1 = noise(70), slow2 = noise(19)
// the corners: the hand slows down and stops a moment, no two alike
const corners = [0, 1, 2, 3].map(k => ({ at: (side + qd / 2 + k * (2 * side + qd)) * MM, slow: set.slow * (0.85 + 0.35 * rnd()), stay: set.stay * (0.5 + rnd()), wide: (+(process.env.WD || 1.15) + 0.3 * rnd()) * MM, done: false }))
const away = (a, b) => { let d = (a - b) % LEN; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; return d }
const speed = s => (1 + 0.12 * slow1(s) + 0.07 * slow2(s)) * corners.reduce((v, c) => v - (v - c.slow) * Math.exp(-((away(s, c.at) / c.wide) ** 2)), set.fast)
const start = P / 2 * MM // the torch starts in the middle of the far side and goes once round
const T = new Float32Array(NX * NY).fill(20), T2 = new Float32Array(NX * NY), d = new Float32Array(NX * NY).fill(9)
const dt = 0.85 / (2 * AL * (1 / DX ** 2 + 1 / DY ** 2)), fx = AL * dt / DX ** 2, fy = AL * dt / DY ** 2, k0 = set.k600 * Math.exp(Q / R / 873)
const COOL = 22
let t = 0, gone = 0, off = null, i = 0, peak = 0, held = 0
while (off === null || t < off + COOL) {
  const px = (start + gone) % LEN, running = off === null
  for (let y = 0; y < NY; y++) { const row = y * NX, up = (y ? y - 1 : 0) * NX, dn = (y < NY - 1 ? y + 1 : y) * NX // no heat leaves through the seam or the outer edge
    for (let x = 0; x < NX; x++) { const c = T[row + x]; T2[row + x] = c + fx * (T[row + (x ? x - 1 : NX - 1)] + T[row + (x < NX - 1 ? x + 1 : 0)] - 2 * c) + fy * (T[up + x] + T[dn + x] - 2 * c) - set.loss * dt * (c - 20) } }
  T.set(T2)
  if (running) { const amp = set.q * Math.min(1, t / 2.2 + 0.15) * dt / (2 * Math.PI * set.sig ** 2 * RHO * CP * SHEET), reach = Math.ceil(4 * set.sig / DX), c0 = Math.floor(px / DX)
    for (let k = -reach; k <= reach; k++) { const x = (c0 + k + NX) % NX, ax = away((x + 0.5) * DX, px); for (let y = 0; y < NY; y++) { const ay = (y + 0.5) * DY, r2 = ax * ax + ay * ay; if (r2 > 16 * set.sig ** 2) break; T[y * NX + x] += amp * Math.exp(-r2 / (2 * set.sig ** 2)) } } }
  if (i % 8 === 0) for (let j = 0; j < NX * NY; j++) if (T[j] > 250) { const k = k0 * Math.exp(-Q / R / (Math.min(T[j], 1600) + 273)); d[j] += 8 * dt / (2 * d[j] / k + 1 / set.air); if (T[j] > peak) peak = T[j] }
  t += dt; i++
  if (off === null) { const here = (start + gone) % LEN, stop = corners.find(c => !c.done && Math.abs(away(here, c.at)) < 1.5)
    if (stop && held < stop.stay) held += dt; else { if (stop) { stop.done = true; held = 0 } gone += speed(here) * dt; if (gone >= LEN) off = t } }
}
const W = 1024, H = 128, at = (x, y) => d[Math.min(NY - 1, Math.max(0, y)) * NX + ((x % NX) + NX) % NX]
const srgb = c => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)), px = Buffer.alloc(W * H * 3), nm = new Float32Array(W * H)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5) / W * NX - 0.5, v = (y + 0.5) / H * NY - 0.5, x0 = Math.floor(u), y0 = Math.floor(v), a = u - x0, b = v - y0
  const n = Math.min(60, (at(x0, y0) * (1 - a) + at(x0 + 1, y0) * a) * (1 - b) + (at(x0, y0 + 1) * (1 - a) + at(x0 + 1, y0 + 1) * a) * b); nm[y * W + x] = n
  nm[y * W + x] = n }
// the brushed grain carries the colour further along some lines than others: every line across the ring gets its own reach, read from rows of the brushed steel scan
{ const rows = execFileSync('ffmpeg', ['-v', 'error', '-i', import.meta.dirname + '/scans/steel.webp', '-vf', 'scale=4:1024:flags=area,format=gray', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'])
  const row = (at, soft) => { let v = 0, n = 0; for (let k = -soft; k <= soft; k++) { v += rows[(((at + k) % 1024 + 1024) % 1024) * 4 + 1]; n++ } return v / n }
  const grain = (at, soft) => { let m = 0, q = 0; const all = Array.from({ length: H }, (_, y) => row(at + y * 3, soft)); for (const v of all) m += v / H; for (const v of all) q += (v - m) ** 2 / H; return all.map(v => Math.max(-2.2, Math.min(2.2, (v - m) / Math.sqrt(q)))) }
  const was = Float32Array.from(nm), span = 2 * side + qd, look = (x, y) => { const x0 = Math.floor(x), a = x - x0; return was[y * W + ((x0 % W) + W) % W] * (1 - a) + was[y * W + (((x0 + 1) % W) + W) % W] * a }
  corners.forEach((c, k) => [-1, 1].forEach(way => { const mid = c.at / LEN * W, fine = grain(37 + k * 211 + (way > 0 ? 97 : 0), 2), broad = grain(590 + k * 149 + (way > 0 ? 311 : 0), 7)
    for (let step = 0; step < span / 2 / P * W; step++) { const x = ((Math.round(mid) + way * step) % W + W) % W, far = step / W * P // squares from the corner's middle
      for (let y = 0; y < H; y++) { const reach = Math.max(0.55, 1 + 0.2 * fine[y] + 0.16 * broad[y]), grow = Math.min(1, far / 0.45) // the middle stays as it is, the ends are ragged
        nm[y * W + x] = look(mid + way * step / (1 + (reach - 1) * grow), y) * (1 + 0.05 * fine[y] * grow) } } })) }
for (let j = 0; j < W * H; j++) { nm[j] = Math.max(9, Math.min(60, nm[j])); if (nm[j] > 13 && nm[j] < 30) nm[j] = 13 + 17 * ((nm[j] - 13) / 17) ** 0.7; /* the gold band a little wider */ px[j * 3] = px[j * 3 + 1] = px[j * 3 + 2] = srgb(nm[j] / 128) }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', import.meta.dirname + '/scans/torch.webp'], { input: px })
// what came out: thickness across the ring (0 to 10 mm) at the middle of a side, at a corner, at the start
const show = (name, s) => { const x = Math.floor((((s % LEN) + LEN) % LEN) / LEN * W); console.log(name, [0, 0.03, 0.08, 0.13, 0.19, 0.25, 0.32, 0.38, 0.45].map(c => c + ':' + Math.round(nm[Math.min(H - 1, Math.round(c / 0.5 * H)) * W + x])).join(' ')) }
for (const [k, c] of corners.entries()) for (const far of [0, 0.5, 1, 1.5, 2]) show('corner ' + k + ' +' + far, c.at + far * MM); show('mid front', 0); show('mid right', P / 4 * MM); show('mid back', P / 2 * MM)
console.log('torch time', t.toFixed(0), 's, peak', Math.round(peak), 'C')
// a picture of the map in its colours, for looking at
const film = execFileSync('ffmpeg', ['-v', 'error', '-i', import.meta.dirname + '/scans/heat.webp', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
const flat = Buffer.alloc(W * H * 3); for (let j = 0; j < W * H; j++) film.copy(flat, j * 3, Math.min(255, Math.round(nm[j] * 2)) * 3, Math.min(255, Math.round(nm[j] * 2)) * 3 + 3)
if (process.env.LOOK) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H, '-i', '-', '-vf', 'split=2[a][b];[a]crop=512:128:0:0[t];[b]crop=512:128:512:0[u];[t][u]vstack,scale=1536:768', process.env.LOOK], { input: flat })
