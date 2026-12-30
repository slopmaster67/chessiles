// The collection: your finished games, the openings you have played, and the real openings of the museum.
import { past } from './past.js'
import { collected } from './lessons.js'
import { OPENINGS } from './exhibits.js'
import { record, KIND_NAMES } from './record.js'
import { streak } from './stuff.js'

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/^the /, '').replace(/ (defence|defense|game|opening)$/, '').trim()
const TABS = ['Your games', 'Your openings', 'All openings', 'Numbers']
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }

// the book names the families a game went through; the museum names the openings. Played means one starts with the other
const playedOf = (name, mine) => mine.filter(c => { const a = plain(c.name), b = plain(name); return a.startsWith(b) || b.startsWith(a) })

// root: the dialog. watch(only): show this in the museum, only = { kind: 'own', game: n } or { entry: n }
export function createShelf(root, watch) {
  const bar = root.querySelector('.tabs'), list = root.querySelector('.list'), count = root.querySelector('.count')
  let tab = 0
  const row = (title, text, side, onclick) => { const r = el(onclick ? 'button' : 'div', 'item'); if (onclick) { r.type = 'button'; r.onclick = onclick } r.append(el('b', '', title), el('span', '', text)); if (side) r.append(el('i', '', side)); return r }
  function draw() {
    bar.replaceChildren(...TABS.map((t, i) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === tab); b.onclick = () => { tab = i; draw() }; return b }))
    const games = past(), mine = collected(), rows = []
    if (tab === 0) {
      count.textContent = games.length ? `${games.length} game${games.length === 1 ? '' : 's'}, kept on this device` : ''
      games.forEach((e, i) => rows.push(row(e.title, e.story, 'Watch', () => watch({ kind: 'own', game: i }))))
      if (!games.length) rows.push(el('p', 'none', 'The games you finish are kept here, and you can watch them again.'))
    } else if (tab === 1) {
      count.textContent = mine.length ? `${mine.length} opening${mine.length === 1 ? '' : 's'} you have played` : ''
      for (const c of mine) { const at = OPENINGS.findIndex(o => playedOf(o[0], [c]).length); rows.push(row(c.name, `Played ${c.n} time${c.n === 1 ? '' : 's'}, first on ${c.since}`, at >= 0 ? 'Watch' : '', at >= 0 ? () => watch({ entry: at }) : null)) }
      if (!mine.length) rows.push(el('p', 'none', 'Play a game and every opening you play yourself is collected here.'))
    } else if (tab === 3) {
      const r = record(), played = r.wins + r.losses + r.draws, tile = (big, small) => { const t = el('div', 'tile'); t.append(el('b', '', big), el('span', '', small)); return t }
      count.textContent = played ? '' : 'Finish a game against a person or the computer and your numbers start here.'
      const top = el('div', 'tiles'); top.append(tile(played, 'Games'), tile(r.wins, 'Won'), tile(r.losses, 'Lost'), tile(r.draws, 'Drawn'), tile(played ? Math.round(100 * r.wins / played) + ' %' : '-', 'Won of all'), tile(r.days.length, 'Days you came'), tile(streak().n, 'Days in a row'), tile(collected().length, 'Openings'))
      const took = el('div', 'tiles five'), lost = el('div', 'tiles five'); for (const k of Object.keys(KIND_NAMES)) { took.append(tile(r.took[k], KIND_NAMES[k])); lost.append(tile(r.lost[k], KIND_NAMES[k])) }
      rows.push(top, el('h3', '', 'Pieces you took'), took, el('h3', '', 'Pieces you lost'), lost)
    } else {
      const got = OPENINGS.filter(o => playedOf(o[0], mine).length).length
      count.textContent = `${got} of ${OPENINGS.length} played by you`
      OPENINGS.forEach((o, i) => { const n = playedOf(o[0], mine).reduce((a, c) => a + c.n, 0); const r = row(o[0], o[1].split('. ')[0].replace(/\.$/, ''), n ? `Played ${n}` : 'Watch', () => watch({ entry: i })); r.classList.toggle('got', !!n); rows.push(r) })
    }
    list.replaceChildren(...rows); list.scrollTop = 0
  }
  return { draw }
}
