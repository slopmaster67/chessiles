// Your own finished games, for the museum. Kept in this browser only
import { newGame } from './rules.js'
const MOST = 21, HOW = { resign: 'resigned', time: 'ran out of time' }
export const past = () => { try { const l = JSON.parse(localStorage.getItem('games')); return Array.isArray(l) ? l.filter(e => e?.g?.at?.length === 64 && e.title) : [] } catch { return [] } }
const bare = g => { const { past, events, ...rest } = g; return { ...rest, events: [] } }
export function remember(g, before, names, colors, boards, you, mid) { // before: a moment to play on from. mid: the position half way through
  const end = g.events.find(e => HOW[e.why]), n = Math.ceil((g.n - (end ? 1 : 0)) / 2), date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), moves = n + ' moves'
  const how = g.over.team < 0 ? `It ended in a draw after ${moves}.` : end ? `${names[end.seat]} ${HOW[end.why]} after ${moves}.` : `${names[g.over.team]} won by checkmate after ${moves}.`
  const e = { title: names[0] + ' v ' + names[1], story: `Played on ${date}. ${how}`, g: bare(g), play: before && !before.over ? { g: bare(before), you } : null, mid: mid ? bare(mid) : null, you, colors, boards }
  try { localStorage.setItem('games', JSON.stringify([e, ...past()].slice(0, MOST))) } catch {}
}
