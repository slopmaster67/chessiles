// Makes scans/stonemap.webp from the height in scans/setts.webp: for every point of the tile, the way to the middle of its stone (r, g: 128 + pixels) and a number of its own (b).
// The Old Town shader colours each stone by the square its middle falls in, so the squares meet along the outlines of stones. Run: node stonemake.mjs
import { execFileSync } from 'node:child_process'
const here = import.meta.dirname + '/scans/', N = 1024, at = (x, y) => ((y + N) % N) * N + ((x + N) % N)
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', here + 'setts.webp', '-vf', 'alphaextract', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 })
const blur = (src, r) => { const mid = new Float32Array(N * N), out = new Float32Array(N * N); for (let y = 0; y < N; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[at(x, y)]; for (let x = 0; x < N; x++) { mid[at(x, y)] = s / (2 * r + 1); s += src[at(x + r + 1, y)] - src[at(x - r, y)] } } for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += mid[at(x, y)]; for (let y = 0; y < N; y++) { out[at(x, y)] = s / (2 * r + 1); s += mid[at(x, y + r + 1)] - mid[at(x, y - r)] } } return out }
const soft = blur(raw, 3), around = blur(raw, 45)
// the cores of the stones: well above their surroundings, then shrunk so that two stones which touch come apart
let core = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) core[i] = soft[i] > Math.max(78, around[i] * 0.96) ? 1 : 0
for (let k = 0; k < 9; k++) { const next = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) next[at(x, y)] = core[at(x, y)] && core[at(x - 1, y)] && core[at(x + 1, y)] && core[at(x, y - 1)] && core[at(x, y + 1)] ? 1 : 0; core = next }
const label = new Int32Array(N * N), near = i => { const x = i % N, y = (i / N) | 0; return [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)] }
let count = 0
for (let i = 0; i < N * N; i++) { if (!core[i] || label[i]) continue; const todo = [i], mine = [i]; label[i] = -1; while (todo.length) for (const j of near(todo.pop())) if (core[j] && !label[j]) { label[j] = -1; todo.push(j); mine.push(j) } const id = mine.length > 250 ? ++count : -2; for (const j of mine) label[j] = id }
for (let i = 0; i < N * N; i++) if (label[i] < 0) label[i] = 0
// every other point goes to the stone that reaches it first going downhill, so the borders run along the bottoms of the joints
const queue = Array.from({ length: 256 }, () => []), push = (i, from) => { queue[Math.round(soft[i])].push(i, from) }
for (let i = 0; i < N * N; i++) if (label[i]) for (const j of near(i)) if (!label[j]) push(j, label[i])
for (let level = 255; level >= 0;) { const q = queue[level]; if (!q.length) { level--; continue } const from = q.pop(), i = q.pop(); if (label[i]) continue; label[i] = from; for (const j of near(i)) if (!label[j]) { push(j, from); level = Math.max(level, Math.round(soft[j])) } }
const sum = Array.from({ length: count + 1 }, () => [0, 0, 0, 0, 0]), W = 2 * Math.PI / N
for (let i = 0; i < N * N; i++) { const s = sum[label[i]], x = i % N, y = (i / N) | 0; s[0] += Math.cos(x * W); s[1] += Math.sin(x * W); s[2] += Math.cos(y * W); s[3] += Math.sin(y * W); s[4]++ }
const mid = sum.map(s => [Math.atan2(s[1], s[0]) / W, Math.atan2(s[3], s[2]) / W]), out = Buffer.alloc(N * N * 3), wrap = d => ((d % N) + N * 1.5) % N - N / 2, byte = d => Math.max(0, Math.min(255, Math.round(128 + d)))
let far = 0
for (let i = 0; i < N * N; i++) { const l = label[i], dx = wrap(mid[l][0] - (i % N)), dy = wrap(mid[l][1] - ((i / N) | 0)); far = Math.max(far, Math.abs(dx), Math.abs(dy)); out[i * 3] = byte(dx); out[i * 3 + 1] = byte(dy); out[i * 3 + 2] = (l * 97 + 31) % 256 }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', N + 'x' + N, '-i', '-', '-c:v', 'libwebp', '-lossless', '1', here + 'stonemap.webp'], { input: out })
const back = execFileSync('ffmpeg', ['-v', 'error', '-i', here + 'stonemap.webp', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 })
const sizes = sum.slice(1).map(s => s[4]).sort((a, b) => a - b)
console.log('stones', count, 'smallest', sizes[0], 'middle', sizes[sizes.length >> 1], 'largest', sizes.at(-1), 'farthest', Math.round(far), 'exact', Buffer.compare(out, back) === 0)
