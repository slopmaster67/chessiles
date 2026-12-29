// When nobody touches the menu for a while: a small chess museum filmed like a car show. Famous games and openings with a short story, our boards and pieces up close, and now and then a game that goes on in the background.
import { newGame, play, botMove, boardFor } from './rules.js'
import { read } from './book.js'
import { strength, ask } from './bot.js'
import { RAINBOW } from './colors.js'
import { BOARDS } from './stuff.js'

// title, story, moves. The last move is where the picture stands still
export const ROOMS = [
  ['The Bongcloud', 'The king goes for a walk on move two. It began as a joke, until Carlsen and Nakamura both played it against each other in 2021.', 'e4 e5 Ke2 Ke7'],
  ['The Immortal Game', 'London, 1851. Anderssen gives away both rooks, a bishop and his queen, then mates with the three small pieces he has left.', 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#'],
  ['The Opera Game', 'Paris, 1858. Paul Morphy plays two noblemen in their box at the opera and wins in seventeen moves.', 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'],
  ['The Game of the Century', 'New York, 1956. Bobby Fischer is thirteen. He leaves his queen to be taken, and wins.', 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6'],
  ['Kasparov\u2019s Immortal', 'Wijk aan Zee, 1999. A rook lands on d4, and Topalov\u2019s king is chased across the whole board.', 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Nge2 Nbd7 Bh6 Bxh6 Qxh6 Bb7 a3 e5 O-O-O Qe7 Kb1 a6 Nc1 O-O-O Nb3 exd4 Rxd4 c5 Rd1 Nb6 g3 Kb8 Na5 Ba8 Bh3 d5 Qf4+ Ka7 Rhe1 d4 Nd5 Nbxd5 exd5 Qd6 Rxd4'],
  ['Deep Blue', 'New York, 1997. A computer wins a match against the world champion for the first time. The last game takes nineteen moves.', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Ng5 Ngf6 Bd3 e6 N1f3 h6 Nxe6 Qe7 O-O fxe6 Bg6+ Kd8 Bf4 b5 a4 Bb7 Re1 Nd5 Bg3 Kc8 axb5 cxb5 Qd3 Bc6 Bf5 exf5 Rxe7 Bxe7 c4'],
  ['L\u00e9gal\u2019s Mate', 'White gives up the queen on move five. Take her, and it is mate two moves later.', 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#'],
  ['Scholar\u2019s Mate', 'Four moves, one queen, one bishop. Everybody falls for it exactly once.', 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'],
  ['Fool\u2019s Mate', 'The fastest checkmate there is. Black needs two moves, and a lot of help.', 'f3 e5 g4 Qh4#'],
  ['The Sicilian Najdorf', 'One small pawn step to a6. Fischer and Kasparov built whole careers on it.', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['The Queen\u2019s Gambit', 'White offers a pawn to own the middle. Hundreds of years old, and once a television star.', 'd4 d5 c4'],
  ['The Ruy Lopez', 'Named after a Spanish priest who wrote about it in 1561. Still one of the great tests in chess.', 'e4 e5 Nf3 Nc6 Bb5'],
  ['The Fried Liver', 'A knight jumps into f7 and drags the king out into the open. It is as rude as it sounds.', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7'],
  ['The King\u2019s Gambit', 'Give a pawn, open the f-file, attack. The romantic way to start a game.', 'e4 e5 f4 exf4 Nf3'],
  ['The London System', 'The same calm setup against almost everything. Loved by those who play it.', 'd4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg3 O-O'],
  ['The French Defence', 'Solid, stubborn, and one bishop on c8 that waits all game for a way out.', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5'],
]
export function replay(moves) { let g = newGame('duel'); for (const t of moves.split(' ')) { const m = read(g, t), n = m && play(g, m); if (!n) throw Error('not a legal move: ' + t); g = n } return g }

const any = (a, b) => a + Math.random() * (b - a), pick = l => l[Math.floor(Math.random() * l.length)], TALL = { p: 0.91, r: 1, n: 1.21, b: 1.33, q: 1.47, k: 1.78 }, WIDTH = { p: 0.31, r: 0.38, n: 0.38, b: 0.38, q: 0.38, k: 0.38 }
const PAIRS = [['#2f6ae8', '#d93a40'], ['#ffffff', '#1c2028'], ['#f2e6d0', '#5a3420'], ['#ffcf24', '#1c2028'], ['#12b5a5', '#eb7610'], ['#ffffff', '#2f6ae8'], ['#ff7ab8', '#6a7bf2'], ['#8ad13a', '#8a4fe0'], ['#e9edf3', '#d93a40'], ['#ffffff', '#12b168']]
const bag = make => { let l = [], last; return () => { if (!l.length) { l = [...make()].sort(() => Math.random() - 0.5); if (l.length > 1 && l.at(-1) === last) l.unshift(l.pop()) } return last = l.pop() } } // everything once before anything twice
const soft = t => t * t * (3 - 2 * t), glide = t => t * 0.72 + soft(t) * 0.28, mix = (a, b, t) => a + (b - a) * t

// ---------- shots: each gives, for t from 0 to 1, where the camera is, what it looks at and what is sharp ----------
export function stand(g) { const C = boardFor('duel').cells; return g.at.flatMap((p, i) => p ? [{ k: p.k, s: p.s, id: p.id, x: C[i].mid[0], z: C[i].mid[1], h: TALL[p.k], w: WIDTH[p.k], cell: i }] : []) }
function free(path, hero, all) { // does the camera stay out of the pieces, and can it see the hero?
  let worst = 9; for (const t of [0, 0.25, 0.5, 0.75, 1]) { const { p, at } = path(t); for (const o of all) { if (o === hero) continue
    const dx = at[0] - p[0], dz = at[2] - p[2], l = Math.hypot(dx, dz) || 1, u = Math.max(0, Math.min(1, ((o.x - p[0]) * dx + (o.z - p[2]) * dz) / (l * l))), y = p[1] + (at[1] - p[1]) * u, side = Math.hypot(p[0] + dx * u - o.x, p[2] + dz * u - o.z) - o.w; if (y < o.h + 0.1) worst = Math.min(worst, u < 0.02 ? side - 0.25 : side - 0.12) } }
  return worst }
const LOOKS1 = [[0, 0], [-0.18, 0], [0.18, 0], [0, 0.2], [0, -0.2], [-0.1, 0.1], [0.1, -0.1]]
function middle(p, at, fov, all) { // what stands in the middle of the picture: for seven spots, the first piece hit and how far it is
  const k = Math.tan(fov * Math.PI / 360), d = at.map((v, i) => v - p[i]), l = Math.hypot(...d), f = d.map(v => v / l), e = Math.hypot(f[0], f[2]), side = [-f[2] / e, f[0] / e]
  return LOOKS1.flatMap(([u, v]) => { const D = [f[0] + side[0] * u * k * 1.78, f[1] + v * k, f[2] + side[1] * u * k * 1.78], A = D[0] ** 2 + D[2] ** 2; let near = 99, who = null; for (const o of all) { const X = p[0] - o.x, Z = p[2] - o.z, w = o.w * 0.72, B = X * D[0] + Z * D[2], q = B * B - A * (X * X + Z * Z - w * w); if (q < 0) continue; const r = (-B - Math.sqrt(q)) / A, y = p[1] + D[1] * r; if (r > 0.2 && y > 0 && y < o.h && r < near) { near = r; who = o } } return who ? [{ who, near }] : [] })
}
const steered = (s, all) => { // autofocus: measured at a few moments of the shot, and moving softly from one to the next
  const N = 16, keys = Array.from({ length: N + 1 }, (_, i) => { const { p, at } = s.path(i / N), l = middle(p, at, s.fov, all).map(h => h.near).sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0 }); let last = keys.find(Boolean) || 6; for (let i = 0; i <= N; i++) last = keys[i] ||= last
  const path = s.path; return { ...s, path: t => { const x = Math.min(N - 1e-6, t * N), i = Math.floor(x); return { ...path(t), focus: mix(keys[i], keys[i + 1], soft(x - i)) } } }
}
function owned1(s, hero, all) { // how much of what stands in the middle of the picture is the hero: 1 is all of it. The worst moment of the shot counts
  let worst = 1; for (const t of [0, 0.33, 0.67, 1]) { const { p, at } = s.path(t), l = middle(p, at, s.fov, all), mine = l.filter(h => h.who === hero).length; worst = Math.min(worst, mine < 3 ? 0 : mine / l.length) } return worst }
const best = (make, hero, all, n = 90) => { let top = null, score = -9; for (let i = 0; i < n; i++) { const s = make(), v = Math.min(0.35, free(s.path, hero, all)) + (hero ? owned1(s, hero, all) : 0) + Math.random() * 0.05; if (v > score) { score = v; top = s; top.clean = !hero || v > 0.72 } } return top.clean ? top : null } // null: nobody can see this piece properly from there
const around = (h, r, a, y) => [h.x + r * Math.sin(a), y, h.z + r * Math.cos(a)]
export const SHOTS = {
  curve(h, all) { return best(() => { const a = any(0, 6.28), turn = pick([-1, 1]) * any(0.4, 0.62), r = any(2.7, 3.3), up = Math.random() < 0.7, off = any(-0.13, 0.13); return { s: 8.5, fov: 15, lens: 1, path: t => { const e = glide(t), k = up ? e : 1 - e, b = a + turn * (e - 0.5), y = mix(h.h * 0.2, h.h * 0.82, k); return { p: around(h, r, b, y + mix(0.3, 0.62, k)), at: [h.x + off * Math.cos(b), y, h.z - off * Math.sin(b)], sharp: h.w * 0.7 } } } }, h, all) }, // up or down along the curves of one piece
  portrait(h, all) { return best(() => { const a = any(0, 6.28), turn = pick([-1, 1]) * any(0.22, 0.4), r = any(4.6, 5.6), off = pick([-1, 1]) * any(0.08, 0.21); return { s: 8, fov: 17, lens: 0.8, path: t => { const e = glide(t), b = a + turn * (e - 0.5); return { p: around(h, r - 0.5 * e, b, h.h * 0.62 + 0.55), at: [h.x + off * Math.cos(b), h.h * 0.55, h.z - off * Math.sin(b)], sharp: h.w * 0.7 } } } }, h, all) }, // the whole piece, a little to one side
  floor(h, all) { return best(() => { const a = any(0, 6.28), run = pick([-1, 1]) * any(0.8, 1.3), r = any(3.6, 4.6); return { s: 8, fov: 21, lens: 0.85, path: t => { const e = (glide(t) - 0.5) * run, p = around(h, r, a, mix(0.16, 0.26, t)); return { p: [p[0] + e * Math.cos(a), p[1], p[2] - e * Math.sin(a)], at: [h.x + e * 0.35 * Math.cos(a), h.h * 0.52, h.z - e * 0.35 * Math.sin(a)], sharp: h.w * 0.7 } } } }, h, all) }, // low, right above the squares
  squad(h, all) { // along a whole row, the focus goes with it. Whoever is not in the row must not stand between
    const rows = new Map(); for (const o of all) { const k = o.s + '_' + o.z; rows.set(k, [...(rows.get(k) || []), o]) } const long = [...rows.values()].filter(r => r.length > 2 && Math.abs(r[0].x - r.at(-1).x) > 2.5); let top = null, score = 0.02
    for (let n = 0; n < 90 && long.length; n++) { const row = pick(long).sort((a, b) => a.x - b.x), side = pick([-1, 1]), z = row[0].z, out = pick([-1, 1]), line = side > 0 ? [...row].reverse() : row, far = line.at(-1), near = line[0], deep = any(2.4, 3.8), high = any(1.3, 2.3), others = all.filter(o => o.z !== z)
      const s = { s: 9, fov: 20, lens: 0.5, path: t => { const p = [near.x + side * 4.6 - side * t * 0.35, high + 0.25 * t, z + out * deep], e = 0.12 + 0.76 * soft(Math.max(0, Math.min(1, (t - 0.12) / 0.76))); return { p, at: [mix(near.x, far.x, e), 0.62, z] } } }
      let v = 9; for (const t of [0, 0.25, 0.5, 0.75, 1]) { const { p, at } = s.path(t), dx = at[0] - p[0], dz = at[2] - p[2], l = Math.hypot(dx, dz); for (const o of others) { const u = ((o.x - p[0]) * dx + (o.z - p[2]) * dz) / (l * l); if (u > 0 && u < 0.86) v = Math.min(v, Math.abs((o.x - p[0]) * dz - (o.z - p[2]) * dx) / l - o.w * 0.72 - 0.17 * l * u * 0.55) } }
      if (v > score) { score = v; top = s } if (v > 0.25) break }
    return top && steered(top, all) },
  crane(h) { const a = any(-0.5, 0.5), turn = pick([-1, 1]) * any(0.25, 0.4); return { s: 10, fov: 27, lens: 0.22, path: t => { const e = glide(t), b = a + turn * (e - 0.5), up = mix(0.92, 0.7, e), r = mix(18.4, 17, e); return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [0, 0.1, 0.25], focus: r - 0.5 } } } }, // all of it, from above
  sweep(h, all) { let top = null, score = -9; for (let i = 0; i < 60; i++) { const s = SHOTS.sweep1(h), v = Math.min(0.3, free(s.path, h, all)) + Math.random() * 0.05; if (v > score) { score = v; top = s } } return top },
  sweep1(h) { const up = any(0.3, 0.46), a = any(0, 6.28), turn = pick([-1, 1]) * any(0.3, 0.5); return { s: 9, fov: 22, lens: 0.6, path: t => { const e = glide(t), b = a + turn * (e - 0.5), r = 11.5; return { p: [r * Math.cos(up) * Math.sin(b), r * Math.sin(up), r * Math.cos(up) * Math.cos(b)], at: [h.x * 0.8, 0.5, h.z * 0.8], sharp: 0.3, on: [h.x, h.h * 0.6, h.z] } } } }, // from the side, over the whole field to one piece
  top() { const a = any(0, 1.5); return { s: 8, fov: 33, lens: 0, path: t => { const b = a + 0.3 * glide(t); return { p: [0.02 * Math.sin(b), 21.5 - t, 0.02 * Math.cos(b)], at: [0, 0, 0], focus: 21 } } } }, // straight down
  tiles(h, all) { return best(() => { const x = any(-2.6, 2.6), z = any(-2.6, 2.6), a = any(0, 6.28), run = pick([-1, 1]) * any(1, 1.7); return { s: 9, fov: 23, lens: 1, path: t => { const e = (glide(t) - 0.5) * run, X = x + e * Math.cos(a), Z = z - e * Math.sin(a); return { p: [X + 3.3 * Math.sin(a), 1.7, Z + 3.3 * Math.cos(a)], at: [X, 0, Z], sharp: 0 } } } }, null, all) }, // gliding over the surface
  corner() { const sx = pick([-1, 1]), sz = pick([-1, 1]), turn = pick([-1, 1]) * 0.42; return { s: 9, fov: 23, lens: 0.7, path: t => { const b = Math.atan2(sx, sz) + turn * (glide(t) - 0.5); return { p: [sx * 3.9 + 6.2 * Math.sin(b), mix(3.1, 2.7, t), sz * 3.9 + 6.2 * Math.cos(b)], at: [sx * 3.5, 0.3, sz * 3.5], sharp: 0.45 } } } }, // around the edge of the board
}

export function createMuseum(scene, ui) { // ui: { text(title, story), veil(on) }
  let run = 0, cut = null, open = false, star = null
  const room = bag(() => ROOMS), show = bag(() => Object.keys(BOARDS)), pair = bag(() => PAIRS), kind = bag(() => ['story', 'story', 'story', 'story', 'board', 'board', 'pieces', 'live']), wait = ms => new Promise(d => setTimeout(d, ms))
  const film = now => { if (!cut) return null; if (star?.tx !== undefined) { star.x += (star.tx - star.x) * 0.08; star.z += (star.tz - star.z) * 0.08 } const t = Math.min(1, (now - cut.t0) / (cut.s * 1000)), { p, at, focus, sharp = 0, on = at } = cut.path(t); return { p, at, fov: cut.fov, lens: cut.lens, all: cut.all, aside: cut.aside, focus: focus ?? Math.max(0.3, Math.hypot(on[0] - p[0], on[1] - p[1], on[2] - p[2]) - sharp) } }
  function table(g, sides, colors) { scene.build('duel', colors); scene.setSeat(0, true); scene.setBoards(sides); scene.setGame(g, true); scene.setOwn(-1); scene.mark({}) }
  const few = () => { const g = newGame('duel'), at = g.at.map(() => null), P = g.at.filter(p => p && p.k !== 'p'); let id = 0; for (let n = pick([0, 0, 2, 3, 4]); n--;) { let c; do c = Math.floor(any(0, 64)); while (at[c]); at[c] = { ...pick(P), id: id++ } } return { ...g, at, last: null } }
  async function exhibit(me, first, only) {
    const what = only?.kind || (first ? 'story' : kind()), rare = Math.random() < 1 / 60, colors = [...pair()]; if (Math.random() < 0.5) colors.splice(0, 2, ...PAIRS[0]); if (rare || only?.rare) colors[Math.random() < 0.5 ? 0 : 1] = RAINBOW
    const a = only?.board || show(), sides = what !== 'board' && Math.random() < 0.45 ? [a, show()] : [a, a]; let g, title = '', story = '', shots
    if (what === 'story') { const [n, s, m] = only?.room !== undefined ? ROOMS[only.room] : room(); title = n; story = s; g = replay(m); shots = ['crane', pick(['curve', 'portrait']), pick(['floor', 'squad', 'sweep']), pick(['curve', 'portrait'])] }
    else if (what === 'board') { g = few(); shots = [pick(['tiles', 'corner']), pick(['crane', 'top']), pick(['corner', 'tiles'])] }
    else if (what === 'pieces') { g = newGame('duel'); shots = ['squad', 'curve', 'portrait', 'floor', 'curve'] }
    else { g = replay(pick(ROOMS.filter(r => !r[2].includes('#')))[2]); for (let i = 0; i < 6 && !g.over; i++) { const n = play(g, botMove(g)); if (!n || n.over) break; g = n } shots = ['crane', 'sweep', 'portrait', 'crane'] }
    if (only?.shots) shots = only.shots
    await Promise.all([...new Set(sides)].map(scene.warm)); if (run !== me) return
    ui.veil(true); await wait(first ? 420 : 520); if (run !== me) return
    ui.text(); open = true; table(g, sides, colors); let playing = what === 'live'
    if (playing) (async () => { while (run === me && playing && !g.over) { const at = Date.now(), m = await ask(g, { ...strength(1500), style: 'Attacker' }); await wait(Math.max(0, 2300 - Date.now() + at)); if (run !== me || !playing) return; const n = play(g, m || {}) || play(g, botMove(g)); if (!n) return; g = n; if (star) { const now1 = stand(g).find(o => o.id === star.id); if (now1) { star.tx = now1.x; star.tz = now1.z } else star.lost = true } scene.setGame(g, false); scene.mark({ game: g, last: g.last }) } })()
    for (const [i, name] of shots.entries()) {
      const all = stand(g), big = all.filter(o => o.k !== 'p'), moved = all.find(o => o.cell === g.last?.to), hero = (i < 2 && moved) || pick(big.length ? big : all) || { x: 0, z: 0, h: 0.5, w: 0.3, s: 0 }
      const kind1 = all.length || !['curve', 'portrait', 'floor', 'squad'].includes(name) ? name : 'tiles'; let next = null; for (const h of [hero, ...big.filter(o => o !== hero).sort(() => Math.random() - 0.5).slice(0, 7)]) if (next = SHOTS[kind1](star = h, all)) break // the next piece, if this one stands too much in the crowd
      cut = next || SHOTS.sweep(star = hero, all); cut.t0 = performance.now(); cut.name = name; cut.all = name === 'crane' || name === 'top'; cut.aside = title && !i ? 0.13 : 0 // the words stand beside the board, never on it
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
