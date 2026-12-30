// Draws the three textures of the Processor board into scans/: node chipmake.mjs
// Every channel holds coverage as the sRGB curve of it, so the card reads back the plain amount and mipmaps average it exactly.
import { spawnSync } from 'node:child_process'
const dir = import.meta.dirname + '/scans/'
let seed = 7
const rnd = () => (seed = (seed + 0x6D2B79F5) | 0, (((t => (t ^ t >>> 14) >>> 0)((t => t ^ t + Math.imul(t ^ t >>> 7, 61 | t))(Math.imul(seed ^ seed >>> 15, 1 | seed)))) / 4294967296))
const pick = l => l[Math.floor(rnd() * l.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1))

const picture = (W, H, base) => {
  const data = new Float32Array(W * H * 3); for (let i = 0; i < data.length; i++) data[i] = base[i % 3]
  const at = (x, y) => (((y % H) + H) % H * W + ((x % W) + W) % W) * 3
  return {
    W, H, data,
    rect(x, y, w, h, v, only) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = at(x + i, y + j); if (only === undefined) for (let c = 0; c < 3; c++) data[o + c] = v[c]; else data[o + only] = v } },
    ink(x, y, c, v, a) { const o = at(x, y) + c; data[o] += (v - data[o]) * a },
    save(name, args) {
      const raw = Buffer.alloc(W * H * 3); for (let i = 0; i < raw.length; i++) { const v = Math.min(1, Math.max(0, data[i])); raw[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) }
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H, '-i', '-', ...args, dir + name + '.webp'], { input: raw, maxBuffer: 1 << 26 }); if (r.status) throw Error(r.stderr.toString())
    }
  }
}
// a floor plan: cut the die in two again and again, leaving a street between the halves
const plan = (x, y, w, h, level, limit, street, out, least = 150) => {
  if (level >= limit || Math.max(w, h) < least || (level > 2 && rnd() < 0.22)) return out.blocks.push({ x, y, w, h })
  const wide = w > h, s = street(level), r = 0.36 + 0.28 * rnd(), a = Math.round(((wide ? w : h) - s) * r / 4) * 4
  out.streets.push(wide ? { x: x + a, y, w: s, h, up: true } : { x, y: y + a, w, h: s, up: false })
  if (wide) { plan(x, y, a, h, level + 1, limit, street, out, least); plan(x + a + s, y, w - a - s, h, level + 1, limit, street, out, least) }
  else { plan(x, y, w, a, level + 1, limit, street, out, least); plan(x, y + a + s, w, h - a - s, level + 1, limit, street, out, least) }
  return out
}
const SIZE = 1024 // four squares of the board

// ---------- dark squares: sixteen whole dies, four by four, one to a square. red = how much the structure catches light, green = metal that splits it into colours ----------
{
  const P = picture(SIZE, SIZE, [0.06, 0, 0]), R = (x, y, w, h, v) => P.rect(x, y, w, h, v, 0), G = (x, y, w, h, v) => P.rect(x, y, w, h, v, 1)
  const ring = (x, y, s, red, green) => { for (const [a, c, m, n] of [[x, y, s, 1], [x, y + s - 1, s, 1], [x, y, 1, s], [x + s - 1, y, 1, s]]) { R(a, c, m, n, red); G(a, c, m, n, green) } }
  for (let die = 0; die < 16; die++) {
    const X = (die % 4) * 256 + 8, Y = Math.floor(die / 4) * 256 + 8 // 240 dots to a die, 8 to spare on every side for the mipmaps
    R(X, Y, 240, 240, 0.1); ring(X + 3, Y + 3, 234, 0.3, 0.8); ring(X + 6, Y + 6, 228, 0.16, 0.35) // the seal ring
    const pitch = pick([12, 14, 16]), n = Math.floor(200 / pitch), first = 120 - (n * pitch >> 1) + 2
    for (let i = 0; i < n; i++) for (const [x, y] of [[first + i * pitch, 10], [first + i * pitch, 223], [10, first + i * pitch], [223, first + i * pitch]]) { R(X + x, Y + y, 7, 7, 0.34); R(X + x + 2, Y + y + 2, 3, 3, 0.14); G(X + x + 3, Y + y + 3, 1, 1, 0.9) } // bond pads
    const out = plan(X + 22, Y + 22, 196, 196, 0, int(3, 4), l => l < 1 ? 10 : l < 3 ? 7 : 5, { blocks: [], streets: [] }, 70)
    for (const s of out.streets) { const across = s.up ? s.w : s.h; R(s.x, s.y, s.w, s.h, 0.07); for (let a = 1; a < across - 1; a += 4) if (s.up) { R(s.x + a, s.y, 1, s.h, 0.3); G(s.x + a, s.y, 1, s.h, 0.8) } else { R(s.x, s.y + a, s.w, 1, 0.3); G(s.x, s.y + a, s.w, 1, 0.8) } }
    for (const b of out.blocks) {
      const x = b.x + 3, y = b.y + 3, w = b.w - 6, h = b.h - 6, tone = 0.8 + 0.4 * rnd(); if (w < 12 || h < 12) continue
    const kind = w * h > 9000 ? pick(['memory', 'memory', 'logic', 'data']) : pick(['memory', 'logic', 'logic', 'data', 'cells', 'lines'])
    if (kind === 'memory') { R(x, y, w, h, 0.05 * tone); const flip = rnd() < 0.5
      for (let j = 0; j + 3 <= h; j += 5) for (let i = 0; i + 4 <= w; i += 6) R(x + i, y + j, 4, 3, (0.17 + 0.07 * rnd()) * tone)
      for (let i = 0; i < w; i += 24) G(x + i, y, 1, h, 0.55)
      for (let j = 30; j < h - 8; j += 64) { R(x, y + j, w, 6, 0.04); R(x, y + j + 2, w, 2, 0.42 * tone); G(x, y + j + 2, w, 1, 0.9) }
      if (flip && w > 80) { const m = x + (w >> 1) - 5; R(m, y, 10, h, 0.06); for (let j = 0; j < h; j += 5) R(m + 2, y + j, 6, 2, 0.38 * tone) }
    } else if (kind === 'logic') { R(x, y, w, h, 0.06 * tone)
      for (let j = 0; j + 6 <= h; j += 9) { for (let i = 0; i < w - 2;) { const n = Math.min(int(3, 13), w - i); R(x + i, y + j, n - 1, 6, (0.08 + 0.25 * rnd() ** 2) * tone); if (rnd() < 0.12) G(x + i, y + j + 2, n, 2, 0.6); i += n } if (rnd() < 0.3) G(x + int(0, w >> 1), y + j + 7, int(10, w >> 1), 1, 0.6) }
    } else if (kind === 'data') { const up = w > h; R(x, y, w, h, 0.07 * tone)
      for (let a = 0; a + 3 <= (up ? w : h); a += 6) { const v = (0.1 + 0.2 * rnd()) * tone; if (up) R(x + a, y, 3, h, v); else R(x, y + a, w, 3, v); if (a % 24 === 0) up ? G(x + a, y, 1, h, 0.7) : G(x, y + a, w, 1, 0.7) }
      for (let a = 20; a < (up ? h : w) - 4; a += 32) up ? R(x, y + a, w, 3, 0.03) : R(x + a, y, 3, h, 0.03)
    } else if (kind === 'cells') { R(x, y, w, h, 0.07 * tone)
      for (let j = 0; j + 12 <= h; j += 16) for (let i = 0; i + 12 <= w; i += 16) { R(x + i, y + j, 12, 12, 0.19 * tone); R(x + i + 3, y + j + 3, 6, 6, 0.06); if (rnd() < 0.15) G(x + i + 4, y + j + 4, 4, 4, 0.9) }
    } else { for (let j = 0; j < h; j += 4) R(x, y + j, w, 2, (0.16 + 0.06 * rnd()) * tone); for (let i = 12; i < w - 3; i += int(20, 48)) { R(x + i, y, 2, h, 0.04); G(x + i, y, 1, h, 0.45) } }
      for (const [a, c, m, n] of [[b.x + 1, b.y + 1, b.w - 2, 1], [b.x + 1, b.y + b.h - 2, b.w - 2, 1], [b.x + 1, b.y + 1, 1, b.h - 2], [b.x + b.w - 2, b.y + 1, 1, b.h - 2]]) { R(a, c, m, n, 0.24 * tone); G(a, c, m, n, 0.8) }
    }
  }
  P.save('cpusilicon', ['-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', '-pix_fmt', 'bgra'])
}

// ---------- light squares: pale aluminium wiring, this one is a colour ----------
{
  seed = 31
  const silver = [0.73, 0.745, 0.775], tints = [silver, silver, silver, [0.74, 0.76, 0.785], [0.64, 0.625, 0.71], [0.61, 0.7, 0.72], [0.76, 0.745, 0.73]]
  const P = picture(SIZE, SIZE, silver), shade = (c, k) => c.map(v => v * k), R = (x, y, w, h, v) => P.rect(x, y, w, h, v)
  const out = plan(0, 0, SIZE, SIZE, 0, 5, l => l < 2 ? 22 : 12, { blocks: [], streets: [] })
  for (const s of out.streets) { R(s.x, s.y, s.w, s.h, shade(silver, 0.62)); const across = s.up ? s.w : s.h; for (let a = 2; a + 4 <= across; a += 7) s.up ? R(s.x + a, s.y, 4, s.h, shade(silver, 1.08)) : R(s.x, s.y + a, s.w, 4, shade(silver, 1.08)) }
  for (const b of out.blocks) {
    const { x, y, w, h } = b, base = pick(tints), k = 0.95 + 0.1 * rnd(), c = shade(base, k), low = shade(c, 0.6), high = shade(c, 1.1)
    R(x, y, w, h, c)
    const kind = pick(['route', 'route', 'mesh', 'mesh', 'comb', 'plate'])
    if (kind === 'route') { // long wires that step aside now and then
      const up = h > w * 1.3, long = up ? h : w, across = up ? w : h, put = (a, l, n, m, v) => up ? R(x + l, y + a, m, n, v) : R(x + a, y + l, n, m, v)
      for (let l = 6; l < across - 8; l += 11) { let a = 0, lane = l; while (a < long) { const n = Math.min(int(30, 110), long - a); put(a, lane, n, 3, low); put(a, lane + 3, n, 2, high); a += n; if (a < long) { const step = pick([-5, 0, 5]); if (step) put(a - 3, Math.min(lane, lane + step), 3, Math.abs(step) + 3, low); lane = Math.max(3, Math.min(across - 6, lane + step)) } } }
    } else if (kind === 'mesh') { const p = pick([16, 20, 24])
      for (let i = p; i < w - 4; i += p) { R(x + i, y, 3, h, low); R(x + i + 3, y, 2, h, high) }
      for (let j = p >> 1; j < h - 4; j += p >> 1) R(x, y + j, w, 2, shade(c, 0.72))
    } else if (kind === 'comb') { const up = w > h
      for (let a = 4; a + 6 <= (up ? w : h); a += 9) up ? (R(x + a, y + 6, 4, h - 12, shade(c, 0.72)), R(x + a + 4, y + 6, 2, h - 12, high)) : (R(x + 6, y + a, w - 12, 4, shade(c, 0.72)), R(x + 6, y + a + 4, w - 12, 2, high))
    } else { R(x + 8, y + 8, w - 16, h - 16, shade(c, 0.84)); R(x + 12, y + 12, w - 24, h - 24, high)
      for (let j = 20; j + 8 < h - 16; j += 18) for (let i = 20; i + 8 < w - 16; i += 18) { R(x + i, y + j, 7, 7, shade(c, 0.74)); R(x + i + 2, y + j + 2, 3, 3, shade(c, 0.98)) } }
    R(x, y, w, 3, low); R(x, y, 3, h, low); R(x, y + h - 2, w, 2, high); R(x + w - 2, y, 2, h, high)
  }
  P.save('cpumetal', ['-c:v', 'libwebp', '-quality', '92', '-compression_level', '6', '-pix_fmt', 'yuv420p'])
}

// ---------- the frame: a circuit board, one height map for all of it. u runs from the middle of a side to its end (four squares, mirrored), v from the field outwards (half a square).
// red = height (bare floor 0.05, gold 0.28, lacquer 0.35, lacquer over copper 0.65, the lip around an opening 0.8), green = gold, blue = holes
{
  const W = 1024, H = 128, P = picture(W, H, [0.35, 0, 0]), PX = 256, G1 = 1.618034, g = n => PX * G1 ** n // every measure of the gold is a power of G of a square
  const line = (...p) => p.slice(1).map((b, i) => [p[i], b]), mid = (g(-5) + g(-3)) / 2 // the gold runs from G^-5 to G^-3 from the field
  const at = g(2), pitch = g(-6), fingers = [-2, -1, 0, 1, 2].map(k => at + k * pitch), A = 34, B = mid, C = 52, D = 61
  const tracks = [
    // past the two round pads: one track runs into each, the others make room
    ...line([-10, 27], [40, 27], [47, A], [150, A], [166, 18], [252, 18], [268, A], [560, A], [582, 12]),
    ...line([g(-4) / 2, B], [fingers[0], B]), ...line([fingers[4], B], [1040, B]),
    ...line([-10, 58], [40, 58], [47, C], [596, C], [613, 69], [724, 69], [741, C], [1040, C]),
    ...line([-10, 67], [40, 67], [46, D], [578, D], [594, 77], [740, 77], [756, D], [1040, D]),
    ...line([752, 13], [773, A], [1040, A]),
    // the three middle fingers lead to their own holes beside the field
    ...fingers.slice(1, 4).flatMap(x => line([x, g(-5) + 4], [x, 11])),
    // short runs and slanting fans
    ...line([66, 10], [128, 10]), ...line([296, 21], [396, 21]), ...line([430, 11], [532, 11]), ...line([806, 18], [890, 18]), ...line([196, 77], [292, 77]), ...line([806, 76], [872, 76]),
    ...[318, 332, 346].flatMap(x => line([x + 22, A], [x, 12])), ...[466, 480].flatMap(x => line([x, D], [x + 16, 77]))
  ]
  const vias = [[582, 12], [752, 13], ...fingers.slice(1, 4).map(x => [x, 10]), [66, 10], [128, 10], [296, 21], [396, 21], [430, 11], [532, 11], [806, 18], [890, 18], [196, 77], [292, 77], [806, 76], [872, 76], [318, 12], [332, 12], [346, 12], [482, 77], [496, 77]]
  const pours = [[80, 70, 90, 16], [356, 68, 80, 18], [528, 7, 36, 20], [900, 8, 64, 18]]; for (const [x, y, w] of pours) for (let i = 9; i < w - 4; i += 17) vias.push([x + i, y + 9])
  const cov = d => Math.min(1, Math.max(0, 0.5 - d)), mix = (a, b, t) => a + (b - a) * t
  const near = (x, y, [[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy) }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i + 0.5, y = j + 0.5
    let copper = 0, ring = 0, hole = 0
    for (const s of tracks) copper = Math.max(copper, cov(near(x, y, s) - 1.7))
    for (const [cx, cy] of vias) { const d = Math.hypot(x - cx, y - cy); ring = Math.max(ring, cov(d - 4.2)); hole = Math.max(hole, cov(d - 1.7)) }
    const pad = Math.hypot(x - g(-4) / 2, y - mid), finger = Math.min(...fingers.map(cx => Math.hypot(x - cx, Math.max(Math.abs(y - mid) - (g(-4) - g(-7)) / 2, 0)) - g(-7) / 2))
    const d = Math.min(finger, pad - g(-6) / 2), open = cov(d - 1.1), lip = Math.max(0, cov(d - 3.6) - open), eye = cov(pad - g(-8) / 2)
    const gold = Math.max(cov(d), copper * open) * (1 - eye) // a track that reaches a pad carries on into its opening
    let h = pours.some(([px, py, w, hh]) => x > px && x < px + w && y > py && y < py + hh) ? 0.47 : 0.35
    h = mix(h, 0.65, Math.max(copper, ring)); h = mix(h, 0.2, hole); h = mix(h, 0.8, lip); h = mix(h, 0.05, open); h = mix(h, 0.19 + 0.13 * Math.min(1, Math.max(0, -d / 3)), gold); h = mix(h, 0.08, eye)
    const o = (j * W + i) * 3; P.data[o] = h; P.data[o + 1] = gold; P.data[o + 2] = Math.max(hole * (1 - gold), eye)
  }
  P.save('cpupcb', ['-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6', '-pix_fmt', 'bgra'])
}
