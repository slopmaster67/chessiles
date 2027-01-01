// When nobody touches the menu for a while: a small chess museum filmed like a car show. Famous games, traps and openings with a short story, our boards and pieces up close, and now and then a game that goes on in the background.
import { newGame, play, botMove, boardFor, inCheck, movesFrom } from './rules.js'
import { read } from './book.js'
import { strength, ask } from './bot.js'
import { RAINBOW } from './colors.js'
import { BOARDS } from './stuff.js'
import { daily } from './daily.js'
import { past } from './past.js'
import { OPENINGS, TRAPS, GAMES, MODERN, FACTS, LIFE } from './exhibits.js'

export function replay(moves) { moves = moves.replace(/=$/, ''); if (moves.includes('/')) return drawn(moves); let g = newGame('duel'); for (const t of moves.split(' ')) { const m = read(g, t), n = m && play(g, m); if (!n) throw Error('not a legal move: ' + t); g = n } return g }

function drawn(rows) { // a position given as a drawing
  const g = newGame('duel'), at = g.at.map(() => null); let id = 0; rows.replace('#', '').split('/').forEach((row, y) => { let x = 0; for (const c of row) if (c > '0' && c < '9') x += +c; else at[y * 8 + x++] = { id: id++, s: c < 'a' ? 0 : 1, k: c.toLowerCase() } }); return { ...g, at } }

const any = (a, b) => a + Math.random() * (b - a), pick = l => l[Math.floor(Math.random() * l.length)], TALL = { p: 0.91, r: 1, n: 1.21, b: 1.33, q: 1.47, k: 1.78 }, WIDTH = { p: 0.31, r: 0.38, n: 0.38, b: 0.38, q: 0.38, k: 0.38 }
const PAIRS = [['#2f6ae8', '#d93a40'], ['#ffffff', '#1c2028'], ['#f2e6d0', '#5a3420'], ['#ffcf24', '#1c2028'], ['#12b5a5', '#eb7610'], ['#ffffff', '#2f6ae8'], ['#ff7ab8', '#6a7bf2'], ['#8ad13a', '#8a4fe0'], ['#e9edf3', '#d93a40'], ['#ffffff', '#12b168']]
const bag = make => { let l = [], last; return () => { if (!l.length) { l = [...make()].sort(() => Math.random() - 0.5); if (l.length > 1 && l.at(-1) === last) l.unshift(l.pop()) } return last = l.pop() } } // everything once before anything twice
const soft = t => t * t * (3 - 2 * t), glide = t => t * 0.72 + soft(t) * 0.28, mix = (a, b, t) => a + (b - a) * t

// ---------- shots: each gives, for t from 0 to 1, where the camera is and what it looks at ----------
export function stand(g) { const C = boardFor('duel').cells; return g.at.flatMap((p, i) => p ? [{ k: p.k, s: p.s, id: p.id, x: C[i].mid[0], z: C[i].mid[1], h: TALL[p.k], w: WIDTH[p.k], cell: i }] : []) }
function free(path, hero, all) { // does the camera stay out of the pieces, and can it see the hero?
  let worst = 9; for (const t of [0, 0.25, 0.5, 0.75, 1]) { const { p, at } = path(t); for (const o of all) { if (o === hero) continue
    const dx = at[0] - p[0], dz = at[2] - p[2], l = Math.hypot(dx, dz) || 1, u = Math.max(0, Math.min(1, ((o.x - p[0]) * dx + (o.z - p[2]) * dz) / (l * l))), y = p[1] + (at[1] - p[1]) * u, side = Math.hypot(p[0] + dx * u - o.x, p[2] + dz * u - o.z) - o.w; if (y < o.h + 0.1) worst = Math.min(worst, u < 0.02 ? side - 0.25 : side - 0.12) } }
  return worst }
const LOOKS1 = [[0, 0], [-0.18, 0], [0.18, 0], [0, 0.2], [0, -0.2], [-0.1, 0.1], [0.1, -0.1]]
function middle(p, at, fov, all) { // what stands in the middle of the picture: for seven spots, the first piece hit
  const k = Math.tan(fov * Math.PI / 360), d = at.map((v, i) => v - p[i]), l = Math.hypot(...d), f = d.map(v => v / l), e = Math.hypot(f[0], f[2]), side = [-f[2] / e, f[0] / e]
  return LOOKS1.flatMap(([u, v]) => { const D = [f[0] + side[0] * u * k * 1.78, f[1] + v * k, f[2] + side[1] * u * k * 1.78], A = D[0] ** 2 + D[2] ** 2; let near = 99, who = null; for (const o of all) { const X = p[0] - o.x, Z = p[2] - o.z, w = o.w * 0.72, B = X * D[0] + Z * D[2], q = B * B - A * (X * X + Z * Z - w * w); if (q < 0) continue; const r = (-B - Math.sqrt(q)) / A, y = p[1] + D[1] * r; if (r > 0.2 && y > 0 && y < o.h && r < near) { near = r; who = o } } return who ? [who] : [] })
}
function owned1(s, hero, all) { // how much of what stands in the middle of the picture is the hero: 1 is all of it. The worst moment of the shot counts
  let worst = 1; for (const t of [0, 0.33, 0.67, 1]) { const { p, at } = s.path(t), l = middle(p, at, s.fov, all), mine = l.filter(o => o === hero).length; worst = Math.min(worst, mine < 3 ? 0 : mine / l.length) } return worst }
const best = (make, hero, all, n = 90) => { let top = null, score = -9; for (let i = 0; i < n; i++) { const s = make(), v = Math.min(0.35, free(s.path, hero, all)) + (hero ? owned1(s, hero, all) : 0) + Math.random() * 0.05; if (v > score) { score = v; top = s; top.clean = !hero || v > 0.72 } } return top.clean ? top : null } // null: nobody can see this piece properly from there
const around = (h, r, a, y) => [h.x + r * Math.sin(a), y, h.z + r * Math.cos(a)]
export const SHOTS = {
  curve(h, all) { return best(() => { const a = any(0, 6.28), turn = pick([-1, 1]) * any(0.4, 0.62), r = any(2.7, 3.3), up = Math.random() < 0.7, off = any(-0.13, 0.13); return { s: 8.5, fov: 15, lens: 0.55, path: t => { const e = glide(t), k = up ? e : 1 - e, b = a + turn * (e - 0.5), y = mix(h.h * 0.2, h.h * 0.82, k); return { p: around(h, r, b, y + mix(0.3, 0.62, k)), at: [h.x + off * Math.cos(b), y, h.z - off * Math.sin(b)] } } } }, h, all) }, // up or down along the curves of one piece
  portrait(h, all) { return best(() => { const a = any(0, 6.28), turn = pick([-1, 1]) * any(0.22, 0.4), r = any(4.6, 5.6), off = pick([-1, 1]) * any(0.08, 0.21); return { s: 8, fov: 17, lens: 0.5, path: t => { const e = glide(t), b = a + turn * (e - 0.5); return { p: around(h, r - 0.5 * e, b, h.h * 0.62 + 0.55), at: [h.x + off * Math.cos(b), h.h * 0.55, h.z - off * Math.sin(b)] } } } }, h, all) }, // the whole piece, a little to one side
  floor(h, all) { return best(() => { const a = any(0, 6.28), run = pick([-1, 1]) * any(0.8, 1.3), r = any(3.6, 4.6); return { s: 8, fov: 21, lens: 0.5, path: t => { const e = (glide(t) - 0.5) * run, p = around(h, r, a, mix(0.16, 0.26, t)); return { p: [p[0] + e * Math.cos(a), p[1], p[2] - e * Math.sin(a)], at: [h.x + e * 0.35 * Math.cos(a), h.h * 0.52, h.z - e * 0.35 * Math.sin(a)] } } } }, h, all) }, // low, right above the squares
  squad(h, all) { // along a whole row. Whoever is not in the row must not stand between
    const rows = new Map(); for (const o of all) { const k = o.s + '_' + o.z; rows.set(k, [...(rows.get(k) || []), o]) } const long = [...rows.values()].filter(r => r.length > 2 && Math.abs(r[0].x - r.at(-1).x) > 2.5); let top = null, score = 0.02
    for (let n = 0; n < 90 && long.length; n++) { const row = pick(long).sort((a, b) => a.x - b.x), side = pick([-1, 1]), z = row[0].z, out = pick([-1, 1]), line = side > 0 ? [...row].reverse() : row, far = line.at(-1), near = line[0], deep = any(2.4, 3.8), high = any(1.3, 2.3), others = all.filter(o => o.z !== z)
      const s = { s: 9, fov: 20, path: t => { const p = [near.x + side * 4.6 - side * t * 0.35, high + 0.25 * t, z + out * deep], e = 0.12 + 0.76 * soft(Math.max(0, Math.min(1, (t - 0.12) / 0.76))); return { p, at: [mix(near.x, far.x, e), 0.62, z] } } }
      let v = 9; for (const t of [0, 0.25, 0.5, 0.75, 1]) { const { p, at } = s.path(t), dx = at[0] - p[0], dz = at[2] - p[2], l = Math.hypot(dx, dz); for (const o of others) { const u = ((o.x - p[0]) * dx + (o.z - p[2]) * dz) / (l * l); if (u > 0 && u < 0.86) v = Math.min(v, Math.abs((o.x - p[0]) * dz - (o.z - p[2]) * dx) / l - o.w * 0.72 - 0.17 * l * u * 0.55) } }
      if (v > score) { score = v; top = s } if (v > 0.25) break }
    return top },
  crane(h, all, a = any(0, 6.28), turn = pick([-1, 1]) * any(0.25, 0.4), away = 1) { return { s: 10, fov: 27, path: t => { const e = glide(t), b = a + turn * (e - 0.5), up = mix(0.92, 0.7, e), r = mix(18.4, 17, e) * away; return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [0, 0.1, 0.25] } } } }, // all of it, from above
  sweep(h, all) { let top = null, score = -9; for (let i = 0; i < 60; i++) { const s = SHOTS.sweep1(h), v = Math.min(0.3, free(s.path, h, all)) + Math.random() * 0.05; if (v > score) { score = v; top = s } } return top },
  sweep1(h) { const up = any(0.3, 0.46), a = any(0, 6.28), turn = pick([-1, 1]) * any(0.3, 0.5); return { s: 9, fov: 22, path: t => { const e = glide(t), b = a + turn * (e - 0.5), r = 11.5; return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [h.x * 0.8, 0.5, h.z * 0.8] } } } }, // from the side, over the whole field to one piece
  top() { const a = any(0, 1.5); return { s: 8, fov: 33, path: t => { const b = a + 0.3 * glide(t); return { p: [0.02 * Math.sin(b), 21.5 - t, 0.02 * Math.cos(b)], at: [0, 0, 0] } } } }, // straight down
  tiles(h, all) { return best(() => { const x = any(-2.6, 2.6), z = any(-2.6, 2.6), a = any(0, 6.28), run = pick([-1, 1]) * any(1, 1.7); return { s: 9, fov: 23, path: t => { const e = (glide(t) - 0.5) * run, X = x + e * Math.cos(a), Z = z - e * Math.sin(a); return { p: [X + 3.3 * Math.sin(a), 1.7, Z + 3.3 * Math.cos(a)], at: [X, 0, Z] } } } }, null, all) }, // gliding over the surface
  corner() { const sx = pick([-1, 1]), sz = pick([-1, 1]), turn = pick([-1, 1]) * 0.42; return { s: 9, fov: 23, path: t => { const b = Math.atan2(sx, sz) + turn * (glide(t) - 0.5); return { p: [sx * 3.9 + 6.2 * Math.sin(b), mix(3.1, 2.7, t), sz * 3.9 + 6.2 * Math.cos(b)], at: [sx * 3.5, 0.3, sz * 3.5] } } } }, // around the edge of the board
}

// The opening shot has a title at the bottom left. Six ways to begin; in each many angles are tried, and one is taken where nothing stands behind the words
const orbit = (at, up, r, b) => [at[0] + r * Math.cos(up) * Math.sin(b), at[1] + r * Math.sin(up), at[2] + r * Math.cos(up) * Math.cos(b)], turned = () => pick([-1, 1]) * any(0.2, 0.42)
const OPENERS = {
  above() { return { ...SHOTS.crane(null, null, any(0, 6.28), turned(), any(1, 1.4)), all: true, aside: any(0.08, 0.22) } }, // the whole board
  side(h) { const a = any(0, 6.28), turn = turned(), up = any(0.2, 0.4), r = any(12.5, 17), m = any(0.2, 0.7); return { s: 10, fov: 23, aside: any(0.1, 0.27), path: t => { const e = glide(t), at = [h.x * m, 0.4, h.z * m]; return { p: orbit(at, up + 0.07 * e, r, a + turn * (e - 0.5)), at } } } }, // low, the armies as a skyline
  close(h) { const a = any(0, 6.28), turn = turned(), up = any(0.42, 0.85), r = any(7, 10.5); return { s: 10, fov: 25, hero: true, aside: any(0.13, 0.27), path: t => { const e = glide(t), at = [h.x, 0.5, h.z]; return { p: orbit(at, up, r - 0.7 * e, a + turn * (e - 0.5)), at } } } }, // over the piece that just moved
  down() { const a = any(0, 6.28), turn = turned(), y = any(17, 23), x = any(-1.5, 1.5), z = any(-1.5, 1.5); return { s: 10, fov: 33, all: true, aside: any(0.12, 0.27), path: t => { const b = a + turn * glide(t); return { p: [x + 0.02 * Math.sin(b), y - 1.5 * t, z + 0.02 * Math.cos(b)], at: [x, 0, z] } } } }, // straight down
  alone(h) { const a = any(0, 6.28), turn = turned() * 0.8, r = any(4.8, 7), y = any(0.3, 1.5); return { s: 9, fov: 18, lens: 0.5, hero: true, aside: any(0.12, 0.26), path: t => { const e = glide(t), b = a + turn * (e - 0.5); return { p: around(h, r - 0.5 * e, b, h.h * 0.6 + y), at: [h.x, h.h * 0.52, h.z] } } } }, // one piece, the words beside it
  push(h) { const a = any(0, 6.28), turn = turned(), up = any(0.45, 0.8), r = any(18, 23); return { s: 11, fov: 26, hero: true, aside: any(0.11, 0.25), path: t => { const e = soft(t), at = [h.x * e, 0.4 * e, h.z * e]; return { p: orbit(at, up - 0.12 * e, mix(r, 11, e), a + turn * (e - 0.5)), at } } } }, // from far away towards the piece
}
const box = (x, z, w, d, y0, y1) => [x - w, y0, z - d, x + w, y1, z + d], AROUND = { 17: [-1, 1].flatMap(s => [-3.98, -1.55, 1.55, 3.98].map(z => box(s * 4.12, z, 0.32, 0.32, 0.5, 1.6))), 18: [-1, 1].flatMap(s => [-3.4, -1.2, 1.2, 3.4].map(z => box(s * 5.2, z, 1, 1, 0, 2.4))), 19: [box(0, 0, 4.7, 4.7, -0.3, 0.6), ...[-1, 1].flatMap(s => [-1.75, 1.75].map(z => box(s * 5.4, z, 1.2, 1.2, 0, 2.2))), ...[-1, 1].flatMap(s => [-1, 1].map(z => box(s * 4.29, z * 4.29, 0.4, 0.4, 0, 1.6)))] }
const hits = (p, d, b) => { let from = 0, to = 1e9; for (let i = 0; i < 3; i++) { const u = (b[i] - p[i]) / d[i], v = (b[i + 3] - p[i]) / d[i]; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v)) } return from < to }
export function opening(style, h, all, boards, W, H) {
  const wide = W / H, small = wide <= 1, right = small ? 1 : (55 + Math.max(288, Math.min(377, W * 0.21)) + 13) / W, high = (W <= 700 ? 160 : 245) / H, blocks = [box(0, 0, 4.62, 4.62, -0.3, 0.05), ...boards.flatMap(b => AROUND[BOARDS[b].skin] || []), ...all.map(o => box(o.x, o.z, o.w, o.w, 0, o.h))]
  let top = null, score = -9; for (let n = 0; n < 300; n++) { const s = OPENERS[style](h); if (small) s.aside = 0
    const k = Math.tan(s.fov * Math.PI / 360) * Math.min(s.all ? 2.6 : 1.4, Math.max(1, 1.5 / wide)); let clear = true, lost = 0
    for (const t of [0, 0.5, 1, 0.25, 0.75]) { const { p, at } = s.path(t), f = at.map((v, i) => v - p[i]), l = Math.hypot(...f), F = f.map(v => v / l), e = Math.hypot(F[0], F[2]), R = [-F[2] / e, 0, F[0] / e], U = [-F[1] * R[2], e, F[1] * R[0]]
      if (s.all) for (const X of [-4.5, 4.5]) for (const Z of [-4.5, 4.5]) { const d = [X - p[0], -p[1], Z - p[2]], z = d[0] * F[0] + d[1] * F[1] + d[2] * F[2], h1 = z * k; lost = Math.max(lost, 0.5 + (d[0] * R[0] + d[2] * R[2]) / (h1 * wide) / 2 + s.aside - 1, Math.abs(d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) / h1 / 2 - 0.5) } // how much of the board is cut off
      for (let i = 0; i < 24 && clear; i++) { const x = (right * (0.12 + 0.88 * (5 - i % 6) / 5) - 0.5 - s.aside) * 2 * k * wide, y = (high * (1 - Math.floor(i / 6) / 3) - 0.5) * 2 * k, d = [F[0] + R[0] * x + U[0] * y, F[1] + U[1] * y, F[2] + R[2] * x + U[2] * y]; clear = !blocks.some(b => hits(p, d, b)) } if (!clear) break }
    if (!clear) continue
    const v = (s.hero ? Math.min(0.3, free(s.path, h, all)) + (style === 'alone' ? owned1(s, h, all) - 0.6 : 0) : 0) + Math.random() * 0.4 - lost * 6; if (v > score) { score = v; top = s; top.good = !s.hero || v > 0 } }
  return top?.good ? top : null
}

export const ROOMS = { Openings: OPENINGS, Traps: TRAPS, 'Great games': GAMES, Today: MODERN, 'Good to know': FACTS, 'Everything else': LIFE }, CATALOG = Object.values(ROOMS).flatMap(l => l.map(r => [l === LIFE ? 'life' : 'story', ...r])) // everything, numbered. For the debug panel
const fair = g => { const men = g.at.filter(p => p && p.k !== 'k'); return !g.over && g.at.filter(p => p?.k === 'k').length === 2 && (men.length > 2 || men.some(p => 'pqr'.includes(p.k))) && !inCheck(g, 1 - g.turn) && g.at.some((p, i) => p?.s === g.turn && movesFrom(g, i).length) }
export function onward(moves) { // { g, you } or null: the game goes on from what you see. You are the one who just moved; after a mate it goes back three moves and you find it yourself
  let g = replay(moves), you = g.last ? 1 - g.turn : 0; if (/[#=]$/.test(moves) && moves.includes('/')) return null
  if (g.over) { const list = moves.replace(/=$/, '').split(' '); if (g.over.team < 0) return null; g = list.length > 3 ? replay(list.slice(0, -3).join(' ')) : newGame('duel'); you = g.turn }
  return fair(g) ? { g, you } : null
}
export function createMuseum(scene, ui) { // ui: { text(title, story), veil(on), fresh(): is today's position still to be played }
  let run = 0, open = false, star = null, show1 = null // show1: the exhibit on now, with its own clock, so it can stand still or be wound back
  const from1 = [OPENINGS, TRAPS, GAMES, MODERN, FACTS].map(l => bag(() => l)), shelf = bag(() => [0, 0, 0, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]), life = bag(() => LIFE), show = bag(() => Object.keys(BOARDS)), pair = bag(() => PAIRS), kind = bag(() => ['story', 'story', 'story', 'story', 'board', 'board', 'pieces', 'live']), begin = bag(() => Object.keys(OPENERS)), wait = ms => new Promise(d => setTimeout(d, ms))
  const place = () => { let t = show1.clock, i = 0; while (i < show1.cuts.length - 1 && t >= show1.cuts[i].s * 1000) t -= show1.cuts[i++].s * 1000; const cut = show1.cuts[i]; return { i, cut, ms: t, t: Math.min(1, t / cut.s / 1000), over: t >= cut.s * 1000 } }
  const film = now => { if (!show1?.cuts.length) return null; const S = show1; if (!S.held) S.clock += Math.min(100, now - (S.was || now)); S.was = now
    const { cut, t } = place(); star = cut.star; if (star.tx !== undefined) { star.x += (star.tx - star.x) * 0.08; star.z += (star.tz - star.z) * 0.08 }
    const { p, at } = cut.path(t); return { p, at, fov: cut.fov, all: cut.all, aside: cut.aside, lens: cut.lens, focus: Math.max(0.3, Math.hypot(star.x - p[0], at[1] - p[1], star.z - p[2]) - (star.w || 0) * 0.7) } } // close-ups of one piece have a lens, sharp on the front of that piece
  function table(g, sides, colors) { scene.build('duel', colors); scene.setSeat(0, true); scene.setBoards(sides); scene.setGame(g, true); scene.setOwn(-1); scene.mark({}) }
  const few = () => { const g = newGame('duel'), at = g.at.map(() => null), P = g.at.filter(p => p && p.k !== 'p'); let id = 0; for (let n = pick([0, 0, 2, 3, 4]); n--;) { let c; do c = Math.floor(any(0, 64)); while (at[c]); at[c] = { ...pick(P), id: id++ } } return { ...g, at, last: null } }
  function shoot(name, i, g, sides, title) { // one shot of this position
    const all = stand(g), big = all.filter(o => o.k !== 'p'), moved = all.find(o => o.cell === g.last?.to), none = { x: 0, z: 0, h: 0.5, w: 0.3, s: 0 }, hero = (i < 2 && moved) || pick(big.length ? big : all) || none, heroes = [hero, ...big.filter(o => o !== hero).sort(() => Math.random() - 0.5).slice(0, 7)]
    if (title && !i) { const first = name in OPENERS ? name : begin(); for (const style of [first, ...['side', 'down', 'push'].sort(() => Math.random() - 0.5), 'above']) for (const h of style === 'alone' && !all.length ? [] : heroes.slice(0, style === 'alone' ? 8 : 3)) { const s = opening(style, h, all, sides, innerWidth, innerHeight); if (s) return { ...s, star: h, name: style } } return { ...SHOTS.crane(), all: true, aside: 0.13, star: hero, name: 'above' } } // the words stand beside the board, never on it
    const kind1 = all.length || !['curve', 'portrait', 'floor', 'squad'].includes(name) ? name : 'tiles'
    for (const h of heroes) { const s = SHOTS[kind1](h, all); if (s) return { ...s, star: h, name: kind1, all: kind1 === 'crane' || kind1 === 'top' } } // the next piece, if this one stands too much in the crowd
    return { ...SHOTS.sweep(hero, all), star: hero, name: 'sweep' }
  }
  let lastOwn = '', shownDay = false
  async function exhibit(me, first, only) {
    const own = only?.kind === 'own' || !only?.kind && !first && Math.random() < 1 / 8 ? past() : [], free1 = !only?.kind && only?.entry === undefined
    let [what, ...entry] = only?.entry !== undefined ? CATALOG[only.entry] : [free1 && first && (only?.asked || !shownDay) && ui.fresh() ? 'day' : own.length && free1 ? 'own' :  only?.kind || (first ? 'story' : Math.random() < 0.05 ? 'life' : kind())]; if (what === 'own' && !own.length) what = 'story'; const rare = Math.random() < 1 / 60, colors = [...pair()]; if (Math.random() < 0.5) colors.splice(0, 2, ...PAIRS[0]); if (rare || only?.rare) colors[Math.random() < 0.5 ? 0 : 1] = RAINBOW
    const a = only?.board || show(), sides = what !== 'board' && Math.random() < 0.45 ? [a, show()] : [a, a]; let g, title = '', story = '', shots, onto = () => null
    if (what === 'day') { const d = daily(); shownDay = true; g = d.g; title = 'Position of the day'; story = `${d.you ? 'Black' : 'White'} moves and gives mate in ${d.moves > 1 ? 'two' : 'one'}. It is the same position for everyone, and you have one try.`; onto = () => ({ ...d, day: d.day }); shots = ['first', 'portrait', 'crane'] }
    else if (what === 'own') { const e = (only?.game !== undefined ? own[only.game] : pick(own.length > 1 ? own.filter(e => e.title + e.story !== lastOwn) : own)) || own[0]; lastOwn = e.title + e.story; ({ g, title, story } = e); colors.splice(0, 2, ...e.colors); sides.splice(0, 2, ...e.boards.map(b => BOARDS[b] ? b : 'slate')); onto = () => e.play; shots = ['first', 'portrait', pick(['floor', 'squad', 'sweep']), pick(['curve', 'crane', 'top'])] }
    else if (what === 'story') { const [n, s, m] = entry.length ? entry : from1[shelf()](); title = n; story = s; g = replay(m); onto = () => onward(m); shots = [m.includes('/') && stand(g).length < 24 ? pick(['above', 'down']) : 'first', pick(['curve', 'portrait']), pick(['floor', 'squad', 'sweep']), pick(['curve', 'portrait', 'crane', 'top'])] }
    else if (what === 'life') { [title, story] = entry.length ? entry : life(); g = few(); shots = ['first', pick(['corner', 'tiles'])] }
    else if (what === 'board') { g = few(); shots = [pick(['tiles', 'corner']), pick(['crane', 'top']), pick(['corner', 'tiles'])] }
    else if (what === 'pieces') { g = newGame('duel'); shots = ['squad', 'curve', 'portrait', 'floor', 'curve'] }
    else { g = replay(pick(OPENINGS)[2]); for (let i = 0; i < 6 && !g.over; i++) { const n = play(g, botMove(g)); if (!n || n.over) break; g = n } shots = ['crane', 'sweep', 'portrait', 'crane']; onto = () => fair(g) ? { g, you: g.turn } : null }
    if (only?.shots) shots = only.shots
    await Promise.all([...new Set(sides)].map(scene.warm)); if (run !== me) return
    ui.veil(true); await wait(only?.entry !== undefined ? 210 : first ? 420 : 520); if (run !== me) return
    const live = what === 'live', S = show1 = { cuts: [], clock: 0, held: !!only?.held, entry: only?.entry, title, onto }, add = () => S.cuts.push(shoot(shots[S.cuts.length], S.cuts.length, g, sides, title))
    ui.text(); open = true; table(g, sides, colors); do add(); while (!live && S.cuts.length < shots.length) // a live game moves on, so its shots are chosen when they are due
    scene.film(film); setTimeout(() => run === me && ui.veil(false), 120)
    if (live) (async () => { while (run === me && show1 === S && !g.over) { const at = Date.now(), m = await ask(g, { ...strength(1500), style: 'Attacker' }); await wait(Math.max(0, 2300 - Date.now() + at)); if (run !== me || show1 !== S) return; const n = play(g, m || {}) || play(g, botMove(g)); if (!n) return; g = n; const s = S.cuts.at(-1).star, now1 = stand(g).find(o => o.id === s.id); if (now1) { s.tx = now1.x; s.tz = now1.z } else s.lost = true; scene.setGame(g, false); scene.mark({ game: g, last: g.last }) } })()
    for (let told = false; ;) { const { i, cut, ms, over } = place(), words = !!title && (!i ? ms > 1300 || S.held : i === 1 && ms < 1500); // the words stay up a second and a half into the next shot
      if (words !== told) { told = words; words ? ui.text(title, story) : ui.text() }
      if (over && !S.held || cut.star.lost && ms > 1500) { if (S.cuts.length === shots.length) break; S.clock = S.cuts.reduce((n, c) => n + c.s * 1000, 0); add() }
      await wait(50); if (run !== me) return }
    if (run === me) ui.text()
  }
  return {
    get on() { return !!run }, get browsing() { return !!run && show1?.entry !== undefined },
    async start(only) { const me = run = Math.random() + 1; for (let n = 0; run === me; n++) { try { await exhibit(me, !n, only?.entry === undefined ? only : { ...only, entry: (only.entry + n) % CATALOG.length }) } catch (e) { console.error('museum', e); await wait(1500) } if (only?.once) break } },
    here() { const p = run && open && show1?.onto(); return p ? { ...p, title: show1.title } : null }, // what "Play from here" would start
    get open() { return open }, // the stage is ours: the menu's pieces are gone
    stop() { run = 0; ui.text() }, close() { open = false; show1 = null; scene.film(null) },
    hold(on) { if (show1) show1.held = on }, seek(k) { if (show1) show1.clock = k * (show1.cuts.reduce((n, c) => n + c.s, 0) * 1000 - 1) },
    now() { const S = show1; if (!run || !S?.cuts.length) return null; const all = S.cuts.reduce((n, c) => n + c.s, 0) * 1000; let at = 0; return { entry: S.entry, held: S.held, k: Math.min(1, S.clock / all), i: place().i, shots: S.cuts.map(c => { const from = at / all; at += c.s * 1000; return { name: c.name, from } }) } },
  }
}
