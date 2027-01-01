// What a player can own: boards for their half of the classic board, and effects for taking a piece. Won by chance, kept on this device.
// feel: how strongly the board's light colours the pieces. skin: the surface, see scene.js. burst: what bursts out of the box when you find it.
// real: a photographed surface from scans/ for the light squares, the dark squares and the frame: [picture, how much of it shows, size, roughness, metal]. The colours stay the ones named here. inlay: a metal strip between the squares. vary: how much one square differs from the next (1 = a little).
export const BOARDS = {
  slate: { name: 'Mist', light: '#e6e9ef', dark: '#a3adbc', frame: '#66728a', metal: 0, bounce: '#e8edf5', feel: 0, skin: 0 },
  concrete: { name: 'Concrete', light: '#8d877e', dark: '#45443f', frame: '#3b3a37', rail: '#c8a878', metal: 0, bounce: '#efe9e0', feel: 0.08, vary: 0.01, skin: 11, real: [['layers', 0.8, 0.31, 0.16, -5], ['pores', 0.8, 0.31, 0.11, -5], ['pores', 0.8, 0.31, 0.3, -4], ['plywood', 0.75, 0.6, 0.31, -0.2]] },
  loft: { name: 'Loft', light: '#8b8d88', dark: '#41433f', frame: '#5b5d59', metal: 0, bounce: '#e6e8e4', feel: 0.08, vary: 0.01, skin: 11, real: [['pores', 1, 0.31, 0.46, -4], ['pores', 0.7, 0.31, 0.1, -4], ['pores', 0.9, 0.31, 0.38, -4]] },
  green: { name: 'Green', light: '#e6e2c3', dark: '#66894f', frame: '#3f5a38', metal: 0, bounce: '#cfe8a8', feel: 0.15, vary: 0.5, skin: 11, real: [['stone', 0.22, 0.17, 0.33, 0], ['stone', 0.3, 0.17, 0.33, 0], ['stone', 0.3, 0.17, 0.36, 0]] }, // smooth plastic, a little yellowed with age
  checker: { name: 'Checker', light: '#ebe6da', dark: '#2a2b2f', frame: '#1a1b1e', metal: 0, bounce: '#e9e6df', feel: 0, skin: 11, real: [['maple', 0.5, 0.3, 0.38, 0], ['walnut', 0.45, 0.3, 0.36, 0], ['walnut', 0.5, 0.3, 0.34, 0]] },
  wood: { name: 'Wood', light: '#d3a878', dark: '#6b4128', frame: '#472a1a', metal: 0, bounce: '#ffbe85', feel: 0.25, skin: 11, real: [['maple', 1.25, 0.34, 0.24, 0], ['walnut', 0.95, 0.34, 0.22, 0], ['walnut', 0.9, 0.3, 0.2, 0]] },
  marble: { name: 'Marble', light: '#e4e2de', dark: '#26272a', frame: '#1d1e21', metal: 0, bounce: '#f1f3fa', feel: 0.1, vary: 2.2, skin: 11, real: [['cream', 1.7, 0.3, 0.14, 0], ['black', 0.5, 0.34, 0.14, 0], ['black', 0.35, 0.34, 0.14, 0]] },
  onyx: { name: 'Onyx', light: '#cfc8bd', dark: '#2c2926', frame: '#1d1b19', metal: 0, bounce: '#f3e8d8', feel: 0.12, vary: 1.6, skin: 11, real: [['pale', 1.3, 0.36, 0.12, 0], ['onyx', 0.85, 0.36, 0.12, 0], ['onyx', 0.6, 0.36, 0.13, 0]] },
  glass: { name: 'Frosted glass', light: '#a3d8c9', dark: '#93cdbd', frame: '#a3d8c9', metal: 0, bounce: '#c8f5e6', feel: 0.25, skin: 10 },
  jade: { name: 'Jade', light: '#b4dcb6', dark: '#2c7d49', frame: '#2a7544', metal: 0, bounce: '#8fe8bd', feel: 0.35, skin: 13, real: [['quartz', 1, 1, 0.1, 0], ['quartz', 1, 1, 0.1, 0], ['quartz', 1, 1, 0.1, 0]] },
  silver: { name: 'Silver', light: '#dfe2e6', dark: '#767b84', frame: '#c3c8cf', metal: 1, bounce: '#e6edf8', feel: 0.15, skin: 11, real: [['steel', 1.3, 0.5, 0.34, 1], ['steel', 1.5, 0.5, 0.42, 1], ['steel', 1, 0.5, 0.28, 1]] },
  gold: { name: 'Gold', light: '#e8dfcd', dark: '#1f4035', frame: '#f3d59a', metal: 1, bounce: '#ffe6b0', feel: 0.15, skin: 11, real: [['cream', 0.9, 0.26, 0.14, 0], ['cream', 1.6, 0.26, 0.14, 0], ['steel', 0.5, 0.5, 0.3, 1]] }, // cream and emerald stone, with a gold frame
  water: { name: 'Water', light: '#a9e6ea', dark: '#3fa9c9', frame: '#e9eae8', rail: '#e9eae8', metal: 0, bounce: '#6fe0f5', feel: 0.4, skin: 3, real: [['travertine', 1, 1, 0.1, 0], ['travertine', 1, 1, 0.1, 0], ['travertine', 0.35, 0.3, 0.36, -1.5], ['travertine', 0.35, 0.3, 0.36, -1.5]] },
  zen: { name: 'Zen', light: '#c4beaf', dark: '#66706d', frame: '#a9aaa6', rail: '#a9aaa6', metal: 0, bounce: '#cfe6dc', feel: 0.2, skin: 14, real: [['pebbles', 1, 1, 0.1, 0], ['pebbles', 1, 1, 0.1, 0], ['pores', 0.5, 0.31, 0.5, -4], ['pores', 0.5, 0.31, 0.5, -4]] },
  lawn: { name: 'Lawn', light: '#8fb24a', dark: '#48772f', frame: '#8d6744', rail: '#8d6744', metal: 0, bounce: '#c4ea86', feel: 0.3, skin: 15, real: [['grass', 1, 0.3, 0.9, 0], ['grass', 1, 0.3, 0.9, 0], ['oak', 1, 0.42, 0.26, -0.06], ['oak', 1, 0.42, 0.26, -0.06]] },
  town: { name: 'Old Town', light: '#a3adb8', dark: '#232831', frame: '#59606b', rail: '#59606b', metal: 0, bounce: '#ffb45e', feel: 0.3, skin: 17, real: [['setts', 1, 0.5, 0.3, 0], ['setts', 1, 0.5, 0.3, 0], ['flags', 1, 0.27, 0.3, 0], ['flags', 1, 0.27, 0.3, 0]] },
  rio: { name: 'Copacabana', light: '#f0dfb8', dark: '#b3926a', frame: '#d9d5cb', rail: '#d9d5cb', metal: 0, bounce: '#ffe2a8', feel: 0.3, skin: 18, real: [['sand', 1, 0.4, 0.9, 0], ['sand', 1, 0.4, 0.5, 0], ['beach', 1, 0.4, 0.4, 0], ['beach', 1, 0.4, 0.4, 0]] },
  jungle: { name: 'Jungle', light: '#c3bfa4', dark: '#3d5a24', frame: '#5d6540', metal: 0, bounce: '#c9e08a', feel: 0.25, skin: 21, real: [['flags', 1, 1, 0.1, 0], ['moss', 1, 1, 0.1, 0], ['jungle', 1, 1, 0.1, 0]] },
  redrock: { name: 'Red Rock', light: '#d4a188', dark: '#7a3122', frame: '#a05a44', rail: '#a05a44', metal: 0, bounce: '#ffb07a', feel: 0.3, skin: 26, real: ['redrock', 'redrock', 'cliff', 'cliff'].map(r => [r, 1, 0.3, 0.6, 0]) },
  sakura: { name: 'Sakura', light: '#d9d3cc', dark: '#4c4f57', frame: '#565b65', metal: 0, bounce: '#ffc2d8', feel: 0.3, skin: 19, real: [['granite', 1, 1, 2, 0], ['granite', 1, 1, 2, 0], ['gravel', 1, 0.9, 0.05, 0]] },
  pearl: { name: 'Pearl', light: '#cfd6cd', dark: '#1a1613', frame: '#1c1714', metal: 0, bounce: '#e6efe9', feel: 0.15, skin: 27, real: ['walnut', 'walnut', 'walnut'].map(w => [w, 1, 1, 0.05, 0]) },
  neon: { name: 'Fade', light: '#eef3f6', dark: '#b4c2cc', frame: '#dde7ec', metal: 0, bounce: '#e8ecff', feel: 0.3, skin: 12 },
  helmets: { name: 'Instant Check', light: '#e4dccb', dark: '#0b0b0e', frame: '#cfc3a8', metal: 0, bounce: '#f0ebe0', feel: 0.15, skin: 20, real: [['steel', 1, 0.5, 0.34, 0], ['steel', 1, 0.5, 0.34, 0], ['steel', 1, 0.5, 0.34, 0]] },
  disco: { name: 'Disco', light: '#c25cff', dark: '#101014', frame: '#141418', metal: 0, bounce: '#d59aff', feel: 0.3, skin: 16, real: [['scuffs', 1, 0.31, 0.12, 0], ['scuffs', 1, 0.31, 0.12, 0], ['scuffs', 1, 0.31, 0.3, 0]] },
  amethyst: { name: 'Quartz', light: '#d9d8df', dark: '#5a2fa0', frame: '#3a1c70', metal: 0, bounce: '#c39cf5', feel: 0.45, skin: 4, real: [['quartz', 1, 1, 0.1, 0], ['quartz', 1, 1, 0.1, 0], ['quartz', 1, 1, 0.1, 0]] },
  frost: { name: 'Frost', light: '#f3f7fa', dark: '#2f7fae', frame: '#2a6f99', metal: 0, bounce: '#a5dcf5', feel: 0.35, skin: 6, real: [['ice', 1, 1, 0.1, 0], ['ice', 1, 1, 0.1, 0], ['ice', 1, 1, 0.1, 0]] },
  ember: { name: 'Ember', light: '#8b8885', dark: '#2a2626', frame: '#3c3a3a', metal: 0, bounce: '#ff9a5a', feel: 0.18, skin: 7, real: [['pores', 1, 1, 0.1, 0], ['lava', 1, 1, 0.1, 0], ['pores', 1, 1, 0.1, 0]] },
  cpu: { name: 'Processor', light: '#d3d8e1', dark: '#14161f', frame: '#14633a', metal: 0, bounce: '#dde6f4', feel: 0.12, skin: 24, real: [['cpumetal', 1, 0.25, 0.3, 1], ['cpusilicon', 1, 0.25, 0.18, 0], ['cpupcb', 1, 0.25, 0.25, 0]] },
  void: { name: 'Satellite', light: '#e8a63c', dark: '#123a8c', frame: '#a8a5a1', metal: 0, bounce: '#ffd28a', feel: 0.3, skin: 9, real: [['foil', 1, 1, 0.17, 0], ['solar', 1, 1, 0.1, 0], ['steel', 1, 1, 0.3, 0]] },
}
for (const [id, b] of Object.entries({
  swamp: { name: 'Swamp', light: '#7d9c4a', dark: '#22332e', frame: '#3d3524', rail: '#3d3524', metal: 0, bounce: '#b9d86a', feel: 0.25, skin: 25, real: [['moss', 1, 1, 0.1, 0], ['moss', 1, 1, 0.1, 0], ['stone', 1, 1, 0.1, 0], ['stone', 1, 1, 0.1, 0]] }, // not finished: nobody can win, buy or pick it yet
  gloom: { name: 'Nondescript', light: '#8f8c93', dark: '#0d0c10', frame: '#121014', metal: 0, bounce: '#b9b4bd', feel: 0.1, skin: 22 },
  rift: { name: 'Rift', light: '#7a4be0', dark: '#0b0618', frame: '#0d0718', metal: 0, bounce: '#7d4dff', feel: 0.3, skin: 23 },
})) Object.defineProperty(BOARDS, id, { value: b, enumerable: false })
export const EFFECTS = { hole: 'Black hole', fire: 'Fire', ice: 'Ice', blast: 'Explosion', bolt: 'Thunder', beam: 'Beam' }
// every board there is to win or buy, from plain to grand: by how much you want it when you see it beside the others, not by what it is made of. The price rises along this line from 50 to 750, in steps of 50
const FREE = ['slate', 'green', 'checker', 'wood'] // everyone starts with these
export const WORTH = [...FREE, 'loft', 'concrete', 'glass', 'marble', 'onyx', 'silver', 'zen', 'jade', 'amethyst', 'neon', 'cpu', 'void', 'lawn', 'gold', 'ember', 'town', 'jungle', 'frost', 'redrock', 'sakura', 'rio', 'pearl', 'water', 'helmets', 'disco']
const AURA = { ice: 200, fire: 250, beam: 300, blast: 350, bolt: 400, hole: 500 } // what an effect costs, by how much it does to the room
export const priceOf = id => { if (Object.hasOwn(AURA, id)) return AURA[id]; const i = WORTH.indexOf(id) - FREE.length; return i < 0 ? 0 : 50 * Math.round(1 + 14 * i / (WORTH.length - FREE.length - 1)) } // 0: not for sale
export const PAY = { wild: 250, prize: 25, bare: 40, draw: 15, lose: 10 } // coins for beating somebody special, a win that brings something, a win that does not, a draw, and a game you played and lost. Two wins buy the plainest board
const RANKS = [[0, 'Pawn'], [800, 'Knight'], [1000, 'Bishop'], [1200, 'Rook'], [1450, 'Queen'], [1700, 'King'], [2000, 'Legend']]
export const rankOf = rating => RANKS.findLast(r => r[0] <= Math.max(0, rating))[1]
export const tidy = s => ({ board: Object.hasOwn(BOARDS, s?.board) ? s.board : 'slate', effect: Object.hasOwn(EFFECTS, s?.effect) ? s.effect : '' }) // nothing unknown gets in from outside

let mine = null
const NEW = /[?&]player\b/.test(globalThis.location?.search || ''), KEY = NEW ? 'stuff-player' : 'stuff' // ?player: see the game as someone new does, kept apart from your own things
const HERE = !NEW && ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname) // on your own computer everything is open
const read = () => { if (mine) return mine; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY)) || {} } catch {} const all = HERE || !!s.all; return mine = { all: !!s.all, rainbow: all || !!s.rainbow, gloom: all || !!s.gloom, rift: all || !!s.rift, silver: all || !!s.silver, gold: all || !!s.gold, boards: [...new Set([...(all ? Object.keys(BOARDS) : FREE), ...(Array.isArray(s.boards) ? s.boards : [])])].filter(b => Object.hasOwn(BOARDS, b)), effects: (all ? Object.keys(EFFECTS) : Array.isArray(s.effects) ? s.effects : []).filter(e => Object.hasOwn(EFFECTS, e)), coins: Math.max(0, Math.floor(+s.coins) || 0), luck: [0, 1].map(i => Math.max(0, Math.floor(+s.luck?.[i]) || 0)), streak: { n: Math.max(0, Math.floor(+s.streak?.n) || 0), day: Math.floor(+s.streak?.day) || 0 }, ...tidy(s) } }
const OWNER = '9c8bf00adb658f6440dfa99b49bccdeadbcc6f1876e79ab727d5ed0cc4a490bf' // the scrambled code of the maker's own link
export async function openAll(code) { // everything, in this browser, for good, whatever is added later too
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)); if ([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') !== OWNER) return false
  const s = read(); s.all = s.rainbow = s.gloom = s.rift = s.silver = s.gold = true; s.boards = Object.keys(BOARDS); s.effects = Object.keys(EFFECTS); keep(); return true
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch {} }
export const owned = () => read(), setup = () => tidy(read())
export function giveLawn() { const s = read(); if (!s.boards.includes('lawn')) s.boards.push('lawn'); s.board = 'lawn'; keep() }
const today = () => Math.floor(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440) // days turn at your own midnight
export function streak() { const k = read().streak, gap = today() - k.day; return { n: gap <= 1 ? k.n : 0, lit: gap <= 0 && k.n > 0 } } // days in a row, and whether today counts already
export function playedToday() { const k = streak(); if (k.lit) return false; read().streak = { n: k.n + 1, day: today() }; keep(); return true }
export function winLook(k) { const s = read(); if (s[k] && !HERE) return false; s[k] = true; keep(); return true } // rainbow, gloom, rift: the pieces of a special opponent, for whoever beats them. silver, gold: for many wins
export function wear(kind, id) { read()[kind] = id; keep() }
export function earn(n) { read().coins += n; keep(); return n }
export function buy(id) { const s = read(), cost = priceOf(id), kind = Object.hasOwn(EFFECTS, id) ? 'effect' : 'board'; if (!cost || s[kind + 's'].includes(id) || s.coins < cost) return false; s.coins -= cost; s[kind + 's'].push(id); s[kind] = id; keep(); return true }
const lacks = k => Object.keys(k === 'effect' ? EFFECTS : BOARDS).filter(id => !read()[k + 's'].includes(id) && id !== 'lawn') // the lawn is never a prize: it grows for those who come back after three days
export const offers = theirs => lacks('board').includes(theirs.board) ? ['board', theirs.board] : lacks('effect').includes(theirs.effect) ? ['effect', theirs.effect] : null // what there is to win from this opponent
export const chance = () => { const [wins, missed] = read().luck; return Math.min(1, Math.max(0.5, 1 - wins * 0.1) + missed * 0.25) } // the first win is sure, after five it is 50%. Every miss adds 25%, until you win something
const oneOf = (list, rnd) => list[Math.floor(rnd() * list.length)]
function around(home, rnd) { const odds = WORTH.map((_, i) => 0.382 ** (Math.abs(i - home) / 7)); let r = rnd() * odds.reduce((a, b) => a + b); const i = odds.findIndex(o => (r -= o) < 0), from = Math.min(WORTH.length - 7, Math.max(0, i - 3)); return WORTH.slice(from, from + 7) } // seven neighbours on the line. Seven places away from home it is 2.6 times as rare
const NOTHING = 0.25 // against friends one win in four brings nothing
export function unbox(theirs, special = false, rnd = Math.random) { // { kind, id, name } or null, never what you have already. theirs: what your opponent in Solo plays with, and so what you win. special: someone who always pays, with one of the four grandest there are left
  const s = read(), open = list => list.filter(b => lacks('board').includes(b))
  let won = null
  if (special) won = open(WORTH).length ? ['board', oneOf(open(WORTH).slice(-4), rnd)] : ['effect', oneOf(lacks('effect'), rnd)]
  else if (theirs) { won = offers(theirs); if (won) { const lucky = rnd() < chance(); s.luck = [s.luck[0] + 1, lucky ? 0 : s.luck[1] + 1]; keep(); if (!lucky) return null } }
  else if (rnd() >= NOTHING) won = rnd() < 1 / 3 ? ['effect', oneOf(lacks('effect'), rnd)] : ['board', oneOf(open(around(4, rnd)), rnd)]
  if (!won?.[1]) return null
  const [kind, id] = won; s[kind + 's'].push(id); s[kind] = id; keep(); return { kind, id, name: kind === 'board' ? BOARDS[id].name : EFFECTS[id] }
}
export function rivalSetup(elo, rnd = Math.random) { // the stronger the opponent, the grander the board, and one you do not have yet as long as there is one near it. After that an effect you do not have
  const s = read(), all = around(Math.min(1, Math.max(0, (elo - 900) / 1500)) * (WORTH.length - 1), rnd).filter(b => b !== 'lawn' || s.boards.includes(b)), fresh = all.filter(b => !s.boards.includes(b)), fx = Object.keys(EFFECTS), left = lacks('effect')
  return { board: oneOf(fresh.length ? fresh : all, rnd), effect: !fresh.length && left.length ? oneOf(left, rnd) : elo > 2400 ? 'hole' : rnd() < (elo - 900) / 1200 ? oneOf(fx, rnd) : '' }
}
