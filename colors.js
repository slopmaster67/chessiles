// Player and team colours: the defaults, and the rules for picked ones.
import { MODES, armyOf } from './rules.js'
const NAMED = { Red: '#d93a40', Blue: '#2f6ae8', Yellow: '#f2b01e', Green: '#23845a', Orange: '#eb7610', Aqua: '#10a9eb', Pink: '#ff7ab8', Purple: '#8a4fe0', Brown: '#8b5a2b', Black: '#1c2028', White: '#ffffff', Grey: '#8d939e', Lime: '#8ad13a' }
export const SPARE = Object.entries(NAMED).filter(([n]) => n !== 'Grey').map(e => e[1])
const PALETTE = ['Red', 'Blue', 'Yellow', 'Green'] // by player, or by team when there are teams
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
// who already has a colour this close: a name, or null if it is free
export function clash(v, hex, { seat = -1, team = -1 }) {
  if (gap(hex, NAMED.Grey) < 34) return 'a fallen army'
  if (team >= 0) return gap(hex, teamColor(v, 1 - team)) < 48 ? teamName(v, 1 - team) : null
  const s = v.seats.findIndex((_, i) => i !== seat && gap(hex, seatColor(v, i)) < 48)
  return s < 0 ? null : seatName(v, s)
}
