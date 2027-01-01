// Player and team colours: the defaults, and the rules for picked ones.
import { MODES, armyOf } from './rules.js'
export const RAINBOW = '#fe4f9f' // not a paint but a sign: pieces and chips of this colour show all of them
export const GLOOM = '#17141b', RIFT = '#2a0f5c', SILVER = '#aeb6c2', GOLD = '#d9a62e' // the same for Nondescript, smoke with an ember in it, and for Chessiles Advanced AI, a hole in space
export const METALS = { [SILVER]: '#f8f8f7', [GOLD]: '#ffdc84' } // pieces of real metal: what stands for them, and the metal itself
export const LOOKS = { [RAINBOW]: ['rainbow', 'Rainbow pieces'], [GLOOM]: ['gloom', 'Smoke pieces'], [RIFT]: ['rift', 'Rift pieces'], [SILVER]: ['silver', 'Silver pieces'], [GOLD]: ['gold', 'Gold pieces'] } // won from who wears them, the metals with enough wins
const NAMED = { Red: '#d93a40', Blue: '#2f6ae8', Yellow: '#ffcf24', Green: '#12b168', Orange: '#eb7610', Aqua: '#10a9eb', Pink: '#ff7ab8', Purple: '#8a4fe0', Brown: '#8b5a2b', Black: '#1c2028', White: '#ffffff', Grey: '#8d939e', Lime: '#8ad13a' }
const NICE = ['#d93a40', '#2f6ae8', '#ffcf24', '#12b168', '#eb7610', '#10a9eb', '#ff7ab8', '#8a4fe0', '#12b5a5', '#e2447f', '#6a7bf2', '#8ad13a', '#b98aff', '#ff8f6b'] // what the computer players wear
const PALETTE = ['Blue', 'Red', 'Yellow', 'Green'] // you blue, the other side red. By player, or by team when there are teams
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const gap = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }
export const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c)
export const nameFor = hex => Object.keys(NAMED).sort((a, b) => gap(NAMED[a], hex) - gap(NAMED[b], hex))[0]
export const textOn = hex => { const [r, g, b] = rgb(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 120 ? '#1c2028' : '#fff' }
// v: { mode, seats, teams } as the room sends it, or just { mode }
export const isTeams = mode => new Set(MODES[mode].teams).size < MODES[mode].teams.length
export const teamColor = (v, t) => v.teams?.[t]?.color || NAMED[PALETTE[t]]
export const seatColor = (v, s) => isTeams(v.mode) ? teamColor(v, MODES[v.mode].teams[s]) : v.seats?.[s]?.color || NAMED[PALETTE[s]]
export const seatName = (v, s) => { // what a player without a name is called: Red, or Red 1 and Red 2 in a team
  const T = MODES[v.mode].teams
  return v.seats?.[s]?.name || nameFor(seatColor(v, s)) + (isTeams(v.mode) ? ' ' + T.slice(0, s + 1).filter(t => t === T[s]).length : '')
}
export const teamName = (v, t) => v.teams?.[t]?.name.trim() || 'Team ' + nameFor(teamColor(v, t))
export const armyColors = v => MODES[v.mode].armies ? [0, 1].map(t => teamColor(v, t)) : MODES[v.mode].teams.map((_, s) => seatColor(v, s))
// Colours compared the way eyes do (OKLab): lightness 0..1, strength, and hue in degrees.
const seen = hex => {
  const [r, g, b] = rgb(hex).map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  const x = 1.978 * l - 2.4286 * m + 0.4506 * s, y = 0.0259 * l + 0.7828 * m - 0.8087 * s
  return { L: 0.2105 * l + 0.7936 * m - 0.0041 * s, C: Math.hypot(x, y), x, y, h: Math.atan2(y, x) * 180 / Math.PI }
}
const turn = (a, b) => { const d = Math.abs(a.h - b.h) % 360; return d > 180 ? 360 - d : d }
export const near = (a, b) => { const p = seen(a), q = seen(b); return Math.hypot(p.L - q.L, p.x - q.x, p.y - q.y) < 0.11 || (Math.min(p.C, q.C) > 0.06 && turn(p, q) < 27 && Math.abs(p.L - q.L) < 0.17) } // easy to mix up: red and orange are fine, red and a pinkish red of the same tone are not
export function freeColor(others, rnd = Math.random) { // a nice colour nobody mixes up with the ones in use, mostly from the other side of the colour wheel
  const ok = NICE.filter(c => !others.some(o => near(c, o))), from = ok.length ? ok : NICE
  const w = from.map(c => 0.06 + Math.min(1, ...others.map(o => { const p = seen(c), q = seen(o); return Math.min(p.C, q.C) < 0.06 ? 0.6 : (turn(p, q) / 180) ** 2 }))) // a plain grey or white goes with anything
  let r = rnd() * w.reduce((a, b) => a + b, 0); return from[Math.max(0, w.findIndex(x => (r -= x) < 0))]
}
const bot = s => !(s.taken ?? s.token) || !!s.yields // the computer changes its colour when yours comes close
export const botTeam = (v, t) => !!v.seats && v.seats.every((s, i) => MODES[v.mode].teams[i] !== t || bot(s))
// who already has a colour this close: a name, or null if it is free
export function clash(v, hex, { seat = -1, team = -1 }) {
  if (gap(hex, NAMED.Grey) < 34) return 'a fallen army'
  if (team >= 0) return !botTeam(v, 1 - team) && gap(hex, teamColor(v, 1 - team)) < 48 ? teamName(v, 1 - team) : null
  const s = v.seats.findIndex((x, i) => i !== seat && !bot(x) && gap(hex, seatColor(v, i)) < 48)
  return s < 0 ? null : seatName(v, s)
}
