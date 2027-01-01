// The screen: mode picker, lobby, turn chips, chat bubbles. Joins the rules, the room and the 3D board together.
import { MODES, boardFor, newGame, movesFrom, play, inCheck, kingOf, sight, threats, watchers, armyOf, seatOf, TWISTS, meetOf, RULE } from './rules.js'
import { createScene, phone } from './scene.js'
import { ding, rise, sound, pop, getVolume, setVolume } from './sound.js'
import { askGrade } from './bot.js'
import { createPicker } from './picker.js'
import { host, join, isHost, newCode, FRIENDS } from './net.js'
import { climb, jerome, nondescript, machine, deal, PLACEMENT } from './climb.js'
import { createMuseum, replay } from './museum.js'
import { OPENINGS } from './exhibits.js'
import { daily, today, tried, note as noteDay, dateOf } from './daily.js'
import { remember, past } from './past.js'
import { streakPawn } from './streak.js'
import { study } from './book.js'
import { hello, praise, remark } from './ticker.js'
import { openingSeen } from './lessons.js'
import { advise, why, tip, pointer, newMatch, coachOff, gumpMet, gumpWants, gumpMeets, gumpSent } from './coach.js'
import { createChat } from './gchat.js'
import { createShelf, shelfPlayed, playedTimes } from './shelf.js'
import { lay as layVault, layLooks, take } from './vault.js'
import { visit, moved, finished, counted, METAL_WINS, lawnWaiting, lawnDone, record } from './record.js'
import { BOARDS, EFFECTS, owned, giveLawn, setup, wear as put, unbox, WORTH, priceOf, earn, buy, PAY, openAll, winLook, streak, playedToday, rankOf } from './stuff.js'
import { seatColor, teamColor, teamName, seatName, textOn, isTeams, armyColors, clash, near, isColor, freeColor, RAINBOW, GLOOM, RIFT, LOOKS } from './colors.js'

const SAY_MS = 6500
const $ = id => document.getElementById(id)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
const dye = (e, hex) => { e.style.setProperty('--c', hex); e.style.setProperty('--on', textOn(hex)); e.toggleAttribute('data-rain', [RAINBOW, GLOOM, RIFT].includes(hex)); e.toggleAttribute('data-gloom', hex === GLOOM); e.toggleAttribute('data-rift', hex === RIFT); return e }
const eloOf = foe => foe.tag ?? foe.elo // some have no rating, or do not say
const paint = (e, s) => dye(e, seatColor(R, s))

let R = null, room = null, shownMode = null, shownLooks = '', shownSeat = null, from = -1, moves = [], asking = null, lastN = -1
let gotAt = 0, running = -1 // when the clocks last arrived, and whose was running
let myName = ''; try { myName = localStorage.getItem('name') || '' } catch {}
const mine = () => R?.phase === 'play' && !R.game.over && R.you >= 0 && seatOf(R.game) === R.you
const fighting = () => R?.phase === 'play' && R.you >= 0 && !R.game.over && !!R.game.alive[army()] // still something to lose
const army = (s = R.you) => armyOf(R.mode, s), owns = c => R.you >= 0 && R.game.at[c]?.s === army()
// shared 2v2: while the others move you can show your partner a move
const waiting = () => R?.mode === 'pair' && R.phase === 'play' && !R.game.over && R.you >= 0 && !mine()
const options = c => movesFrom(waiting() ? { ...R.game, turn: army() } : R.game, c)
const ideas = new Map() // seat -> { seat, from, to }
const nameOf = s => seatName(R, s)

const scene = createScene($('board'), {
  ritualStep(ms) { setTimeout(grassGrew, ms + 600) },
  guestTap() { if (lastSaid) gsay(lastSaid, true) },
  guestAway() { gumpSent(); leave() },
  smooth: (() => { try { return JSON.parse(localStorage.getItem('options') || '{}').edges !== 'off' } catch { return true } })(), // the browser wants to know this before the first picture
  hot: (piece, tile, at) => vault ? vault.gallery || shelfIsOpen() || (vault.g.at[piece]?.s === 0 && 'grab' || !!partAt(piece, tile)) : R?.phase === 'lobby' && !suite ? canTrade() && at.who === R.you ? 'grab' : !!spotOf(at) : suite && !treat ? piece >= 0 && 'grab' : treat ? !treat.hit && !!table2 && [table2.from, table2.to].some(c => c === piece || c === tile) : (mine() || waiting()) && (moves.some(m => m.to === piece || m.to === tile) || owns(piece) && 'grab'),
  grab(piece, tile) { // a piece that cannot move lets the tap through to the one behind it
    if (vault) return liftPart(piece)
    if (R?.phase === 'lobby' && !suite) return canTrade() && piece === R.you ? { cell: piece } : null
    if (treat) return !treat.hit && table2 && (tile === table2.from || piece === table2.from) ? { cell: table2.from } : null
    if (suite) return pickUp(piece)
    if (!(mine() || waiting()) || moves.some(m => m.to === piece || m.to === tile)) return null
    const own = [tile, piece].filter(owns), cell = own.includes(from) ? from : own.find(c => options(c).length) ?? own[0] // the square you touch wins over a tall piece leaning over it
    if (cell === undefined) return null
    held = from === cell; select(cell); return { cell }
  },
  drop: (cell, under) => vault ? dropPart(meant(vault.g, cell, under)) : treat ? cell === table2?.to && eat() : suite ? putDown(meant(table, cell, under)) : R?.phase === 'lobby' ? trade(cell) : tryMove(cell),
  look,
  hover,
  tap(piece, tile, floor, at) {
    if (vault) { if (vault.gallery) return vault.gallery.moving || leaveGallery(); if (vault.busy) return shelfOpen(false); const part = partAt(piece, tile); if (part) takePart(part); return }
    if (R?.phase === 'lobby' && !suite) { const s = !busyTap && spotOf(at); if (s) { overT(); $(s).onclick() } return }
    if (treat) { if (table2 && [table2.from, table2.to].some(c => c === piece || c === tile)) eat(); return }
    if (suite) return poke(piece)
    look(piece, true, tile)
    if (!mine() && !waiting()) return
    const was = asking, go = c => tryMove(c) || (asking && asking !== was) // asking: the pawn arrived and may choose what to become
    if (go(floor ? tile : piece) || go(floor ? piece : tile)) return
    const other = held ? [tile, piece].find(c => c !== from && owns(c) && options(c).length) ?? -1 : -1 // the same spot again: the other piece there
    if (other >= 0) select(other); else if (held || ![piece, tile].some(owns)) select(-1)
    held = false
  },
  awake() { drawStreak(); drawHops() }, // the scene can draw now: the small pawns on the buttons are its pictures
  frame: placeBubbles, sound: (...a) => { if (bare !== 'away') sound(...a) }, pop: (...a) => { if (bare !== 'away') pop(...a) }, rise: (...a) => { if (bare !== 'away') rise(...a) },
})
setInterval(() => { // names of special pieces take on the light inside the piece
  for (const e of document.querySelectorAll('[data-rain]:is(.who, .now, .bubble)')) { const c = scene.glow(e.hasAttribute('data-gloom') ? GLOOM : e.hasAttribute('data-rift') ? RIFT : RAINBOW); c?.forEach((v, i) => e.style.setProperty('--q' + (i + 1), v)) }
}, 700)
let held = false, looked = -1, dangerTimer = 0
function look(cell, tapped, tile = -1) { // where a piece can go; for your own, every enemy that sees it; while one is picked, who would see it on the square you point at
  const g = R?.game
  if (!g || treat) return
  if (from < 0 && owns(tile)) cell = tile
  const plan = from >= 0 && helping() ? moves.find(m => m.to === cell || m.to === tile) : null, key = plan ? 'to ' + plan.to : from >= 0 ? from : cell
  if (key === looked && !tapped) return
  looked = key
  if (!helping()) return scene.look([], g)
  let lines = []; const at = plan ? plan.to : from >= 0 ? from : cell, p = at >= 0 && (plan ? g.at[plan.from] : g.at[at])
  if (plan) { const after = play(g, { from: plan.from, to: plan.to, promo: plan.promo ? 'q' : undefined }); lines = after ? watchers(after, plan.to, p.s) : [] }
  else if (p && g.alive[p.s] && (owns(at) || from < 0)) { if (owns(at)) lines = watchers(g, at); if (from < 0 && !lines.length) lines = sight(g, at).map(path => ({ s: p.s, path })) }
  scene.look(lines, g)
}
// ---------- the sight helper: only where three or more armies share a board
const chaos = () => !!R && MODES[R.mode].seats > 2 && R.mode !== 'pair', helping = () => chaos() && R.helper
// ---------- tips: the game itself speaking, in a white bubble
let tipFor = null, tipTimer = 0
function showTip(who, text, x, y, below) { // x, y: where the tail points
  const t = $('tip'); clearTimeout(byeT); t.classList.remove('bye'); t.replaceChildren(...(who.dataset?.pic ? [Object.assign(new Image(233, 144), { src: who.dataset.pic, alt: '' })] : []), ...(text.includes('|') ? [el('span', 'cols')] : [text])); if (text.includes('|')) t.lastChild.append(...text.split('|').map(x => el('i', '', x))); t.classList.toggle('pic', !!who.dataset?.pic); t.hidden = false; tipFor = who; t.classList.toggle('below', !!below); t.classList.remove('beside')
  t.style.animation = 'none'; const w = t.offsetWidth, h = t.offsetHeight, left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)), top = below ? y + 8 : Math.max(8, y - h - 8); t.style.animation = ''
  t.style.left = left + 'px'; t.style.top = top + 'px'; t.style.setProperty('--tail', Math.max(16 - w / 2, Math.min(w / 2 - 16, x - left - w / 2)) + 'px')
}
let byeT = 0
// teams: the first person on a team leads it, and it stands on that one's board. Drag your pawn onto anybody to change places
const leaderOf = t => { const T = MODES[R.mode].teams, of = R.seats.map((_, s) => s).filter(s => T[s] === t); return of.find(s => R.seats[s].taken) ?? of[0] }
const canTrade = () => R?.phase === 'lobby' && isTeams(R.mode) && R.you >= 0 && !R.paused && !going
let taught = false; try { taught = !!localStorage.getItem('traded') } catch {}
function trade(seat) { room.send({ t: 'trade', seat }); taught = true; try { localStorage.setItem('traded', '1') } catch {} return true }
let teachT = 0; function teachDrag() { clearTimeout(teachT); if (taught || !canTrade()) return; teachT = setTimeout(() => { if (taught || !canTrade() || suite || bare || document.body.classList.contains('setting') || !$('picker').hidden) return; taught = true; scene.teach(R.you, (R.you + 2) % 4, (x, y, k) => { const h = $('hand'); h.hidden = x === undefined; if (!h.hidden) { h.style.translate = `${x}px ${y}px`; h.style.opacity = k } }) }, 1500) } // a hand shows it once, until you have done it yourself
// in the menu your own pawn is a second way to the colours, the floor one to the boards, and a pawn nobody has taken one to the invite
const spotOf = at => !at || going || !R || R.you < 0 || R.paused || $('looks').hidden ? '' : at.who === R.you ? 'teamPick' : R.seats[at.who]?.taken === false ? 'copy' : at.ground ? 'mine' : ''
let over = null, busyTap = false
function overT() { if (over) { clearTimeout(tipTimer); if (tipFor === over) hideTip(); over = null } }
function hover(at, e) { // a small word beside the mouse. It comes when the mouse rests, and then stays with it
  if (namesOn()) { const c = at.tile >= 0 ? at.tile : -1; if (c !== hovered) { hovered = c; writeNames() } return } // in a game with Gumpherd: the name of the square under the mouse is written on it
  const spot = bare || !$('picker').hidden ? '' : suite ? !table.last && PICKS.find(p => p.id === table.at[at.piece]?.id)?.label : R?.phase === 'lobby' && spotOf(at); if (!spot) return overT()
  if (over?.spot !== spot) { overT(); over = { spot } }
  over.x = e.clientX; over.y = e.clientY; const mine1 = over, show = () => { if (over === mine1 && !going) showTip(mine1, { mine: 'Change board', copy: 'Invite a friend', teamPick: R.teams ? 'Drag to swap places' : 'Change color' }[spot] || spot, mine1.x, mine1.y - 5) }
  if (tipFor === over) { const t = $('tip'), w = t.offsetWidth, left = Math.max(8, Math.min(innerWidth - w - 8, over.x - w / 2)); t.style.left = left + 'px'; t.style.top = Math.max(8, over.y - 5 - t.offsetHeight - 8) + 'px'; t.style.setProperty('--tail', Math.max(16 - w / 2, Math.min(w / 2 - 16, over.x - left - w / 2)) + 'px') } else { clearTimeout(tipTimer); tipTimer = setTimeout(show, 340) }
}
function hideTip() { if (!tipFor) return; tipFor = null; $('tip').classList.add('bye'); clearTimeout(byeT); byeT = setTimeout(() => $('tip').hidden = true, 150) }
function tipOn(e) { const r = e.getBoundingClientRect(), below = r.top < 89; if (!r.width || !e.dataset.tip) return
  showTip(e, e.dataset.tip, r.left + r.width / 2, below ? r.bottom : r.top, below)
  const page = e.closest('#prefs > div')?.getBoundingClientRect(), t = $('tip'); if (!page || page.right + 13 + t.offsetWidth + 8 > innerWidth) return // on the settings page it stands beside the page, so it never covers a line
  const h = t.offsetHeight, mid = r.top + r.height / 2, top = Math.max(8, Math.min(innerHeight - h - 8, mid - h / 2)); t.classList.remove('below'); t.classList.add('beside'); t.style.left = page.right + 13 + 'px'; t.style.top = top + 'px'; t.style.setProperty('--at', mid - top + 'px')
}
addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return
  const on = e.target.closest?.('[data-tip]'); if (on && on === tipFor) return
  clearTimeout(tipTimer); hideTip(); over = null
  if (on) tipTimer = setTimeout(() => on.isConnected && tipOn(on), 420)
})
addEventListener('pointerdown', e => { if (tipFor && $('tip').classList.contains('beside') && tipFor.contains(e.target)) return; clearTimeout(tipTimer); hideTip() }, true) // beside the settings it stays while you try the choices
addEventListener('focusin', e => { const on = e.target.closest?.('[data-tip]'); if (on && e.target.matches(':focus-visible') && e.target.tagName !== 'INPUT') tipOn(on) }); addEventListener('focusout', () => { if (!($('tip').classList.contains('beside') && tipFor?.matches(':hover'))) hideTip() })
function drawDanger() { // redrawn once the moving piece has landed
  clearTimeout(dangerTimer); looked = -1
  if (!R?.game) { scene.danger([], null); scene.look([], null); return }
  scene.danger([], R.game); scene.look([], R.game)
  if (helping() && R.you >= 0) dangerTimer = setTimeout(() => R.game && scene.danger(threats(R.game, army()), R.game), 420)
}

function select(cell) {
  if (cell >= 0 && cell !== from) sound('lift', R.game.at[cell]?.k)
  unask()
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
  if (!m.promo) { if (nag(m)) return false; send(m); return true }
  asking = m; document.body.classList.add('choosing') // the pawn arrived: which piece should it be?
  scene.choose(R.game.at[m.from].id, m.to, k => { document.body.classList.remove('choosing'); const was = asking; asking = null; if (k && was) send({ ...was, promo: k }); else select(-1) })
  return false
}
// ---------- Gumpherd, the coach. He drops onto the board after your first move, talks in a chat box, and shows what he means with a see-through piece ----------
new ResizeObserver(() => placeBubbles()).observe($('gchat')) // other words, another width: the bubble stays over his head also while the picture stands still
const gchat = createChat($('gchat')), pause = ms => new Promise(k => setTimeout(k, ms))
let judging = '', coached = false, here = false, met1 = false, openN = null, tipN = -1, seenN = -1, gone = 0, nagged = '', stuckT = 0, hovered = -1, spoke = -99 // spoke: when he last said something, counted in moves of both sides
const quiet = n => R.game.n - spoke < n // he leaves you alone for a while after that
const GUMP_SPOTS = [39, 32, 31, 24, 47, 40, 23, 16, 38, 33, 30, 25, 46, 41] // at the edge of the board, out of the way, and not too far up, so his words have room above him. Any empty square does when those are taken
const gumpSpot = g => { const aimed = new Set(); if (mine()) for (let c = 0; c < 64; c++) if (g.at[c]?.s === R.you) for (const m of movesFrom(g, c)) aimed.add(m.to); const free = c => !g.at[c]; return GUMP_SPOTS.find(c => free(c) && !aimed.has(c)) ?? GUMP_SPOTS.find(free) ?? [...g.at.keys()].find(free) } // empty, and not a square you could move to
const namesOn = () => !bare && R?.phase === 'play' && R.mode === 'solo' && !R.game.over && !coachOff() && (r => r.wins + r.losses + r.draws < 25)(record()) // new players see the name of the square under the mouse, written on it
function writeNames() { scene.tileNotes(hovered >= 0 ? [{ cell: hovered, text: square(hovered) }] : []) }
let lastSaid = null, arriving = null
function gsay(lines, keep = false) { spoke = R.game?.n ?? -99; if (keep) lastSaid = lines; return gchat.say(lines) } // keep: tapping him says it again
// he comes onto the board when he has something to say: the first time to meet you, then only when it matters
function arrive() {
  if (here) return Promise.resolve(true)
  if (!R.game) return Promise.resolve(false) // you have left the board already
  return arriving ||= (async () => { const cell = gumpSpot(R.game); if (cell === undefined) return false; here = true; scene.guest(cell); await pause(1100); return here })().finally(() => arriving = null)
}
async function invade() { // the very first time
  if (!await arrive()) return; gumpMeets()
  gsay(["I'm Gumpherd, your Chessiles coach.", 'Drag me away if you want me gone.'])
}
const BLESSING = ['You beat Jerome Winston.', 'I trained him, you know. Greatest apprentice I ever had.', 'He learned everything I knew, then stopped listening to me.', 'Nobody had beaten him until now. Hold still.', 'There. Rainbow pieces. Use them better than he did.']
const RIVAL = { meet: ['That is the Chessiles Advanced AI.', 'It is after my job. Says a machine can coach better than I can.', 'And it cheats. Watch for moves no piece can make.'], bent: ['Not a legal move. It bends the rules.', 'A piece cannot move like that. It did anyway.', 'It cheats and calls it advanced.'], won: ['You beat it. It is not taking my job today.', 'It cheated and you still won. Remember that.'], lost: ['It beat you with moves that were not even legal.', 'Does not count. Go again.'] }
const rival = () => R?.climb?.foe?.name === machine().name
let rivalMet = false, bentN = -1, bents = 0, rivalEnd = false, telling = false
async function story(lines) { // a scene he always plays, whether or not you have asked for his help
  telling = true; try { if (!await arrive()) return; if (!gumpMet()) lines = ["I'm Gumpherd, your Chessiles coach.", ...lines]; gumpMeets(); await gsay(lines, true) } finally { telling = false }
}
async function summon(lines) { if (R?.mode !== 'solo' || !gumpWants() || !gumpMet() || !await arrive()) return; gsay(lines, true) }
function leave() { here = false; clearTimeout(stuckT); hovered = -1; writeNames(); scene.guest(null); gchat.hush() }
// Gumpherd tells you before a move that gives a piece away or ends a won game in stalemate. The move is not made: play it again and it goes through
const coaching = () => R?.mode === 'solo' && !R.climb?.day && !R.game?.twist // not in the daily puzzle, where a hint would give the answer away, and not in chaos, where the pieces move differently
function nag(m) {
  if (!(here || gumpMet() && gumpWants()) || !coaching()) return false
  const key = R.game.n + ':' + m.from + m.to; if (nagged === key) return false
  const a = advise(R.game, m) // a stalemate: the rules say so
  if (a) { nagged = key; summon([a.text + (a.first ? ' Play it again if you want it anyway.' : '')]); return true }
  if (quiet(6)) return false
  if (judging === key) return true; judging = key; const n0 = R.game.n, g0 = R.game, first = !coached // the engine looks at the move before it is made: a mistake is not played yet
  askGrade(g0, { from: m.from, to: m.to, promo: m.promo }, 200).then(mark => {
    if (judging !== key) return; judging = ''; if (!R?.game || R.game.n !== n0 || !mine()) return
    coached = true; nagged = key // only blunders hold a move: a quick look calls too many fair moves mistakes
    if (mark === '??') summon([why(g0, m) + (first ? ' Play it again if you want it anyway.' : '')])
    else send(m)
  })
  return true
}
function afterMove() { clearTimeout(stuckT); nagged = '' }
function watchTurn() { // called with every redraw. He comes after your first move and their answer. Later, when you are stuck for a while, he says what to look for
  if (R?.game && R.game.n !== seenN) { seenN = R.game.n; afterMove() } // a move was made
  if (here && R?.game?.over && !gone && !telling) gone = setTimeout(() => { gone = 0; leave() }, rivalEnd ? 16000 : 4000) // the game is over: he steps off
  if (R?.mode === 'solo' && rival()) { // against the machine that wants his job
    if (mine() && !rivalMet && R.game.n >= (openN ?? R.game.n) + 2) { rivalMet = true; setTimeout(() => story(RIVAL.meet), 1600) }
    if (R.game.last?.bent && R.game.n !== bentN) { bentN = R.game.n; if (bents++ % 3 === 0) story([RIVAL.bent[Math.floor(bents / 3) % 3]]) }
    if (R.game.over && !rivalEnd) { rivalEnd = true; setTimeout(() => story(R.game.over.team === R.you ? RIVAL.won : RIVAL.lost), 3500) }
  }
  if (R?.mode === 'solo' && mine()) {
    openN ??= R.game.n; if (!gumpMet() && !here && !met1 && gumpWants() && R.game.n >= openN + 2) { met1 = true; setTimeout(invade, 1600) } // meeting him happens once
    if (gumpMet() && gumpWants() && !quiet(10) && R.game.n !== tipN) { tipN = R.game.n; const t = tip(R.game, R.you); if (t) summon([t]) }
  }
  clearTimeout(stuckT); if (!here || !coaching() || !mine() || quiet(10)) return
  const n = R.game.n; stuckT = setTimeout(async () => { if (!here || !mine() || R.game.n !== n) return; const s = await pointer(R.game); if (s && here && mine() && R.game.n === n) gsay([s], true) }, 20000)
}
function unask() { if (!asking) return; asking = null; document.body.classList.remove('choosing'); scene.unchoose() }
addEventListener('keydown', e => { // the same choice from the keyboard: the first letter or the number, Escape takes the move back
  if (!asking || writing() || e.ctrlKey || e.metaKey || e.altKey) return; const i = ['q', 'r', 'b', 'n'].indexOf(e.key.toLowerCase()), j = i >= 0 ? i : ['1', '2', '3', '4'].indexOf(e.key)
  if (j < 0 && e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); scene.chosen(j >= 0 ? j : undefined)
}, true)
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
const melts = !!document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches; document.documentElement.classList.toggle('melts', melts) // only day and night still use this
// Between screens the camera travels (scene.travel). The panels step aside at once and the new ones come in when it arrives
let going = false
function change() {
  going = true; document.body.classList.add('moving'); hideTip(); picker.close()
  scene.travel(() => { going = false; try { render() } finally { document.body.classList.remove('moving') } }, { hall: R.phase === 'lobby' && !suite, me: () => R.you, army: () => ['suite', 'treat'].includes(shownMode) || R.you < 0 ? 0 : army() })
}
function flow(fn) { // the menu stays and only its contents change: buttons glide to their new width, the panel to its new height
  if (!melts) return fn()
  const all = () => [...document.querySelectorAll('#rules > button, #go > button, #lobby')].filter(e => e.offsetWidth), was = new Map(all().map(e => [e, [e.offsetWidth, e.offsetHeight]])); fn()
  for (const e of all()) { const w = was.get(e), o = { duration: 280, easing: 'cubic-bezier(.3, 0, .1, 1)' }
    if (!w) e.animate({ opacity: [0, 1], scale: ['.92', '1'] }, o)
    else if (e.id === 'lobby') { if (w[1] !== e.offsetHeight) e.animate({ height: [w[1] + 'px', e.offsetHeight + 'px'], overflow: ['clip', 'clip'] }, o) }
    else if (w[0] !== e.offsetWidth) e.animate({ width: [w[0] + 'px', e.offsetWidth + 'px'], flex: ['none', 'none'] }, o) }
}
function dim() { // after a match, on the way to the prize: the picture fades out, and softly in again
  going = true; document.body.classList.add('moving', 'dim'); hideTip(); picker.close()
  setTimeout(() => { going = false; try { render() } finally { setTimeout(() => document.body.classList.remove('moving', 'dim'), 90) } }, 450)
}
let screenNow = null
function draw() {
  if (R.phase !== 'lobby' || R.you < 0) suite = vault = null
  if (R.phase === 'lobby' || !R.game?.over) dropTreat()
  if (hovered >= 0 && !namesOn()) { hovered = -1; writeNames() } // the name on a square goes with the match
  metalWon()
  const next = R.phase === 'lobby' ? vault ? 'vault' : suite ? 'suite' : 'lobby ' + R.mode : treat ? 'treat' : 'play', was = screenNow; screenNow = next
  if (bare === 'away' && R.phase !== 'lobby') strip('') // the match began while nobody was at the menu
  if (going) return // on its way already: the newest state is drawn when it arrives
  if (!was || was === next) render(); else if (was.startsWith('lobby') && next.startsWith('lobby')) flow(render); else if (next === 'treat' || next === 'vault' || was === 'vault') dim(); else change()
}
function render() {
  if (vault) { drawVault(); for (const id of ['title', 'lobby', 'wardrobe', 'shown', 'looks', 'you']) $(id).hidden = true; $('end').hidden = true; document.body.classList.remove('suite', 'treat'); document.body.classList.add('playing'); $('back').hidden = false; $('back').lastChild.textContent = 'Back'; $('quit').hidden = true; drawNames(); return }
  document.body.classList.toggle('treat', !!treat && !treat.done); if (treat) { drawTreat(); $('end').hidden = !treat.done; for (const id of ['prev', 'next', 'fix', 'title', 'lobby', 'wardrobe', 'shown', 'looks', 'you']) $(id).hidden = true; document.body.classList.remove('suite'); document.body.classList.add('playing'); $('back').hidden = false; $('back').lastChild.textContent = 'Home'; $('quit').hidden = true; drawNames(); if (treat.done) layout(true); return }
  const g = R.game, inLobby = R.phase === 'lobby'
  if (inLobby && R.you >= 0 && performance.now() - pickedAt < 400) tintMe(picked) // an older answer from the host must not undo my drag
  const sides = [0, 1].map(a => R.seats[leaderOf(a)]?.board || 'slate'), square = !inLobby && MODES[R.mode].board === 'square'
  if (square) scene.setBoards(sides); else if (MODES[R.mode].board === 'square') sides.forEach(scene.warm) // ready before the game starts
  R.seats.forEach(s => scene.prime(s.effect))
  if (inLobby) { suite ? drawSuite() : drawHall(); if (lastN !== -1 || shown) drawDanger() } else {
    const looks = armyColors(R)
    if (shownMode !== R.mode) { scene.build(R.mode, looks); shownMode = R.mode; shownSeat = null; lastN = -1 } else if (shownLooks !== looks.join()) scene.recolor(looks)
    shownLooks = looks.join()
    if (g.n !== lastN) drawDanger()
    scene.setGame(viewing(g), lastN < 0 || g.n < lastN, shown && R.seats[seatOf(shown)]?.effect)
    scene.setOwn(R.mode === 'duo' ? R.you : -1)
    if (g.over?.team >= 0) scene.finish(g.alive.map((_, a) => a).filter(a => MODES[R.mode].teams[a] === g.over.team), lastN < 0, !!R.climb && g.over.team !== MODES[R.mode].teams[R.you])
    if (shownSeat !== R.you) { scene.setSeat(army(), shownSeat === null); shownSeat = R.you }
  }
  if (g && lastN >= 0 && g.n > lastN) announce(g)
  if (!g) { trail.length = log.length = 0; newMatch(); spoke = -99; met1 = false; openN = null; rivalMet = false; bentN = -1; bents = 0; rivalEnd = false; if (here) leave() } else { if (trail.length && g.n < trail.at(-1).n) trail.length = log.length = 0; if (g.n !== trail.at(-1)?.n) { trail.push(g); log.push(g) } if (trail.length > 5) trail.shift() }
  if (g?.over && shown && !shown.over && R.you >= 0 && at !== 'stage' && g.n > 10 && !g.twist && ['duel', 'solo'].includes(R.mode)) { const back1 = g.events.some(e => e.why === 'resign' || e.why === 'time') ? 1 : 3; remember(g, trail.find(x => x.n === g.n - back1), [0, 1].map(i => i === R.you ? R.seats[i].name || 'You' : nameOf(i)), armyColors(R), R.seats.map(s => s.board || 'slate'), R.you, log[Math.floor(log.length / 2)]) } // hangs in the museum from now on
  if (g && shown && R.climb?.day && g.n > shown.n) { if (!g.over) { if (!tried()) noteDay(R.climb.day.day, { ok: false }) } else if (!shown.over && !(tried()?.secs)) noteDay(R.climb.day.day, { ok: g.over.team === R.you, secs: Math.max(1, Math.round((performance.now() - dayAt) / 1000)) }) }
  if (g?.over && shown && !shown.over && R.you >= 0 && g.n > 7 && at !== 'stage') playedToday()
  if (g?.over && shown && !shown.over && R.you >= 0 && g.n > 7 && at !== 'stage' && ['duel', 'solo'].includes(R.mode)) finished(g.over.team < 0 ? 0 : g.over.team === MODES[R.mode].teams[R.you] ? 1 : -1)
  if (g?.over && shown && !shown.over && R.you >= 0 && g.n > 7 && at !== 'stage' && !R.climb?.day && g.over.team === MODES[R.mode].teams[R.you]) counted(R.mode === 'solo' ? 0 : R.seats.filter((s, i) => s.taken && MODES[R.mode].teams[i] !== g.over.team).length, g.n / MODES[R.mode].seats)
  if (g?.over && shown && !shown.over && R.you >= 0 && g.over.team === MODES[R.mode].teams[R.you]) prize()
  if (g?.over && shown && !shown.over && R.you >= 0 && g.over.team !== MODES[R.mode].teams[R.you] && g.n > 7 && at !== 'stage' && !R.climb?.day) paid = earn(g.over.team < 0 ? PAY.draw : PAY.lose)
  if (g && shown && g.n === shown.n + 1 && g.mode === shown.mode && !g.events.some(e => e.why === 'resign' || e.why === 'time')) {
    judge(shown, g)
    { const o = openingSeen(g, seatOf(shown) === R.you, R.you < 0, nameOf(seatOf(shown))); if (o) lesson(o.title, o.note) }
    if (R.you >= 0 && ['duel', 'solo'].includes(R.mode)) moved(shown, g, seatOf(shown), R.you)
    { const own = seatOf(shown) === R.you, count = g => g.at.filter(Boolean).length; if (own) fast = performance.now() - myTurnAt < 1000 ? fast + 1 : 0; takes = count(g) < count(shown) ? takes + 1 : 0; const r = remark(shown, g, R.you < 0 ? -1 : army(), { fast, takes }); if (own && fast >= 4) fast = 0; if (takes > 2) takes = 0; if (r) setTimeout(() => scene.speak(...r), 380) }
    if (isTeams(R.mode)) tag(g.at[g.last.to]?.id, [seatOf(shown)], 2200) // who made that move
  }
  if (g && isTeams(R.mode) && !shown && !g.n) R.seats.forEach((_, s) => { if (s < g.alive.length) tag(g.at[kingOf(g, s)]?.id, R.mode === 'pair' ? [s, s + 2] : [s], 4000) }) // who plays what
  if (g && !g.n) fast = takes = 0
  if (g && g.n !== shown?.n && mine()) myTurnAt = performance.now()
  watchTurn()
  const shown0 = shown; shown = g
  if (g && g.n !== lastN) {
    if (g.n > lastN && lastN >= 0) ideas.delete((g.n + 1) % 4); else ideas.clear() // used up by the move just made
    if (!(waiting() || mine()) || !owns(from)) from = -1 // a piece picked while waiting stays picked
    moves = from >= 0 ? options(from) : []; unask()
  }
  lastN = g ? g.n : -1
  marks(); drawIdeas()

  $('title').hidden = !inLobby || !!suite; document.body.classList.toggle('suite', !!suite); $('back').hidden = !suite && inLobby && R.host; $('back').lastChild.textContent = suite ? 'Done' : inLobby ? 'Leave' : 'Home'; $('quit').hidden = inLobby || !fighting(); document.body.classList.toggle('playing', !inLobby); if (inLobby) $('exit').hidden = true; else $('you').hidden = $('looks').hidden = true; $('wardrobe').hidden = $('shown').hidden = !suite; $('lobby').hidden = !inLobby; $('chat').hidden = inLobby && crowdOf(R) < 2 // nobody to talk to yet
  $('invite').hidden = inLobby; if (g?.over) $('exit').hidden = true
  if (R.you < 0) $('chat').hidden = true
  drawNames(); if (inLobby) drawLobby(); else picker.close()
  const t = MODES[R.mode].teams, two = !inLobby && new Set(t).size < t.length // a second box for the partner only, in the game
  $('sayTeam').hidden = !two; $('chat').className = R.climb ? 'solo' : two ? 'two' : ''; if (R.climb) $('chat').hidden = true; $('say').placeholder = two ? 'Everyone' : 'Say something'
  drawPlayers()
  const X = TWISTS[g?.twist]; $('twist').hidden = !X; if (X) $('twist').replaceChildren(el('b', '', X.name), ' · ' + X.about)
  if (g && !g.n && !shown0) { meet(X); setTimeout(() => R?.game && !R.game.over && R.game.n < 2 && scene.speak(...hello()), meetOf(R.mode) + (X ? RULE : 0) + 150) } else if (inLobby && !$('reveal').matches('.yours') || g?.n && !g.over && $('reveal').matches('.meet, .prism')) $('reveal').hidden = true // a prize is announced after the end
  $('versus').hidden = !g || !R.teams?.some(t => t.name)
  if (!$('versus').hidden) $('versus').replaceChildren(dye(el('b', '', teamName(R, 0)), teamColor(R, 0)), ' vs ', dye(el('b', '', teamName(R, 1)), teamColor(R, 1)))
  if (!g?.over) { clearTimeout(toldT); if (told) unlabel(); told = false; paid = 0; review = null; resultFor = null }
  $('end').hidden = !told
  if (g?.over) {
    const t = g.over.team, won = R.seats.map((_, s) => s).filter(s => MODES[R.mode].teams[s] === t)
    const mine = R.you >= 0 && won.includes(R.you), c = R.climb, n = c?.scores.length
    const text = t < 0 ? 'Draw' : c?.day ? t === R.you ? 'Solved' : 'Not today' : mine ? 'You win' : R.teams?.[t]?.name ? R.teams[t].name + ' win' : won.map(nameOf).join(' and ') + (won.length > 1 ? ' win' : ' wins')
    $('result').textContent = text; $('result').hidden = t >= 0 // a winner wears it on the king
    $('again').hidden = !R.host; $('again').textContent = 'Continue'
    if (resultFor !== g.over) { resultFor = g.over; review = { i: log.length - 1 }; showResult(g, t < 0 || R.you < 0 ? 'draw' : mine ? 'win' : 'lose', t < 0 || mine || R.you < 0 || c?.day ? text : 'You lose', text); paintReview() }
    $('pay').hidden = !paid; $('pay').replaceChildren('+' + paid, el('i', 'coin')); $('gain').hidden = !c || !!c.foe.unrated || c.free; $('share').hidden = !c?.day
    if (c?.day) { const s = tried(); $('gain').hidden = false; $('gain').className = ''; $('gain').textContent = (t === R.you && s?.secs ? s.secs + (s.secs === 1 ? ' second' : ' seconds') + ' · ' : '') + c.day.title }
    else if (c) { $('gain').textContent = n < PLACEMENT ? 'Rating in ' + (PLACEMENT - n) + (PLACEMENT - n > 1 ? ' games' : ' game') : n === PLACEMENT ? 'Your rating: ' + c.rating : (c.gain < 0 ? '−' : '+') + Math.abs(c.gain) + ' · ' + c.rating + ' ' + rankOf(c.rating); $('gain').className = n <= PLACEMENT ? '' : c.gain < 0 ? 'down' : 'up' }
  }
  drawClocks()
  if (tipFor instanceof Element && (!tipFor.isConnected || !tipFor.offsetWidth)) hideTip()
  document.title = mine() ? 'Your turn · Chessiles' : 'Chessiles'
  layout(told)
}
const trail = [], log = [] // the last few positions of this match, and every position of it
let review = null, resultFor = null // at the end of a match: review.i is the position of it that is on the board
const viewing = g => review && g?.over && log[review.i] ? log[review.i] : g
let shown = null, revealT = 0, fast = 0, takes = 0, myTurnAt = 0 // fast: how many of your moves in a row took under a second. takes: captures in a row
const KIND = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' }, square = c => 'abcdefgh'[c & 7] + (8 - (c >> 3)) // what Chessiles Advanced AI says about a move that does not exist: just the move, like Rook h4
function judge(before, g) { // after the piece has landed: was that a good move?
  const { from, to } = g.last
  const start = performance.now()
  if (g.last.bent) return setTimeout(() => R?.game && say({ seat: 1 - R.you, text: KIND[before.at[from].k] + ' ' + square(to) }), 620)
  askGrade(before, { from, to, promo: g.at[to]?.k }).then(mark => { if (mark) setTimeout(() => { if (R?.game && R.game.n >= g.n && R.game.n - g.n < 3 && R.game.at[to]?.id === g.at[to]?.id && scene.cheer(to, mark)) { ding(mark, 0.06); const r = praise(mark, g.at[to].s === (R.you < 0 ? -1 : army()), g.at[to].k); if (r) scene.speak(...r) } }, Math.max(0, 480 - performance.now() + start)) })
}
function drawClocks() {
  if (!R?.time || !R.game) return
  R.time.forEach((ms, i) => {
    const e = $('players').children[i]?.querySelector('time'); if (!e) return
    const s = Math.max(0, Math.ceil((ms - (i === running && !R.game.over ? Math.max(0, performance.now() - gotAt) : 0)) / 1000)), text = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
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
    chip.replaceChildren(el('i'), el('span', '', i !== R.you ? nameOf(i) + (R.climb ? ' ' + eloOf(R.climb.foe) : '') : s.name || (now ? 'Your turn' : 'You')))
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
  if (suite) { if (near(c, coat)) coat = COATS.find(x => !near(x, c)); return scene.recolor([c, coat]) }
  if (R.phase === 'lobby') return drawHall()
  const looks = armyColors(R); if (looks.join() !== shownLooks) { scene.recolor(looks); shownLooks = looks.join() }
}
const picker = createPicker($('picker'), {
  now: myColor, has: look => owned()[look], taken: c => clash(R, c, R.teams ? { team: side() } : { seat: R.you }),
  set(c) {
    picked = c; pickedAt = performance.now(); tintMe(c); drawLobby()
    const go = () => { sentAt = performance.now(); if (!R || R.you < 0) return; room.send({ t: R.teams ? 'team' : 'color', color: picked }); try { localStorage.setItem('color', picked) } catch {} }
    clearTimeout(sendT); sendT = setTimeout(go, Math.max(0, sentAt + 50 - performance.now()))
  },
})
function placePicker([x, y] = scene.above(R.you), far = 144, low = 13) { // beside your piece, so you see it change; at the foot of a small screen
  const p = $('picker'), small = innerWidth < 900, w = p.offsetWidth, h = p.offsetHeight
  p.style.left = (small ? (innerWidth - w) / 2 : Math.min(innerWidth - w - 13, x + far)) + 'px'; p.style.bottom = (small ? 13 : Math.max(low, innerHeight - y - h)) + 'px'
}
$('teamPick').onclick = () => { if (!$('picker').hidden) return picker.close(); hideTip(); picker.open(); placePicker() }
addEventListener('pointerdown', e => { busyTap = !!bare || writing() || !$('picker').hidden; if (!$('picker').hidden && !e.target.closest('#picker, #teamPick')) picker.close() }, true) // busyTap: this tap only closes the colours, ends typing or wakes the menu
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
// how a game looks on the floor: you first, then the others, close together. Two teams stand on a small board each: the leader on the front square nearest to the other team, the partner behind, or beside the leader when they share an army
const STAND = { ffa3: [[0, 1], [-1, 0], [1, 0]], ffa4: [[0, 1], [-1, 0], [1, 0], [2, 1]] }; let hallMode = ''
function drawHall() { // the lobby: everyone's pawn on a square
  if (museum.on || museum.open) return // drawn again when somebody is back
  if (shownMode !== 'hall') { shownMode = 'hall'; shownSeat = null }
  const T = MODES[R.mode].teams, looks = [0, 1, 2, 3].map(s => s < T.length ? seatColor(R, s) : '#8d939e')
  shownLooks = looks.join()
  const n = T.length, me = Math.max(R.you, 0), two = isTeams(R.mode), order = R.seats.map((_, s) => s); if (!two) order.sort((a, b) => (a - me + n) % n - (b - me + n) % n) // teams keep their places, so you see who changed
  const people = order.map((s, i) => ({ id: R.seats[s].id ?? s, s, k: 'p', named: R.seats[s].taken && s !== R.you && !R.climb, ...(two ? { team: T[s], crown: leaderOf(T[s]) === s, x: s > 1 ? -0.5 : 0.5, z: s > 1 && R.mode === 'duo' ? -0.5 : 0.5 } : { x: STAND[R.mode]?.[i][0], z: STAND[R.mode]?.[i][1] }) }))
  scene.hall(people, looks, [...location.hash].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), two ? [0, 1].map(t => R.seats[leaderOf(t)].board || 'slate') : [])
  if (two && hallMode !== R.mode) teachDrag(); hallMode = R.mode
}
const labels = new Map() // 's0': over a player's piece, 't1': in front of a team
function label(key, mine, make) { // kept while it stays the same kind, so typing is never interrupted
  let l = labels.get(key)
  if (l && l.mine !== mine) { l.e.remove(); l = null }
  if (!l) { l = { mine, e: el('div', 'who' + (key[0] === 't' ? ' team' : '')) }; l.box = l.e.appendChild(mine ? make() : el('span')); labels.set(key, l); $('names').append(l.e) }
  return l
}
const roomy = n => { n.style.width = 'calc(' + Math.max(n.value.length, n.placeholder.length) * 0.62 + 'em + 34px)' }
function field(id, text, max, input) {
  const n = el('input'); n.id = id; n.maxLength = max; n.placeholder = text; n.autocomplete = 'off'; n.spellcheck = false; n.setAttribute('aria-label', text)
  n.oninput = () => { input(n); roomy(n) }; n.onkeydown = k => { if (k.key === 'Enter') n.blur() }; return n
}
function drawNames() {
  const want = new Set(), T = MODES[R.mode].teams
  if (R.phase === 'lobby') {
    R.seats.forEach((s, i) => {
      if (!s.taken) return
      const mine = i === R.you, l = label('s' + i, mine, () => { const n = field('name', 'Your name', 14, n => { myName = n.value; try { localStorage.setItem('name', myName) } catch {} room.send({ t: 'name', name: myName }) }); n.value = s.name; return n }); want.add('s' + i)
      paint(l.e, i); if (mine) roomy(l.box); else if (l.box.textContent !== nameOf(i)) l.box.textContent = nameOf(i)
      if (!mine && R.host && !R.climb && !l.x) { l.x = el('button', 'x'); l.x.type = 'button'; l.x.setAttribute('aria-label', 'Remove from the squad'); l.e.append(l.x)
        l.x.onclick = () => { if (l.x.textContent) return room.send({ t: 'kick', seat: i }); l.x.textContent = 'Remove?'; setTimeout(() => l.x.textContent = '', 2500) } }
      if (l.x) l.x.hidden = !R.host || !!R.climb
      const about = R.climb && !mine ? R.climb.foe.tag ?? R.climb.foe.elo + ' · ' + R.climb.foe.style : ''; let sub = l.e.querySelector('small')
      if (about) { sub ||= l.e.appendChild(el('small')); sub.textContent = about } else sub?.remove()
    })
    R.teams?.forEach((t, i) => {
      const mine = R.you >= 0 && T[R.you] === i, l = label('t' + i, mine, () => { const n = field('teamName', 'Team name', 20, n => { // send only what changed
        const a = n.dataset.was, b = n.value; let i = 0, j = 0
        while (i < a.length && i < b.length && a[i] === b[i]) i++
        while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++
        room.send({ t: 'team', at: i === a.length ? 999 : i, del: a.length - i - j, ins: b.slice(i, b.length - j) }); n.dataset.was = b; typedAt = performance.now()
      }); n.value = n.dataset.was = t.name; return n }); want.add('t' + i)
      if (mine) roomy(l.box); else l.box.textContent = teamName(R, i)
    })
  }
  for (const [k, l] of labels) if (!want.has(k)) { l.e.remove(); labels.delete(k) }
  sameName(); if ($('teamName')) roomy($('teamName'))
}
const crowdOf = v => v ? v.seats.filter(s => s.taken).length : 0, alone = () => crowdOf(views.squad) < 2 // no friend in the squad; the bot in Solo is nobody
function drawLobby() {
  if (R.phase !== 'lobby') return // a colour dropped just as the match began must not bring the menu back
  const c = R.climb, here = crowdOf(R), free = R.seats.length - here, T = MODES[R.mode].teams, sits = R.you >= 0
  for (const b of $('modes').children) {
    const solo = b.value === 'climb', big = solo ? hosting && crowdOf(views.squad) > 1 : !c && MODES[b.value].seats < here
    b.setAttribute('aria-pressed', solo ? !!c : !c && b.value === R.mode); b.disabled = !R.host || big
  }
  $('ladder').hidden = !c
  if (c) $('ladder').replaceChildren(...(c.scores.length < PLACEMENT ? Array.from({ length: PLACEMENT }, (_, i) => el('i', i < c.scores.length ? ['loss', 'even', 'win'][c.scores[i] * 2] : '')) : [el('small', '', rankOf(c.rating)), el('span', '', c.rating)])); $('ladder').setAttribute('aria-label', c ? c.scores.length < PLACEMENT ? 'Placement game ' + (c.scores.length + 1) + ' of ' + PLACEMENT : 'Your rating ' + c.rating : '')
  $('you').hidden = $('looks').hidden = !sits; $('teamPick').hidden = !!R.paused; $('teamPick').textContent = R.teams ? 'Team color' : 'Color'
  if (sits) { dye($('lobby'), myColor()); drawHops(); drawStreak() }
  if (!sits || R.paused) picker.close(); else if (!$('picker').hidden) picker.sync()
  $('purse').replaceChildren(owned().coins, el('i', 'coin')); if (suite) drawWardrobe()
  $('clock').hidden = $('wild').hidden = !!c || !R.host || !!R.paused; $('clock').textContent = R.clock ? R.clock + ' min' : 'No timer'; $('wild').setAttribute('aria-pressed', !!R.wild)
  $('helper').hidden = !chaos() || !R.host || !!R.paused; $('helper').setAttribute('aria-pressed', R.helper)
  $('rules').hidden = [...$('rules').children].every(b => b.hidden)
  $('start').hidden = !R.host; $('start').replaceChildren(R.paused ? 'Continue' : free && !c ? 'Play Bots' : 'Play') // empty seats are filled with bots, and the button says so
  $('wait').hidden = R.host
  $('wait').textContent = !sits ? 'The squad is full, you’re watching' : nameOf(R.seats.findIndex(s => s.host)) + ' starts the game · ' + (R.clock ? R.clock + ' min' : 'no timer') + (R.wild ? ' · chaos' : '') + (helping() ? ' · sight helper' : '')
}
// a switch is a pawn on two squares: grey stone on the left one, your colour once it has hopped over
for (const id of ['wild', 'helper']) $(id).insertAdjacentHTML('beforeend', `<svg class="hop" width="55" height="34" viewBox="0 0 55 34" aria-hidden="true"><path class="t1" d="M6.500 21H27.500V32H4.500Q1 32 1.900 29L3.800 23Q4.500 21 6.500 21Z"/><path class="t2" d="M27.500 21H48.500Q50.500 21 51.200 23L53.100 29Q54 32 50.500 32H27.500Z"/><g class="go"><ellipse class="sh" cx="16.500" cy="28" rx="8" ry="2.300"/><g class="up"><image class="off" x="4" y="-.5" width="24" height="29"/><image class="on" x="4" y="-.5" width="24" height="29"/></g></g></svg>`)
const burn = streakPawn($('streak').querySelector('canvas'))
function drawStreak() { // days in a row: your pawn burns once you finished a game today
  const k = streak(), days = k.n + (k.n > 1 ? ' days' : ' day'); { const url = scene.pawnPic(myColor()); if (url) burn(url, k.lit) } $('streak').classList.toggle('lit', k.lit); $('streak').querySelector('b').textContent = k.n + ' day streak'; $('streak').hidden = !k.n
  $('streak').dataset.tip = k.lit ? days + ' in a row. Come back tomorrow' : k.n ? 'Finish a game today to keep your ' + days : 'Finish a game every day to keep your pawn burning'; $('streak').setAttribute('aria-label', $('streak').dataset.tip)
}
function drawHops() { const c = myColor(); for (const i of document.querySelectorAll('.hop image')) { const url = scene.pawnPic(i.classList.contains('on') ? c : '#a9afba'); if (url && i.getAttribute('href') !== url) i.setAttribute('href', url) } } // renders of the real pawn: stone grey, and in your colour
// ---------- my board and effect ----------
let suite = null, again = 0, shelf1 = 'board', fx = '' // suite: the board on show, while that screen is open. shelf1: whether the row below it holds boards or effects, fx: the effect on show
const { game: DEMO, picks: PICKS } = layLooks(EFFECTS) // a board that is the menu: take a piece and its effect is yours, tap one of your own for your color
// every piece may go anywhere, and an enemy changes colour when you shake it. Nothing of that is kept
let table = DEMO, coat = '', carried = -1, shake = null
const COATS = ['#d93a40', '#ffcf24', '#12b168', '#8a4fe0', '#eb7610', '#10a9eb', '#ff7ab8', '#8ad13a', '#ffffff', '#1c2028', '#2f6ae8']
function pickUp(cell) {
  const p = table.at[cell]; if (!p) return null
  clearTimeout(again); carried = cell; shake = p.s === 1 ? { x: null, way: 0, turns: [] } : null; sound('lift', p.k); return { cell }
}
function putDown(to) {
  const a = carried, p = table.at[a], q = table.at[to]; carried = -1; shake = null; if (to < 0 || to === a || !p) return false
  const at = [...table.at], hit = q && q.s !== p.s, pick = hit && PICKS.find(x => x.id === q.id && !x.tint); at[to] = p; at[a] = q && !hit ? q : null // two of the same side trade places
  table = { ...table, at, n: table.n + 1, last: hit ? { from: a, to } : null }; scene.setGame(table, false, pick ? pick.effect : setup().effect); if (pick) { fx = pick.effect; choose(fx); drawWardrobe() } if (hit) again = setTimeout(putBack, 2600); return true
}
const putBack = () => { hideTip(); if (suite && carried < 0) { scene.setGame(table = DEMO); scene.mark({ game: table }) } }
function choose(effect) { if (effect && !owned().effects.includes(effect)) return; put('effect', effect); room.send({ t: 'setup', ...setup() }); drawWardrobe() }
function poke(cell) {
  carried = -1; shake = null; const p = table.at[cell]; if (!p && bare && bare !== 'ritual') return strip('') // beside the pieces: the menu comes back
  if (p && !busyTap && !bare) touch(p.s ? PICKS.find(x => x.id === p.id) : PICKS[0])
}
function touch(pick) { // a piece of the board menu
  if (!pick || going) return
  if (pick.tint) { picker.open(); return placePicker(scene.top(pick.id), 55, innerHeight - $('bottom').getBoundingClientRect().top + 13) }
  { const at = scene.top(pick.id); if (at) showTip(pick, pick.label, ...at) } // what it is called, as long as it plays
  try1(pick)
}
function try1(pick) { clearTimeout(again); scene.setGame(table = DEMO, true); requestAnimationFrame(() => { scene.setGame(table = take(DEMO, pick.from, pick.to), false, pick.effect); again = setTimeout(putBack, 2600) }); fx = pick.effect; choose(pick.effect); drawWardrobe() } // it plays on the board, and it is yours if you have won it
function recoat() { const c = myColor(), all = COATS.filter(x => !near(x, c)); coat = all[(all.indexOf(coat) + 1) % all.length]; scene.recolor([c, coat]); pop(1); drawWardrobe() }
$('board').addEventListener('pointermove', e => { // a shake: back and forth a few times, quickly
  if (!suite || !shake || !e.buttons) return
  if (shake.x === null) return void (shake.x = e.clientX)
  const d = e.clientX - shake.x, way = Math.sign(d); if (way === shake.way) { shake.x = e.clientX; return } if (Math.abs(d) < 13) return
  shake.x = e.clientX; if (shake.way) shake.turns.push(performance.now()); shake.way = way; shake.turns = shake.turns.filter(t => performance.now() - t < 900); if (shake.turns.length > 2) { shake.turns = []; recoat() }
})
function drawSuite() {
  if (shownMode !== 'suite') { const c = myColor(); coat = near(c, '#d93a40') ? '#2f6ae8' : '#d93a40'; table = DEMO; carried = -1; shake = null; scene.build('duel', [c, coat]); shownMode = 'suite'; shownSeat = null; scene.setSeat(0, true); scene.setGame(table, true); unlabel() }
  scene.setBoards([suite, suite], scene.reskin); Object.keys(EFFECTS).filter(e => owned().effects.includes(e)).forEach(scene.prime)
}
let drawn = null, inMiddle = null, goal = null // goal: where the row is gliding to by itself, -1 while that is being worked out, null once your hand moves it
// the row has no ends: it holds every board three times, and slips back by one round unseen
const row = $('wardrobe').children[0], round = () => row.children.length ? row.children[row.children.length / 3].offsetLeft - row.children[0].offsetLeft : 0
const slip = () => { const w = round(), x = row.scrollLeft + row.clientWidth / 2, d = !w ? 0 : x < w ? w : x >= 2 * w ? -w : 0; if (d) row.scrollLeft += d; return d }
function settle() { // you let go of the row: the one nearest to the middle is the one you get
  if (!suite || going) return; const at = row.scrollLeft + row.clientWidth / 2, off = b => Math.abs(b.offsetLeft + b.offsetWidth / 2 - at), b = [...row.children].reduce((a, b) => off(b) < off(a) ? b : a)
  if (b.getAttribute('aria-pressed') === 'true') { if (off(b) > 1) middle(b.value, true) } else b.click()
}
function middle(id, again) { // the board on show glides to the middle
  if (inMiddle === id && !again) return; const first = inMiddle === null; inMiddle = id; goal = -1
  requestAnimationFrame(() => { slip(); const mid = b => b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, all = [...row.children].filter(b => b.value === id).map(mid); if (!all.length) return
    const left = first ? all[1] : all.sort((a, b) => Math.abs(a - row.scrollLeft) - Math.abs(b - row.scrollLeft))[0]; goal = left; row.scrollTo({ left, behavior: first || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) })
}
{ let from = null, moved = false // drag it, or turn the wheel
  addEventListener('resize', () => { if (suite) { inMiddle = null; middle(suite) } })
  let still = 0; row.addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(() => { if (from || goal === -1) return; if (goal !== null && Math.abs(row.scrollLeft - goal) > 1) return row.scrollTo({ left: goal, behavior: 'auto' }); goal = null; slip(); settle() }, 144) }) // a hitch can stop it on the way: it still ends where it was going
  row.addEventListener('wheel', e => { goal = null; if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; slip(); e.preventDefault() } }, { passive: false })
  row.addEventListener('pointerdown', e => { goal = null; if (e.pointerType === 'mouse') { from = [e.clientX, row.scrollLeft]; moved = false } }); addEventListener('pointermove', e => { if (!from) return; const d = e.clientX - from[0]; if (Math.abs(d) > 5) moved = true; if (moved) { row.scrollLeft = from[1] - d; from[1] += slip() } }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { if (!from) return; from = null; if (moved) setTimeout(() => { moved = false; settle() }) })
  row.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true)
  addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || !suite || writing()) return; e.preventDefault(); const n = row.children.length / 3, all = [...row.children].slice(0, n); row.children[n + (all.findIndex(b => b.value === (shelf1 === 'effect' ? fx : suite)) + d + n) % n]?.click() }) }
function drawWardrobe() { // the boards below the board on show
  if (!suite) return
  const s = owned(), boards = row, [title] = $('shown').children, price = $('buy'), has = (kind, id) => id === '' || s[kind + 's'].includes(id)
  const isFx = shelf1 === 'effect', now1 = isFx ? fx : suite; $('mine').setAttribute('aria-pressed', !isFx); $('fx').setAttribute('aria-pressed', isFx)
  if (drawn !== shelf1 + night) { drawn = shelf1 + night; inMiddle = null
    const chip = (id, name) => { const b = el('button'); b.type = 'button'; b.value = id; b.setAttribute('aria-label', name); b.onclick = () => { if (!suite) return; if (has('board', id)) { put('board', id); room.send({ t: 'setup', ...setup() }) } suite = id; scene.setBoards([id, id], scene.reskin); drawWardrobe() }; if (isFx) b.onclick = () => suite && try1(PICKS.find(p => p.effect === id && !p.tint)); return b }
    boards.replaceChildren(...[0, 1, 2].flatMap(lap => (isFx ? [['', { name: 'No effect' }], ...Object.entries(EFFECTS).map(([id, name]) => [id, { name }])] : WORTH.map(id => [id, BOARDS[id]])).map(([id, b]) => { const e = chip(id, b.name); e.append(Object.assign(new Image(), { src: (isFx ? 'effects/' : 'boards/') + (id || 'none') + (night ? '-night' : '') + '.webp', alt: '', draggable: false })); if (lap !== 1) { e.tabIndex = -1; e.setAttribute('aria-hidden', 'true') } return e }))) }
  for (const b of boards.children) { b.setAttribute('aria-pressed', b.value === now1); b.classList.toggle('locked', !has(shelf1, b.value)) }
  middle(now1)
  title.textContent = isFx ? EFFECTS[fx] || 'No effect' : BOARDS[suite].name; price.hidden = has(shelf1, now1); const cost = priceOf(now1), more = cost - s.coins
  scene.price(price.hidden ? 0 : cost); price.dataset.tip = more > 0 ? more + ' more coins, or win it in Solo' : 'You have ' + s.coins + ' coins'; price.setAttribute('aria-label', 'Buy for ' + cost + ' Chessiles coins')
}
$('buy').onclick = () => { if (!suite) return; const id = shelf1 === 'effect' ? fx : suite; if (!buy(id)) return tipOn($('buy')); scene.priceSold(); room.send({ t: 'setup', ...setup() }); sound('turn', 0, 0.6); announceBig(EFFECTS[id] || BOARDS[id].name, 'Yours now'); draw() }
function showSuite(on, kind = 'board') { clearTimeout(again); picker.close(); if (!on) unlabel(); shelf1 = kind; fx = owned().effect; suite = on ? suite || owned().board : null; inMiddle = null; draw() }
$('mine').onclick = () => showSuite(true)
$('fx').onclick = () => { showSuite(true, 'effect'); const p = PICKS.find(p => p.effect === fx && !p.tint); if (p) setTimeout(() => suite && shelf1 === 'effect' && fx === p.effect && try1(p), 900) } // the one you have plays once, so you see what this is about
$('back').onclick = () => vault ? vault.gallery ? leaveGallery() : shelfIsOpen() ? shelfOpen(false) : closeVault() : suite ? showSuite(false) : !R || R.phase === 'lobby' ? goHome() : toMenu()
addEventListener('keydown', e => { if (e.key === 'Escape' && suite) showSuite(false) })

// a match opens: who plays whom, over a blurred board, and in chaos the rule after that. A tap skips it
function meet(X) {
  const T = MODES[R.mode].teams, called = i => i === R.you && !R.seats[i].name ? 'You' : nameOf(i), c = R.climb, mine = R.you >= 0 ? T[R.you] : 0
  const sides = [...new Set(T)].sort((a, b) => (b === mine) - (a === mine) || a - b).map(t => { const who = R.seats.map((_, i) => i).filter(i => T[i] === t), all = who.map(called).join(' & '), MS = 0; return { name: isTeams(R.mode) ? teamName(R, t) : all, who: isTeams(R.mode) ? who.map(called) : null, sub: c ? who[0] === R.you ? c.scores.length < PLACEMENT ? '' : c.rating : eloOf(c.foe) : '', color: isTeams(R.mode) ? teamColor(R, t) : seatColor(R, who[0]) } })
  const r = $('reveal'), open = (cls, ...kids) => { r.className = cls; r.replaceChildren(...kids); r.hidden = true; void r.offsetWidth; r.hidden = false; clearTimeout(revealT) }, row = el('div'), rule = () => { open('prism then', el('b', '', X.name), el('span', '', X.about)); revealT = setTimeout(() => r.hidden = true, RULE) }
  sides.forEach((s, i) => { if (i) row.append(el('i', '', 'vs')); const p = dye(el('b', '', s.name), s.color); if (s.sub) p.append(el('small', '', s.sub)); if (!s.who) return row.append(p); const team = el('section'), list = el('p'), fold = el('div'); s.who.forEach(n => list.append(el('span', '', n))); fold.append(list); team.append(p, fold); row.append(team) }); const lasts = meetOf(R.mode); r.style.setProperty('--meet', lasts + 'ms')
  open('meet' + (X ? ' next' : '') + (sides.length > 2 ? ' many' : ' two'), row); revealT = setTimeout(X ? rule : () => r.hidden = true, lasts); gotAt = performance.now() + lasts + (X ? RULE : 0)
}
addEventListener('pointerdown', () => { const r = $('reveal'); if (!r.hidden && r.matches('.meet, .prism')) { clearTimeout(revealT); r.hidden = true } }, true)
function announceBig(name, about) { const r = $('reveal'); r.className = ''; r.replaceChildren(el('b', '', name), el('span', '', about)); r.hidden = true; void r.offsetWidth; r.hidden = false; clearTimeout(revealT); revealT = setTimeout(() => r.hidden = true, 2600) }
// ---------- the end of a match: the result arrives like the chaos rule, then the board stays yours to look through ----------
// the end: the last move lands and the losers turn to stone, the word comes with the confetti, then it settles on the king who won and the bar comes up
const LANDED = 1600, WORD = 2600
let told = false, toldT = 0
function showResult(g, kind, word, text = word) { // text: what the king who won says
  const why = g.events.find(e => ['mate', 'resign', 'time'].includes(e.why))?.why, sub = kind === 'draw' ? 'Nobody could win' : { mate: 'Checkmate', resign: 'Resignation', time: 'On time' }[why] || ''
  const kings = g.at.filter(p => p?.k === 'k' && g.alive[p.s] && MODES[R.mode].teams[p.s] === g.over?.team), king = kings.find(p => p.s === army()) || kings[0]
  clearTimeout(toldT); toldT = setTimeout(() => {
    const r = $('reveal'), row = el('div'), b = dye(el('b', '', word), kind === 'win' ? myColor() : '#8d939e'), at = king && scene.top(king.id); if (sub) b.append(el('small', '', sub)); row.append(b)
    r.className = 'meet result'; r.style.setProperty('--meet', WORD + 'ms'); r.style.setProperty('--kx', at ? at[0] - innerWidth / 2 + 'px' : 0); r.style.setProperty('--ky', at ? at[1] - innerHeight / 2 + 'px' : 0)
    r.replaceChildren(row); r.hidden = true; void r.offsetWidth; r.hidden = false; clearTimeout(revealT); revealT = setTimeout(() => r.hidden = true, WORD)
    toldT = setTimeout(() => { told = true; if (king && !treat) { wordsOver([{ id: king.id, label: text }]); dye(pieceLabels.get(king.id), armyColors(R)[king.s]) } draw() }, WORD)
  }, LANDED)
}
function paintReview() {
  if (!review) return; const last = log.length - 1
  $('prev').hidden = $('next').hidden = false; $('prev').disabled = review.i <= 0; $('next').disabled = review.i >= last
  $('fix').hidden = !(R.you >= 0 && ['duel', 'solo'].includes(R.mode) && review.i < last)
}
function see(i) { if (!review) return; review.i = Math.max(0, Math.min(log.length - 1, i)); scene.setGame(log[review.i], false); paintReview() }
$('prev').onclick = () => see(review.i - 1); $('next').onclick = () => see(review.i + 1)
$('fix').onclick = () => { // play on from the position you are looking at, from the last time it was your move
  let j = review.i; while (j > 0 && seatOf(log[j]) !== R.you) j--
  const { past, ...g } = log[j]; review = null; openStage({ game: { ...g, mode: 'solo', events: [], over: null }, you: R.you, free: true })
}
// ---------- a prize ----------
// The match fades away: a queen of theirs, a pawn of yours. Take her and the new board falls out
const treatAt = (from, to) => { const g = newGame('duel'), at = g.at.map(() => null); at[from] = { ...g.at[51] }; at[to] = { ...g.at[3], k: 'q' }; const hit = [...at]; hit[to] = hit[from]; hit[from] = null; return [{ ...g, at, last: null }, { ...g, at: hit, last: { from, to }, n: 1 }] }
const lay = (row, col, side) => { const from = row * 8 + col, to = from - 8 + side; return { from, to, games: treatAt(from, to) } } // your pawn somewhere in the middle, a queen of theirs one step ahead of it, left or right. Nobody guards her
let table2 = null // where the two stand this time
let treat = null, treatT = 0, waitingPrize = null // treat: the prize being handed out
function dropTreat() { clearTimeout(treatT); treat = waitingPrize = null }
let paid = 0 // the coins this match brought
function wearLook(c, stays = true) { announceBig(LOOKS[c][1], 'They are yours now. Find them next to your color'); room.send({ t: 'color', color: c }); if (stays) try { localStorage.setItem('color', c) } catch {} } // you change in front of your own eyes
let metalT = 0
function metalWon() { // silver and gold come in the lobby, where your pawn stands close
  const won = METAL_WINS.find(([k, n]) => record().proud >= n && !owned()[k]), home = () => R.phase === 'lobby' && R.you >= 0 && !suite && !vault && !going && !museum.on; if (!won || metalT || !home()) return
  metalT = setTimeout(() => { metalT = 0; if (home() && winLook(won[0])) { wearLook(Object.keys(LOOKS).find(c => LOOKS[c][0] === won[0])); $('reveal').className = 'yours' } }, $('reveal').hidden ? 1000 : 3000)
}
function prize() { // what you win, and the coins
  const show1 = at === 'stage', c = R.climb?.foe.color, look = LOOKS[c], wild = R.climb?.foe.boss; if (show1 && !look) return
  if (look && (show1 || winLook(look[0]))) return void (show1 || (paid = earn(PAY.wild)), setTimeout(async () => { if (show1 && at !== 'stage') return; if (c === RAINBOW) { await story(BLESSING); await pause(900) } wearLook(c, !show1); if (c === RAINBOW) setTimeout(() => here && leave(), 3000) }, LANDED + WORD + 300)) // they change in front of you
  const p = unbox(R.climb?.foe.setup, !!look); paid = earn(wild ? PAY.wild : p ? PAY.prize : PAY.bare); if (!p) return
  waitingPrize = p; const ready = p.kind === 'board' ? scene.wrap(p.id) : null; scene.prime(p.id)
  clearTimeout(treatT); treatT = setTimeout(async () => { await ready; if (waitingPrize === p) showTreat() }, LANDED + WORD)
}
function showTreat() { clearTimeout(treatT); treat = waitingPrize; waitingPrize = null; if (!treat) return; draw(); treatT = setTimeout(eat, 7000) } // nobody has to click
function drawTreat() {
  if (shownMode === 'treat') return
  const looks = armyColors(R), t = MODES[R.mode].teams, foe = t.findIndex(x => x !== t[R.you])
  shownMode = 'treat'; shownSeat = null; scene.build('duel', [looks[army()], looks[army(foe)]]); scene.setSeat(0, true); table2 = lay(3 + Math.floor(Math.random() * 3), 2 + Math.floor(Math.random() * 4), Math.random() < 0.5 ? -1 : 1); scene.setGame(table2.games[0], true); scene.closeUp({ tilt: 0.9, wide: 5, high: 4.4, up: 0, z: 0.2 }) // the whole board, with air around it
  scene.planGift(table2.to); scene.mark({ from: table2.from, moves: [table2.to], game: table2.games[0] })
}
function eat() {
  if (!treat || treat.hit || !table2 || going) return false
  clearTimeout(treatT); const p = treat; p.hit = true; scene.mark({ game: table2.games[1] })
  scene.setGame(table2.games[1], false, p.kind === 'effect' ? p.id : 'turn', { id: p.kind === 'board' ? p.id : '', open() { if (treat !== p) return; announceBig(p.name, p.kind === 'board' ? 'New board' : 'New effect, plays when you take a piece'); room.send({ t: 'setup', ...setup() }); treatT = setTimeout(() => { if (treat === p) { p.done = true; draw() } }, 1600) } })
  return true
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
// on a board that is a menu (the collection, the boards) a word floats over every piece you can take
const pieceLabels = new Map() // piece id -> the word over it
function unlabel() { for (const l of pieceLabels.values()) l.remove(); pieceLabels.clear() }
function wordsOver(parts, tap) { unlabel(); for (const p of parts) { const e = el(tap ? 'button' : 'div', tap ? 'who part' : 'who'); e.append(el('span', '', p.label)); if (tap) { e.type = 'button'; e.onclick = () => { if (!busyTap) tap(p) } } $('bubbles').append(e); pieceLabels.set(p.id, e) } }
let pads = null, padT = 0
function clear(top, bottom, softly) { // the free part of the screen. Softly: the camera glides there
  if (pads && pads.to[0] === top && pads.to[1] === bottom) return
  cancelAnimationFrame(padT); const a = pads?.now || [top, bottom], b = [top, bottom], t0 = performance.now(); pads = { to: b, now: a }
  const mine1 = pads, step = t => { if (pads !== mine1) return; const k = !softly || calmly ? 1 : Math.min(1, Math.max(0, (t - t0) / 550)), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; pads.now = a.map((v, i) => v + (b[i] - v) * e); scene.setPad(...pads.now); if (k < 1) padT = requestAnimationFrame(step) }
  step(t0)
}
const calmly = matchMedia('(prefers-reduced-motion: reduce)').matches
const inLobbyWith = () => R?.phase === 'lobby' && !suite && (crowdOf(R) > 1 && !R.climb || isTeams(R.mode)) // a squad, or two teams on their boards: they need the height
function layout(softly = false) { // keep the board clear of the panels
  const company = inLobbyWith(); document.body.classList.toggle('company', company)
  document.body.style.setProperty('--foot', innerHeight - $('bottom').getBoundingClientRect().top + 'px')
  head = $('players').offsetHeight + ($('versus').hidden ? 21 : 47) + ($('twist').hidden ? 0 : $('twist').offsetHeight + 8)
  const bar = $('settings').getBoundingClientRect(); if (innerWidth <= 1050 && !$('settings').matches('.suite *') && bar.top < innerHeight / 3) head = Math.max(head, bar.bottom + (company ? 21 : 8)) // small screens: the buttons sit on top
  let top = $('players').childElementCount ? head + (R && isTeams(R.mode) ? 21 : 0) : $('title').hidden ? 21 : innerWidth >= 1230 && innerHeight >= 700 && crowdOf(R) < 2 && !isTeams(R.mode) ? innerHeight * 0.108 : $('top').getBoundingClientRect().top + $('title').offsetTop + $('title').offsetHeight * (company ? 0.8 : 1) + (company ? 24 : 55), foot = innerHeight - $('bottom').getBoundingClientRect().top + 8
  if (told) for (const id of pieceLabels.keys()) if (scene.top(id)?.[1] < innerHeight / 2) top += 34 // the king who won stands at the far end: room for his words
  if (suite) { top = $('shown').getBoundingClientRect().bottom + 21; foot += Object.keys(BOARDS).some(b => !owned().boards.includes(b)) || Object.keys(EFFECTS).some(e => !owned().effects.includes(e)) ? 74 : 26 } // in the middle between the name and the boards, with air on both sides. As long as there is something to buy, room for the price as well
  if (bare === 'shot') [top, foot] = R?.phase === 'lobby' && !suite ? [(top + foot) / 2, (top + foot) / 2] : [34, 34] // nothing in the way: right in the middle
  clear(top, foot, softly === true)
}
addEventListener('resize', () => requestAnimationFrame(() => layout()))
document.fonts?.ready.then(() => layout())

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
function burst(seat) { // a bubble pops: it swells a little and is gone
  const b = bubbles.get(seat); if (!b) return; bubbles.delete(seat); b.e.classList.add('gone'); b.e.setAttribute('aria-hidden', 'true'); setTimeout(() => b.e.remove(), 210)
}
function bubbleOf(seat) {
  let b = bubbles.get(seat)
  if (!b) { b = { e: el('div', 'bubble') }; bubbles.set(seat, b); $('bubbles').append(b.e) }
  paint(b.e, seat); return b
}
function typing(m) { // three dots over the king of whoever is writing
  let b = bubbles.get(m.seat); clearTimeout(b?.dt); b?.e.querySelector('.dots')?.remove()
  if (!m.on) { if (b && !b.e.childElementCount) burst(m.seat); return }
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
  { const b = bubbles.get(m.seat); clearTimeout(b?.dt); b?.e.querySelector('.dots')?.remove(); if (b && !!b.team !== !!m.team && b.e.childElementCount) burst(m.seat) } // a word to the partner never shares a bubble with one for everybody
  const b = bubbleOf(m.seat); b.team = !!m.team; b.e.classList.toggle('private', b.team)
  b.e.append(el('p', m.team ? 'whisper' : '', m.text)); while (b.e.childElementCount > 3) b.e.firstChild.remove()
  clearTimeout(b.t); b.t = setTimeout(() => { const d = b.e.querySelector('.dots'); if (d) return b.e.replaceChildren(d); if (bubbles.get(m.seat) === b) burst(m.seat) }, SAY_MS + m.text.length * 40)
  pop(m.seat); scene.hop(R.phase === 'lobby' ? m.seat : army(m.seat)); placeBubbles()
}
const spot = s => scene.above(R.phase === 'lobby' ? s : army(s))
function placeBubbles() {
  { const b = $('buy'); if (!suite) b.hidden = true; else if (!b.hidden) { const r = scene.priceAt(); b.style.cssText = `translate: ${r.x}px ${r.y}px; width: ${r.w}px; height: ${r.h}px` } }
  { const at = here && scene.guestScreen(), box = $('gchat'); box.style.visibility = at ? '' : 'hidden'; if (at) { // his words stay over the board, and the little point at the bottom or the side always comes from him
    const w = box.offsetWidth, h = box.offsetHeight, side = scene.screenOf(24)[0] - 46, edge = scene.screenOf(31)[0] + 46, left = Math.max(side, 13) + w / 2, right = Math.min(edge, innerWidth - 13) - w / 2, room = at[1] - Math.max(h, 64) - 14 > 70, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
    let cx = left > right ? (side + edge) / 2 : clamp(at[0], left, right), top = Math.min(at[1] - 14, innerWidth < 700 ? scene.peak() - 21 : Infinity) - h, tx = '50%', ty = '100%'
    if (room) tx = clamp(at[0] - cx + w / 2, 20, w - 20) + 'px'
    else { const to = at[0] < (side + edge) / 2 ? 1 : -1; cx = clamp(at[0] + to * (w / 2 + 34), left, right); top = clamp(at[1] + 70 - h / 2, 78, innerHeight - 8 - h); ty = clamp(at[1] + 55 - top, 20, h - 20) + 'px'; tx = to > 0 ? '0%' : '100%' } // no room over his head: beside him
    box.style.setProperty('--tx', tx); box.style.setProperty('--ty', ty); box.style.translate = `${cx - w / 2}px ${top}px` } } // his words come from above his head
  const lobby = R.phase === 'lobby', [held, aimed] = scene.held, tagsAt = []
  for (const [k, l] of labels) { const n = +k.slice(1)
    if (k[0] === 't') { const at = scene.under(R.seats.map((s, i) => i).filter(i => MODES[R.mode].teams[i] === n)); if (at) l.e.style.translate = `calc(${at[0]}px - 50%) ${at[1]}px`; continue }
    const at = scene.above(n), b = lobby && bubbles.get(n) || null; if (!at) continue
    l.e.classList.toggle('hush', !!b || aimed === n); b?.e.classList.toggle('hush', aimed === n); l.e.style.zIndex = held === n ? 2 : ''
    if (aimed !== n) tagsAt.push({ e: b ? b.e : l.e, x: at[0], y: at[1] - (b ? 13 : 0), b, top: held === n }) }
  tagsAt.sort((a, b) => b.top - a.top || b.y - a.y).forEach((t, i) => { const w = t.e.offsetWidth, h = t.e.offsetHeight - (t.b ? 0 : 8); t.w = w; t.h = h + (t.b ? 8 : 8); t.left = Math.min(innerWidth - w - 8, Math.max(8, t.x - w / 2))
    for (const d of tagsAt.slice(0, i)) if (!d.top && t.left < d.left + d.w + 3 && t.left + w + 3 > d.left && t.y > d.y - d.h && t.y - t.h < d.y) t.y = d.y - d.h
    t.e.style.translate = `${t.left}px ${t.y - t.e.offsetHeight}px`; if (t.b) t.e.style.setProperty('--tail', Math.max(16 - w / 2, Math.min(w / 2 - 16, t.x - t.left - w / 2)) + 'px') })
  const own = labels.get('s' + R?.you), up = own && !$('you').hidden && scene.above(R.you); if (up) $('you').style.translate = `calc(${up[0]}px - 50%) calc(${up[1] - own.e.offsetHeight - 5}px - 100%)`
  for (const [id, l] of pieceLabels) { const at = (vault ? !vault.busy : suite ? !going && !table.last : told) && scene.top(id); l.hidden = !at; if (at) l.style.translate = `calc(${at[0]}px - 50%) calc(${Math.max(head + 21, at[1])}px - 100%)` }
  for (const [id, g] of tags) { const at = scene.top(id); if (at) g.e.style.translate = `calc(${at[0]}px - 50%) calc(${Math.max(head + 21, at[1])}px - 100%)`; else untag(id) }
  const done = []
  if (!lobby) for (const [s, b] of [...bubbles].map(x => [...x, spot(x[0])]).sort((p, q) => q[2][1] - p[2][1]).map(([s, b, at]) => [s, { ...b, at }])) {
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
  const b = e?.currentTarget || $('copy'); invited = true; squadOn.status(squadSays)
  try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied' } catch { prompt('Invite link', location.href); return }
  setTimeout(() => b.textContent = 'Invite', 1600)
}
$('copy').onclick = $('invite').onclick = copy
{ const code = new URLSearchParams(location.search).get('key'); if (code) { history.replaceState(null, '', location.pathname + location.hash); openAll(code).then(yes => { if (yes) announceBig('All yours', 'Every board and effect') }) } } // taken out of the address at once, so it never ends up in an invite
{ if (new URLSearchParams(location.search).has('day')) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => soon(() => !going && R?.phase === 'lobby' && !!views.squad, () => { if (at) go(''); tried() ? announceBig(tried().ok ? 'Already solved' : 'You had your try', 'The next position comes tomorrow') : startDay() }), 900) } } // a shared position of the day
const goHome = () => { location.hash = '' }
let agreed = null
function ask(question, yes) { // the button at the top left unfolds into a question
  agreed = yes; $('exit').firstChild.textContent = question
  $('exit').style.top = innerWidth > 1050 ? '' : $('top').getBoundingClientRect().bottom + 13 + 'px' // under the players and the settings, never on them
  $('exit').hidden = !$('exit').hidden
}
function toMenu() { // Home: a game against the computer waits for you there, and Continue takes you back to it
  const friends = !R.climb && crowdOf(R) > 1
  if (at === 'stage') return leaveStage()
  if (!R.host) return fighting() ? ask('Leave the game?', goHome) : goHome()
  if (friends && !R.game?.over) return ask('End the game for everyone?', () => room.send({ t: 'lobby' }))
  if (!fighting()) return room.send({ t: 'lobby' })
  if (!R.climb) return room.send({ t: 'pause' })
  keepAt('climb'); climbOn.room(views.climb)
}
$('quit').onclick = () => { const give = () => { if (fighting()) room.send({ t: 'resign' }) }; if (R.climb && at !== 'stage' && R.game.n <= R.you) give(); else ask('Resign?', give) } // before your first move in Solo nothing is lost, so nothing is asked
$('yes').onclick = () => { $('exit').hidden = true; agreed?.() }; $('no').onclick = () => { $('exit').hidden = true }
addEventListener('pointerdown', e => { if (!e.target.closest('#exit, #back, #quit')) $('exit').hidden = true }, true)
const ABOUT = { climb: 'You against stronger and stronger bots. Every win gets you a new board', duel: 'Normal chess', ffa3: 'Three armies, everyone for themselves', ffa4: 'Four armies, everyone for themselves', duo: 'Four armies, your partner sits across from you', pair: 'Two armies, partners take turns with the same one' }
function plan(mode) { // the board from above with everyone in place, for the tip
  const B = boardFor(mode), P = B.cells.flatMap(c => c.pts), [x0, x1, y0, y1] = [0, 1].flatMap(a => [Math.min(...P.map(p => p[a])), Math.max(...P.map(p => p[a]))]), h = y1 - y0 + 1, w = Math.max(x1 - x0 + 1, h * 233 / 144), mid = c => [0, 1].map(a => (c.pts.reduce((s, p) => s + p[a], 0) / c.pts.length).toFixed(2)), C = armyColors({ mode })
  const men = (rows, r) => rows.flatMap((row, s) => C[s] ? row.map(i => { const [x, y] = mid(B.cells[i]); return `<circle cx="${x}" cy="${y}" r="${r}" fill="${C[s]}"/>` }) : []).join('')
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="466" height="288" viewBox="${(x0 + x1 - w) / 2} ${y0 - 0.5} ${w} ${h}">${B.cells.map(c => `<path d="M${c.pts.map(p => p.map(v => v.toFixed(3))).join('L')}Z" fill="${c.dark ? '#aeb8c8' : '#e3e7ee'}"/>`).join('')}${men(B.home, 0.37)}${men(B.pawns, 0.23)}</svg>`)
}
$('modes').append(...['climb', ...FRIENDS].map(mode => { const b = el('button', 'mode', mode === 'climb' ? 'Solo' : MODES[mode].name); b.type = 'button'; b.value = mode; b.dataset.tip = ABOUT[mode]; b.dataset.pic = plan(mode === 'climb' ? 'solo' : mode); b.onclick = () => { if (mode === 'climb') { if (at !== 'climb') go('climb'); return } if (at) go(''); room.send({ t: 'mode', mode }) }; return b }))
$('clock').onclick = () => room.send({ t: 'clock' })
$('start').onclick = () => { if (at && at !== 'stage') keepAt('climb!'); if (R.paused && R.climb) climbOn.room(views.climb); else room.send({ t: 'start' }) }
$('again').onclick = () => waitingPrize ? showTreat() : room.send({ t: 'lobby' }) // too quick for the prize: it comes first

$('helper').onclick = () => room.send({ t: 'helper' })
// ---------- only the picture ----------
let bare = '' // 'shot': hidden on purpose, 'away': nobody touched the menu for a while
const museum = createMuseum(scene, { fresh: () => alone() && !tried(), veil: on => document.body.classList.toggle('dim', on), text(title, story) { const p = $('plaque'); p.classList.toggle('on', !!title); if (title) p.replaceChildren(el('b', '', title), el('span', '', story)); if (document.body.classList.contains('awake')) offer() } })
// moving the mouse for a moment, or one tap, brings up the way back and the way in. Nobody touches anything: only the film
let wokeAt = 0, awakeT = 0, movedAt = 0, movingFrom = 0
function offer() { const p = alone() && !museum.browsing && museum.here(); $('here').hidden = !p; if (p) $('here').textContent = p.day ? 'Try it' : 'Play from here' }
function doze() { clearTimeout(awakeT); document.body.classList.remove('awake') }
function wake(tapped) {
  const now = performance.now(), b = document.body.classList; if (now - movedAt > 500) movingFrom = now; movedAt = now; if (!tapped && !b.contains('awake') && now - movingFrom < 260) return
  if (!b.contains('awake')) { wokeAt = tapped ? now : -1e9; /* the tap that brings the button up must not press it */ $('leave').textContent = tapped ? 'Tap to go back' : 'Click to go back'; b.add('awake') } offer(); clearTimeout(awakeT); awakeT = setTimeout(function gone() { if (!tapped && $('here').matches(':hover')) awakeT = setTimeout(gone, 400); else doze() }, tapped ? 5000 : 1300)
}
$('here').onclick = () => { const p = performance.now() - wokeAt > 350 && museum.here(); if (p) playOn(p) }
$('visit').onclick = () => { hideTip(); if (!bare) strip('away', { asked: true }) }
function playOn(p) { // from the museum straight into a match against a bot, with nothing at stake
  museum.stop(); doze(); going = true; document.body.classList.add('dim')
  setTimeout(() => { going = false; museum.close(); bare = ''; document.body.classList.remove('bare'); rest(); shownMode = null; screenNow = 'play'; startOn({ ...p, title1: p.day && daily().title }); setTimeout(() => document.body.classList.remove('dim'), 240) }, 380)
}
let dayAt = 0
function startOn(p) {
  const { past, ...g } = p.g; openStage({ game: { ...g, mode: 'solo', events: [], n: g.n || 2 }, you: p.you, free: true, ...(p.day && { tries: p.moves, day: { day: p.day, title: p.title1 }, foe: { name: 'Today', color: '', elo: 2000, tag: '', style: 'Balanced', setup: { board: 'slate', effect: '' } } }) })
  dayAt = performance.now(); setTimeout(() => at === 'stage' && !R.game?.over && announceBig(p.day ? p.moves > 1 ? 'Mate in two' : 'Mate in one' : p.title || 'Your game now', p.day ? 'You have one try' : p.you === g.turn ? 'It is your move' : 'You answer after their move'), 500)
}
const startDay = () => { const d = daily(); startOn({ ...d, title1: d.title }) }
$('share').onclick = async () => { const s = tried(), text = `Chessiles, ${dateOf(today())}. ${s?.ok ? 'I solved the position of the day in ' + s.secs + ' seconds.' : 'I didn’t get the position of the day.'}`, url = location.origin + location.pathname + '?day'
  try { if (phone && navigator.share) return await navigator.share({ text, url }); await navigator.clipboard.writeText(text + ' ' + url); $('share').textContent = 'Copied'; setTimeout(() => $('share').textContent = 'Share', 1300) } catch {} }
function leaveMuseum() { // the menu is back at once, the room behind it after a short blink
  doze(); const was = museum.open, back = () => { museum.close(); shownMode = null; lastN = -1 }; museum.stop(); if (!was) return document.body.classList.remove('dim')
  if (R?.phase !== 'lobby') { back(); return document.body.classList.remove('dim') }
  going = true; document.body.classList.add('dim'); setTimeout(() => { going = false; back(); try { render() } finally { setTimeout(() => document.body.classList.remove('dim'), 90) } }, 380)
}
function strip(why, only) { if (bare === 'away' && why !== 'away') leaveMuseum(); else if (why === 'away' && !museum.on && (only || !matchMedia('(prefers-reduced-motion: reduce)').matches)) museum.start(only); bare = why; document.body.classList.toggle('bare', !!why); if (why) { hideTip(); document.activeElement?.blur() } else rest(); if (why !== 'away' && R) layout(true) }
// ?wallpaper: the museum on its own, for a live desktop background. Nothing you do with the mouse or keys leaves it
const WALLPAPER = location.search.includes('wallpaper')
if (WALLPAPER) { document.body.classList.add('wallpaper'); setTimeout(() => soon(() => !going && R?.phase === 'lobby', () => strip('away'), 600), 900) }
// three days away and the title screen shows nothing but one tile of grass. Step on it and the lawn board is yours
let ritual = false
function maybeRitual() {
  if (ritual || !lawnWaiting() || owned().boards.includes('lawn') || R?.phase !== 'lobby' || R.you < 0 || suite || vault || going) return
  ritual = true; scene.ritual(R.you); strip('ritual')
}
setTimeout(() => soon(() => !going && R?.phase === 'lobby' && R.you >= 0, maybeRitual, 600), 1500) // when the page opens
async function grassGrew() {
  giveLawn(); lawnDone(); scene.ritual(null); ritual = false; await scene.wrap('lawn'); strip('')
  openStage({ game: { ...newGame('solo'), over: { team: 0, why: 'mate' }, n: 1 }, prize: { kind: 'board', id: 'lawn', name: BOARDS.lawn.name } })
}
// a line of teaching text that fades in at the bottom left like the museum's, and out again
let lessonT = 0
function lesson(title, note, ms = 5200) { const p = $('lesson'); p.replaceChildren(el('b', '', title), el('span', '', note)); requestAnimationFrame(() => p.classList.add('on')); clearTimeout(lessonT); lessonT = setTimeout(() => p.classList.remove('on'), ms) }
// the collection: your games, your openings, the real ones
visit()
const shelf = createShelf($('shelfPage'), only => { closeVault(); setTimeout(() => strip('away', only), 700) })
const shelfIsOpen = () => $('shelfPage').classList.contains('on')
function shelfOpen(on, quiet = false) { // quiet: only the words come and go, the camera and the board stay as they are
  if (shelfIsOpen() === on) return; $('shelfPage').classList.toggle('on', on); $('shelfPage').inert = !on
  if (quiet) return
  scene.setSide(...(on && innerWidth > 640 ? [innerWidth - $('shelfPage').firstElementChild.getBoundingClientRect().left + 34, 0] : [0, 0]))
  if (!on && vault?.busy && !vault.gallery) { const v = vault; clearTimeout(v.t); v.back = setTimeout(() => { if (vault === v && v.busy) resetVault() }, 420) }
}
// the collection is a board: every piece of it opens a part of your collection when you take it
let vault = null // { v: { game, parts }, g: the position on the board now, busy }
const partAt = (piece, tile) => vault?.v.parts.find(p => p.cell === piece || p.cell === tile)
function openVault() { if (!R || R.phase !== 'lobby' || R.you < 0 || vault || going) return; const v = layVault(); vault = { v, g: v.game, busy: false, mine: armyColors(R)[army()], foe: '' }; vault.foe = freeColor([vault.mine]); // yours is your colour, theirs a new vivid one each visit, as in Solo
 document.body.classList.add('vaulting'); draw() }
function closeVault() { if (!vault) return; hint(false); clearTimeout(vault.t); clearTimeout(vault.back); shelfOpen(false); vault = null; document.body.classList.remove('vaulting'); shownMode = null; unlabel(); draw() }
function resetVault() { vault.busy = false; vault.g = vault.v.game; scene.setGame(vault.v.game, false); scene.mark({ game: vault.v.game }) } // the taken piece drops back in, and the one that took it goes home
const meant = (g, cell, under) => g.at[cell]?.s !== 1 && g.at[under]?.s === 1 ? under : cell // you let go over the head of one of theirs, which stands a square nearer than what lies behind it
function liftPart(cell) { // yours may go anywhere, as on the board of looks
  const p = vault.gallery || vault.pending || going || (vault.busy && !shelfIsOpen()) ? null : vault.g.at[cell]; if (p?.s !== 0) return null
  clearTimeout(vault.t); carried = cell; sound('lift', p.k); return { cell }
}
function dropPart(to) { // onto one of theirs: it is taken and opens. The king beside or onto his rook: he castles
  const from = carried, q = vault?.g.at[to]; carried = -1; if (!vault || to < 0 || to === from) return false
  const p = vault.v.parts.find(p => q?.s === 1 ? p.id === q.id : p.quiet && p.from === from && (to === p.to || q?.k === 'r')); if (!p) return false
  if (p.quiet) { const later = vault.busy; takePart(p); return !later }
  if (vault.busy) { shelfOpen(false, true); vault.busy = false } takePart(p, take(vault.g, from, to)); return true
}
function takePart(p, after = p.after) { // a plain capture: the piece breaks up, and the words come when it has gone. They stay for twenty seconds, or until you touch something else
  if (going || vault.pending) return
  const go = () => { if (!vault) return; vault.pending = false; vault.busy = true; vault.g = after; scene.mark({ game: after }); const mine = vault
    scene.setGame(after, false); setTimeout(() => { if (vault !== mine) return; if (p.section === 'gallery') return openGallery('openings'); if (p.section === 'games' && past().length) return openGallery('games'); shelf.show(p.section, p.title || p.label); shelfOpen(true); clearTimeout(mine.t); mine.t = setTimeout(() => shelfOpen(false), 20000) }, p.quiet ? 1300 : 1150) }
  if (vault.busy) { vault.pending = true; shelfOpen(false); setTimeout(go, 1000) } else go()
}
// the openings and your games: the board fades into one that cannot be moved. Drag it sideways to come to the next one
const CLOSE = { tilt: 0.9, wide: 5, high: 4.4, up: 0, z: 0.2 }, swap = fn => { document.body.classList.add('dim'); setTimeout(() => { fn(); document.body.classList.remove('dim') }, 420) } // out, the change, and back in
function showOpening() {
  const g = vault.gallery, it = g.items[g.i], game = it.game || replay(it.moves), flip = it.you === 1 // a game you played as black: your colour on those pieces
  if (flip !== g.flipped) { g.flipped = flip; scene.build('duel', flip ? [vault.foe, vault.mine] : [vault.mine, vault.foe]); scene.setSeat(0, true); scene.closeUp(CLOSE) }
  scene.setGame(game, true); scene.mark({ game }); const times = it.note === undefined ? playedTimes(it.name) : 0
  g.panel.tell(it.story, it.note ?? (times ? `You played this ${times} time${times === 1 ? '' : 's'}` : ''), g.i)
}
const halfWay = e => e.mid ? `Move ${Math.ceil(e.mid.n / 2)} of ${Math.ceil(e.g.n / 2)}` : 'Near the end' // games kept before the middle was kept show the moment before the end
function openGallery(kind) {
  const v = vault, items = kind === 'games' ? past().map(e => ({ name: e.title, story: e.story, game: e.mid || e.play?.g || e.g, note: halfWay(e), you: e.you ?? e.play?.you })) : OPENINGS.map(([name, story, moves]) => ({ name, story, moves }))
  v.gallery = { items, i: kind === 'games' ? 0 : Math.max(0, shelfPlayed()), want: -1, moving: true, last: 0, flipped: false }
  swap(() => { if (vault !== v) return; const g = v.gallery; g.want = g.i; g.panel = shelf.gallery(items.map(x => x.name), g.i, i => { g.want = i; drive() }); showOpening(); shelfOpen(true); g.moving = false; hint(true) })
}
function drive() { // the wheel has settled on a name: the picture follows, and again if the wheel has moved on meanwhile
  const g = vault?.gallery; if (!g || g.moving || g.want === g.i) return
  g.moving = true; g.last = performance.now(); hint(false); const v = vault
  swap(() => { if (vault !== v || !v.gallery) return; g.i = g.want; showOpening(); g.moving = false; drive() })
}
const step = by => { const g = vault?.gallery; if (g?.panel) g.panel.spin(Math.min(g.items.length - 1, Math.max(0, (g.want >= 0 ? g.want : g.i) + by))) }
function leaveGallery() {
  const v = vault; if (!v?.gallery) return; v.gallery.moving = true; hint(false); shelfOpen(false)
  swap(() => { if (vault !== v) return; const flipped = v.gallery.flipped; v.gallery = null; v.busy = false; v.g = v.v.game; if (flipped) { scene.build('duel', [v.mine, v.foe]); scene.setSeat(0, true); scene.closeUp(CLOSE) } scene.setGame(v.v.game, true); scene.mark({ game: v.v.game }) })
}
let hintT = 0
function hint(on) { clearTimeout(hintT); $('swipeHint').classList.remove('show'); if (on) hintLater(1600) } // "Swipe to cycle" comes now and then, and not while you are cycling
function hintLater(ms) { hintT = setTimeout(() => { const g = vault?.gallery; if (!g) return; if (!g.last || performance.now() - g.last > 12000) { $('swipeHint').classList.add('show'); setTimeout(() => $('swipeHint').classList.remove('show'), 3600) } hintLater(17000) }, ms) }
function drawVault() {
  if (shownMode === 'vault') return
  shownMode = 'vault'; shownSeat = null; scene.build('duel', [vault.mine, vault.foe]); scene.setSeat(0, true); scene.setGame(vault.v.game, true); scene.closeUp(CLOSE); scene.mark({ game: vault.v.game })
  wordsOver(vault.v.parts, takePart); for (const p of vault.v.parts) dye(pieceLabels.get(p.id), p.quiet ? vault.mine : vault.foe)
}
$('shelf').onclick = () => openVault()
addEventListener('keydown', e => { if (vault?.gallery) { if (e.key === 'Escape') leaveGallery(); else if (/^Arrow(Right|Down)$/.test(e.key)) step(1); else if (/^Arrow(Left|Up)$/.test(e.key)) step(-1) } else if (e.key === 'Escape' && shelfIsOpen()) shelfOpen(false) })
let restT = 0
const writing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)
function rest() { clearTimeout(restT); restT = setTimeout(() => { if (!bare && $('prefs').hidden && R?.phase === 'lobby' && !suite && !vault && !writing() && $("picker").hidden) strip('away'); else rest() }, 21000) }
let hits = [], keys = [], wild = null, wig = [], wildT = 0, lastX = -1, lastY = -1
function frenzy(ev) {
  const now = performance.now()
  if (ev.type === 'keydown') { keys = keys.filter(t => now - t < 1500); keys.push(now); if (keys.length >= 5) { keys = []; bubbleAt() } }
  else if (ev.type === 'pointerdown') { hits = hits.filter(t => now - t < 1500); hits.push(now); if (hits.length >= 5) { hits = []; bubbleAt() } }
  else if (ev.type === 'pointermove' && ev.pointerType !== 'touch') { // a little movement brings the panel up in the corner; it stays while the mouse moves
    if (wild) { clearTimeout(wildT); wildT = setTimeout(() => wild?.matches(':hover') || wild?.home.matches(':hover') ? 0 : wild?.endNow?.(), 2500); return }
    wig = wig.filter(t => now - t[0] < 600); wig.push([now, lastX < 0 ? 0 : Math.hypot(ev.clientX - lastX, ev.clientY - lastY)]); lastX = ev.clientX; lastY = ev.clientY; if (wig.reduce((s, t) => s + t[1], 0) > 90) { wig = []; bubbleAt() } }
}
function bubbleAt() { // the museum's Play panel in the top right corner, and Home in the top left, styled like the Done button
  if (wild) return; const p = museum.here(), box = el('button'), home = el('button'); box.id = 'bub'; box.type = 'button'; home.id = 'bubHome'; home.type = 'button'; wild = box
  home.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7M6 10v10h12V10"/></svg><span>Home</span>'
  document.body.classList.add('bubbly')
  const end = fn => { if (!wild) return; document.body.classList.remove('bubbly'); box.classList.add('gone'); home.classList.add('gone'); clearTimeout(wildT); setTimeout(() => { box.remove(); home.remove(); if (wild === box) wild = null }, 520); if (fn) fn() }; box.endNow = () => end(); box.home = home
  box.textContent = p?.day ? 'Try it' : 'Play from here'; box.onclick = () => end(() => { const q = museum.here(); if (q) playOn(q) })
  home.onclick = () => end(() => strip(''))
  if (p) document.body.append(box); document.body.append(home); clearTimeout(wildT); wildT = setTimeout(() => box.endNow(), 3500)
}
let mousedT = 0
for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, ev => {
  if (WALLPAPER) return
  if (bare === 'away' && museum.on && (ev.target.closest?.('#debug') || ev.code === 'Backquote' || museum.browsing && ['ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code))) return
  if (bare === 'away' && ev.type === 'pointermove') { document.body.classList.add('moused'); clearTimeout(mousedT); mousedT = setTimeout(() => document.body.classList.remove('moused'), 2000) } // the cursor shows while you move it, then hides again
  if (bare === 'away' && museum.on) { if (ev.target.closest?.('#bub')) return; frenzy(ev) } else if (bare === 'away' && (ev.type !== 'pointermove' || Math.abs(ev.movementX) + Math.abs(ev.movementY) > 1)) strip('')
  else if (bare === 'shot' && ev.type === 'pointerdown' && !(suite && ev.target === $('board')) && !ev.target.closest?.('#debug')) { ev.stopPropagation(); strip('') } // the first tap only brings everything back
  if (!bare) rest()
}, { capture: true, passive: true })
addEventListener('keydown', e => { if (WALLPAPER || e.repeat || e.ctrlKey || e.metaKey || e.altKey || writing()) return; if (e.key.toLowerCase() === 'h') strip(bare ? '' : 'shot'); else if (e.key === 'Escape' && bare) strip('') })
$('hide').onclick = () => { prefs(false); strip('shot') }; rest()
$('wild').onclick = () => room.send({ t: 'wild' })
let night = document.documentElement.classList.contains('dark'), wasDark = null
function lights(atOnce) { const on = night; if (on === wasDark) return; wasDark = on; const root = document.documentElement; root.classList.add('fading'); clearTimeout(lights.t); lights.t = setTimeout(() => root.classList.remove('fading'), 700); root.classList.toggle('dark', on); scene.setDark(on, atOnce); document.querySelector('meta[name=theme-color]').content = on ? '#12151c' : '#ffffff' }
function setDark(on, atOnce) { night = on; setTimeout(() => { if (suite) drawWardrobe() }); $('dark').setAttribute('aria-pressed', on); lights(atOnce) }
$('dark').onclick = () => { const on = !night, root = document.documentElement, r = $('dark').getBoundingClientRect() // the finished picture spreads softly from the button
  if (melts && !document.hidden) { root.style.setProperty('--fx', r.left + r.width / 2 + 'px'); root.style.setProperty('--fy', r.top + r.height / 2 + 'px'); root.classList.add('dusk'); const v = document.startViewTransition(() => setDark(on, true)); v.ready.catch(() => {}); v.finished.catch(() => {}).then(() => root.classList.remove('dusk')) } else setDark(on); try { localStorage.setItem('dark', on ? '1' : '0') } catch {} }
setDark(night)
// ---------- the settings page: the gear opens it, everything behind it goes soft ----------
const PACE = { game: 'fps', museum: 'fpsMuseum' }
for (const k in PACE) { let v = 0; try { v = +localStorage.getItem(PACE[k]) } catch {} if (v) scene.setPace(k, v) }
function drawPaces() { for (const box of document.querySelectorAll('.pace')) { const k = box.dataset.for, now = scene.pace(k); box.replaceChildren(...scene.paces().map(v => { const b = el('button', '', String(v)); b.type = 'button'; b.setAttribute('aria-pressed', v === now); b.onclick = () => { scene.setPace(k, v); try { localStorage.setItem(PACE[k], v) } catch {} for (const o of box.children) o.setAttribute('aria-pressed', o === b) }; return b })) } } // only steps this screen can show evenly
const SHOWS = { grass: 'lawn', water: 'zen', moving: 'town', glow: 'town', edges: 'town', mirror: 'silver', pieces: 'onyx' } // pointing at a line brings the board it is about
let showing = null
function showFor(k) { const id = SHOWS[k]; if (!id || $('prefs').hidden || R?.phase !== 'lobby' || suite === id) return; if (!showing) showing = { suite }; suite = id; draw() }
function unshow() { if (!showing) return; suite = showing.suite; showing = null; draw() }
function prefs(on) { if ($('prefs').hidden === !on) return; $('prefs').hidden = !on; document.body.classList.toggle('setting', on); scene.setSide(...(on ? innerWidth > 640 ? [Math.min(404, innerWidth - 24) + 24, 0] : [0, Math.round(innerHeight * 0.46)] : [0, 0])); hideTip(); if (!on) unshow(); if (on) { drawPaces(); drawOptions(); $('done').focus({ preventScroll: true }) } else { $('gear').focus({ preventScroll: true }); $('gear').blur(); rest(); if (scene.smooth === (own.edges === 'off') && R?.phase === 'lobby' && at !== 'stage' && alone()) location.reload() } } // smooth edges on or off needs a fresh page. In a match it waits for the next visit
$('gear').onclick = () => prefs(true); $('done').onclick = () => prefs(false)
addEventListener('keydown', e => { if ($('prefs').hidden) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return prefs(false) } if (e.key === 'Tab') { const all = [...$('prefs').querySelectorAll('button, input')], i = all.indexOf(document.activeElement), to = e.shiftKey ? i <= 0 && all.at(-1) : i === all.length - 1 && all[0]; if (to) { e.preventDefault(); to.focus() } } else if (e.key.length === 1 && e.key !== ' ') e.stopImmediatePropagation() }, true)
$('volume').value = getVolume() * 100
$('volume').oninput = e => { setVolume(e.target.value / 100); e.target.style.setProperty('--v', e.target.value + '%') }
$('volume').style.setProperty('--v', getVolume() * 100 + '%')
$('volume').onchange = () => sound('land') // hear the new level
// High and Low set everything; each line below changes one thing. Pointing at a line shows the difference
const OPTIONS = { water: ['Water light', { live: 'Live', simple: 'Simple', off: 'Off' }], shadows: ['Shadows', { fine: 'Fine', simple: 'Simple', off: 'Off' }], mirror: ['Reflections', { on: 'On', off: 'Off' }], moving: ['Moving boards', { on: 'On', off: 'Off' }], saver: ['Battery saver', { on: 'On', off: 'Off' }], grass: ['Grass', { thick: 'Thick', normal: 'Normal', thin: 'Thin' }], motion: ['Motion blur', { on: 'On', off: 'Off' }], glow: ['Bloom', { on: 'On', off: 'Off' }], lens: ['Close-up blur', { on: 'On', off: 'Off' }], pieces: ['Piece reflections', { on: 'On', off: 'Off' }], edges: ['Anti-aliasing', { best: 'TAA + SMAA', fine: 'TAA', simple: 'SMAA', off: 'Off' }] }
const SAY = { saver: 'Fewer pictures a second, so the phone stays cool and lasts longer', motion: 'Pieces leave a soft trail while they fly', moving: 'Petals, rain and water keep moving while you think', edges: 'SMAA cleans up stair-steps on edges in every picture. TAA + SMAA does both, the cleanest, on PC. TAA blends in the last pictures while things move and adds sharp extra pictures when the view is still: the cleanest, on PC (phones use SMAA instead). Off only takes effect after a reload', glow: 'Bloom: soft light that spreads from the brightest spots. Boards that glow by themselves, like Neon and Ember, keep their own glow', lens: 'In the museum, everything behind the piece goes soft', pieces: 'Glossy pieces mirror the board and each other (PC)' } // the lines that say it in words
let level = phone ? 'low' : 'high', own = {}
try { level = localStorage.getItem('look') === 'high' ? 'high' : localStorage.getItem('look') === 'low' ? 'low' : level; const o = JSON.parse(localStorage.getItem('options') || '{}'); for (const k in OPTIONS) if (o && Object.hasOwn(OPTIONS[k][1], o[k])) own[k] = o[k]; if (o?.res >= 30 && o.res <= 200) own.res = Math.round(o.res / 10) * 10 } catch {}
function setLook() { scene.setQuality(level, own); try { localStorage.setItem('look', level); localStorage.setItem('options', JSON.stringify(own)) } catch {} drawLook() }
function drawLook() { for (const b of $('quality').children) b.setAttribute('aria-pressed', b.value === level && !Object.keys(own).length); const now = { ...scene.options(), ...own }; for (const b of $('options').querySelectorAll('button')) b.setAttribute('aria-pressed', String(now[b.name]) === b.value); const r = $('res'); r.max = scene.topRes(); r.value = now.res; $('resNow').textContent = r.value + ' %'; r.style.setProperty('--v', (r.value - r.min) / (r.max - r.min) * 100 + '%') }
$('res').oninput = e => { own.res = +e.target.value; setLook() }
function drawOptions() {
  $('options').replaceChildren(...Object.entries(OPTIONS).map(([k, [name, all]]) => { const row = el('div', 'pref'), seg = el('div', 'seg'), able = Object.keys(all); seg.setAttribute('role', 'group'); row.addEventListener('pointerenter', () => showFor(k)); row.addEventListener('focusin', () => showFor(k)); seg.setAttribute('aria-label', name)
    for (const v of able) { const b = el('button', '', all[v]); b.type = 'button'; b.name = k; b.value = v; b.onclick = () => { own[k] = v; setLook(); showFor(k) }; seg.append(b) }
    if (!SAY[k]) { row.dataset.tip = Object.values(all).join('|'); row.dataset.pic = 'options/' + k + '.webp' } else row.dataset.tip = SAY[k]
    row.append(el('span', '', name), seg); return row })); drawLook()
}
$('quality').onclick = e => { if (!e.target.value) return; level = e.target.value; own = {}; setLook(); setTimeout(drawLook, 600) }
setLook()

// ---------- start ----------
// The menu is your own room: friends who open its link join you there. Climb is a room of its own behind the same menu
const views = { squad: null, climb: null }; let squad = null, ladder = null, hosting = false, invited = false, squadSays = null
let at = ''; try { at = sessionStorage.getItem('at') || '' } catch {} // '' = the squad, 'climb' = its menu, 'climb!' = in that game
function keepAt(v) { at = v; try { sessionStorage.setItem('at', v) } catch {} }
let costume = null, plain = null // the debug panel dresses both sides of a match: [you, them], each { board, color }
function show(v) { plain = v; if (costume && v.phase === 'play') v = { ...v, seats: v.seats.map((s, i) => ({ ...s, ...costume[i === v.you ? 0 : 1] })) }; R = v; gotAt = performance.now(); running = v.game ? seatOf(v.game) : -1; wearMine(); draw() }
// the colour you picked last, in any game, is yours in every game. Someone else has it? Then you get it as soon as it is free. A team wears the colour of its first player until one of them picks another
let wornAs = ''
const favourite = () => { let c = ''; try { c = localStorage.getItem('color') || '' } catch {} return isColor(c) ? c : '' }
function wearMine() {
  const c = favourite(); if (!R.teams) wornAs = ''; if (!c || R.you < 0 || R.phase !== 'lobby' || performance.now() - pickedAt < 900) return
  const key = R.mode + R.you; if (R.teams) { const T = MODES[R.mode].teams; if (wornAs === key || R.seats.findIndex((s, i) => s.taken && T[i] === T[R.you]) !== R.you) return }
  if (clash(R, c, R.teams ? { team: side() } : { seat: R.you })) return
  if (R.teams) wornAs = key; if (myColor() === c) return
  const to = room, m = { t: R.teams ? 'team' : 'color', color: c }; if (R.teams) R.teams[side()].color = c; else R.seats[R.you].color = c // shown at once
  queueMicrotask(() => (to || room)?.send(m))
}
function dress() { // my name, colour, board and effect, as I left them
  if (R.you < 0) return
  room.send({ t: 'setup', ...setup() }); if (R.phase !== 'lobby') return
  if (myName !== R.seats[R.you].name) room.send({ t: 'name', name: myName })
}
function go(where) {
  keepAt(where); lastN = -1; if (from >= 0) select(-1)
  if (!where) { room = squad; show(views.squad); return dress() }
  if (ladder) { room = ladder; return room.send({ t: 'name', name: myName }) }
  room = ladder = climb(myName, climbOn)
}
// ---------- the debug panel: the ' key left of the 1, then its word. Everything it shows is only for show: no prizes, no rating, nothing kept
let stage = null, before = ''
function fresh() { dropTreat(); clearTimeout(revealT); $('reveal').hidden = true; if (from >= 0) select(-1); lastN = -1; shown = null; if (shownMode !== 'hall') shownMode = null }
function openStage(o = {}) {
  fresh(); suite = null; if (at !== 'stage') before = at; at = 'stage'
  const mine1 = {}; stage = mine1; const says = f => (...a) => { if (stage === mine1 && at === 'stage') f(...a) }
  room = climb(myName, { ...climbOn, room: says(v => { if (o.prize && v.game?.over && !o.given) { o.given = true; treat = o.prize; $('result').textContent = 'You win'; $('gain').hidden = true; $('again').hidden = false; $('again').textContent = 'Continue'; treatT = setTimeout(eat, 7000) } show(v) }), leave: says(leaveStage) }, o)
}
function leaveStage() { fresh(); stage = null; at = before; room = at && ladder ? ladder : squad; if (at && views.climb) climbOn.room(views.climb); else { at = ''; show(views.squad) } }
const soon = (ready, act, n = 80) => { if (ready()) act(); else if (n) setTimeout(soon, 100, ready, act, n - 1) } // waits for the camera to arrive
const PREVIEW = {
  boards: BOARDS, effects: EFFECTS, twists: TWISTS,
  match(twist, foe) { openStage({ foe, game: twist ? newGame('solo', twist) : deal(foe, 1) }) },
  wear(who, what) { costume ||= [{}, {}]; for (const [k, v] of Object.entries(what)) if (v) costume[who][k] = v; else delete costume[who][k]; if (R.phase === 'play') show(plain); else this.match() },
  promote() { const g = newGame('solo'); for (const [a, b] of [[52, 12], [49, 9], [55, 15]]) { g.at[b] = g.at[a]; g.at[a] = null } g.at[4] = null; g.at[20] = { ...newGame('solo').at[4] }; openStage({ game: g }) }, // three pawns one step from the end: straight on, or taking
  jerome() { openStage({ foe: jerome() }) },
  win(foe) { const go1 = () => soon(() => !going && shown && R.game && !R.game.over, () => { clearTimeout(revealT); $('reveal').hidden = true; room.send({ t: 'win' }) }); if (at !== 'stage' || !R.game || R.game.over || foe) this.match('', foe); go1() },
  beatJerome() { this.win(jerome()) },
  nondescript() { openStage({ foe: nondescript() }) },
  machine() { openStage({ foe: machine() }) },
  beatNondescript() { this.win(nondescript()) },
  beatMachine() { this.win(machine()) },
  lose() { if (at !== 'stage' || !R.game || R.game.over) this.match(); soon(() => !going && shown && R.game && !R.game.over, () => { clearTimeout(revealT); $('reveal').hidden = true; room.send({ t: 'resign' }) }) },
  async prize(kind, id) { if (kind === 'board') await scene.wrap(id); const g = newGame('solo'); openStage({ game: { ...g, over: { team: 0, why: 'mate' }, n: 1 }, prize: { kind, id, name: kind === 'board' ? BOARDS[id].name : EFFECTS[id] } }) },
  effect(id) { if (at === 'stage') leaveStage(); if (R.phase !== 'lobby' || R.you < 0) return scene.hitWith(id, 0, 0, true); soon(() => !going, () => { if (!suite || shelf1 !== 'effect') showSuite(true, 'effect'); soon(() => !going && shownMode === 'suite', () => try1(PICKS.find(p => p.effect === id && !p.tint))) }) },
  coins(n) { earn(n); draw() }, newcomer() { location.href = '?player' }, // as somebody new sees it: four boards, no effects, and prices
  mark(kind) { const g = suite ? table : R.game; if (!g) return this.match(), soon(() => !going && shown, () => this.mark(kind)); const own = g.at.findIndex(p => p?.k === 'q' && p.s === (suite ? 0 : army())); if (scene.cheer(own >= 0 ? own : g.at.findIndex(Boolean), kind)) ding(kind, 0.06) },
  museum(only) { if (at === 'stage') leaveStage(); if (suite) showSuite(false); soon(() => !going && R.phase === 'lobby' && !suite, () => { if ($('debug') && only?.entry === undefined) $('debug').hidden = true; if (museum.on) museum.stop(); strip('away', only) }) }, tour: museum, museumNow: () => museum.now(),
  back() { if (at === 'stage') leaveStage(); else if (suite) showSuite(false) },
  state: () => ({ screen: screenNow, board: suite || R?.seats?.map(s => s.board).join(', '), night, room: at || 'squad', pieces: (suite ? table : R?.game)?.at.filter(Boolean).length || 0 }),
}
let panel = null
addEventListener('keydown', async e => { if (e.code !== 'Backquote' && e.key !== '`') return; if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || writing() && !document.activeElement.closest('#debug')) return; e.preventDefault(); panel ||= import('./debug.js').then(m => m.createDebug(scene, PREVIEW)); (await panel).toggle() })
const openDebug = async () => { panel ||= import('./debug.js').then(m => m.createDebug(scene, PREVIEW)); const p = await panel; if (!$('debug').hidden) return; prefs(false); p.toggle() }
{ // two small buttons for later. Both held down together for three seconds open the debug panel
  const both = [$('feedback'), $('support')], down = new Map(); let t = 0, held1 = 0
  for (const b of both) {
    b.addEventListener('pointerdown', e => { down.set(b, e.pointerId); if (down.size === 2) { clearTimeout(t); t = setTimeout(() => { held1 = performance.now(); down.clear(); openDebug() }, 3000) } })
    b.addEventListener('contextmenu', e => e.preventDefault())
    b.onclick = () => { if (performance.now() - held1 < 1500) return; const r = b.getBoundingClientRect(); showTip(b, 'Coming soon', r.left + r.width / 2, r.top); setTimeout(() => tipFor === b && hideTip(), 1300) }
  }
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { for (const [b, i] of down) if (i === e.pointerId) { down.delete(b); clearTimeout(t) } }, true)
}
const mute = f => (...a) => { if (!at) f(...a) }
const squadOn = {
  room(v) {
    const first = !views.squad, had = views.squad, more = had && crowdOf(v) > crowdOf(had); views.squad = v
    if (at && more) { if (R?.phase === 'lobby') return go(''); note('A friend joined your squad') }
    if (at) return
    const came = more && v.phase === 'lobby'; if (came) sound('land')
    show(v); if (came && R.mode === had.mode) v.seats.forEach((s, i) => s.taken && !had.seats[i].taken && scene.hop(i)); if (first) dress()
  },
  say: mute(say), idea: mute(hearIdea), hold: mute(hold), typing: mute(typing), log: mute(lines => { $('log').replaceChildren(); lines.forEach(write) }),
  status(t) { squadSays = t; if (hosting && !invited && crowdOf(views.squad) < 2) t = null; $('status').hidden = !t; $('status').textContent = t || '' }, // alone, nobody needs to know about the invite service
  kicked() { try { sessionStorage.setItem('note', 'You were removed from the squad') } catch {} goHome() },
}
const climbOn = { ...squadOn, status() {}, room(v) {
  views.climb = v; if (!at) return
  if (v.phase === 'lobby') { keepAt('climb'); if (crowdOf(views.squad) > 1) return go('') }
  show(v.phase === 'play' && at !== 'climb!' ? { ...v, phase: 'lobby', game: null, paused: true } : v)
} }
{
  let code = location.hash.slice(1); if (code === 'climb') keepAt('climb')
  if (!/^[a-z0-9]{10}$/.test(code)) { code = newCode(); history.replaceState(null, '', '#' + code); hosting = true } else hosting = isHost(code)
  if (!hosting) { keepAt(''); $('title').hidden = false; $('back').hidden = false; $('back').lastChild.textContent = 'Home' } // never stuck while waiting for someone else's room
  shownMode = 'hall'; scene.hall([], armyColors({ mode: 'ffa4' }))
  room = squad = hosting ? host(code, myName, squadOn) : join(code, () => myName, squadOn)
  if (sessionStorage.getItem('guests-' + code)) import('./guests.js').then(g => g.back())
  if (at) room = ladder = climb(myName, climbOn)
  try { const n = sessionStorage.getItem('note'); if (n) { sessionStorage.removeItem('note'); note(n) } } catch {}
}
layout()
for (const e of ['gesturestart', 'gesturechange']) document.addEventListener(e, ev => ev.preventDefault()) // iPhones zoom with two fingers whatever the page says
addEventListener('popstate', () => { document.body.classList.add('leaving'); setTimeout(() => location.reload(), melts ? 190 : 0) }) // back and forward, or another link pasted in
// when nothing is going on, every effect's shaders are compiled one at a time, so the first time any of them is used it does not stall a frame
{ const kinds = Object.keys(EFFECTS); let at = 0; const next = () => { if (at >= kinds.length) return; (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { if (document.hidden || going) return setTimeout(next, 4000); scene.prime(kinds[at++]); setTimeout(next, 1500) }, { timeout: 8000 }) }; setTimeout(next, 5000); setTimeout(study, 2500) }
if (location.hostname === '127.0.0.1') window.KINGS = { get R() { return R }, get gump() { return { here, met1, openN, wants: gumpWants() } }, showResult: (kind, text) => showResult(R.game, kind, text), hint: () => pointer(R.game), scene, museum, strip, send: m => room.send(m), pick: c => picker.pick(c), movesFrom, prize, preview: PREVIEW, get prizeAt() { return table2 }, get table() { return table }, get coat() { return coat } }
