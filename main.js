// The screen: mode picker, lobby, turn chips, chat bubbles. Joins the rules, the room and the 3D board together.
import { MODES, newGame, movesFrom, play, inCheck, kingOf, sight, threats, watchers, armyOf, seatOf, rate } from './rules.js'
import { createScene, phone } from './scene.js'
import { sound, getVolume, setVolume } from './sound.js'
import { createPicker } from './picker.js'
import { host, join, isHost, newCode } from './net.js'
import { seatColor, teamColor, teamName, seatName, textOn, isTeams, armyColors, clash } from './colors.js'

const SAY_MS = 6500
const $ = id => document.getElementById(id)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
const dye = (e, hex) => { e.style.setProperty('--c', hex); e.style.setProperty('--on', textOn(hex)); return e }
const paint = (e, s) => dye(e, seatColor(R, s))

let R = null, room = null, shownMode = null, shownLooks = '', shownSeat = null, from = -1, moves = [], asking = null, lastN = -1
let gotAt = 0, running = -1 // when the clocks last arrived, and whose was running
let myName = ''; try { myName = localStorage.getItem('name') || '' } catch {}
const mine = () => R?.phase === 'play' && !R.game.over && R.you >= 0 && seatOf(R.game) === R.you
const army = (s = R.you) => armyOf(R.mode, s), owns = c => R.you >= 0 && R.game.at[c]?.s === army()
// shared 2v2: while the others move you can show your partner a move
const waiting = () => R?.mode === 'pair' && R.phase === 'play' && !R.game.over && R.you >= 0 && !mine()
const options = c => movesFrom(waiting() ? { ...R.game, turn: army() } : R.game, c)
const ideas = new Map() // seat -> { seat, from, to }
const nameOf = s => seatName(R, s)

const scene = createScene($('board'), {
  hot: (piece, tile) => (mine() || waiting()) && (moves.some(m => m.to === piece || m.to === tile) || owns(piece)),
  grab(piece, tile) { // a piece that cannot move lets the tap through to the one behind it
    if (!(mine() || waiting()) || moves.some(m => m.to === piece || m.to === tile)) return null
    const own = [piece, tile].filter(owns), cell = own.find(c => options(c).length) ?? own[0]
    if (cell === undefined) return null
    held = from === cell; select(cell); return { cell }
  },
  drop: cell => tryMove(cell),
  look,
  tap(piece, tile) {
    look(piece, true)
    if (!mine() && !waiting()) return
    if (tryMove(piece) || tryMove(tile)) return
    if (held || ![piece, tile].some(owns)) select(-1)
    held = false
  },
  frame: placeBubbles, sound,
})
let held = false, looked = -1, dangerTimer = 0
function look(cell, tapped, tile = -1) { // where a piece can go; for your own, every enemy that sees it; while one is picked, who would see it on the square you point at
  const g = R?.game
  if (!g) return
  const plan = from >= 0 && helping() ? moves.find(m => m.to === cell || m.to === tile) : null, key = plan ? 'to ' + plan.to : from >= 0 ? from : cell
  if (key === looked && !tapped) return
  looked = key; clearTimeout(pieceTimer); if (tipFor === 'piece') hideTip()
  if (!helping()) return scene.look([], g)
  let lines = [], text = '', at = plan ? plan.to : from >= 0 ? from : cell
  const p = at >= 0 && (plan ? g.at[plan.from] : g.at[at])
  if (plan) { const after = play(g, { from: plan.from, to: plan.to, promo: plan.promo ? 'q' : undefined }); lines = after ? watchers(after, plan.to, p.s) : []; if (lines.length) text = seen(after, lines) + ' would see it here' }
  else if (p && g.alive[p.s] && owns(at)) { lines = watchers(g, at); if (lines.length) text = seen(g, lines) + (lines.length > 1 ? ' see this ' : ' sees this ') + KIND[p.k]; if (from < 0 && !lines.length) lines = sight(g, at).map(path => ({ s: p.s, path })) }
  else if (p && g.alive[p.s] && from < 0) { lines = sight(g, at).map(path => ({ s: p.s, path })); text = about(g, at, p) }
  scene.look(lines, g)
  if (text) pieceTimer = setTimeout(() => {
    if (R?.game !== g) return
    let x, y; if (plan) { [x, y] = scene.screenOf(plan.to); y -= 21 } else { const t = scene.top(p.id); if (!t) return; [x, y] = t }
    showTip('piece', text, x, y); if (tapped) pieceTimer = setTimeout(() => tipFor === 'piece' && hideTip(), 2600)
  }, tapped ? 0 : 340)
}
const seen = (g, lines) => lines.map(l => nameOf(l.s) + "'s " + KIND[g.at[l.path[0]].k]).join(' and ')
// ---------- the chaos helper: only where three or more armies share a board
const chaos = () => !!R && R.mode !== 'pair', helping = () => chaos() && R.helper
const KIND = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
function about(g, cell, p) { // one short line, only when there is something to warn about
  if (R.you < 0 || g.over) return ''
  const T = MODES[R.mode].teams; if (T[p.s] === T[army()]) return ''
  const prey = sight(g, cell).map(path => g.at[path.at(-1)]).filter(q => q?.s === army()).sort((a, b) => 'kqrbnp'.indexOf(a.k) - 'kqrbnp'.indexOf(b.k))[0]
  return prey ? nameOf(p.s) + "'s " + KIND[p.k] + ' can take your ' + KIND[prey.k] : ''
}
// ---------- tips: the game itself speaking, in a white bubble
let tipFor = null, tipTimer = 0, pieceTimer = 0
function showTip(who, text, x, y, below) { // x, y: where the tail points
  const t = $('tip'); clearTimeout(byeT); t.classList.remove('bye'); t.textContent = text; t.hidden = false; tipFor = who; t.classList.toggle('below', !!below)
  t.style.animation = 'none'; const w = t.offsetWidth, h = t.offsetHeight, left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)), top = below ? y + 8 : Math.max(8, y - h - 8); t.style.animation = ''
  t.style.left = left + 'px'; t.style.top = top + 'px'; t.style.setProperty('--tail', Math.max(16 - w / 2, Math.min(w / 2 - 16, x - left - w / 2)) + 'px')
}
let byeT = 0
function hideTip() { if (!tipFor) return; tipFor = null; $('tip').classList.add('bye'); clearTimeout(byeT); byeT = setTimeout(() => $('tip').hidden = true, 150) }
function tipOn(e) { const r = e.getBoundingClientRect(), below = r.top < 89; if (r.width && e.dataset.tip) showTip(e, e.dataset.tip, r.left + r.width / 2, below ? r.bottom : r.top, below) }
addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return
  const on = e.target.closest?.('[data-tip]'); if (on && on === tipFor) return
  clearTimeout(tipTimer); if (tipFor && tipFor !== 'piece') hideTip()
  if (on) tipTimer = setTimeout(() => on.isConnected && tipOn(on), 420)
})
addEventListener('pointerdown', e => { clearTimeout(tipTimer); if (tipFor !== 'piece') hideTip() }, true)
addEventListener('focusin', e => { const on = e.target.closest?.('[data-tip]'); if (on && e.target.matches(':focus-visible') && e.target.tagName !== 'INPUT') tipOn(on) }); addEventListener('focusout', () => { if (tipFor && tipFor !== 'piece') hideTip() })
function drawDanger() { // redrawn once the moving piece has landed
  clearTimeout(dangerTimer); looked = -1
  if (!R?.game) { scene.danger([], null); scene.look([], null); return }
  scene.danger([], R.game); scene.look([], R.game)
  if (helping() && R.you >= 0) dangerTimer = setTimeout(() => R.game && scene.danger(threats(R.game, army()), R.game), 420)
}

function select(cell) {
  asking = null; $('promo').hidden = true
  if (cell !== from && mine() && isTeams(R.mode)) room.send({ t: 'hold', from: cell })
  moves = cell >= 0 ? options(cell) : []; from = cell; looked = -2; look(-1); marks(); layout()
}
function marks() {
  const g = R?.game
  scene.mark(g ? { from, moves: moves.map(m => m.to), hits: moves.filter(m => m.ep !== undefined).map(m => m.to), last: g.last, game: g, check: inCheck(g, g.turn) && !g.over ? kingOf(g, g.turn) : -1 } : {})
}
function tryMove(to) {
  const m = (mine() || waiting()) && moves.find(m => m.to === to)
  if (!m) return false
  if (waiting()) { think(m.from, m.to); select(-1); return false } // false: a dragged piece goes back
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

// ---------- shared 2v2: suggestions ----------
function think(a, b) { // a = -1 takes it back
  if (a < 0) ideas.delete(R.you); else ideas.set(R.you, { seat: R.you, from: a, to: b })
  room.send({ t: 'idea', from: a, to: b }); drawIdeas()
}
function hearIdea(m) {
  if (!R?.game) return
  if (m.from < 0) ideas.delete(m.seat); else { ideas.set(m.seat, m) }
  drawIdeas()
}
function drawIdeas() {
  const g = R.game, on = R.mode === 'pair' && R.phase === 'play' && !g?.over && R.you >= 0
  if (!on) ideas.clear()
  for (const [s, i] of ideas) if (g.at[i.from]?.s !== army(s)) ideas.delete(s)
  scene.ideas([...ideas.values()].map(i => ({ ...i, color: seatColor(R, i.seat) })), g)
  $('team').hidden = !on
  if (!on) return
  const mate = (R.you + 2) % 4, idea = ideas.get(mate), m = mine() && idea && movesFrom(g, idea.from).find(m => m.to === idea.to)
  const button = (text, cls, act) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = act; return b }
  $('team').replaceChildren(m ? button('Play ' + nameOf(mate) + '’s idea', 'main', () => send(m)) : el('span', 'soft', mine() ? 'Your move' : ideas.has(R.you) ? 'Shown to ' + nameOf(mate) : 'Drag a piece to show ' + nameOf(mate) + ' a move'))
  if (!mine() && ideas.has(R.you)) $('team').append(button('Clear', '', () => think(-1, -1)))
}

// ---------- screen ----------
function draw() {
  const g = R.game, inLobby = R.phase === 'lobby'
  if (inLobby && R.you >= 0 && performance.now() - pickedAt < 400) tintMe(picked) // an older answer from the host must not undo my drag
  const looks = armyColors(R)
  if (shownMode !== R.mode) { scene.build(R.mode, looks); shownMode = R.mode; shownSeat = null; lastN = -1 } else if (shownLooks !== looks.join()) scene.recolor(looks)
  shownLooks = looks.join()
  if (!g || g.n !== lastN) drawDanger()
  scene.setGame(g || newGame(R.mode), lastN < 0 || !g || g.n < lastN)
  scene.setOwn(R.mode === 'duo' ? R.you : -1)
  if (g?.over?.team >= 0) scene.finish(g.alive.map((_, a) => a).filter(a => MODES[R.mode].teams[a] === g.over.team), lastN < 0)
  if (shownSeat !== R.you) { scene.setSeat(army(), shownSeat === null); shownSeat = R.you }
  if (g && lastN >= 0 && g.n > lastN) announce(g)
  if (g && shown && g.n === shown.n + 1 && g.mode === shown.mode && !g.events.some(e => e.why === 'resign' || e.why === 'time')) {
    judge(shown, g)
    if (isTeams(R.mode)) tag(g.at[g.last.to]?.id, [seatOf(shown)], 2200) // who made that move
  }
  if (g && isTeams(R.mode) && !shown && !g.n) R.seats.forEach((_, s) => { if (s < g.alive.length) tag(g.at[kingOf(g, s)]?.id, R.mode === 'pair' ? [s, s + 2] : [s], 4000) }) // who plays what
  shown = g
  if (g && g.n !== lastN) {
    if (g.n > lastN && lastN >= 0) ideas.delete((g.n + 1) % 4); else ideas.clear() // used up by the move just made
    if (!(waiting() || mine()) || !owns(from)) from = -1 // a piece picked while waiting stays picked
    moves = from >= 0 ? options(from) : []; asking = null; $('promo').hidden = true
  }
  lastN = g ? g.n : -1
  marks(); drawIdeas()

  $('home').hidden = true; $('lobby').hidden = !inLobby; $('chat').hidden = false
  $('invite').hidden = inLobby; $('resign').hidden = inLobby || R.you < 0 || !!g?.over || !g?.alive[army()]
  $('say').parentElement.hidden = R.you < 0
  if (inLobby) drawLobby(); else picker.close()
  const t = MODES[R.mode].teams, two = new Set(t).size < t.length // a second box for the partner only
  $('sayTeam').hidden = !two; $('chat').className = two ? 'two' : ''; $('say').placeholder = two ? 'Everyone' : 'Say something'
  drawPlayers()
  $('versus').hidden = !g || !R.teams?.some(t => t.name)
  if (!$('versus').hidden) $('versus').replaceChildren(dye(el('b', '', teamName(R, 0)), teamColor(R, 0)), ' vs ', dye(el('b', '', teamName(R, 1)), teamColor(R, 1)))
  $('end').hidden = !g?.over
  if (g?.over) {
    const t = g.over.team, won = R.seats.map((_, s) => s).filter(s => MODES[R.mode].teams[s] === t)
    $('result').textContent = t < 0 ? 'Draw' : won.includes(R.you) ? 'You win' : R.teams?.[t]?.name ? R.teams[t].name + ' win' : won.map(nameOf).join(' and ') + (won.length > 1 ? ' win' : ' wins')
    $('again').hidden = !R.host
  }
  drawClocks()
  if (tipFor instanceof Element && (!tipFor.isConnected || !tipFor.offsetWidth)) hideTip()
  document.title = mine() ? 'Your turn · Chessiles' : 'Chessiles'
  layout()
}
let shown = null
function judge(before, g) { // after the piece has landed: was that a good move?
  const { from, to } = g.last
  setTimeout(() => { const mark = rate(before, { from, to, promo: g.at[to]?.k }); if (mark && R?.game && R.game.n - g.n < 2 && R.game.at[to]?.id === g.at[to]?.id) scene.cheer(to, mark) }, 480)
}
function drawClocks() {
  if (!R?.time || !R.game) return
  R.time.forEach((ms, i) => {
    const e = $('players').children[i]?.querySelector('time'); if (!e) return
    const s = Math.max(0, Math.ceil((ms - (i === running && !R.game.over ? performance.now() - gotAt : 0)) / 1000)), text = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
    if (e.textContent !== text) e.textContent = text
    e.classList.toggle('low', s <= 30 && R.game.alive[army(i)] && !R.game.over)
  })
}
setInterval(drawClocks, 200)
function announce(g) { // one cue per move, the most important one, just after the piece lands
  const mates = MODES[R.mode].teams
  if (g.over) sound(g.over.team >= 0 && mates[R.you] === g.over.team ? 'end' : 'out', 0, 0.55)
  else if (g.events.some(e => e.why !== 'pass')) sound('out', 0, 0.5)
  else if (inCheck(g, g.turn)) sound('check', 0, 0.45)
  else if (mine()) sound('turn', 0, 0.45)
}
function drawPlayers() {
  const g = R.game
  while ($('players').childElementCount > (g ? R.seats.length : 0)) $('players').lastChild.remove()
  if (g) R.seats.forEach((s, i) => { // chips are kept, so the turn colour can glide from one to the next
    const now = !g.over && seatOf(g) === i, chip = $('players').children[i] || $('players').appendChild(el('div'))
    paint(chip, i).className = 'chip' + (now ? ' now' : '') + (g.alive[army(i)] ? '' : ' out')
    chip.setAttribute('role', 'listitem')
    chip.replaceChildren(el('i'), el('span', '', i !== R.you ? nameOf(i) : s.name || (now ? 'Your turn' : 'You')))
    const note = !g.alive[army(i)] ? '' : !g.over && inCheck(g, army(i)) ? 'Check' : s.taken && !s.on ? 'Away' : !s.taken ? 'Bot' : now && i === R.you && s.name ? 'Your turn' : ''
    const mate = (R.mode === 'duo' || R.mode === 'pair') && R.you >= 0 && i === (R.you + 2) % 4
    if (R.time) chip.append(el('time', ''))
    if (mate) { const b = el('b', '', 'Partner'); b.style.color = 'inherit'; b.style.opacity = 0.7; chip.append(b) }
    if (note) { const b = el('b', '', note); if (note !== 'Check') b.style.color = 'inherit'; if (note === 'Bot') b.className = 'bot'; chip.append(b) }
  })
}
// a round colour button: opens the browser's own picker, sends while you drag, and says so when a colour is taken
const side = () => MODES[R.mode].teams[R.you], myColor = () => R.teams ? teamColor(R, side()) : seatColor(R, R.you)
let sentAt = 0, sendT = 0, pickedAt = -1e9, picked = '' // the last colour I chose here, shown at once and sent on at most 20 times a second
function tintMe(c) { // this screen first
  if (R.teams) R.teams[side()].color = c; else R.seats[R.you].color = c
  const looks = armyColors(R); if (looks.join() !== shownLooks) { scene.recolor(looks); shownLooks = looks.join() }
}
const picker = createPicker($('picker'), {
  now: myColor, taken: c => clash(R, c, R.teams ? { team: side() } : { seat: R.you }),
  set(c) {
    picked = c; pickedAt = performance.now(); tintMe(c); drawLobby()
    const go = () => { sentAt = performance.now(); if (!R || R.you < 0) return; room.send({ t: R.teams ? 'team' : 'color', color: picked }); if (!R.teams) try { localStorage.setItem('color', picked) } catch {} }
    clearTimeout(sendT); sendT = setTimeout(go, Math.max(0, sentAt + 50 - performance.now()))
  },
})
function placePicker() { const b = $('teamPick').getBoundingClientRect(), p = $('picker'), w = p.offsetWidth, left = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)); p.style.left = left + 'px'; p.style.bottom = innerHeight - b.top + 13 + 'px'; p.style.setProperty('--tail', b.left + b.width / 2 - left - w / 2 + 'px') }
$('teamPick').onclick = () => { if (!$('picker').hidden) return picker.close(); hideTip(); picker.open(); placePicker() }
addEventListener('pointerdown', e => { if (!$('picker').hidden && !e.target.closest('#picker, #teamPick')) picker.close() }, true)
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('picker').hidden) { picker.close(); $('teamPick').focus() } })
let noteT = 0
function note(text) { clearTimeout(noteT); $('note').textContent = text; $('note').hidden = !text; if (text) noteT = setTimeout(() => $('note').hidden = true, 2600) }
let typedAt = -1e9, nameT = 0
function sameName() { // the partner's letters show up in my box too, without moving my cursor off its place
  const n = $('teamName'), t = R?.teams?.[MODES[R.mode].teams[R.you]]; clearTimeout(nameT)
  if (!n || !t) return
  if (performance.now() - typedAt < 250) { nameT = setTimeout(sameName, 260); return } // let my own letters arrive first
  const old = n.value, now = t.name; n.dataset.was = now
  if (old === now) return
  let at = n.selectionStart, i = 0; while (i < old.length && old[i] === now[i]) i++
  if (i < at) at += now.length - old.length
  n.value = now; if (document.activeElement === n) n.setSelectionRange(at, at)
}
function drawLobby() {
  $('link').textContent = location.href.replace(/^https?:\/\//, '')
  const busy = $('seats').contains(document.activeElement) && document.activeElement.tagName === 'INPUT' ? document.activeElement.id : '', typing = busy === 'name'
  if (!busy) $('seats').dataset.key = ''
  const T = MODES[R.mode].teams, us = T[R.you], key = JSON.stringify([R.mode, R.you, R.seats.map((s, i) => i === R.you ? '' : [s.name, s.taken]), R.teams?.map((t, i) => i === us ? '' : t.name)])
  if ($('seats').dataset.key !== key) {
    const text = $('name')?.value, teamText = $('teamName')?.value
    const cards = R.seats.map((s, i) => {
      const e = paint(el(i === R.you ? 'label' : s.taken ? 'div' : 'button', 'seat' + (i === R.you ? ' you' : s.taken ? '' : ' free')), i)
      e.dataset.s = i
      if (i === R.you) {
        const n = el('input'); n.id = 'name'; n.maxLength = 14; n.placeholder = 'Your name'; n.setAttribute('aria-label', 'Your name'); n.dataset.seat = i
        n.value = typing ? text : s.name
        n.oninput = () => { myName = n.value; try { localStorage.setItem('name', myName) } catch {} room.send({ t: 'name', name: myName }) }
        n.onkeydown = k => { if (k.key === 'Enter') n.blur() }
        e.append(n); if (typing) queueMicrotask(() => n.focus())
      } else e.append(el('span', '', s.taken ? nameOf(i) : 'Open'))
      if (!s.taken) { e.onclick = () => room.send({ t: 'sit', seat: i, name: myName }) }
      return e
    })
    const sides = R.teams?.map((t, i) => { // 2v2: each team's name and colour above its two players
      const head = dye(el('label', 'teamname'), teamColor(R, i)); head.dataset.t = i
      if (i === us) {
        const n = el('input'); n.id = 'teamName'; n.maxLength = 20; n.placeholder = 'Name your team'; n.setAttribute('aria-label', 'Team name'); n.value = busy === 'teamName' ? teamText : t.name
        n.dataset.was = n.value
        n.oninput = () => { // send only what changed
          const a = n.dataset.was, b = n.value; let i = 0, j = 0
          while (i < a.length && i < b.length && a[i] === b[i]) i++
          while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++
          room.send({ t: 'team', at: i === a.length ? 999 : i, del: a.length - i - j, ins: b.slice(i, b.length - j) }); n.dataset.was = b; typedAt = performance.now()
        }; n.onkeydown = k => { if (k.key === 'Enter') n.blur() }
        head.append(n)
      } else head.append(el('span', '', teamName(R, i)))
      const side = el('div', 'side'); side.append(head, ...cards.filter((_, s) => T[s] === i)); return side
    })
    $('seats').className = sides ? 'teams' : ''; $('seats').replaceChildren(...(sides || cards))
    if (busy && !typing) $(busy)?.focus()
    $('seats').dataset.key = key
  }
  sameName()
  const pick = $('teamPick'); pick.hidden = R.you < 0
  pick.textContent = R.teams ? 'Team color' : 'My color'
  if (pick.hidden) picker.close(); else if (!$('picker').hidden) picker.sync()
  for (const e of $('seats').querySelectorAll('[data-s],[data-t]')) { // colours change without rebuilding, so an open picker stays open
    const c = e.dataset.t ? teamColor(R, +e.dataset.t) : seatColor(R, +e.dataset.s); dye(e, c)
    if (e.dataset.t && +e.dataset.t !== us) e.querySelector('span').textContent = teamName(R, +e.dataset.t)
  }
  const free = R.seats.filter(s => !s.taken).length
  $('start').hidden = !R.host
  $('start').textContent = free ? `Start with ${free} bot${free > 1 ? 's' : ''}` : 'Start'
  $('start').className = free ? '' : 'main'; $('copy').className = free ? 'main' : ''
  $('clock').hidden = !R.host; $('clock').textContent = R.clock ? R.clock + ' min each' : 'No timer'
  $('helper').hidden = !R.host || !chaos(); $('helper').textContent = 'Chaos helper ' + (R.helper ? 'on' : 'off'); $('helper').setAttribute('aria-pressed', R.helper)
  $('wait').hidden = R.host
  $('wait').textContent = R.you < 0 ? 'The room is full. You’re watching.' : 'Waiting for the host to start · ' + (R.clock ? R.clock + ' min each' : 'no timer') + (chaos() ? ' · chaos helper ' + (R.helper ? 'on' : 'off') : '')
}
// ---------- name tags (2v2): plain text over a piece, says who is moving it ----------
let head = 21 // where the names and clocks at the top end
const tags = new Map() // piece id -> { e, t }
function untag(id) { const g = tags.get(id); if (g) { clearTimeout(g.t); g.e.remove(); tags.delete(id) } }
function tag(id, seats, ms) {
  if (id === undefined) return
  untag(id)
  const e = el('div', 'tag'); seats.forEach((s, i) => { if (i) e.append(' & '); e.append(paint(el('b', '', nameOf(s)), s)) })
  $('bubbles').append(e); tags.set(id, { e, t: setTimeout(untag, ms, id), seat: seats[0] }); placeBubbles()
}
function hold(m) { // your partner picked a piece up, or put it back
  if (!R?.game) return
  for (const [id, g] of tags) if (g.held) untag(id)
  const id = m.from >= 0 ? R.game.at[m.from]?.id : undefined
  if (id !== undefined && seatOf(R.game) === m.seat) { tag(id, [m.seat], 12000); tags.get(id).held = true }
}
function layout() { // keep the board clear of the panels
  document.body.style.setProperty('--foot', innerHeight - $('bottom').getBoundingClientRect().top + 'px')
  head = $('players').offsetHeight + ($('versus').hidden ? 21 : 47)
  scene.setPad($('players').childElementCount ? head + (R && isTeams(R.mode) ? 21 : 0) : 21, innerHeight - $('bottom').getBoundingClientRect().top + 8)
}
addEventListener('resize', () => requestAnimationFrame(layout))
document.fonts?.ready.then(layout)

// ---------- chat: each line comes out of that player's king ----------
const bubbles = new Map()
function write(m) {
  const p = paint(el('p'), m.seat)
  p.append(el('b', '', m.name || seatName({ ...R, seats: null }, m.seat)), ' ' + m.text); if (m.team) p.className = 'whisper'
  $('log').append(p); while ($('log').childElementCount > 50) $('log').firstChild.remove()
  $('log').scrollTop = 1e6
}
function say(m) {
  if (!R?.seats[m.seat]) return
  write(m); bubble(m)
}
function bubbleOf(seat) {
  let b = bubbles.get(seat)
  if (!b) { b = { e: el('div', 'bubble') }; bubbles.set(seat, b); $('bubbles').append(b.e) }
  paint(b.e, seat); return b
}
function typing(m) { // three dots over the king of whoever is writing
  let b = bubbles.get(m.seat); clearTimeout(b?.dt); b?.e.querySelector('.dots')?.remove()
  if (!m.on) { if (b && !b.e.childElementCount) { b.e.remove(); bubbles.delete(m.seat) } return }
  b = bubbleOf(m.seat); const d = el('p', 'dots'); if (isTeams(R.mode)) d.append(el('b', '', nameOf(m.seat))); d.append(el('i'), el('i'), el('i')); d.setAttribute('aria-label', nameOf(m.seat) + ' is typing'); b.e.append(d)
  b.dt = setTimeout(typing, 4000, { seat: m.seat, on: false }); placeBubbles()
}
let typedTo = null, typedLast = 0
function iType(box) { // tell the others, at most every 2 seconds, and at once when I stop
  const on = !!box?.value.trim(), now = performance.now(), team = on ? box.id === 'sayTeam' : typedTo
  if (!on) { if (typedTo !== null) room?.send({ t: 'typing', on: false, team }); typedTo = null; return }
  if (typedTo === team && now - typedLast < 2000) return
  if (typedTo !== null && typedTo !== team) room?.send({ t: 'typing', on: false, team: typedTo })
  typedTo = team; typedLast = now; room?.send({ t: 'typing', on: true, team })
}
for (const id of ['say', 'sayTeam']) { $(id).addEventListener('input', e => iType(e.target)); $(id).addEventListener('blur', () => iType(null)) }
function bubble(m) {
  typing({ seat: m.seat, on: false }); const b = bubbleOf(m.seat)
  b.e.append(el('p', m.team ? 'whisper' : '', m.text)); while (b.e.childElementCount > 3) b.e.firstChild.remove()
  clearTimeout(b.t); b.t = setTimeout(() => { const d = b.e.querySelector('.dots'); if (d) return b.e.replaceChildren(d); b.e.remove(); bubbles.delete(m.seat) }, SAY_MS + m.text.length * 40)
  sound('say', m.seat); scene.hop(army(m.seat)); placeBubbles()
}
function placeBubbles() {
  for (const [id, g] of tags) { const at = scene.top(id); if (at) g.e.style.translate = `calc(${at[0]}px - 50%) calc(${Math.max(head + 21, at[1])}px - 100%)`; else untag(id) }
  const done = []
  for (const [s, b] of [...bubbles].map(x => [...x, scene.above(army(x[0]))]).sort((p, q) => q[2][1] - p[2][1]).map(([s, b, at]) => [s, { ...b, at }])) {
    const w = b.e.offsetWidth, h = b.e.offsetHeight, [kx, ky] = b.at
    const x = Math.min(innerWidth - w - 8, Math.max(8, kx - w / 2))
    let y = Math.max(63, ky - h - 13)
    for (const d of done) if (x < d.x + d.w && x + w > d.x && y < d.y + d.h && y + h > d.y) y = Math.max(8, d.y - h - 13)
    done.push({ x, y, w, h })
    b.e.style.translate = `${x}px ${y}px` // not transform: the pop-in scale must not move it
    b.e.style.setProperty('--tail', Math.max(-w / 2 + 16, Math.min(w / 2 - 16, kx - x - w / 2)) + 'px')
  }
}
$('chat').onsubmit = e => { // Enter in either box; the hidden button in the form makes that work with two
  e.preventDefault()
  for (const [id, team] of [['say', false], ['sayTeam', true]]) { const t = $(id).value.trim(); if (t && document.activeElement === $(id)) { room.send({ t: 'say', text: t, team }); $(id).value = ''; iType(null) } }
}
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

$('helper').onclick = () => room.send({ t: 'helper' })
$('volume').value = getVolume() * 100
$('volume').oninput = e => { setVolume(e.target.value / 100); e.target.style.setProperty('--v', e.target.value + '%') }
$('volume').style.setProperty('--v', getVolume() * 100 + '%')
$('volume').onchange = () => sound('land') // hear the new level
function setQuality(q) {
  scene.setQuality(q)
  for (const b of $('quality').children) b.setAttribute('aria-pressed', b.value === q)
}
$('quality').onclick = e => { if (!e.target.value) return; setQuality(e.target.value); try { localStorage.setItem('look', e.target.value) } catch {} }
setQuality((() => { try { return localStorage.getItem('look') } catch {} })() || (phone ? 'low' : 'high'))
$('resign').onclick = e => { // two clicks, so nobody gives up by accident
  const b = e.currentTarget
  if (b.className) { b.className = ''; b.textContent = 'Resign'; room.send({ t: 'resign' }) } else { b.className = 'sure'; b.textContent = 'Sure?'; setTimeout(() => { b.className = ''; b.textContent = 'Resign' }, 2500) }
}

// ---------- start ----------
function wear() { // the colour you picked last time, if nobody here has it
  let c = ''; try { c = localStorage.getItem('color') || '' } catch {}
  if (c && !isTeams(R.mode) && R.you >= 0 && !R.seats[R.you].color) room ? room.send({ t: 'color', color: c }) : queueMicrotask(() => room?.send({ t: 'color', color: c }))
}
const on = {
  room(v) { const first = !R; R = v; if (first && v.phase === 'lobby') wear(); gotAt = performance.now(); running = v.game ? seatOf(v.game) : -1; draw() }, say, idea: hearIdea, hold, typing,
  log(lines) { $('log').replaceChildren(); lines.forEach(write) },
  status(t) { $('status').hidden = !t; $('status').textContent = t || '' },
}
function openRoom(code, mode) { room = mode || isHost(code) ? host(code, mode, myName, on) : join(code, () => myName, on) }
function preview(mode) {
  if (shownMode === mode || R) return
  shownMode = mode; scene.build(mode, armyColors({ mode })); scene.setGame(newGame(mode), true); scene.setSeat(0, true); scene.mark({})
}
const code = location.hash.slice(1)
if (/^[a-z0-9]{10}$/.test(code)) { preview('ffa4'); openRoom(code) } else {
  $('home').hidden = false
  $('modes').append(...Object.entries({ ffa4: [[50, 92], [8, 50], [50, 8], [92, 50]], duo: [[50, 92], [8, 50], [50, 8], [92, 50]], pair: [[32, 88], [32, 12], [68, 88], [68, 12]], ffa3: [[50, 88], [10, 22], [90, 22]] }).map(([mode, spots]) => {
    const b = el('button', 'mode'), d = el('div')
    spots.forEach(([x, y], s) => { const i = dye(el('i'), seatColor({ mode }, s)); i.style.left = x + '%'; i.style.top = y + '%'; d.append(i) })
    b.append(d, el('span', '', MODES[mode].name))
    b.onpointerenter = b.onfocus = () => { preview(mode); layout() }
    b.onclick = () => { const c = newCode(); history.replaceState(null, '', '#' + c); openRoom(c, mode) }
    return b
  }))
  preview('ffa4')
}
layout()
addEventListener('hashchange', () => location.reload())
if (location.hostname === '127.0.0.1') window.KINGS = { get R() { return R }, scene, send: m => room.send(m), pick: c => picker.pick(c), movesFrom }
