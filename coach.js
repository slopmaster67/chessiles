// Gumpherd, the white pawn who coaches. He looks at the move you are about to make and, now and then, says one thing worth knowing.
// He only speaks in solo games. Everything he says is written here, in the voice of the museum: whole sentences, one detail, then he stops.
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
// Returns { text } or null. g: the game now, m: the move, square: the name of a cell
function warning(g, m, square) {
  if (g.mode !== 'solo' || g.over || coachOff()) return null
  const seat = g.turn, foe = 1 - seat, next = commit(g, { ...m }), memo = load()
  const open = { ...next, over: null }
  if (!inCheck(open, open.turn) && !allMoves(open).length && worth(g, seat) - worth(g, foe) >= 2) { // the other king has nowhere to go and is not in check
    memo.warned.stalemate = (memo.warned.stalemate || 0) + 1; keep()
    const again = memo.warned.stalemate >= 3 ? pick(['Stalemate again. Just keep checking until it is mate.', 'Third one. Keep giving check and this stops happening.']) : ''
    return { text: [pick(['Whoa, that is stalemate. He has no moves and he is not in check, so it is a draw.', 'That leaves him no legal move and no check. Draw. Give him a square, or check him.', 'Careful, he has nowhere to go and he is not in check. That is a stalemate.']), again].filter(Boolean).join(' ') }
  }
  return null
}

// The game's own engine (bot.js) says a move is a mistake. This says why, in plain words, from what is on the board
export function why(g, m, square) {
  const seat = g.turn, foe = 1 - seat, next = commit(g, { ...m }), k = NAME[g.at[m.from].k], memo = load()
  memo.warned.hung = (memo.warned.hung || 0) + 1; keep()
  if (!next.over && allMoves(next).some(r => commit(next, { ...r }).over?.team === foe)) return pick(['That lets them play checkmate.', 'Careful, that walks into a checkmate.'])
  if (offered(g, m) >= 1.5) return pick([`Careful, your ${k} just hangs on ${square(m.to)}.`, `They take that ${k} on ${square(m.to)} for free.`, `${square(m.to)}? That ${k} is gone next move.`])
  const was = Math.max(0, ...threats(g, seat).map(x => x.worth)), after = threats(next, seat).filter(x => x.path.at(-1) !== m.to).sort((a, b) => b.worth - a.worth)[0]
  if (after && after.worth >= 3 && after.worth > was) { const at = after.path.at(-1), j = NAME[next.at[at].k]; return pick([`Your ${j} on ${square(at)} has no backup. They take it and you are down a piece.`, `Nothing is guarding your ${j} on ${square(at)}.`, `Heads up, ${square(at)} is hanging. Protect it or move it.`]) }
  return pick(['Hmm, that looks like a mistake. Have another look before you play it.', 'I would not play that one. It costs you something.'])
}

export function advise(g, m, square) { // the first warnings also say that the move can still be played
  const a = warning(g, m, square); if (!a) return a
  const w = load().warned; a.first = (w.stalemate || 0) + (w.hung || 0) <= 2; return a
}

// A thing worth knowing, brought up by the position after your move. Each one at most twice in all, and never two close together.
const TIPS = [
  { id: 'castle', when: (g, s) => g.n >= 14 && mine(g, s).some(p => p.k === 'k' && !p.m) && mine(g, s).some(p => p.k === 'r' && !p.m) && g.at.filter(p => p && 'qrbn'.includes(p.k)).length >= 8, text: ['Your king is still in the middle. Castle soon, it is a lot safer behind the pawns.', 'You have not castled yet. Do it before the position opens up.'] },
  { id: 'queen', when: (g, s) => g.n <= 12 && mine(g, s).some(p => p.k === 'q' && p.m) && mine(g, s).filter(p => 'nb'.includes(p.k) && p.m).length < 2, text: ['Queen is out early. They will chase her and gain moves, so bring the knights and bishops first.', 'Careful with the queen this early. Every time they hit her, they get a free move.'] },
  { id: 'lead', when: (g, s) => worth(g, s) - worth(g, 1 - s) >= 3 && g.at.filter(p => p && p.k !== 'k' && p.k !== 'p').length >= 6, text: ['You are up material, so trade pieces. Every trade makes your lead count for more.', 'Ahead? Offer even trades. The fewer pieces left, the bigger your edge.'] },
  { id: 'check', when: (g, s) => g.at.every(p => !p || p.s === s || p.k === 'k') && worth(g, s) >= 5 && g.at.some(p => p?.s === s && 'qr'.includes(p.k)), text: ['Lone king, so check him every move. He cannot run, and you cannot stalemate him.', 'Keep checking here. A king that has to answer a check cannot be stalemated.'] },
  { id: 'carpet', when: (g, s) => g.at.every(p => !p || p.k === 'k' || p.k === 'p' && p.s === s) && g.at.some(p => p?.k === 'p' && p.s === s) && g.n >= 30, text: ['Put your king in front of the pawn, two squares up. Then the pawn can walk in.', 'King leads, pawn follows. Once your king is in front, the other king cannot block it.'] },
  { id: 'centre', when: (g, s) => g.n >= 8 && g.n <= 14 && !mine(g, s).some(p => p.k === 'p' && p.m), text: ['No pawn in the middle yet. One there gives your bishops and knights room.', 'Try a pawn in the centre. It opens lines for your pieces.'] }
]
let lastTip = -99
export function tip(g, seat) {
  const memo = load()
  if (g.mode !== 'solo' || g.over || memo.off || g.n - lastTip < 10) return null
  const t = TIPS.find(t => (memo.seen[t.id] || 0) < 2 && t.when(g, seat)); if (!t) return null
  memo.seen[t.id] = (memo.seen[t.id] || 0) + 1; keep(); lastTip = g.n
  return pick(t.text)
}
export const newMatch = () => { lastTip = -99; const g = load().gump; if (g?.away > 0) { g.away--; keep() } }

// ---------- the hint: the game's own engine (bot.js, the one the strong opponents use) picks the move, and this says what the move does ----------
const COACH = { depth: 7, ms: 900, blur: 0, slip: 0, know: 0 } // as strong as it gets: no slips, no book, no blur
export async function suggest(g, square) { const m = await ask(g, COACH); return m ? describe(g, m, square) : null }
function describe(g, m, square) {
  const seat = g.turn, foe = 1 - seat, piece = g.at[m.from], taken = g.at[m.to], next = commit(g, { ...m }), p = NAME[piece.k], to = square(m.to), hurt = threats(g, seat).length, ahead = worth(g, seat) - worth(g, foe) >= 1.5
  let kind = 'improve'
  if (next.over?.team === seat) kind = 'mate'
  else if (taken && offered(g, m) <= -1) kind = 'win'
  else if (taken && 'qrbn'.includes(taken.k)) kind = 'trade'
  else if (m.rook) kind = 'castle'
  else if (hurt && threats(next, seat).length < hurt) kind = 'save'
  else if (inCheck(next, next.turn)) kind = 'check'
  else if ('nb'.includes(piece.k) && !piece.m) kind = 'develop'
  const WHY = { mate: 'That is mate.', win: `That wins their ${NAME[taken?.k]} for free.`, check: 'It gives check, so they have to react.', castle: 'It castles, so your king gets safe.', save: `It gets your ${p} out of trouble.`, develop: `It gets your ${p} out and playing.`, improve: `It gives your ${p} more room.`, trade: `It trades your ${p} for their ${NAME[taken?.k]}.${ahead ? ' You are ahead, so trades help.' : ''}` }
  return { from: m.from, to: m.to, move: `How about ${p} to ${to}? ${WHY[kind]}` }
}

// ---------- Gumpherd himself: whether he has met you, and whether you sent him away ----------
const me = () => (load().gump ||= { met: false, away: 0, sent: 0 })
export const gumpMet = () => me().met
export const gumpWants = () => !load().off && me().away === 0
export const gumpMeets = () => { me().met = true; keep() }
export function gumpSent() { const g = me(); g.sent++; g.away = 3; if (g.sent >= 3) load().off = true; keep() } // sent away three times: he stays away
