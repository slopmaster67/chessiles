// Climb: you against the computer, on this device only. Five placement games find your rating, then every opponent is a surprise.
// Speaks the same language as a room (net.js), so the screen code is shared.
import { newGame, play, resign, botMove, seatOf, MEET, bend, commit, attackersOf } from './rules.js'
import { STYLES, strength, ask, worst } from './bot.js'
import { freeColor, near, RAINBOW, GLOOM, RIFT } from './colors.js'
import { botName } from './names.js'
import { rivalSetup, setup, offers, owned } from './stuff.js'

export const PLACEMENT = 5
const START = 1000, STEPS = [260, 210, 160, 120, 90], K = 32, LOW = 500, HIGH = 2100, SPREAD = 250, THINK_MS = 700
const any = list => list[Math.floor(Math.random() * list.length)]
export const expected = (me, foe) => 1 / (1 + 10 ** ((foe - me) / 400))
export function settle(rating, foe, score, played) { // the rating after a game: big steps while placing, small ones later
  return Math.max(100, Math.round(rating + (STEPS[played] ?? K) * (score - expected(rating, foe))))
}
export const jerome = () => ({ name: 'Jerome Winston', color: RAINBOW, elo: 9999, style: 'Chessiles Master', boss: true, legend: true, tag: '???', setup: { board: 'checker', effect: 'hole' } })
export const nondescript = () => ({ name: 'Nondescript', color: GLOOM, elo: 0, style: '', boss: true, worst: true, unrated: true, tag: '???', setup: { board: 'gloom', effect: '' } }) // the best pieces there are, and the worst moves
export const machine = () => ({ name: 'Chessiles Advanced AI', color: RIFT, elo: 400, style: 'Wildcard', boss: true, bends: 0.12, unrated: true, tag: '', setup: { board: 'rift', effect: 'hole' } }) // plays like a beginner and bends the rules. bends: how often
const trick1 = g => { for (let i = 0; i < 8; i++) { const b = bend(g); if (!b || !g.at[b.to]) return b } return null } // a rule it bends never takes a piece: it is a surprise, not a free kill
export const deal = (foe, seat) => newGame('solo', null, Math.random, foe?.worst ? seat ? [, 'qqqqkqqq'] : ['qqqqkqqq'] : []) // seat: where the opponent sits
// now and then somebody special comes by: Jerome Winston, one of the two odd ones, or a master. Never within nine games of the last one, then likelier with every game, at the twentieth for sure
export const wildChance = calm => Math.min(1, Math.max(0, (calm - 8) / 11)) // calm: how many ordinary games since the last one
const wild = (has, before) => { // whoever you have not beaten yet comes first, Jerome above all. Beaten, they hardly come again and it is mostly masters. has: which of their pieces are yours
  const who = [[has.rainbow ? 0.015 : 3, jerome], [has.gloom ? 0.07 : 1, nondescript], [has.rift ? 0.07 : 1, machine], [1, () => ({ name: botName([before]), color: '', elo: 2450 + Math.floor(Math.random() * 11) * 10, style: 'Balanced', boss: true, setup: rivalSetup(2500) })]] // losing to a master costs next to nothing, that is how ratings work
  let r = Math.random() * who.reduce((a, w) => a + w[0], 0); return who.find(w => (r -= w[0]) < 0)[1]()
}
export function rival(rating, played, before, calm = 0, has = {}) { // placement: someone near your level. Later: anyone up to 250 above or below
  if (Math.random() < wildChance(calm)) return wild(has, before)
  const elo = played < PLACEMENT ? rating : rating + (Math.random() * 2 - 1) * SPREAD
  return { name: botName([before]), color: '', elo: Math.round(Math.min(HIGH, Math.max(LOW, elo)) / 10) * 10, style: any(Object.keys(STYLES)), setup: rivalSetup(elo) }
}

export function climb(name, on, stage = null) { // stage: { foe, game } a match only for show, nothing of it is kept or counted. you: which side is yours. tries: after so many of your moves without a mate it is over. free: no rating is shown
  let S; try { S = JSON.parse(localStorage.getItem('climb')) } catch {}
  if (stage) S = { rating: S?.rating || START, scores: Array(PLACEMENT + 1 + (stage.you || 0)).fill(1), foe: stage.foe || rival(S?.rating || START, 0), game: stage.game || null, gain: 0, color: S?.color }
  if (!S?.foe) S = { rating: START, scores: [], foe: rival(START, 0), game: null, gain: 0 }
  let picked = ''; try { picked = localStorage.getItem('color') || '' } catch {}
  if (picked || !S.color || S.color === '#d93a40') S.color = picked || '#2f6ae8' // you are blue until you pick something else
  let nick = name, asked = -1, askedAt = 0, used = 0; const born = Date.now()
  const me = () => S.scores.length % 2 ^ (S.game?.over ? 1 : 0) // you start every other game; a finished one is already counted
  const keep = () => { if (!stage) try { localStorage.setItem('climb', JSON.stringify(S)) } catch {} }
  const mine = () => owned().boards.length + owned().effects.length
  function show() {
    if (!S.game && !S.foe.boss && S.foe.at !== mine()) { if (S.foe.at !== undefined && offers(S.foe.setup)) S.foe.at = mine(); else { if (!offers(S.foe.setup)) S.foe.setup = rivalSetup(S.foe.elo); S.foe.at = mine() } } // you got his board some other way: he brings another
    if (!S.foe.legend && !S.foe.unrated) S.foe.color = near('#d93a40', S.color) ? S.foe.color && !near(S.foe.color, S.color) ? S.foe.color : freeColor([S.color]) : '#d93a40' // the enemy is red, unless you are
    keep()
    const you = me(), seats = [0, 1].map(s => s === you ? { name: nick, color: (S.foe.legend && S.color === RAINBOW || S.foe.unrated && near(S.color, S.foe.color)) && !S.game?.over ? '#2f6ae8' : S.color, on: true, taken: true, host: true, ...setup() } : { name: S.foe.name, color: S.foe.color, on: true, taken: true, yields: true, ...S.foe.setup })
    const v = { t: 'room', mode: 'solo', phase: S.game ? 'play' : 'lobby', game: S.game, seats, you, host: true, teams: null, clock: 0, time: null, helper: false, climb: { rating: S.rating, scores: S.scores, foe: S.foe, gain: S.gain, free: !!stage?.free, day: stage?.day } }
    on.room(structuredClone(v)); answer()
  }
  function set(g) {
    S.game = g
    if (g.over) { const you = S.scores.length % 2, score = g.over.team < 0 ? 0.5 : g.over.team === you ? 1 : 0, now = S.foe.unrated ? S.rating : settle(S.rating, S.foe.elo, score, S.scores.length); S.gain = now - S.rating; S.rating = now; S.scores.push(score) }
    show()
  }
  function answer() { // the computer's turn: it thinks in the background
    const g = S.game; if (!g || g.over || seatOf(g) === me() || asked === g.n) return
    asked = g.n; askedAt = Math.max(Date.now(), stage?.free ? born + 1600 : 0) + (g.n ? 0 : MEET) // time to look around first
    const trick = S.foe.bends && g.n > 4 && (Math.random() < S.foe.bends || g.n > 8 && !S.bent) ? trick1(g) : null; if (g.n < 2) S.bent = false
    const done = m => setTimeout(() => { if (S.game !== g) return; asked = -1; if (trick) { S.bent = true; return set(commit(g, trick)) } set(play(g, m || {}) || play(g, S.foe.worst ? worst(g) : botMove(g))) }, Math.max(0, THINK_MS - Date.now() + askedAt))
    ask(g, { ...strength(S.foe.elo), style: S.foe.style, worst: S.foe.worst }).then(done)
  }
  queueMicrotask(() => { on.status(null); show() })
  return { send(m) {
    if (m.t === 'name') { nick = String(m.name).slice(0, 14); show() }
    if (m.t === 'setup') show()
    if (m.t === 'color') { S.color = m.color; show() }
    if (m.t === 'start' && !S.game) { asked = -1; S.game = deal(S.foe, 1 - me()); show() }
    if (m.t === 'move' && S.game && !S.game.over && seatOf(S.game) === me() && m.n === S.game.n) { const g = play(S.game, m); if (g) set(++used === stage?.tries && !g.over ? resign(g, me(), 'late') : g) }
    if (m.t === 'resign' && S.game && !S.game.over) { if (stage || S.game.n > me()) set(resign(S.game, me())); else { S.game = null; show() } } // you have not moved yet: that was no game, nothing is rated, and the same opponent waits
    if (stage && m.t === 'win' && S.game && !S.game.over) return set(resign(S.game, 1 - me()))
    if (stage && m.t === 'lobby') return on.leave()
    if (m.t === 'lobby' && S.game?.over) { S.calm = S.foe.boss ? 0 : (S.calm ?? Math.min(S.scores.length - 1, 9)) + 1; S.foe = { ...rival(S.rating, S.scores.length, S.foe.name, S.calm, owned()), at: mine() }; S.game = null; S.gain = 0; show() }
  } }
}
