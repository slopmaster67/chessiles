// One position a day, the same for everybody: the end of a famous game, a mate in one or two moves. test.mjs proves every one of them
import { newGame, play } from './rules.js'
import { read } from './book.js'
import { TRAPS, GAMES, MODERN, OPENINGS, FACTS } from './exhibits.js'
const TWO = ['The Opera Game', 'Réti v Tartakower', 'The Evergreen Game', 'Greco’s Mate', 'The Polish Immortal', 'Edward Lasker v Thomas', 'The Peruvian Immortal', 'Légal’s Mate', 'The Immortal Game'], ONE = ['Carlsen at 13', 'The Budapest Trap', 'xQc v MoistCr1tikal', 'The Blackburne Shilling Gambit', 'Carlsen v Bill Gates', 'The Caro-Kann Smothered Mate', 'Scholar’s Mate', 'Fool’s Mate', 'Copycat']
export const ALL = TWO.flatMap((t, i) => [t, ONE[i]]) // hard and easy take turns
const DAY = 864e5
export const today = () => Math.floor(Date.now() / DAY) // the same moment everywhere, so a shared link always means the same position
export const steps = moves => { let g = newGame('duel'); return [g, ...moves.replace(/=$/, '').split(' ').map(t => g = play(g, read(g, t)))] }
export function daily(day = today()) { // { title, moves: how many you have, g, you }
  const title = ALL[day % ALL.length], line = steps([OPENINGS, TRAPS, GAMES, MODERN, FACTS].flat().find(e => e[0] === title)[2]), moves = TWO.includes(title) ? 2 : 1, g = line.at(-2 * moves)
  return { title, day, moves, g, you: g.turn }
}
export const dateOf = day => new Date(day * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const saved = () => { try { return JSON.parse(localStorage.getItem('daily')) || {} } catch { return {} } }
export const tried = () => saved().day === today() ? saved() : null // { day, ok, secs }
export function note(day, more) { const s = saved(); try { localStorage.setItem('daily', JSON.stringify({ ...(s.day === day ? s : {}), day, ...more })) } catch {} }
