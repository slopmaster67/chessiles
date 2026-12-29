// Climb: you against the computer, on this device only. Five placement games find your rating, then every opponent is a surprise.
// Speaks the same language as a room (net.js), so the screen code is shared.
import { newGame, play, resign, botMove, seatOf } from './rules.js'
import { STYLES, strength } from './bot.js'
import { clash } from './colors.js'

export const PLACEMENT = 5
const START = 1000, STEPS = [260, 210, 160, 120, 90], K = 32, LOW = 400, HIGH = 2100, SPREAD = 250, THINK_MS = 700
const NAMES = ['Otto', 'Mira', 'Bruno', 'Pia', 'Hugo', 'Nora', 'Ivo', 'Lena', 'Rex', 'Zoe', 'Gus', 'Ada']
const any = list => list[Math.floor(Math.random() * list.length)]
export const expected = (me, foe) => 1 / (1 + 10 ** ((foe - me) / 400))
export function settle(rating, foe, score, played) { // the rating after a game: big steps while placing, small ones later
  return Math.max(100, Math.round(rating + (STEPS[played] ?? K) * (score - expected(rating, foe))))
}
export function rival(rating, played) { // placement: someone near your level. Later: anyone up to 250 above or below
  const elo = played < PLACEMENT ? rating : rating + (Math.random() * 2 - 1) * SPREAD
  return { name: any(NAMES), elo: Math.round(Math.min(HIGH, Math.max(LOW, elo)) / 10) * 10, style: any(Object.keys(STYLES)) }
}

export function climb(name, on) {
  let S; try { S = JSON.parse(localStorage.getItem('climb')) } catch {}
  if (!S?.foe) S = { rating: START, scores: [], foe: rival(START, 0), game: null, gain: 0 }
  let nick = name, mind = null, asked = -1, askedAt = 0
  const me = () => S.scores.length % 2 ^ (S.game?.over ? 1 : 0) // you start every other game; a finished one is already counted
  const keep = () => { try { localStorage.setItem('climb', JSON.stringify(S)) } catch {} }
  function show() {
    keep()
    const you = me(), seats = [0, 1].map(s => s === you ? { name: nick, color: S.color || '', on: true, taken: true, host: true } : { name: S.foe.name, color: '', on: true, taken: true })
    const v = { t: 'room', mode: 'solo', phase: S.game ? 'play' : 'lobby', game: S.game, seats, you, host: true, teams: null, clock: 0, time: null, helper: false, climb: { rating: S.rating, scores: S.scores, foe: S.foe, gain: S.gain } }
    if (clash(v, seats[1 - you].color || ['#d93a40', '#2f6ae8'][1 - you], { seat: 1 - you })) seats[1 - you].color = ['#2f6ae8', '#d93a40', '#f2b01e'].find(c => !clash(v, c, { seat: 1 - you }))
    on.room(structuredClone(v)); answer()
  }
  function set(g) {
    S.game = g
    if (g.over) { const you = S.scores.length % 2, score = g.over.team < 0 ? 0.5 : g.over.team === you ? 1 : 0, now = settle(S.rating, S.foe.elo, score, S.scores.length); S.gain = now - S.rating; S.rating = now; S.scores.push(score) }
    show()
  }
  function answer() { // the computer's turn: it thinks in the background
    const g = S.game; if (!g || g.over || seatOf(g) === me() || asked === g.n) return
    asked = g.n; askedAt = Date.now()
    const done = m => setTimeout(() => { if (S.game !== g) return; asked = -1; set(play(g, m || {}) || play(g, botMove(g))) }, Math.max(0, THINK_MS - Date.now() + askedAt))
    try {
      mind ||= new Worker(new URL('./bot.js', import.meta.url), { type: 'module' })
      mind.onmessage = e => { if (e.data.n === g.n) done(e.data.m) }; mind.onerror = () => { mind = null; done(null) }
      mind.postMessage({ g, how: { ...strength(S.foe.elo), style: S.foe.style } })
    } catch { done(null) }
  }
  queueMicrotask(() => { on.status(null); show() })
  return { send(m) {
    if (m.t === 'name') { nick = String(m.name).slice(0, 14); show() }
    if (m.t === 'color' && !S.game) { S.color = m.color; show() }
    if (m.t === 'start' && !S.game) { asked = -1; S.game = newGame('solo'); show() }
    if (m.t === 'move' && S.game && !S.game.over && seatOf(S.game) === me() && m.n === S.game.n) { const g = play(S.game, m); if (g) set(g) }
    if (m.t === 'resign' && S.game && !S.game.over) set(resign(S.game, me()))
    if (m.t === 'lobby' && S.game?.over) { S.foe = rival(S.rating, S.scores.length); S.game = null; S.gain = 0; show() }
  } }
}
