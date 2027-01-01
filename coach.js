// Gumpherd, the white pawn who coaches. He looks at the move you are about to make and, now and then, says one thing worth knowing.
// He only speaks in solo games, and not often. He points at what to look for, in one normal sentence, and never says which move to play.
// UNREVIEWED: every line below is new wording, and the positions that bring each one up are new rules. The owner reads them before they stay.
import { commit, allMoves, inCheck, threats, offered, VALUE } from './rules.js'
import { ask } from './bot.js'

const KEY = 'coach', NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
let mem = null
const load = () => mem ||= (() => { try { return { off: false, seen: {}, warned: {}, ...JSON.parse(localStorage.getItem(KEY)) } } catch { return { off: false, seen: {}, warned: {} } } })()
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch {} }
export const coachOff = () => load().off
export const setCoach = on => { load().off = !on; keep() }

const pick = list => list[Math.floor(Math.random() * list.length)]
const mine = (g, seat) => g.at.filter(p => p?.s === seat)
const worth = (g, seat) => mine(g, seat).reduce((a, p) => a + (p.k === 'k' ? 0 : VALUE[p.k]), 0)

// The move that is about to be made: would it end the game in a stalemate you were winning, or leave something to be taken for nothing?
// Returns { text } or null. g: the game now, m: the move
function warning(g, m) {
  if (g.mode !== 'solo' || g.over || coachOff()) return null
  const seat = g.turn, foe = 1 - seat, next = commit(g, { ...m }), memo = load()
  const open = { ...next, over: null }
  if (!inCheck(open, open.turn) && !allMoves(open).length && worth(g, seat) - worth(g, foe) >= 2) { // the other king has nowhere to go and is not in check
    memo.warned.stalemate = (memo.warned.stalemate || 0) + 1; keep()
    return { text: pick(['That move is a stalemate, so the game would be a draw.', 'Your opponent would have no legal move left, and that makes it a draw.']) + (memo.warned.stalemate >= 3 ? ' Giving check every move avoids it.' : '') }
  }
  return null
}

// The game's own engine (bot.js) says a move is a mistake. This says why, in plain words, from what is on the board
export function why(g, m) {
  const seat = g.turn, foe = 1 - seat, next = commit(g, { ...m }), memo = load()
  memo.warned.hung = (memo.warned.hung || 0) + 1; keep()
  if (!next.over && allMoves(next).some(r => commit(next, { ...r }).over?.team === foe)) return 'Look at the checks your opponent has after that move.'
  if (offered(g, m) >= 1.5) return `Look at what can capture your ${NAME[g.at[m.from].k]} after that move.`
  const was = Math.max(0, ...threats(g, seat).map(x => x.worth)), after = threats(next, seat).filter(x => x.path.at(-1) !== m.to).sort((a, b) => b.worth - a.worth)[0]
  if (after && after.worth >= 3 && after.worth > was) return `That move leaves your ${NAME[next.at[after.path.at(-1)].k]} without protection.`
  return pick(['Look at your opponent\'s best reply before you play that.', 'Take another look at that move, your opponent has a strong answer.'])
}

export function advise(g, m) { // the first warnings also say that the move can still be played
  const a = warning(g, m); if (!a) return a
  const w = load().warned; a.first = (w.stalemate || 0) + (w.hung || 0) <= 2; return a
}

// A thing worth knowing, brought up by the position after your move. Each one at most twice in all.
const TIPS = [
  { id: 'castle', when: (g, s) => g.n >= 14 && mine(g, s).some(p => p.k === 'k' && !p.m) && mine(g, s).some(p => p.k === 'r' && !p.m) && g.at.filter(p => p && 'qrbn'.includes(p.k)).length >= 8, text: ['It is a good time to castle, your king is still in the middle.'] },
  { id: 'queen', when: (g, s) => g.n <= 12 && mine(g, s).some(p => p.k === 'q' && p.m) && mine(g, s).filter(p => 'nb'.includes(p.k) && p.m).length < 2, text: ['Try to bring out your knights and bishops before you move the queen again.'] },
  { id: 'lead', when: (g, s) => worth(g, s) - worth(g, 1 - s) >= 3 && g.at.filter(p => p && p.k !== 'k' && p.k !== 'p').length >= 6, text: ['You have more pieces than your opponent, so even trades are good for you now.'] },
  { id: 'check', when: (g, s) => g.at.every(p => !p || p.s === s || p.k === 'k') && worth(g, s) >= 5 && g.at.some(p => p?.s === s && 'qr'.includes(p.k)), text: ['Keep giving check while you bring your king closer, that way it cannot end in a stalemate.'] },
  { id: 'carpet', when: (g, s) => g.at.every(p => !p || p.k === 'k' || p.k === 'p' && p.s === s) && g.at.some(p => p?.k === 'p' && p.s === s) && g.n >= 30, text: ['Walk your king in front of the pawn first, then push the pawn.'] },
  { id: 'centre', when: (g, s) => g.n >= 8 && g.n <= 14 && !mine(g, s).some(p => p.k === 'p' && p.m), text: ['Try to get a pawn into the center, it gives your bishops and knights more room.'] }
]
export function tip(g, seat) {
  const memo = load()
  if (g.mode !== 'solo' || g.over || memo.off) return null
  if (inCheck(g, seat) || threats(g, 1 - seat).length) return null // a check to answer or a piece to win comes before good advice
  const t = TIPS.find(t => (memo.seen[t.id] || 0) < 2 && t.when(g, seat)); if (!t) return null
  memo.seen[t.id] = (memo.seen[t.id] || 0) + 1; keep()
  return pick(t.text)
}
export const newMatch = () => { const g = load().gump; if (g?.away > 0) { g.away--; keep() } }

// ---------- the pointer: the game's own engine (bot.js, the one the strong opponents use) finds the best move, and this says what to look for. Never the move itself ----------
const COACH = { depth: 7, ms: 900, blur: 0, slip: 0, know: 0 } // as strong as it gets: no slips, no book, no blur
export async function pointer(g) { const m = await ask(g, COACH); return m ? idea(g, m) : null }
const wins = (g, m) => !!g.at[m.to] && 'qrbn'.includes(g.at[m.to].k) && offered(g, m) <= -1
export function idea(g, m) { // null: nothing worth interrupting you for
  const seat = g.turn, piece = g.at[m.from], taken = g.at[m.to], next = commit(g, { ...m })
  if (next.over?.team === seat) return 'You have a checkmate in this position.'
  if (wins(g, m)) return pick(['Look for a piece your opponent left unprotected.', 'There is a safe capture for you in this position.'])
  if (!next.over && inCheck(next, next.turn) && allMoves(next).every(r => { const then = commit(next, { ...r }); return !then.over && allMoves(then).some(x => wins(then, x)) })) return 'Look for a king check that leads to a safe piece capture.'
  if (m.promo) return 'One of your pawns is ready to become a queen.'
  if (m.rook) return 'This is a good moment to castle.'
  const hurt = threats(g, seat).length; if (hurt && threats(next, seat).length < hurt) return 'One of your pieces is under attack, so look for a way to save it.'
  if (taken && 'qrbn'.includes(taken.k) && worth(g, seat) - worth(g, 1 - seat) >= 1.5) return 'You are ahead, so look for an even trade.'
  if ('nb'.includes(piece.k) && !piece.m) return 'Look for a good square for a knight or bishop that has not moved yet.'
  return null
}

// ---------- Gumpherd himself: whether he has met you, and whether you sent him away ----------
const me = () => (load().gump ||= { met: false, away: 0, sent: 0 })
export const gumpMet = () => me().met
export const gumpWants = () => !load().off && me().away === 0
export const gumpMeets = () => { me().met = true; keep() }
export function gumpSent() { const g = me(); g.sent++; g.away = 3; if (g.sent >= 3) load().off = true; keep() } // sent away three times: he stays away
