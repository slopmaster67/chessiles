// Sand that keeps the marks of the pieces. The rules come from our own dashboard node ground.deform 0.1.0 and its cards "Dry sand" and "Wet sand":
// what is pressed down packs a little, the rest moves out along the footprint to its rim, then walls that are too steep slump. Heights in cm, one cell = 1/32 square = 1 cm
export const N = 256
const CELL = 8 / N, EDGE = 1 / 12, SLUMP = 10, NB = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]]
const DRY = { pack: 0.2, pile: 6, wall: Math.tan(33 * Math.PI / 180), collapse: 0.3 }, WET = { pack: 0.3, pile: 5, wall: Math.tan(60 * Math.PI / 180), collapse: 3 }
const card = i => ((i % N >> 5) + (i / N >> 5)) % 2 ? DRY : WET
export function sandbox(fade = 60) { // fade: seconds until an old mark is almost gone
  const h = new Float32Array(N * N), next = new Float32Array(N * N), touch = new Uint8Array(N * N); let box = null
  const wake = (a, b, c, d) => { a = Math.max(1, a); b = Math.max(1, b); c = Math.min(N - 2, c); d = Math.min(N - 2, d); box = box ? [Math.min(box[0], a), Math.min(box[1], b), Math.max(box[2], c), Math.max(box[3], d)] : [a, b, c, d] }
  const disc = (x, z, r, f) => { const cx = (x + 4) / CELL - 0.5, cz = (z + 4) / CELL - 0.5, R = r / CELL; for (let j = Math.max(1, Math.floor(cz - R)); j <= Math.min(N - 2, Math.ceil(cz + R)); j++) for (let i = Math.max(1, Math.floor(cx - R)); i <= Math.min(N - 2, Math.ceil(cx + R)); i++) if (Math.hypot(i - cx, j - cz) <= R) f(j * N + i, i, j); return [Math.floor(cx - R) - 9, Math.floor(cz - R) - 9, Math.ceil(cx + R) + 9, Math.ceil(cz + R) + 9] }
  return {
    h, get awake() { return !!box },
    press(x, z, r, depth) {
      const list = [], q = new Map(), dist = new Map(), around = disc(x, z, r, (n, i, j) => { touch[n] = 1; list.push(n); const to = -depth * Math.min(1, 0.2 + (r / CELL - Math.hypot(i - (x + 4) / CELL + 0.5, j - (z + 4) / CELL + 0.5)) / 3) * (1 + 0.14 * Math.sin(i * 0.31 + 1.3 * Math.sin(j * 0.23)) * Math.sin(j * 0.27)), k = Math.max(0, h[n] - to); h[n] = Math.min(h[n], to); q.set(n, k * (1 - card(n).pack)) })
      for (let pass = 0; pass < 2; pass++) for (const n of pass ? list.slice().reverse() : list) { let d = 1e6; for (const [a, b, l] of NB) d = Math.min(d, (touch[n + b * N + a] ? dist.get(n + b * N + a) ?? 1e6 : 0) + l); dist.set(n, Math.min(d, dist.get(n) ?? 1e6)) } // how far to the edge of the footprint
      for (const n of list.sort((a, b) => dist.get(b) - dist.get(a))) { const own = dist.get(n), way = NB.map(([a, b, l]) => { const m = n + b * N + a; return [m, Math.max(0, own - (touch[m] ? dist.get(m) ?? 0 : 0)) / l] }), all = way.reduce((s, w) => s + w[1], 0); if (all <= 0) continue; for (const [m, w] of way) if (w > 0) { const k = q.get(n) * w / all; if (touch[m]) q.set(m, (q.get(m) || 0) + k); else h[m] += k } } // from the middle outwards, nothing is lost
      wake(...around) },
    lift(x, z, r) { wake(...disc(x, z, r, n => { touch[n] = 0 })) },
    step(dt) { // returns the part that changed
      if (!box) return null; const [x0, y0, x1, y1] = box; let most = 0, a = N, b = N, c = 0, d = 0
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const n = j * N + i, own = h[n]; if (touch[n]) { next[n] = own; continue }
        const k = card(n), fall = Math.min(EDGE, SLUMP * dt / k.collapse), spill = Math.max(0, EDGE - fall); let v = own
        for (const [p, q, l] of NB) { const m = n + q * N + p; if (touch[m]) continue; const o = h[m], limit = k.wall * l, wall = Math.max(0, o - own - limit) - Math.max(0, own - o - limit), over = Math.max(0, o - k.pile) - Math.max(0, own - k.pile); v += (l > 1 ? 0.5 : 1) * (fall * wall + spill * over) }
        next[n] = v; const e = Math.abs(v - own); if (e > most) most = e; if (e > 2e-4) { a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i); d = Math.max(d, j) } }
      for (let j = y0; j <= y1; j++) h.set(next.subarray(j * N + x0, j * N + x1 + 1), j * N + x0)
      box = null; if (most > 2e-4) wake(a - 2, b - 2, c + 2, d + 2); return [x0, y0, x1, y1] },
    old(dt) { const k = Math.exp(-3 * dt / fade); let any = false; for (let n = 0; n < h.length; n++) if (h[n] && !touch[n]) { h[n] = Math.abs(h[n]) < 0.03 ? 0 : h[n] * k; any = true } return any },
    clear() { h.fill(0); touch.fill(0); box = null } } }
