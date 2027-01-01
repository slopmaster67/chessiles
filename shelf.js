// What each piece of the collection board opens: your numbers, your games, the openings you have played, and the real ones.
import { past } from './past.js'
import { collected } from './lessons.js'
import { OPENINGS } from './exhibits.js'
import { record, KIND_NAMES, METAL_WINS } from './record.js'
import { streak } from './stuff.js'

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/^the /, '').replace(/ (defence|defense|game|opening)$/, '').trim()
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// the book names the families a game went through; the museum names the openings. Played means one starts with the other
const playedOf = (name, mine) => mine.filter(c => { const a = plain(c.name), b = plain(name); return a.startsWith(b) || b.startsWith(a) })

// the opening of the museum you played most, or -1
export function shelfPlayed() { const mine = collected(); let best = -1, most = 0; OPENINGS.forEach((o, i) => { const n = playedOf(o[0], mine).reduce((a, c) => a + c.n, 0); if (n > most) { most = n; best = i } }); return best }

// how many times you played the opening of this name
export const playedTimes = name => playedOf(name, collected()).reduce((a, c) => a + c.n, 0)

// root: the panel. watch(only): show this in the museum, only = { kind: 'own', game: n } or { entry: n }
export function createShelf(root, watch) {
  const list = root.querySelector('.list'), count = root.querySelector('.count'), title = root.querySelector('h2')
  const item = (name, text, side, onclick) => { const r = el(onclick ? 'button' : 'div', 'item'); if (onclick) { r.type = 'button'; r.onclick = onclick } r.append(el('b', '', name), el('span', '', text)); if (side) r.append(el('i', '', side)); return r }
  const tile = (big, small) => { const t = el('div', 'tile'); t.append(el('b', '', big), el('span', '', small)); return t }
  const tiles = (cls, ...t) => { const d = el('div', 'tiles ' + cls); d.append(...t); return d }
  const kinds = (of, only) => tiles('five', ...Object.keys(KIND_NAMES).filter(k => !only || k === only).map(k => tile(of[k], KIND_NAMES[k])))
  const SECTIONS = {
    record() {
      const r = record(), played = r.wins + r.losses + r.draws, metal = METAL_WINS.find(([, n]) => r.proud < n)
      count.textContent = played ? '' : 'Finish a game against a person or the computer and your numbers start here.'
      return [tiles('four', tile(played, 'Games'), tile(r.wins, 'Won'), tile(r.losses, 'Lost'), tile(r.draws, 'Drawn')), tiles('one', tile(played ? Math.round(100 * r.wins / played) + ' %' : '-', 'of your games won')), ...(metal ? [tiles('one', tile(r.proud + ' / ' + metal[1], 'wins for ' + metal[0] + ' pieces'))] : [])]
    },
    games() { count.textContent = ''; return [el('p', 'none', 'The games you finish are kept here, and you can look at them again.')] }, // with games kept, the rook opens a gallery of them instead
    openings() {
      const mine = collected(); count.textContent = mine.length ? many(mine.length, 'opening') + ' you have played' : ''
      return mine.length ? mine.map(c => { const at = OPENINGS.findIndex(o => playedOf(o[0], [c]).length); return item(c.name, `Played ${many(c.n, 'time')}, first on ${c.since}`, at >= 0 ? 'Watch' : '', at >= 0 ? () => watch({ entry: at }) : null) }) : [el('p', 'none', 'Play a game and every opening you play yourself is collected here.')]
    },
    pieces() { const r = record(); count.textContent = ''; return [el('h3', '', 'Pieces you took'), kinds(r.took), el('h3', '', 'Pieces you lost'), kinds(r.lost)] },
    days() {
      const r = record(), today = Math.floor(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440), came = new Set(r.days); count.textContent = ''
      const strip = el('div', 'month'); for (let i = 29; i >= 0; i--) { const d = el('i'); d.classList.toggle('on', came.has(today - i)); strip.append(d) }
      return [tiles('two', tile(r.days.length, 'Days you came'), tile(streak().n, 'Days in a row'), tile(collected().length, 'Openings'), tile(r.wins + r.losses + r.draws, 'Games')), el('h3', '', 'The last 30 days'), strip]
    },
  }
  // every line gets its number, so the CSS can bring them in one after the other
  const number = (...parts) => { let i = 0; for (const e of parts.flat()) { e.style.setProperty('--i', i++); } }
  // the gallery: a wheel of names to scroll, like the clock app. The picture changes when the wheel has settled, and tell() writes under it what it is
  const ROW = 44
  function gallery(names, start, pick) {
    title.textContent = ''
    const box = el('div', 'wheel'), rows = names.map((n, i) => { const r = el('div', 'spin', n); r.onclick = () => spin(i); return r }), tale = el('div', 'tale')
    box.append(...rows); let at = start, timer = 0
    const paint = () => { const f = box.scrollTop / ROW; rows.forEach((r, i) => { const d = Math.abs(i - f); r.style.opacity = Math.max(0.14, 1 - d * 0.3); r.style.transform = `scale(${1 + 0.4 * Math.max(0, 1 - d)})`; r.classList.toggle('now', d < 0.5) }) }
    const spin = i => box.scrollTo({ top: Math.min(names.length - 1, Math.max(0, i)) * ROW, behavior: 'smooth' })
    box.addEventListener('scroll', () => { paint(); clearTimeout(timer); timer = setTimeout(() => { const i = Math.min(names.length - 1, Math.max(0, Math.round(box.scrollTop / ROW))); if (i !== at) { at = i; pick(i) } }, 200) }, { passive: true })
    list.replaceChildren(box, tale); list.scrollTop = 0; number([box, tale]); requestAnimationFrame(() => { box.scrollTop = start * ROW; paint() })
    return { spin, tell(story, note, i) { count.textContent = `${i + 1} of ${names.length}`; tale.replaceChildren(el('p', 'story', story), ...(note ? [el('p', 'mine', note)] : [])); at = i } }
  }
  return { gallery, show(section, name, extra) { title.textContent = name; list.replaceChildren(...SECTIONS[section](name, extra)); list.scrollTop = 0; number([title, count, ...list.children]) } }
}
