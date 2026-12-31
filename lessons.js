// What the game says to you while you play: the opening you are in, and the openings you have collected.
// Only the openings you play yourself are collected, not the ones you meet. The side that makes the move which names it gets it: Black the Caro-Kann, White the Italian.
import { named } from './book.js'

const KEY = 'openings'
let mine = null, last = '', fresh = ''
const load = () => mine ||= (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } })()
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch {} }

// every opening collected so far, the most played first
export const collected = () => Object.entries(load()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))

// g: the game after a move. byMe: I made it. watching: I am not playing in this game. who: the name of the one who made it
// Returns what to say ({ title, note }) when this move gave the game an opening name it had not had, else null
export function openingSeen(g, byMe, watching, who = 'Your opponent') {
  if (g.n <= 1) last = fresh = ''
  const name = named(g)
  if (!name || name === last) return null
  last = name
  if (watching) return { title: name, note: '' }
  if (!byMe) return { title: name, note: who + ' played it' }
  const all = load(), first = !all[name]
  all[name] ||= { n: 0, since: new Date().toISOString().slice(0, 10) }
  all[name].n++
  keep()
  return { title: name, note: first ? `New in your collection, ${Object.keys(all).length === 1 ? 'your first opening' : Object.keys(all).length + ' openings'}` : `Played ${all[name].n} times` }
}
