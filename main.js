// The screen: mode picker, lobby, turn chips, chat bubbles. Joins the rules, the room and the 3D board together.
import { MODES, newGame, movesFrom, play, inCheck, kingOf, sight, threats } from './rules.js'
import { createScene } from './scene.js'
import { sound, getVolume, setVolume } from './sound.js'
import { host, join, isHost, newCode } from './net.js'

const COLORS = {
  red: ['Red', '#d93a40', '#fff'], blue: ['Blue', '#2f6ae8', '#fff'], yellow: ['Yellow', '#f2b01e', '#1c2028'], green: ['Green', '#23845a', '#fff'],
  orange: ['Orange', '#eb7610', '#1c2028'], aqua: ['Aqua', '#10a9eb', '#1c2028'],
}
const PALETTE = { ffa4: ['red', 'blue', 'yellow', 'green'], duo: ['red', 'blue', 'orange', 'aqua'], ffa3: ['red', 'blue', 'yellow'] }
const SAY_MS = 6500
const $ = id => document.getElementById(id)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
const color = (mode, s) => COLORS[PALETTE[mode][s]]
const looks = mode => PALETTE[mode].map(k => COLORS[k][1])
const paint = (e, mode, s) => { e.style.setProperty('--c', color(mode, s)[1]); e.style.setProperty('--on', color(mode, s)[2]); return e }

let R = null, room = null, shownMode = null, shownSeat = null, from = -1, moves = [], asking = null, lastN = -1
let gotAt = 0, running = -1 // when the clocks last arrived, and whose was running
let myName = ''; try { myName = localStorage.getItem('name') || '' } catch {}
const mine = () => R?.phase === 'play' && !R.game.over && R.you >= 0 && R.game.turn === R.you
const nameOf = s => R.seats[s].name || color(R.mode, s)[0]

const scene = createScene($('board'), {
  hot: (piece, tile) => mine() && (moves.some(m => m.to === piece || m.to === tile) || R.game.at[piece]?.s === R.you),
  grab(piece, tile) { // a piece that cannot move lets the tap through to the one behind it
    if (!mine() || moves.some(m => m.to === piece || m.to === tile)) return null
    const own = [piece, tile].filter(c => R.game.at[c]?.s === R.you), cell = own.find(c => movesFrom(R.game, c).length) ?? own[0]
    if (cell === undefined) return null
    held = from === cell; select(cell); return { cell }
  },
  drop: cell => tryMove(cell),
  look,
  tap(piece, tile) {
    look(piece, true)
    if (!mine()) return
    if (tryMove(piece) || tryMove(tile)) return
    if (held || ![piece, tile].some(c => R.game.at[c]?.s === R.you)) select(-1)
    held = false
  },
  frame: placeBubbles, sound,
})
let held = false, looked = -1, dangerTimer = 0, sightOn = true
try { sightOn = localStorage.getItem('sight') !== '0' } catch {}
function look(cell, tapped) { // lines for the piece under the pointer, or the one just tapped
  if (!R?.game || from >= 0) cell = -1
  if (cell === looked && !tapped) return
  looked = cell
  const p = sightOn && cell >= 0 && R.game.at[cell]
  scene.look(p && R.game.alive[p.s] ? sight(R.game, cell).map(path => ({ s: p.s, path })) : [], R.game)
}
function drawDanger() { // redrawn once the moving piece has landed
  clearTimeout(dangerTimer); looked = -1
  if (!R?.game) { scene.danger([], null); scene.look([], null); return }
  scene.danger([], R.game); scene.look([], R.game)
  if (sightOn && R.you >= 0) dangerTimer = setTimeout(() => R.game && scene.danger(threats(R.game, R.you), R.game), 420)
}

function select(cell) {
  asking = null; $('promo').hidden = true
  moves = cell >= 0 ? movesFrom(R.game, cell) : []; from = cell; look(-1); marks(); layout()
}
function marks() {
  const g = R?.game
  scene.mark(g ? { from, moves: moves.map(m => m.to), hits: moves.filter(m => m.ep !== undefined).map(m => m.to), last: g.last, game: g, check: inCheck(g, g.turn) && !g.over ? kingOf(g, g.turn) : -1 } : {})
}
function tryMove(to) {
  const m = mine() && moves.find(m => m.to === to)
  if (!m) return false
  if (!m.promo) { send(m); return true }
  asking = m; $('promo').hidden = false // pawn arrived: ask which piece
  $('promo').replaceChildren(...[['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']].map(([k, text]) => {
    const b = el('button', k === 'q' ? 'main' : '', text); b.onclick = () => { $('promo').hidden = true; send({ ...asking, promo: k }) }; return b
  }))
  layout()
  return false
}
function send(m) {
  const n = R.game.n, next = play(R.game, m)
  if (!next) return
  room.send({ t: 'move', from: m.from, to: m.to, promo: m.promo, n })
  if (!R.host) { R.game = next; draw() } // show it at once, the host confirms
}

// ---------- screen ----------
function draw() {
  const g = R.game, inLobby = R.phase === 'lobby'
  if (shownMode !== R.mode) { scene.build(R.mode, looks(R.mode)); shownMode = R.mode; shownSeat = null; lastN = -1 }
  if (!g || g.n !== lastN) drawDanger()
  scene.setGame(g || newGame(R.mode), lastN < 0 || !g || g.n < lastN)
  scene.setOwn(R.mode === 'duo' ? R.you : -1)
  if (shownSeat !== R.you) { scene.setSeat(R.you, shownSeat === null); shownSeat = R.you }
  if (g && lastN >= 0 && g.n > lastN) announce(g)
  if (g && g.n !== lastN) { from = -1; moves = []; asking = null; $('promo').hidden = true }
  lastN = g ? g.n : -1
  marks()

  $('home').hidden = true; $('lobby').hidden = !inLobby; $('chat').hidden = false
  $('invite').hidden = inLobby; $('resign').hidden = inLobby || R.you < 0 || !!g?.over || !g?.alive[R.you]
  $('say').parentElement.hidden = R.you < 0
  if (inLobby) drawLobby()
  drawPlayers()
  $('end').hidden = !g?.over
  if (g?.over) {
    const t = g.over.team, won = R.seats.map((_, s) => s).filter(s => MODES[R.mode].teams[s] === t)
    $('result').textContent = t < 0 ? 'Draw' : won.includes(R.you) ? 'You win' : won.map(nameOf).join(' and ') + (won.length > 1 ? ' win' : ' wins')
    $('again').hidden = !R.host
  }
  drawClocks()
  document.title = mine() ? 'Your turn · Chessiles' : 'Chessiles'
  layout()
}
function drawClocks() {
  if (!R?.time || !R.game) return
  R.time.forEach((ms, i) => {
    const e = $('players').children[i]?.querySelector('time'); if (!e) return
    const s = Math.max(0, Math.ceil((ms - (i === running && !R.game.over ? performance.now() - gotAt : 0)) / 1000)), text = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
    if (e.textContent !== text) e.textContent = text
    e.classList.toggle('low', s <= 30 && R.game.alive[i] && !R.game.over)
  })
}
setInterval(drawClocks, 200)
function announce(g) { // one cue per move, the most important one, just after the piece lands
  const mates = MODES[R.mode].teams
  if (g.over) sound(g.over.team >= 0 && mates[R.you] === g.over.team ? 'end' : 'out', 0, 0.55)
  else if (g.events.some(e => e.why !== 'pass')) sound('out', 0, 0.5)
  else if (inCheck(g, g.turn)) sound('check', 0, 0.45)
  else if (g.turn === R.you) sound('turn', 0, 0.45)
}
function drawPlayers() {
  const g = R.game
  while ($('players').childElementCount > (g ? R.seats.length : 0)) $('players').lastChild.remove()
  if (g) R.seats.forEach((s, i) => { // chips are kept, so the turn colour can glide from one to the next
    const now = !g.over && g.turn === i, chip = $('players').children[i] || $('players').appendChild(el('div'))
    paint(chip, R.mode, i).className = 'chip' + (now ? ' now' : '') + (g.alive[i] ? '' : ' out')
    chip.setAttribute('role', 'listitem')
    chip.replaceChildren(el('i'), el('span', '', i !== R.you ? nameOf(i) : s.name || (now ? 'Your turn' : 'You')))
    const note = !g.alive[i] ? '' : !g.over && inCheck(g, i) ? 'Check' : s.taken && !s.on ? 'Away' : !s.taken ? 'Bot' : now && i === R.you && s.name ? 'Your turn' : ''
    const mate = R.mode === 'duo' && R.you >= 0 && i === (R.you + 2) % 4
    if (R.time) chip.append(el('time', ''))
    if (mate) { const b = el('b', '', 'Partner'); b.style.color = 'inherit'; b.style.opacity = 0.7; chip.append(b) }
    if (note) { const b = el('b', '', note); if (note !== 'Check') b.style.color = 'inherit'; if (note === 'Bot') b.className = 'bot'; chip.append(b) }
  })
}
function drawLobby() {
  $('link').textContent = location.href.replace(/^https?:\/\//, '')
  const typing = document.activeElement?.id === 'name'
  if (!(typing && $('name').dataset.seat === String(R.you))) $('seats').dataset.key = ''
  const key = JSON.stringify([R.mode, R.you, R.seats.map((s, i) => i === R.you ? '' : [s.name, s.taken])])
  if ($('seats').dataset.key !== key) {
    const text = $('name')?.value
    $('seats').replaceChildren(...R.seats.map((s, i) => {
      const e = paint(el(i === R.you ? 'label' : s.taken ? 'div' : 'button', 'seat' + (i === R.you ? ' you' : s.taken ? '' : ' free')), R.mode, i)
      e.append(el('i'))
      if (i === R.you) {
        const n = el('input'); n.id = 'name'; n.maxLength = 14; n.placeholder = 'Your name'; n.setAttribute('aria-label', 'Your name'); n.dataset.seat = i
        n.value = typing ? text : s.name
        n.oninput = () => { myName = n.value; try { localStorage.setItem('name', myName) } catch {} room.send({ t: 'name', name: myName }) }
        n.onkeydown = k => { if (k.key === 'Enter') n.blur() }
        e.append(n); if (typing) queueMicrotask(() => n.focus())
      } else e.append(el('span', '', s.taken ? nameOf(i) : 'Open'))
      if (!s.taken) { e.title = 'Sit here'; e.onclick = () => room.send({ t: 'sit', seat: i, name: myName }) }
      return e
    }))
    $('seats').dataset.key = key
  }
  const free = R.seats.filter(s => !s.taken).length
  $('start').hidden = !R.host
  $('start').textContent = free ? `Start with ${free} bot${free > 1 ? 's' : ''}` : 'Start'
  $('start').className = free ? '' : 'main'; $('copy').className = free ? 'main' : ''
  $('clock').hidden = !R.host; $('clock').textContent = R.clock ? R.clock + ' min each' : 'No timer'
  $('wait').hidden = R.host
  $('wait').textContent = R.you < 0 ? 'The room is full. You’re watching.' : 'Waiting for the host to start · ' + (R.clock ? R.clock + ' min each' : 'no timer')
}
function layout() { // keep the board clear of the panels
  scene.setPad($('players').childElementCount ? $('players').offsetHeight + 21 : 21, innerHeight - $('bottom').getBoundingClientRect().top + 8)
}
addEventListener('resize', () => requestAnimationFrame(layout))
document.fonts?.ready.then(layout)

// ---------- chat: each line comes out of that player's king ----------
const bubbles = new Map()
function write(m) {
  const p = paint(el('p'), R.mode, m.seat)
  p.append(el('b', '', m.name || color(R.mode, m.seat)[0]), ' ' + m.text)
  $('log').append(p); while ($('log').childElementCount > 50) $('log').firstChild.remove()
  $('log').scrollTop = 1e6
}
function say(m) {
  if (!R?.seats[m.seat]) return
  write(m)
  let b = bubbles.get(m.seat)
  if (!b) { b = { e: paint(el('div', 'bubble'), R.mode, m.seat) }; bubbles.set(m.seat, b); $('bubbles').append(b.e) }
  paint(b.e, R.mode, m.seat)
  b.e.append(el('p', '', m.text)); while (b.e.childElementCount > 3) b.e.firstChild.remove()
  clearTimeout(b.t); b.t = setTimeout(() => { b.e.remove(); bubbles.delete(m.seat) }, SAY_MS + m.text.length * 40)
  sound('say', m.seat); scene.hop(m.seat); placeBubbles()
}
function placeBubbles() {
  const done = []
  for (const [s, b] of [...bubbles].map(x => [...x, scene.above(x[0])]).sort((p, q) => q[2][1] - p[2][1]).map(([s, b, at]) => [s, { ...b, at }])) {
    const w = b.e.offsetWidth, h = b.e.offsetHeight, [kx, ky] = b.at
    const x = Math.min(innerWidth - w - 8, Math.max(8, kx - w / 2))
    let y = Math.max(63, ky - h - 13)
    for (const d of done) if (x < d.x + d.w && x + w > d.x && y < d.y + d.h && y + h > d.y) y = Math.max(8, d.y - h - 13)
    done.push({ x, y, w, h })
    b.e.style.translate = `${x}px ${y}px` // not transform: the pop-in scale must not move it
    b.e.style.setProperty('--tail', Math.max(-w / 2 + 16, Math.min(w / 2 - 16, kx - x - w / 2)) + 'px')
  }
}
$('chat').onsubmit = e => { e.preventDefault(); const t = $('say').value.trim(); if (t) room.send({ t: 'say', text: t }); $('say').value = '' }
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (R?.game) select(-1); document.activeElement?.blur() }
  if (e.key === 'Enter' && document.activeElement === document.body && !$('chat').hidden) { e.preventDefault(); $('say').focus() }
})

// ---------- buttons ----------
async function copy(e) {
  const b = e.currentTarget, old = b.textContent
  try { await navigator.clipboard.writeText(location.href); b.textContent = 'Copied' } catch { prompt('Invite link', location.href); return }
  setTimeout(() => b.textContent = old === 'Copied' ? (b.id === 'copy' ? 'Copy invite link' : 'Invite') : old, 1600)
}
$('copy').onclick = $('invite').onclick = copy
$('link').onclick = () => $('copy').click()
$('clock').onclick = () => room.send({ t: 'clock' })
$('start').onclick = () => room.send({ t: 'start' })
$('again').onclick = () => room.send({ t: 'lobby' })
function drawSight() { $('sight').setAttribute('aria-pressed', !sightOn); $('sight').title = sightOn ? 'Sight lines on' : 'Sight lines off' }
$('sight').onclick = () => { sightOn = !sightOn; try { localStorage.setItem('sight', sightOn ? '1' : '0') } catch {} drawSight(); drawDanger() }
drawSight()
$('volume').value = getVolume() * 100
$('volume').oninput = e => { setVolume(e.target.value / 100); e.target.style.setProperty('--v', e.target.value + '%') }
$('volume').style.setProperty('--v', getVolume() * 100 + '%')
$('volume').onchange = () => sound('land') // hear the new level
function setQuality(q) {
  scene.setQuality(q); try { localStorage.setItem('quality', q) } catch {}
  for (const b of $('quality').children) b.setAttribute('aria-pressed', b.value === q)
}
$('quality').onclick = e => e.target.value && setQuality(e.target.value)
setQuality((() => { try { return localStorage.getItem('quality') } catch {} })() === 'low' ? 'low' : 'high')
$('resign').onclick = e => { // two clicks, so nobody gives up by accident
  const b = e.currentTarget
  if (b.className) { b.className = ''; b.textContent = 'Resign'; room.send({ t: 'resign' }) } else { b.className = 'sure'; b.textContent = 'Sure?'; setTimeout(() => { b.className = ''; b.textContent = 'Resign' }, 2500) }
}

// ---------- start ----------
const on = {
  room(v) { R = v; gotAt = performance.now(); running = v.game?.turn; draw() }, say,
  log(lines) { $('log').replaceChildren(); lines.forEach(write) },
  status(t) { $('status').hidden = !t; $('status').textContent = t || '' },
}
function openRoom(code, mode) { room = mode || isHost(code) ? host(code, mode, myName, on) : join(code, () => myName, on) }
function preview(mode) {
  if (shownMode === mode || R) return
  shownMode = mode; scene.build(mode, looks(mode)); scene.setGame(newGame(mode), true); scene.setSeat(0, true); scene.mark({})
}
const code = location.hash.slice(1)
if (/^[a-z0-9]{10}$/.test(code)) { preview('ffa4'); openRoom(code) } else {
  $('home').hidden = false
  $('modes').append(...Object.entries({ ffa4: [[50, 92], [8, 50], [50, 8], [92, 50]], duo: [[50, 92], [8, 50], [50, 8], [92, 50]], ffa3: [[50, 88], [10, 22], [90, 22]] }).map(([mode, spots]) => {
    const b = el('button', 'mode'), d = el('div')
    spots.forEach(([x, y], s) => { const i = paint(el('i'), mode, s); i.style.left = x + '%'; i.style.top = y + '%'; d.append(i) })
    b.append(d, el('span', '', MODES[mode].name))
    b.onpointerenter = b.onfocus = () => { preview(mode); layout() }
    b.onclick = () => { const c = newCode(); history.replaceState(null, '', '#' + c); openRoom(c, mode) }
    return b
  }))
  preview('ffa4')
}
layout()
addEventListener('hashchange', () => location.reload())
if (location.hostname === '127.0.0.1') window.KINGS = { get R() { return R }, scene, send: m => room.send(m), movesFrom }
