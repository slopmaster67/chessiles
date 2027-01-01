import { CATALOG, ROOMS } from './museum.js'
import { RAINBOW, GLOOM, RIFT, SILVER, GOLD } from './colors.js'
import * as guests from './guests.js'
// The debug panel. The ` key opens it, its word unlocks it for as long as this tab is open. It only looks and plays things for show
const WORD = 'rook'
const el = (tag, text, more) => Object.assign(document.createElement(tag), text !== undefined && { textContent: text }, more)
const short = n => n >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : String(n)

export function createDebug(scene, P) {
  const box = document.body.appendChild(el('aside', undefined, { id: 'debug', hidden: true })); box.setAttribute('aria-label', 'Debug')
  let open = false; try { open = sessionStorage.getItem('debug') === '1' } catch {}
  const ask = box.appendChild(el('input', undefined, { placeholder: 'Code', autocomplete: 'off', autocapitalize: 'none', enterKeyHint: 'go', spellcheck: false })); ask.setAttribute('aria-label', 'Code')
  const unlock = () => { open = true; try { sessionStorage.setItem('debug', '1') } catch {} show() }; ask.oninput = () => { if (ask.value.trim().toLowerCase() === WORD) { ask.blur(); unlock() } } // phone keyboards have no dependable Enter
  ask.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' || e.key === '`' || e.code === 'Backquote') { e.preventDefault(); return toggle() } if (e.key !== 'Enter') return
    if (ask.value.trim().toLowerCase() === WORD) unlock(); else { ask.value = ''; ask.classList.remove('no'); void ask.offsetWidth; ask.classList.add('no') } }

  box.prepend(Object.assign(el('button', 'Close', { type: 'button', className: 'shut' }), { onclick: () => toggle() }))
  const part = title => { const s = box.appendChild(el('section')); s.append(el('h3', title)); return s }, keys = (s, ...kids) => { const d = s.appendChild(el('div', undefined, { className: 'keys' })); d.append(...kids); d.style.marginTop = s.children.length > 2 ? '5px' : ''; return d }
  const button = (text, act) => { const b = el('button', text, { type: 'button' }); b.onclick = () => { act(b); b.blur() }; return b }
  const choice = (all, first, name) => { const s = el('select'); s.setAttribute('aria-label', name); if (first) s.append(el('option', first, { value: '' })); for (const [id, v] of Object.entries(all)) s.append(el('option', v.name || v, { value: id })); return s }
  const toggleOf = (text, name) => button(text, b => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); scene.tool(name, on) })

  const speed = part('Speed'), graph = speed.appendChild(el('canvas', undefined, { width: 246, height: 55 })), list = speed.appendChild(el('dl')), rows = {}
  for (const name of ['Frames per second', 'Slowest frame', 'Processor', 'Graphics chip', 'Draw calls', 'Triangles', 'Textures', 'Shapes', 'Shaders', 'Picture', 'Sharpness', 'Memory', 'Screen', 'Board', 'Pieces', 'Graphics card']) { rows[name] = el('dd', ''); list.append(el('dt', name), rows[name]) }

  speed.append(el('p', 'Processor and graphics chip: only what Chessiles uses. Chrome itself comes on top, Shift + Esc in Chrome shows that.', { className: 'soft', style: 'margin-top: 8px' }))

  const looks = part('Look'); keys(looks, toggleOf('Wireframe', 'wire'), toggleOf('Piece normals', 'normals'), toggleOf('Free camera', 'loose')); looks.append(el('p', 'Free camera: drag beside the board or with the right button, and turn the wheel.', { className: 'soft', style: 'margin-top: 8px' }))
  const match = part('Match'), rule = choice(P.twists, 'Normal rules', 'Chaos rule'); keys(match, rule, button('Start of match', () => P.match(rule.value))); keys(match, button('Win', () => P.win()), button('Lose', () => P.lose()), button('Promotion', () => P.promote()), button('Great move', () => P.mark('!!')), button('Blunder', () => P.mark('??')))
  const squad = part('Test players'); keys(squad, button('Add one', () => guests.add()), button('Remove one', () => guests.remove()), button('Lose connection', () => guests.dropOut())); squad.append(el('p', 'They join your squad like friends and play by themselves. Lose connection: the last one is back after 20 seconds.', { className: 'soft', style: 'margin-top: 8px' }))
  const sides = part('Boards and colors'), paints = { [RAINBOW]: 'Rainbow', [GLOOM]: 'Smoke', [RIFT]: 'Rift', [SILVER]: 'Silver', [GOLD]: 'Gold' }, own = 'Own color'
  for (const [who, name] of ['You', 'Opponent'].entries()) {
    const board = choice({ ...P.boards, gloom: P.boards.gloom, rift: P.boards.rift }, 'Own board', name + ': board'), paint = choice(paints, own, name + ': pieces'), pick = el('input', undefined, { type: 'color', value: who ? '#d93a40' : '#2f6ae8' }), dress = color => P.wear(who, { board: board.value, color })
    pick.setAttribute('aria-label', name + ': color'); let color = ''; board.onchange = () => { dress(color); board.blur() }; paint.onchange = () => { paint.options[0].textContent = own; dress(color = paint.value); paint.blur() }; pick.oninput = () => { paint.value = ''; paint.options[0].textContent = 'Picked'; dress(color = pick.value) }
    sides.append(el('p', name, { className: 'soft', style: who ? 'margin-top: 8px' : '' })); keys(sides, board); keys(sides, paint, pick)
  }
  const jerome = part('Jerome Winston'); keys(jerome, button('Find him', () => P.jerome()), button('Beat him', () => P.beatJerome()))
  const odd = part('Strangers'); keys(odd, button('Nondescript', () => P.nondescript()), button('Beat him', () => P.beatNondescript()), button('Advanced AI', () => P.machine()), button('Beat it', () => P.beatMachine()))
  const purse = part('Coins'); keys(purse, button('100 more', () => P.coins(100)), button('Play as somebody new', () => P.newcomer()))
  const prizes = part('Prizes'), boards = choice(P.boards, '', 'Board'), effects = choice(P.effects, '', 'Effect'); keys(prizes, boards, button('New board', () => P.prize('board', boards.value))); keys(prizes, effects, button('New effect', () => P.prize('effect', effects.value)))
  const hits = part('Capture effects'); keys(hits, ...Object.entries(P.effects).map(([id, name]) => button(name, () => P.effect(id))))
  const show1 = part('Museum'), entry = el('select'), wind = el('input', undefined, { type: 'range', min: 0, max: 1, step: 0.001, value: 0 }), cutsAt = el('div', undefined, { className: 'keys' }); wind.setAttribute('aria-label', 'Time'); entry.classList.add('wide'); entry.setAttribute('aria-label', 'Exhibit'); let number = 0; for (const [room, all] of Object.entries(ROOMS)) { const o = entry.appendChild(el('optgroup', undefined, { label: room })); for (const [title] of all) o.append(el('option', number + 1 + '. ' + title, { value: number++ })) }
  const visit = (i, held) => { entry.value = (i + CATALOG.length) % CATALOG.length; P.museum({ entry: +entry.value, held }) }, step = by => visit(+entry.value + by, P.museumNow()?.held), hold = button('Pause', () => { const n = P.museumNow(); n && P.tour.hold(!n.held) })
  keys(show1, entry); keys(show1, button('Previous', () => step(-1)), hold, button('Next', () => step(1)), button('Other angles', () => step(0))); show1.append(wind, cutsAt); entry.onchange = () => { visit(+entry.value, P.museumNow()?.held); entry.blur() }
  let winding = false; wind.oninput = () => { if (!P.museumNow()) return; P.tour.hold(true); P.tour.seek(+wind.value) }; wind.onpointerdown = () => winding = true; wind.onpointerup = wind.onpointercancel = () => { winding = false; wind.blur() }
  let drawn = ''; const follow = () => { const n = P.museumNow(), on = !!n && n.entry !== undefined; box.classList.toggle('tour', on); wind.disabled = !on; if (!on) { if (drawn) { drawn = ''; cutsAt.replaceChildren(); wind.value = 0; hold.textContent = 'Pause' } return }
    entry.value = n.entry; hold.textContent = n.held ? 'Play' : 'Pause'; if (!winding) wind.value = n.k; const key = n.entry + n.shots.map(s => s.name + s.from).join(); if (key !== drawn) { drawn = key; cutsAt.replaceChildren(...n.shots.map((s, i) => button(i + 1 + ' ' + s.name, () => P.tour.seek(s.from + 0.0005)))) } [...cutsAt.children].forEach((b, i) => b.setAttribute('aria-pressed', i === n.i)) }
  addEventListener('keydown', e => { if (box.hidden || !P.museumNow() || P.museumNow().entry === undefined) return; const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); step(by) } else if (e.key === ' ') { e.preventDefault(); hold.onclick() } })
  keys(show1, button('Start', () => P.museum()), button('Boards', () => P.museum({ kind: 'board' })), button('Your games', () => P.museum({ kind: 'own' })), button('Position of the day', () => P.museum({ kind: 'day' })), button('Live game', () => P.museum({ kind: 'live' })), button('Else', () => P.museum({ kind: 'life' })), button('Rainbow', () => P.museum({ kind: 'pieces', rare: true })))
  const end = part('Leave'); keys(end, button('Back to the menu', () => P.back()), button('Close', () => toggle()))

  const times = [], made = []; let last = 0, told = 0, running = false
  function tick(now) {
    if (box.hidden || !open) { running = false; return } requestAnimationFrame(tick); follow()
    if (last) times.push(now - last); last = now; if (times.length > 246) times.shift(); if (now - told < 250 || times.length < 2) return; told = now
    const lately = times.slice(-60), mean = lately.reduce((a, b) => a + b, 0) / lately.length, i = scene.info(), s = P.state(), m = performance.memory; made.push([now, i.drawn]); while (now - made[0][0] > 1300) made.shift(); const fps = (i.drawn - made[0][1]) / Math.max(1, now - made[0][0]) * 1000
    const say = { 'Frames per second': fps < 1 ? 'nothing moves' : Math.round(fps), 'Slowest frame': Math.max(...times).toFixed(1) + ' ms', Processor: i.cpu === undefined ? '' : i.cpu.toFixed(1) + ' % of one core', 'Graphics chip': i.busy == null ? 'this browser does not say' : i.busy.toFixed(1) + ' %', 'Draw calls': i.calls, Triangles: short(i.triangles), Textures: i.textures, Shapes: i.geometries, Shaders: i.programs, Picture: i.width + ' × ' + i.height, Sharpness: Math.round(i.scale * 100) + ' %', Memory: m ? Math.round(m.usedJSHeapSize / 1048576) + ' MB' : '–', Screen: s.screen + (s.night ? ', night' : ', day'), Board: s.board, Pieces: s.pieces, 'Graphics card': i.card.replace(/^ANGLE \([^,]*, |\s*\(0x.*$/g, '') }
    for (const k in say) rows[k].textContent = say[k]
    const c = graph.getContext('2d'), ink = getComputedStyle(box); c.clearRect(0, 0, 246, 55); c.fillStyle = ink.getPropertyValue('--line'); c.fillRect(0, 55 - 16.7 * 1.3, 246, 1); c.fillStyle = ink.color; times.forEach((t, x) => { const h = Math.min(55, t * 1.3); c.fillRect(x, 55 - h, 1, h) }) // the line: 60 pictures a second
  }
  function show() { box.classList.toggle('shy', !open); ask.hidden = open; ask.style.display = open ? 'none' : ''; for (const s of box.querySelectorAll('section')) s.hidden = !open; if (!open) { ask.value = ''; ask.focus() } else if (!running) { running = true; last = 0; times.length = 0; requestAnimationFrame(tick) } }
  function toggle() { box.hidden = !box.hidden; scene.gauge(!box.hidden); if (!box.hidden) show(); else document.activeElement?.blur() }
  return { toggle }
}
