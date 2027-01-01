// Test players for the debug panel. Each one joins your squad over the real connection, as a friend on another phone would, and then plays by itself
import { join, newCode } from './net.js'
import { RULE, botMove, meetOf, play, seatOf } from './rules.js'
import { ask, PARTY } from './bot.js'
import { botName } from './names.js'
import { BOARDS, EFFECTS } from './stuff.js'

const AWAY = 20000, WORDS = ['Good luck', 'Nice one', 'Hmm', 'Did not see that', 'Who picked this board?', 'One more after this', 'Wait', 'I like your color', 'My rook is lonely', 'Okay okay', 'Again?', 'That horse again'], all = new Map() // token -> { name, link }
const room = () => location.hash.slice(1), any = list => list[Math.floor(Math.random() * list.length)]
const keep = () => sessionStorage.setItem('guests-' + room(), JSON.stringify([...all].map(([token, g]) => [token, g.name])))

export function add(token = newCode() + newCode(), name = botName()) {
  let v = null, met = false, done = -1, wish = null // done: the turn it has already thought about. wish: the move its partner asked for
  const now = n => v?.phase === 'play' && !v.game.over && v.game.n === n
  const decide = async (g, idea) => { // its own turn, or in shared 2v2 an idea for its partner
    const m = !idea && wish && play(g, wish) ? wish : await ask(g, PARTY) || botMove(g)
    if (!idea) wish = null
    if (now(g.n)) link.send({ t: idea ? 'idea' : 'move', from: m.from, to: m.to, promo: m.promo, n: g.n })
  }
  const link = join(room(), () => name, {
    room(view) {
      v = view
      if (!met) { met = true; link.send({ t: 'setup', board: any(Object.keys(BOARDS)), effect: any(Object.keys(EFFECTS)) }); link.send({ t: 'say', text: 'Hi' }) }
      if (v.phase !== 'play') return done = -1
      const g = v.game, mine = seatOf(g) === v.you, idea = v.mode === 'pair' && seatOf(g) === (v.you + 2) % 4 && g.n % 3 === 0
      if (g.over || g.n === done || !mine && !idea) return
      done = g.n; setTimeout(decide, (g.n ? 900 : meetOf(v.mode) + (v.wild ? RULE : 0)) + Math.random() * 900, g, idea)
    },
    say(m) { // the partner answers its team, and one of them answers everybody
      if ([...all.values()].some(g => g.name === m.name) || !m.team && [...all.keys()][0] !== token) return
      setTimeout(() => link.send({ t: 'typing', on: true, team: m.team }), 600)
      setTimeout(() => { link.send({ t: 'typing', on: false, team: m.team }); link.send({ t: 'say', text: any(WORDS), team: m.team }) }, 2100)
    },
    idea(m) { wish = m.from < 0 ? null : { from: m.from, to: m.to } },
    kicked() { all.delete(token); keep() }, status() {}, log() {}, hold() {}, typing() {},
  }, token)
  const chat = () => setTimeout(() => { if (all.get(token)?.link !== link) return; link.send({ t: 'say', text: any(WORDS) }); chat() }, 7000 + Math.random() * 14000) // they never stop talking
  all.set(token, { name, link }); keep(); chat()
}
export function remove() { const [token, g] = [...all].at(-1) || []; if (!g) return; g.link.close(); all.delete(token); keep() }
export function dropOut() { const [token, g] = [...all].at(-1) || []; if (!g) return; g.link.close(); setTimeout(() => all.has(token) && add(token, g.name), AWAY) } // the line breaks, and a while later it is back
export function back() { for (const [token, name] of JSON.parse(sessionStorage.getItem('guests-' + room()) || '[]')) add(token, name) } // after a reload they come back, like friends
