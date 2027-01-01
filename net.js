// Rooms. The host's browser runs the room and checks every move; friends connect straight to it (WebRTC through PeerJS).
import { MODES, newGame, play, resign, botMove, armyOf, seatOf, twistFor, meetOf, RULE } from './rules.js'
import { ask, PARTY, STYLES } from './bot.js'
import { tidy } from './stuff.js'
import { clash, isColor, isTeams, seatColor, teamColor, botTeam, freeColor, near } from './colors.js'

const PEER = 'chessiles-', AWAY_MS = 15000, BONUS_MS = 5000, CLOCKS = [3, 5, 10, 0], BOT_MS = 450, PING_MS = 3000, LOST_MS = 14000
export const FRIENDS = ['duel', 'ffa3', 'ffa4', 'duo', 'pair'] // what the leader can choose from
const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(10))].map(n => letters[n % letters.length]).join('')
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const saved = code => { try { return JSON.parse(sessionStorage.getItem('room-' + code)) } catch { return null } }
export const isHost = code => !!saved(code)
function myToken() {
  let t = sessionStorage.getItem('token')
  if (!t) sessionStorage.setItem('token', t = newCode() + newCode())
  return t
}

// on: { room(view), say(message), log(messages), status(text or null) }. Returns { send, close }.
export function host(code, name, on) {
  const me = myToken(), people = new Map() // token -> { send }
  const seat = () => ({ id: Math.random(), token: null, name: '', left: 0, color: '' })
  let R = saved(code) || { mode: 'ffa4', phase: 'lobby', seats: Array.from({ length: MODES.ffa4.seats }, seat), game: null }
  R.seats.forEach(s => s.id ??= Math.random()); R.teams ??= [{ name: '', color: '' }, { name: '', color: '' }]
  R.clock ??= CLOCKS[0]; R.helper ??= true; R.wild ??= false; R.since = Date.now() // minutes each, 0 = no clock. Time does not run while the host is away.
  let ideas = {} // shared 2v2: seat -> { from, to }, a move suggested to the partner
  let botAt = 0, busy = null, peer, closed = false

  const online = s => !!s.token && people.has(s.token)
  const left = () => R.time[seatOf(R.game)] - (R.game.over || R.paused ? 0 : Math.max(0, Date.now() - R.since))
  const view = token => ({
    t: 'room', helper: R.helper, wild: R.wild, clock: R.clock, time: R.phase === 'play' && R.clock ? R.time.map((ms, i) => i === seatOf(R.game) ? left() : ms) : null, mode: R.mode, phase: R.paused ? 'lobby' : R.phase, game: R.paused ? null : R.game, paused: !!R.paused, teams: isTeams(R.mode) ? R.teams : null, host: token === me, you: R.seats.findIndex(s => s.token === token),
    seats: R.seats.map(s => ({ id: s.id, name: s.name, color: s.color || '', on: online(s), taken: !!s.token, host: s.token === me, ...(people.get(s.token)?.setup || s.setup) })),
  })
  const teams = () => MODES[R.mode].teams, paired = () => isTeams(R.mode) // 2v2: chat can be for the partner only
  const hears = (token, line) => !line.team || teams()[R.seats.findIndex(s => s.token === token)] === teams()[line.seat]
  const history = token => ({ t: 'log', lines: R.log.filter(l => hears(token, l)) })
  const keep = () => sessionStorage.setItem('room-' + code, JSON.stringify(R))
  const share = () => {
    keep()
    for (const [token, p] of people) p.send(view(token))
  }
  const sit = (token, nick) => {
    let s = R.seats.find(s => s.token === token)
    s ||= R.seats.find(s => s.token && !online(s)) || R.seats.find(s => !s.token) // a seat someone left first, then a bot's
    if (!s) return // room is full: watch
    if (s.token !== token) delete s.setup
    s.token = token; s.name = clean(nick, 14) || (s.name && R.phase === 'play' ? s.name : '')
  }
  const makeRoom = () => { // empty seats, and teams of bots, give way to the colours people picked
    if (paired()) { for (const t of [0, 1]) if (botTeam(R, t) && !botTeam(R, 1 - t) && near(teamColor(R, t), teamColor(R, 1 - t))) R.teams[t].color = freeColor([teamColor(R, 1 - t)]); return }
    R.seats.forEach((s, i) => { const rest = R.seats.map((_, j) => seatColor(R, j)).filter((_, j) => j !== i); if (!s.token && R.seats.some((p, j) => p.token && near(seatColor(R, j), seatColor(R, i)))) s.color = freeColor(rest) })
  }
  const choose = mode => { // another game: everyone keeps their place in line, whoever does not fit watches, watchers get a free place
    const here = R.seats.filter(s => s.token), seated = new Set(here.map(s => s.token))
    for (const [token, p] of people) if (!seated.has(token)) here.push({ ...seat(), token, name: p.name || '' })
    const idle = R.seats.filter(s => !s.token).map(s => s.id) // the bots stay the same ones too
    R.mode = mode; R.seats = MODES[mode].teams.map((_, i) => here[i] || { ...seat(), ...(idle.length && { id: idle.shift() }) })
    if (!paired()) R.seats.forEach((s, i) => { if (s.token && clash(R, seatColor(R, i), { seat: i })) s.color = freeColor(R.seats.map((_, j) => seatColor(R, j)).filter((_, j) => j !== i)) })
    makeRoom()
  }
  const grow = () => { // someone joined and there is no place left: the next bigger game
    const n = [...people.keys()].filter(t => t !== null).length, sizes = FRIENDS.filter(m => MODES[m].seats >= n).sort((a, b) => MODES[a].seats - MODES[b].seats)
    if (R.phase === 'lobby' && sizes.length && MODES[R.mode].seats < n) choose(sizes[0])
  }
  const setGame = g => {
    if (R.clock && R.game && !R.game.over) { // the mover's clock stops and gets a few seconds back
      const s = seatOf(R.game), moved = g.n > R.game.n && g.last !== R.game.last
      if (moved || seatOf(g) !== s || g.over) { R.time[s] = Math.max(0, left()) + (moved ? BONUS_MS : 0); R.since = Date.now() }
    }
    if (R.game) delete ideas[(seatOf(R.game) + 2) % 4]
    R.game = g; botAt = 0; share() }
  function hear(token, m) {
    if (!m || typeof m !== 'object') return
    const i = R.seats.findIndex(s => s.token === token), s = R.seats[i], p = people.get(token)
    if (m.t === 'setup' && p) { p.setup = tidy(m); if (s) s.setup = p.setup; share() } // their board and effect
    if (m.t === 'name' && p) p.name = clean(m.name, 14)
    if (m.t === 'name' && s) { s.name = clean(m.name, 14); share() }
    if (m.t === 'color' && s && !paired() && R.phase === 'lobby' && isColor(m.color) && !clash(R, m.color, { seat: i })) { s.color = m.color; makeRoom(); share() }
    if (m.t === 'team' && s && paired() && R.phase === 'lobby') { // either partner can change it
      const t = teams()[i]
      if (typeof m.ins === 'string' && m.at >= 0 && m.del >= 0) { const n = R.teams[t].name; R.teams[t].name = (n.slice(0, m.at) + m.ins.slice(0, 20) + n.slice(m.at + m.del)).replace(/\s+/g, ' ').trimStart().slice(0, 20) } // small edits, so both can type at once
      if (isColor(m.color) && !clash(R, m.color, { team: t })) { R.teams[t].color = m.color; makeRoom() }
      share()
    }
    if (m.t === 'hold' && s && paired() && R.phase === 'play' && Number.isInteger(m.from) && m.from >= -1 && m.from < R.game.at.length) people.get(R.seats[(i + 2) % 4].token)?.send({ t: 'hold', seat: i, from: m.from })
    if (m.t === 'sit' && R.phase === 'lobby' && R.seats[m.seat] && !online(R.seats[m.seat])) {
      const old = s ? { ...s } : { token, name: clean(m.name, 14), left: 0, color: '' }
      if (s) Object.assign(s, seat())
      Object.assign(R.seats[m.seat], old); share()
    }
    if (m.t === 'trade' && s && paired() && R.phase === 'lobby' && R.seats[m.seat]) { R.seats[i] = R.seats[m.seat]; R.seats[m.seat] = s; makeRoom(); share() } // two people change places, or one and a bot
    if (m.t === 'say' && s && Date.now() - (p.said || 0) > 350) {
      const text = clean(m.text, 120)
      if (text) { p.said = Date.now(); const line = { t: 'say', seat: i, name: s.name, text, team: paired() && !!m.team }; R.log = [...(R.log || []), line].slice(-50); keep(); for (const [to, q] of people) if (hears(to, line)) q.send(line) }
    }
    if (m.t === 'typing' && s) { const line = { t: 'typing', seat: i, on: !!m.on, team: paired() && !!m.team }; for (const [to, q] of people) if (to !== token && hears(to, line)) q.send(line) }
    if (m.t === 'move' && s && R.phase === 'play' && seatOf(R.game) === i && !R.game.over && m.n === R.game.n) {
      const g = play(R.game, { from: m.from, to: m.to, promo: m.promo })
      if (g) setGame(g); else p.send(view(token))
    }
    if (m.t === 'resign' && s && R.phase === 'play') setGame(resign(R.game, armyOf(R.mode, i)))
    if (m.t === 'idea' && s && R.mode === 'pair' && R.phase === 'play' && !R.game.over && [m.from, m.to].every(c => Number.isInteger(c) && c >= -1 && c < R.game.at.length)) { // only the partner hears it
      const mate = (i + 2) % 4, line = { t: 'idea', seat: i, from: m.from, to: m.to }
      if (m.from < 0) delete ideas[i]; else ideas[i] = line
      people.get(R.seats[mate].token)?.send(line)
    }
    if (token !== me) return
    if (m.t === 'pause' && R.phase === 'play' && !R.game.over && !R.paused) { if (R.clock) R.time[seatOf(R.game)] = left(); R.paused = true; share() } // everything stands still until the host comes back to it
    if (m.t === 'start' && R.paused) { R.paused = false; R.since = Date.now(); return share() }
    if (m.t === 'mode' && R.paused && m.mode !== R.mode) { R.paused = false; R.phase = 'lobby'; R.game = null } // another game instead
    if (m.t === 'start') { R.phase = 'play'; R.game = null; ideas = {}; R.time = R.seats.map(() => R.clock * 60000); if (R.wild) R.twist = twistFor(R.mode, R.twist); R.since = Date.now() + meetOf(R.mode) + (R.wild ? RULE : 0); setGame(newGame(R.mode, R.wild ? R.twist : null)) }
    if (m.t === 'mode' && R.phase === 'lobby' && FRIENDS.includes(m.mode) && m.mode !== R.mode) { choose(m.mode); share() }
    if (m.t === 'kick' && R.phase === 'lobby') {
      const t = R.seats[m.seat]?.token, q = people.get(t); if (!t || t === me) return
      R.out = [...(R.out || []), t]; people.delete(t); Object.assign(R.seats[m.seat], seat()); delete R.seats[m.seat].setup
      q?.send({ t: 'kicked' }); setTimeout(() => { try { q?.dc.close() } catch {} }, 600); share()
    }
    if (m.t === 'clock' && R.phase === 'lobby') { R.clock = CLOCKS[(CLOCKS.indexOf(R.clock) + 1) % CLOCKS.length]; share() }
    if (m.t === 'wild' && R.phase === 'lobby') { R.wild = !R.wild; share() }
    if (m.t === 'helper' && R.phase === 'lobby') { R.helper = !R.helper; share() }
    if (m.t === 'lobby') { R.phase = 'lobby'; R.game = null; share() }
  }
  const tick = setInterval(() => { // bots play for empty seats at once, and for people who dropped out after a while
    const now = Date.now()
    for (const [token, p] of people) if (p.dc) {
      if (now - p.seen > LOST_MS) drop(token, p)
      else if (now - p.pinged > PING_MS) { p.pinged = now; p.send({ t: 'ping' }) }
    }
    if (R.phase !== 'play' || R.paused || !R.game || R.game.over) return
    if (R.clock && left() <= 0) return setGame(resign(R.game, R.game.turn, 'time'))
    const s = R.seats[seatOf(R.game)]
    if (online(s) || (s.token && now - s.left < AWAY_MS)) { botAt = 0; return }
    if (!botAt) botAt = (R.game.n ? now : Math.max(now, R.since)) + BOT_MS
    else if (now >= botAt) { const idea = ideas[(seatOf(R.game) + 2) % 4], next = idea && play(R.game, idea), g = R.game // a bot follows its partner's idea
      if (next) return setGame(next)
      if (busy === g) return
      busy = g; ask(g, { ...PARTY, style: Object.keys(STYLES)[seatOf(g) % 5] }).then(m => { const s = R.seats[seatOf(g)]; if (busy === g) busy = null; if (R.game === g && !g.over && !online(s)) setGame(play(g, m || {}) || play(g, botMove(g))) }) }
  }, 300)
  function drop(token, p) {
    if (people.get(token) !== p) return
    people.delete(token)
    const s = R.seats.find(s => s.token === token)
    if (s) { if (R.phase === 'lobby') Object.assign(s, seat()); else s.left = Date.now() }
    try { p.dc.close() } catch {}
    share()
  }
  function accept(dc) {
    let token = null, p = null
    dc.on('data', raw => {
      if (typeof raw !== 'string' || raw.length > 2000) return
      let m; try { m = JSON.parse(raw) } catch { return }
      if (!m) return
      if (!token) {
        if (m.t !== 'hello' || typeof m.token !== 'string' || m.token.length < 12 || m.token === me) return dc.close()
        if (R.out?.includes(m.token)) { dc.send('{"t":"kicked"}'); return setTimeout(() => dc.close(), 600) }
        token = m.token
        p = { dc, name: clean(m.name, 14), seen: Date.now(), pinged: 0, send: x => { if (dc.open) dc.send(JSON.stringify(x)) } }
        people.get(token)?.dc?.close()
        people.set(token, p); sit(token, m.name); grow(); share()
        if (R.log) p.send(history(token))
        return
      }
      p.seen = Date.now()
      if (people.get(token) === p) hear(token, m)
    })
    const gone = () => { if (p) drop(token, p) }
    dc.on('close', gone); dc.on('error', gone)
  }
  function open(tries = 0) {
    if (closed) return
    peer = new window.Peer(PEER + code)
    peer.on('open', () => on.status(null))
    peer.on('connection', accept)
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) setTimeout(() => { try { peer.reconnect() } catch {} }, 1500) })
    peer.on('error', e => {
      if (e.type === 'unavailable-id' || (e.type !== 'peer-unavailable' && !peer.open)) { // after a reload the old name frees up within seconds
        on.status(tries > 2 ? 'Can’t reach the invite service. Retrying…' : 'Opening the room…')
        peer.destroy(); setTimeout(open, 2000, tries + 1)
      }
    })
  }
  people.set(me, { name, send: m => queueMicrotask(() => m.t === 'say' ? on.say(m) : m.t === 'idea' ? on.idea(m) : m.t === 'hold' ? on.hold(m) : m.t === 'typing' ? on.typing(m) : m.t === 'log' ? on.log(m.lines) : on.room(structuredClone(m))) })
  sit(me, name); on.status('Opening the room…'); open(); share()
  if (R.log) people.get(me).send(history(me))
  addEventListener('pagehide', () => peer?.destroy())
  return { send: m => hear(me, m) }
}

export function join(code, name, on, token = myToken()) {
  let peer, dc, seen = 0, retry = 0, everIn = false, out = false
  const again = text => {
    if (out) return
    on.status(text); clearTimeout(retry)
    retry = setTimeout(open, 2000)
  }
  function open() {
    try { peer?.destroy() } catch {}
    const mine = peer = new window.Peer(), live = () => mine === peer
    seen = Date.now()
    peer.on('error', e => live() && again(e.type === 'peer-unavailable' ? (everIn ? 'The host left. Waiting for them to come back…' : 'This room isn’t open right now. Waiting for the host…') : 'Connection problem. Retrying…'))
    peer.on('open', () => {
      if (!live()) return
      const link = dc = peer.connect(PEER + code, { reliable: true, serialization: 'raw' })
      link.on('open', () => link.send(JSON.stringify({ t: 'hello', token, name: name() })))
      link.on('data', raw => {
        if (!live()) return
        const m = JSON.parse(raw); seen = Date.now()
        if (m.t === 'ping') link.send('{"t":"pong"}')
        if (m.t === 'room') { everIn = true; on.status(null); on.room(m) }
        if (m.t === 'kicked') { out = true; peer.destroy(); return on.kicked() }
        if (m.t === 'say') on.say(m)
        if (m.t === 'log') on.log(m.lines)
        if (m.t === 'idea') on.idea(m)
        if (m.t === 'hold') on.hold(m)
        if (m.t === 'typing') on.typing(m)
      })
      link.on('close', () => live() && again('Reconnecting…'))
    })
  }
  const watch = setInterval(() => { if (Date.now() - seen > LOST_MS) { seen = Date.now(); again(everIn ? 'Reconnecting…' : 'Still trying to connect…') } }, 1000)
  on.status('Joining…'); open()
  addEventListener('pagehide', () => peer?.destroy())
  return { send: m => { if (dc?.open) dc.send(JSON.stringify(m)) }, close() { out = true; clearInterval(watch); clearTimeout(retry); peer?.destroy() } }
}
