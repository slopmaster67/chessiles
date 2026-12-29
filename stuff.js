// What a player can own: boards for their half of the classic board, and effects for taking a piece. Won by chance, kept on this device.
// feel: how strongly the board's light colours the pieces. skin: the surface, see scene.js. burst: what bursts out of the box when you find it.
// real: a photographed surface from scans/ for the light squares, the dark squares and the frame: [picture, how much of it shows, size, roughness, metal]. The colours stay the ones named here. inlay: a metal strip between the squares. vary: how much one square differs from the next (1 = a little).
export const BOARDS = {
  slate: { name: 'Mist', light: '#e6e9ef', dark: '#a3adbc', frame: '#66728a', metal: 0, bounce: '#e8edf5', feel: 0, skin: 0 },
  concrete: { name: 'Concrete', light: '#8d877e', dark: '#45443f', frame: '#3b3a37', rail: '#c8a878', metal: 0, bounce: '#efe9e0', feel: 0.08, vary: 0.01, skin: 11, real: [['layers', 0.8, 0.31, 0.16, -5], ['pores', 0.8, 0.31, 0.11, -5], ['pores', 0.8, 0.31, 0.3, -4], ['plywood', 0.75, 0.6, 0.31, -0.2]] },
  loft: { name: 'Loft', light: '#8b8d88', dark: '#41433f', frame: '#5b5d59', metal: 0, bounce: '#e6e8e4', feel: 0.08, vary: 0.01, skin: 11, real: [['pores', 0.9, 0.31, 0.26, -4], ['pores', 0.9, 0.31, 0.24, -4], ['pores', 0.9, 0.31, 0.3, -4]] },
  green: { name: 'Green', light: '#e6e2c3', dark: '#66894f', frame: '#3f5a38', metal: 0, bounce: '#cfe8a8', feel: 0.15, vary: 0.5, skin: 11, real: [['stone', 0.22, 0.17, 0.33, 0], ['stone', 0.3, 0.17, 0.33, 0], ['stone', 0.3, 0.17, 0.36, 0]] }, // smooth plastic, a little yellowed with age
  checker: { name: 'Checker', light: '#ebe6da', dark: '#2a2b2f', frame: '#1a1b1e', metal: 0, bounce: '#e9e6df', feel: 0, skin: 11, real: [['maple', 0.5, 0.3, 0.38, 0], ['walnut', 0.45, 0.3, 0.36, 0], ['walnut', 0.5, 0.3, 0.34, 0]] },
  wood: { name: 'Wood', light: '#d3a878', dark: '#6b4128', frame: '#472a1a', metal: 0, bounce: '#ffbe85', feel: 0.25, skin: 11, real: [['maple', 1.25, 0.34, 0.24, 0], ['walnut', 0.95, 0.34, 0.22, 0], ['walnut', 0.9, 0.3, 0.2, 0]] },
  marble: { name: 'Marble', light: '#e4e2de', dark: '#26272a', frame: '#1d1e21', metal: 0, bounce: '#f1f3fa', feel: 0.1, vary: 2.2, skin: 11, real: [['cream', 1.7, 0.3, 0.14, 0], ['black', 0.5, 0.34, 0.14, 0], ['black', 0.35, 0.34, 0.14, 0]] },
  onyx: { name: 'Onyx', light: '#cfc8bd', dark: '#2c2926', frame: '#1d1b19', metal: 0, bounce: '#f3e8d8', feel: 0.12, vary: 1.6, skin: 11, real: [['pale', 1.3, 0.36, 0.12, 0], ['onyx', 0.85, 0.36, 0.12, 0], ['onyx', 0.6, 0.36, 0.13, 0]] },
  glass: { name: 'Frosted glass', light: '#a3d8c9', dark: '#93cdbd', frame: '#a3d8c9', metal: 0, bounce: '#c8f5e6', feel: 0.25, skin: 10, burst: 'ice' },
  jade: { name: 'Jade', light: '#8dbb94', dark: '#357d5a', frame: '#2f7a57', metal: 0, bounce: '#8fe8bd', feel: 0.35, skin: 13 },
  silver: { name: 'Silver', light: '#dfe2e6', dark: '#767b84', frame: '#c3c8cf', metal: 1, bounce: '#e6edf8', feel: 0.15, skin: 11, real: [['steel', 1.3, 0.5, 0.34, 1], ['steel', 1.5, 0.5, 0.42, 1], ['steel', 1, 0.5, 0.28, 1]] },
  gold: { name: 'Gold', light: '#e8dfcd', dark: '#1f4035', frame: '#f3d59a', metal: 1, bounce: '#ffe6b0', feel: 0.15, skin: 11, real: [['cream', 0.9, 0.26, 0.14, 0], ['cream', 1.6, 0.26, 0.14, 0], ['steel', 0.5, 0.5, 0.3, 1]] }, // cream and emerald stone, with a gold frame
  water: { name: 'Water', light: '#a9e6ea', dark: '#3fa9c9', frame: '#e6d6b8', rail: '#e6d6b8', metal: 0, bounce: '#6fe0f5', feel: 0.4, skin: 3, burst: 'ice', real: [['travertine', 1, 1, 0.1, 0], ['travertine', 1, 1, 0.1, 0], ['travertine', 1, 0.3, 0.42, -1.5], ['travertine', 1, 0.3, 0.42, -1.5]] },
  zen: { name: 'Zen', light: '#c4beaf', dark: '#66706d', frame: '#a9aaa6', rail: '#a9aaa6', metal: 0, bounce: '#cfe6dc', feel: 0.2, skin: 14, burst: 'ice', real: [['pebbles', 1, 1, 0.1, 0], ['pebbles', 1, 1, 0.1, 0], ['pores', 0.5, 0.31, 0.5, -4], ['pores', 0.5, 0.31, 0.5, -4]] },
  lawn: { name: 'Lawn', light: '#8fb24a', dark: '#48772f', frame: '#8d6744', rail: '#8d6744', metal: 0, bounce: '#c4ea86', feel: 0.3, skin: 15, real: [['grass', 1, 0.3, 0.9, 0], ['grass', 1, 0.3, 0.9, 0], ['oak', 1, 0.42, 0.26, -0.06], ['oak', 1, 0.42, 0.26, -0.06]] },
  town: { name: 'Old Town', light: '#a3adb8', dark: '#232831', frame: '#59606b', rail: '#59606b', metal: 0, bounce: '#ffb45e', feel: 0.3, skin: 17, real: [['setts', 1, 0.5, 0.3, 0], ['setts', 1, 0.5, 0.3, 0], ['flags', 1, 0.27, 0.3, 0], ['flags', 1, 0.27, 0.3, 0]] },
  rio: { name: 'Copacabana', light: '#f6e8c8', dark: '#caa472', frame: '#d9d5cb', rail: '#d9d5cb', metal: 0, bounce: '#ffe2a8', feel: 0.3, skin: 18, real: [['beach', 1, 0.4, 0.9, 0], ['beach', 1, 0.4, 0.5, 0], ['beach', 1, 0.4, 0.4, 0], ['beach', 1, 0.4, 0.4, 0]] },
  sakura: { name: 'Sakura', light: '#d9d3cc', dark: '#4c4f57', frame: '#565b65', metal: 0, bounce: '#ffc2d8', feel: 0.3, skin: 19, real: [['granite', 1, 1, 0.05, 0], ['granite', 1, 1, 0.05, 0], ['bricks', 1, 1, 0.05, 0]] },
  neon: { name: 'Neon', light: '#eef3f6', dark: '#b4c2cc', frame: '#dde7ec', metal: 0, bounce: '#e8ecff', feel: 0.3, skin: 12, burst: 'bolt' },
  helmets: { name: 'Instant Check', light: '#e4dccb', dark: '#0b0b0e', frame: '#cfc3a8', metal: 0, bounce: '#f0ebe0', feel: 0.15, skin: 20, burst: 'bolt', real: [['steel', 1, 0.5, 0.34, 0], ['steel', 1, 0.5, 0.34, 0], ['steel', 1, 0.5, 0.34, 0]] },
  disco: { name: 'Disco', light: '#c25cff', dark: '#101014', frame: '#141418', metal: 0, bounce: '#d59aff', feel: 0.3, skin: 16, burst: 'bolt', real: [['scuffs', 1, 0.31, 0.12, 0], ['scuffs', 1, 0.31, 0.12, 0], ['scuffs', 1, 0.31, 0.3, 0]] },
  amethyst: { name: 'Amethyst', light: '#b79be0', dark: '#5b2f9e', frame: '#33195f', metal: 0, bounce: '#a75cff', feel: 0.7, skin: 4, burst: 'blast', real: [null, null, ['cream', 1.2, 0.26, 0.2, 0]] },
  frost: { name: 'Frost', light: '#f3f7fa', dark: '#2f7fae', frame: '#2a6f99', metal: 0, bounce: '#a5dcf5', feel: 0.35, skin: 6, burst: 'ice', real: [['ice', 1, 1, 0.1, 0], ['ice', 1, 1, 0.1, 0], ['ice', 1, 1, 0.1, 0]] },
  ember: { name: 'Ember', light: '#5b5654', dark: '#2a2726', frame: '#1d1a19', metal: 0, bounce: '#ff9a5a', feel: 0.18, skin: 7, burst: 'fire', real: [['basalt', 0.4, 0.37, 0.6, 0], ['basalt', 0.4, 0.37, 0.6, 0], ['basalt', 0.4, 0.37, 0.6, 0]] },
  storm: { name: 'Storm', light: '#5f7499', dark: '#222f49', frame: '#1a2438', metal: 0, bounce: '#8fb4ff', feel: 0.3, skin: 8, burst: 'bolt', real: [null, null, ['cream', 1, 0.26, 0.2, 0]] },
  void: { name: 'Void', light: '#4a4166', dark: '#15111f', frame: '#0e0b16', metal: 0, bounce: '#9a7bff', feel: 0.35, skin: 9, burst: 'hole', real: [null, null, ['black', 0.3, 0.3, 0.14, 0]] },
}
export const EFFECTS = { hole: 'Black hole', fire: 'Fire', ice: 'Ice', blast: 'Explosion', bolt: 'Thunder', beam: 'Beam' }
const RANKS = [[0, 'Pawn'], [800, 'Knight'], [1000, 'Bishop'], [1200, 'Rook'], [1450, 'Queen'], [1700, 'King'], [2000, 'Legend']]
export const rankOf = rating => RANKS.findLast(r => r[0] <= Math.max(0, rating))[1]
export const tidy = s => ({ board: Object.hasOwn(BOARDS, s?.board) ? s.board : 'slate', effect: Object.hasOwn(EFFECTS, s?.effect) ? s.effect : '' }) // nothing unknown gets in from outside

const FREE = ['slate', 'green', 'checker', 'wood'] // everyone starts with these
let mine = null
const NEW = /[?&]player\b/.test(globalThis.location?.search || ''), KEY = NEW ? 'stuff-player' : 'stuff' // ?player: see the game as someone new does, kept apart from your own things
const HERE = !NEW && ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname) // on your own computer everything is open
const read = () => { if (mine) return mine; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY)) || {} } catch {} const all = HERE || !!s.all; return mine = { all: !!s.all, rainbow: all || !!s.rainbow, boards: [...new Set([...(all ? Object.keys(BOARDS) : FREE), ...(Array.isArray(s.boards) ? s.boards : [])])].filter(b => Object.hasOwn(BOARDS, b)), effects: (all ? Object.keys(EFFECTS) : Array.isArray(s.effects) ? s.effects : []).filter(e => Object.hasOwn(EFFECTS, e)), streak: { n: Math.max(0, Math.floor(+s.streak?.n) || 0), day: Math.floor(+s.streak?.day) || 0 }, ...tidy(s) } }
const OWNER = '9c8bf00adb658f6440dfa99b49bccdeadbcc6f1876e79ab727d5ed0cc4a490bf' // the scrambled code of the maker's own link
export async function openAll(code) { // everything, in this browser, for good, whatever is added later too
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)); if ([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') !== OWNER) return false
  const s = read(); s.all = s.rainbow = true; s.boards = Object.keys(BOARDS); s.effects = Object.keys(EFFECTS); keep(); return true
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch {} }
export const owned = () => read(), setup = () => tidy(read())
const today = () => Math.floor(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440) // days turn at your own midnight
export function streak() { const k = read().streak, gap = today() - k.day; return { n: gap <= 1 ? k.n : 0, lit: gap <= 0 && k.n > 0 } } // days in a row, and whether today counts already
export function playedToday() { const k = streak(); if (k.lit) return false; read().streak = { n: k.n + 1, day: today() }; keep(); return true }
export function winRainbow() { const s = read(); if (s.rainbow && !HERE) return false; s.rainbow = true; keep(); return true } // the pieces of Jerome Winston, for whoever beats him
export function wear(kind, id) { read()[kind] = id; keep() }
const EFFECT = 0.05, BOARD = 0.1 // chances after a win against friends. Beating a bot in Solo always brings a board, the simpler ones first, and an effect once you have them all
export function unbox(solo, rnd = Math.random) { // { kind, id, name } or null. Only things you do not have yet
  const s = read(), r = rnd(), missing = Object.keys(BOARDS).some(b => !s.boards.includes(b)), kind = solo ? missing ? 'board' : 'effect' : r < EFFECT ? 'effect' : r < EFFECT + BOARD ? 'board' : null; if (!kind) return null
  const all = kind === 'effect' ? EFFECTS : BOARDS, left = Object.keys(all).filter(id => !s[kind + 's'].includes(id)); if (!left.length) return null
  const id = left[Math.floor(rnd() * (solo && kind === 'board' ? Math.min(4, left.length) : left.length))]; s[kind + 's'].push(id); s[kind] = id; keep()
  return { kind, id, name: all[id].name || all[id] }
}
export function rivalSetup(elo, rnd = Math.random) { // stronger opponents own rarer things
  const all = Object.keys(BOARDS), n = all.length, from = elo > 2400 ? n - 1 : elo > 1500 ? 6 : elo > 1100 ? 2 : 0, to = elo > 2400 ? n : elo > 1500 ? n - 1 : elo > 1100 ? n - 3 : 8, fx = Object.keys(EFFECTS)
  return { board: all[from + Math.floor(rnd() * (to - from))], effect: elo > 2400 ? 'hole' : rnd() < (elo - 900) / 1200 ? fx[Math.floor(rnd() * fx.length)] : '' }
}
