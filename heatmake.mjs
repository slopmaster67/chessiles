// node heatmake.mjs -> scans/heat.webp: the colour of titanium by the thickness of its oxide, 0 to 127.5 nm in half steps, left to right
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const b = fs.readFileSync('E:/metals_rough/ti/film_ti.npy'), at = 10 + b.readUInt16LE(8), film = Array.from({ length: 221 }, (_, t) => [0, 1, 2].map(k => b.readDoubleLE(at + (t * 3 + k) * 8)))
// rough metal: the oxide is not equally thick inside one spot (spread 3.5 nm, from nothing at 9 nm, bare, to all of it at 21), which calms the colours
const soft = t => { let n = 0; const sum = [0, 0, 0]; for (let j = -14; j <= 14; j++) { const g = Math.exp(-0.5 * (j / 3.5) ** 2); n += g; film[Math.min(220, Math.max(0, t + j))].forEach((v, k) => sum[k] += v * g) } return sum.map(v => v / n) }
const ramp = Array.from({ length: 221 }, (_, t) => { const w = Math.min(1, Math.max(0, (t - 9) / 12)), s = soft(t); return film[t].map((v, k) => v * (1 - w) + s[k] * w) })
const srgb = c => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)), W = 256, H = 4, px = Buffer.alloc(W * H * 3)
for (let x = 0; x < W; x++) { const t = x / 2, i = Math.floor(t), f = t - i; for (let y = 0; y < H; y++) for (let k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = srgb(ramp[i][k] * (1 - f) + ramp[i + 1][k] * f) }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', import.meta.dirname + '/scans/heat.webp'], { input: px })
console.log('made scans/heat.webp')

// scans/heatflow.webp: how the heat ran along the brushing, taken from real scans, 1024 along by 256 across, seamless both ways.
// red: long tongues (the brushed steel scan, drawn out along the grain), green: broad patches (the cloud of the scuffs scan), blue: the sharp brushing itself
const scans = import.meta.dirname + '/scans/', read = (file, vf, n) => execFileSync('ffmpeg', ['-v', 'error', '-i', scans + file, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', n === 1 ? 'gray' : 'rgb24', '-'], { maxBuffer: 1 << 28 })
const WW = 1024, HH = 256, blur = (a, rx, ry) => { let out = a; if (rx) { const o = new Float32Array(WW * HH); for (let y = 0; y < HH; y++) { let sum = 0; for (let i = -rx; i <= rx; i++) sum += out[y * WW + (i + WW) % WW]; for (let x = 0; x < WW; x++) { o[y * WW + x] = sum / (2 * rx + 1); sum += out[y * WW + (x + rx + 1) % WW] - out[y * WW + (x - rx + WW) % WW] } } out = o } if (ry) { const o = new Float32Array(WW * HH); for (let x = 0; x < WW; x++) { let sum = 0; for (let i = -ry; i <= ry; i++) sum += out[((i + HH) % HH) * WW + x]; for (let y = 0; y < HH; y++) { o[y * WW + x] = sum / (2 * ry + 1); sum += out[((y + ry + 1) % HH) * WW + x] - out[((y - ry + HH) % HH) * WW + x] } } out = o } return out }
const level = (a, spread) => { let m = 0, v = 0; for (const x of a) m += x; m /= a.length; for (const x of a) v += (x - m) ** 2; v = Math.sqrt(v / a.length); return a.map(x => Math.min(1, Math.max(0, 0.5 + (x - m) / v * spread))) }
const minus = (a, b) => a.map((x, i) => x - b[i])
const squeezed = Float32Array.from(read('steel.webp', 'scale=1024:256:flags=area', 1)), long1 = blur(blur(squeezed, 60, 2), 40, 1), tongues = level(minus(long1, blur(long1, 0, 22)), 0.22)
const cloud = read('scuffs.webp', 'scale=1024:256:flags=area', 3), patches = level(blur(blur(Float32Array.from({ length: WW * HH }, (_, i) => cloud[i * 3 + 2]), 12, 4), 8, 3), 0.22)
const sharp = Float32Array.from(read('steel.webp', 'crop=1024:256:0:300', 1)), lines = level(minus(blur(sharp, 5, 0), blur(blur(sharp, 5, 0), 0, 7)), 0.2)
const flow = Buffer.alloc(WW * HH * 3); for (let i = 0; i < WW * HH; i++) [tongues, patches, lines].forEach((c, k) => flow[i * 3 + k] = srgb(c[i]))
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', WW + 'x' + HH, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', scans + 'heatflow.webp'], { input: flow })
console.log('made scans/heatflow.webp')
