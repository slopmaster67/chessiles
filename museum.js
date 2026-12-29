// When nobody touches the menu for a while: a small chess museum filmed like a car show. Famous games, traps and openings with a short story, our boards and pieces up close, and now and then a game that goes on in the background.
import { newGame, play, botMove, boardFor } from './rules.js'
import { read } from './book.js'
import { strength, ask } from './bot.js'
import { RAINBOW } from './colors.js'
import { BOARDS } from './stuff.js'
import { OPENINGS, TRAPS, GAMES, LIFE } from './exhibits.js'

export function replay(moves) { let g = newGame('duel'); for (const t of moves.split(' ')) { const m = read(g, t), n = m && play(g, m); if (!n) throw Error('not a legal move: ' + t); g = n } return g }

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
  crane(h, all, a = any(-0.5, 0.5), turn = pick([-1, 1]) * any(0.25, 0.4), away = 1) { return { s: 10, fov: 27, path: t => { const e = glide(t), b = a + turn * (e - 0.5), up = mix(0.92, 0.7, e), r = mix(18.4, 17, e) * away; return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [0, 0.1, 0.25] } } } }, // all of it, from above
  sweep(h, all) { let top = null, score = -9; for (let i = 0; i < 60; i++) { const s = SHOTS.sweep1(h), v = Math.min(0.3, free(s.path, h, all)) + Math.random() * 0.05; if (v > score) { score = v; top = s } } return top },
  sweep1(h) { const up = any(0.3, 0.46), a = any(0, 6.28), turn = pick([-1, 1]) * any(0.3, 0.5); return { s: 9, fov: 22, path: t => { const e = glide(t), b = a + turn * (e - 0.5), r = 11.5; return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [h.x * 0.8, 0.5, h.z * 0.8] } } } }, // from the side, over the whole field to one piece
  top() { const a = any(0, 1.5); return { s: 8, fov: 33, path: t => { const b = a + 0.3 * glide(t); return { p: [0.02 * Math.sin(b), 21.5 - t, 0.02 * Math.cos(b)], at: [0, 0, 0] } } } }, // straight down
  tiles(h, all) { return best(() => { const x = any(-2.6, 2.6), z = any(-2.6, 2.6), a = any(0, 6.28), run = pick([-1, 1]) * any(1, 1.7); return { s: 9, fov: 23, path: t => { const e = (glide(t) - 0.5) * run, X = x + e * Math.cos(a), Z = z - e * Math.sin(a); return { p: [X + 3.3 * Math.sin(a), 1.7, Z + 3.3 * Math.cos(a)], at: [X, 0, Z] } } } }, null, all) }, // gliding over the surface
  corner() { const sx = pick([-1, 1]), sz = pick([-1, 1]), turn = pick([-1, 1]) * 0.42; return { s: 9, fov: 23, path: t => { const b = Math.atan2(sx, sz) + turn * (glide(t) - 0.5); return { p: [sx * 3.9 + 6.2 * Math.sin(b), mix(3.1, 2.7, t), sz * 3.9 + 6.2 * Math.cos(b)], at: [sx * 3.5, 0.3, sz * 3.5] } } } }, // around the edge of the board
}

// The opening shot has a title at the bottom left. Many angles are tried, and the one is taken where the board and everything around it stays clear of the words, as big as possible
export function titled(boards, W, H) {
  const ring = [], skins = boards.map(b => BOARDS[b].skin), row = (x, z0, z1, y) => { for (let z = z0; z <= z1; z += 0.4) for (const s of [-1, 1]) for (const e of [-1, 1]) ring.push([s * x, y, e * z]) }
  for (let i = -4.6; i <= 4.61; i += 0.4) for (const e of [-4.6, 4.6]) for (const y of [-0.25, 0.1]) ring.push([i, y, e], [e, y, i])
  if (skins.includes(17)) row(4.6, 1.2, 4.4, 1.3); if (skins.includes(18)) for (const y of [0.9, 2]) row(6.5, 0.6, 4.6, y); if (skins.includes(19)) { row(4.7, 0, 4.8, 1); for (const y of [0.1, 0.9, 2]) row(6.6, 0.6, 3, y) }
  const wide = W / H, small = W <= 700, right = small ? 1 : (55 + Math.max(288, Math.min(377, W * 0.21)) + 21) / W, high = (small ? 170 : 255) / H, k = Math.tan(27 * Math.PI / 360) * Math.min(2.6, Math.max(1, 1.5 / wide)); let top = null, score = -1e9
  for (let n = 0; n < 260; n++) { const away = any(1, wide > 1.3 ? 1.45 : 2.2), aside = wide > 1.3 ? any(0.08, 0.22) : 0, s = SHOTS.crane(null, null, any(-0.75, 0.75), pick([-1, 1]) * any(0.16, 0.36), away); let over = 0, lost = 0
    for (const t of [0, 0.5, 1]) { const { p, at } = s.path(t), f = at.map((v, i) => v - p[i]), l = Math.hypot(...f), F = f.map(v => v / l), e = Math.hypot(F[0], F[2]), R = [-F[2] / e, 0, F[0] / e], U = [-F[1] * R[2], F[1] * 0 + e, F[1] * R[0]]
      for (const q of ring) { const d = q.map((v, i) => v - p[i]), z = d[0] * F[0] + d[1] * F[1] + d[2] * F[2], x = 0.5 + (d[0] * R[0] + d[2] * R[2]) / (z * k * wide) / 2 + aside, y = 0.5 + (d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) / (z * k) / 2
        if (x < right && y < high) over = Math.max(over, Math.min(right - x, high - y)); lost = Math.max(lost, x - 1.03, -0.03 - y, y - 1.02) } }
    const v = -over * 60 - lost * 9 - away * 2 + Math.random() * 0.15; if (v > score) { score = v; top = { ...s, aside, over } } }
  return top
}

export function createMuseum(scene, ui) { // ui: { text(title, story), veil(on) }
  let run = 0, cut = null, open = false, star = null
  const from1 = [OPENINGS, TRAPS, GAMES].map(l => bag(() => l)), shelf = bag(() => [0, 0, 0, 1, 2, 2, 2]), life = bag(() => LIFE), show = bag(() => Object.keys(BOARDS)), pair = bag(() => PAIRS), kind = bag(() => ['story', 'story', 'story', 'story', 'board', 'board', 'pieces', 'live']), wait = ms => new Promise(d => setTimeout(d, ms))
  const film = now => { if (!cut) return null; if (star?.tx !== undefined) { star.x += (star.tx - star.x) * 0.08; star.z += (star.tz - star.z) * 0.08 } const { p, at } = cut.path(Math.min(1, (now - cut.t0) / (cut.s * 1000))); return { p, at, fov: cut.fov, all: cut.all, aside: cut.aside, lens: cut.lens, focus: Math.max(0.3, Math.hypot(star.x - p[0], at[1] - p[1], star.z - p[2]) - (star.w || 0) * 0.7) } } // close-ups of one piece have a lens, sharp on the front of that piece
  function table(g, sides, colors) { scene.build('duel', colors); scene.setSeat(0, true); scene.setBoards(sides); scene.setGame(g, true); scene.setOwn(-1); scene.mark({}) }
  const few = () => { const g = newGame('duel'), at = g.at.map(() => null), P = g.at.filter(p => p && p.k !== 'p'); let id = 0; for (let n = pick([0, 0, 2, 3, 4]); n--;) { let c; do c = Math.floor(any(0, 64)); while (at[c]); at[c] = { ...pick(P), id: id++ } } return { ...g, at, last: null } }
  async function exhibit(me, first, only) {
    const what = only?.kind || (first ? 'story' : Math.random() < 0.05 ? 'life' : kind()), rare = Math.random() < 1 / 60, colors = [...pair()]; if (Math.random() < 0.5) colors.splice(0, 2, ...PAIRS[0]); if (rare || only?.rare) colors[Math.random() < 0.5 ? 0 : 1] = RAINBOW
    const a = only?.board || show(), sides = what !== 'board' && Math.random() < 0.45 ? [a, show()] : [a, a]; let g, title = '', story = '', shots
    if (what === 'story') { const [n, s, m] = only?.room !== undefined ? [...GAMES, ...TRAPS, ...OPENINGS][only.room] : from1[shelf()](); title = n; story = s; g = replay(m); shots = ['crane', pick(['curve', 'portrait']), pick(['floor', 'squad', 'sweep']), pick(['curve', 'portrait'])] }
    else if (what === 'life') { [title, story] = life(); g = few(); shots = ['crane', pick(['corner', 'tiles'])] }
    else if (what === 'board') { g = few(); shots = [pick(['tiles', 'corner']), pick(['crane', 'top']), pick(['corner', 'tiles'])] }
    else if (what === 'pieces') { g = newGame('duel'); shots = ['squad', 'curve', 'portrait', 'floor', 'curve'] }
    else { g = replay(pick(OPENINGS)[2]); for (let i = 0; i < 6 && !g.over; i++) { const n = play(g, botMove(g)); if (!n || n.over) break; g = n } shots = ['crane', 'sweep', 'portrait', 'crane'] }
    if (only?.shots) shots = only.shots
    await Promise.all([...new Set(sides)].map(scene.warm)); if (run !== me) return
    ui.veil(true); await wait(first ? 420 : 520); if (run !== me) return
    ui.text(); open = true; table(g, sides, colors); let playing = what === 'live'
    if (playing) (async () => { while (run === me && playing && !g.over) { const at = Date.now(), m = await ask(g, { ...strength(1500), style: 'Attacker' }); await wait(Math.max(0, 2300 - Date.now() + at)); if (run !== me || !playing) return; const n = play(g, m || {}) || play(g, botMove(g)); if (!n) return; g = n; if (star) { const now1 = stand(g).find(o => o.id === star.id); if (now1) { star.tx = now1.x; star.tz = now1.z } else star.lost = true } scene.setGame(g, false); scene.mark({ game: g, last: g.last }) } })()
    for (const [i, name] of shots.entries()) {
      const all = stand(g), big = all.filter(o => o.k !== 'p'), moved = all.find(o => o.cell === g.last?.to), hero = (i < 2 && moved) || pick(big.length ? big : all) || { x: 0, z: 0, h: 0.5, w: 0.3, s: 0 }
      const kind1 = all.length || !['curve', 'portrait', 'floor', 'squad'].includes(name) ? name : 'tiles'; let next = null; for (const h of [hero, ...big.filter(o => o !== hero).sort(() => Math.random() - 0.5).slice(0, 7)]) if (next = SHOTS[kind1](star = h, all)) break // the next piece, if this one stands too much in the crowd
      if (title && !i && name === 'crane') next = titled(sides, innerWidth, innerHeight); cut = next || SHOTS.sweep(star = hero, all); cut.t0 = performance.now(); cut.name = name; cut.all = name === 'crane' || name === 'top' // aside: the words stand beside the board, never on it
      if (!i) { scene.film(film); setTimeout(() => run === me && ui.veil(false), 120); if (title) setTimeout(() => run === me && ui.text(title, story), 1300) }
      if (i) ui.text()
      for (const end = cut.t0 + cut.s * 1000; performance.now() < end && !(star.lost && performance.now() > cut.t0 + 1500);) { await wait(Math.min(200, Math.max(1, end - performance.now()))); if (run !== me) return }
    }
    playing = false
  }
  return {
    get on() { return !!run }, cut: () => cut?.name,
    async start(only) { const me = run = Math.random() + 1; for (let n = 0; run === me; n++) { try { await exhibit(me, !n, only) } catch (e) { console.error('museum', e); await wait(1500) } if (only?.once) break } },
    get open() { return open }, // the stage is ours: the menu's pieces are gone
    stop() { run = 0; ui.text() }, close() { open = false; cut = null; scene.film(null) },
  }
}
