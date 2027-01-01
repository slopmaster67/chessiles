// Real openings, in ordinary notation (the letters say which style of player likes them). The judge of moves knows them, so theory is never called a mistake.
// Matched by position, not by move order.
import { MODES, allMoves, newGame, play } from './rules.js'
export const LINES = `
Italian, Giuoco Piano|AB|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6
Evans Gambit|AM|e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O
Two Knights|AB|e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6
Two Knights, Knight Attack|A|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4
Ruy Lopez, Closed|BD|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3
Ruy Lopez, Berlin|TD|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8
Ruy Lopez, Exchange|T|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5
Scotch Game|TA|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5
Scotch, Classical|T|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7
Four Knights|BD|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6
Petrov|DT|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7
Philidor|D|e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O
Vienna|A|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O
King's Gambit|AMW|e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6 Bc4 d5 exd5 Bd6
King's Gambit Declined|AD|e4 e5 f4 Bc5 Nf3 d6 c3 Nf6 d4 exd4 cxd4 Bb6
Danish Gambit|AW|e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d5 Bxd5 Nf6
Sicilian, Najdorf|AB|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6
Sicilian, Dragon|AM|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6
Sicilian, Classical|B|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 Be7 O-O-O O-O
Sicilian, Sveshnikov|M|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5
Sicilian, Alapin|TD|e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6
Smith-Morra Gambit|AW|e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O Nf6
French, Winawer|MA|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7
French, Classical|D|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 O-O
French, Advance|MD|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4
French, Exchange|T|e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O
Caro-Kann, Classical|DB|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7
Caro-Kann, Advance|MD|e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6
Caro-Kann, Exchange|T|e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4
Scandinavian|WT|e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6
Alekhine|W|e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7
Pirc, Austrian Attack|MA|e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6
Modern|W|e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5
Queen's Gambit Declined|BD|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6
Queen's Gambit, Exchange|T|d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7
Queen's Gambit Accepted|TA|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6
Slav|DB|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4
Semi-Slav|BD|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5
Tarrasch|A|d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O
Albin Countergambit|W|d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Bg4 Bg2 Qd7
London System|DB|d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O
London against the King's Indian|D|d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7
Colle|D|d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O
Stonewall Attack|M|d4 d5 e3 Nf6 Bd3 c5 c3 Nc6 f4 Bg4 Nf3 e6
Blackmar-Diemer Gambit|AW|d4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Nxf3 g6 Bc4 Bg7
King's Indian, Classical|AM|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7
King's Indian, Samisch|AM|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5
Grunfeld, Exchange|T|d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5
Nimzo-Indian|BT|d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6
Queen's Indian|D|d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4
Catalan|B|d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6
Benoni|MW|d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7
Benko Gambit|MW|d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6 Nc3 d6
Budapest Gambit|W|d4 Nf6 c4 e5 dxe5 Ng4 Nf3 Nc6 Bf4 Bb4+ Nbd2 Qe7
Dutch, Leningrad|MW|d4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6
Dutch, Stonewall|MD|d4 f5 c4 Nf6 g3 e6 Bg2 d5 Nf3 c6 O-O Bd6
Trompowsky|WT|d4 Nf6 Bg5 e6 e4 h6 Bxf6 Qxf6 Nc3 d6
English, Reversed Sicilian|B|c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6
English, Symmetrical|D|c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O
Reti|B|Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5
King's Indian Attack|M|Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3 Nf6 Nbd2 Be7 e4 O-O
Bird|WM|f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3 c5
Nimzo-Larsen|W|b3 e5 Bb2 Nc6 e3 Nf6 Bb5 Bd6
Polish|W|b4 e5 Bb2 Bxb4 Bxe5 Nf6 Nf3 O-O e3 d5`.trim().split('\n').map(l => { const [name, who, moves] = l.split('|'); return { name, who, moves: moves.split(' ') } })

const FILES = 'abcdefgh', cell = s => (8 - s[1]) * 8 + FILES.indexOf(s[0]) // our cells count from the far side
export function read(g, text) { // 'Nbd7' -> our move, or undefined if it is not legal here
  const t = text.replace(/[+#]|=[QRBN]/g, ''), all = allMoves(g), wish = text.match(/=([QRBN])/)?.[1].toLowerCase()
  if (t[0] === 'O') return all.find(m => m.rook && (m.to & 7) === (t === 'O-O' ? 6 : 2))
  const [, k, file, rank, , to] = t.match(/^([NBRQK]?)([a-h]?)([1-8]?)(x?)([a-h][1-8])$/), kind = (k || 'P').toLowerCase()
  const fit = all.filter(m => m.to === cell(to) && g.at[m.from].k === kind && (!file || (m.from & 7) === FILES.indexOf(file)) && (!rank || m.from >> 3 === 8 - rank))
  return fit.length === 1 ? wish && fit[0].promo ? { ...fit[0], promo: wish } : fit[0] : undefined
}
const key = g => g.turn % 2 + g.at.map(p => p ? (p.s ? p.k : p.k.toUpperCase()) : '.').join('')
let known = null, after = null, lesson = null
function* reading() { // position -> [{ from, to, name }]; and the position after each move -> the names of the lines that pass through it
  const known1 = new Map(), after1 = new Map()
  for (const l of LINES) { yield; let g = newGame('solo'); l.moves.forEach(t => { const m = read(g, t); if (!known1.has(key(g))) known1.set(key(g), []); known1.get(key(g)).push({ from: m.from, to: m.to, name: l.name, who: l.who }); g = play(g, m); if (!after1.has(key(g))) after1.set(key(g), new Set()); after1.get(key(g)).add(l.name) }) }
  known = known1; after = after1
}
const learn = () => { lesson ||= reading(); while (!known) lesson.next() }
export function study() { // reads the book while nothing else is going on, a line at a time. Needed sooner, learn() reads the rest at once
  const wait = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 0 }), 50)); lesson ||= reading()
  const go = free => { do { if (known) return; lesson.next() } while (free.timeRemaining() > 5); wait(go) }; wait(go)
}
export function opening(g, style, rnd = Math.random) { // a known move for this position, mostly one this style of player likes, or null
  if (g.twist || !MODES[g.mode].plain || g.n > 18) return null
  if (!known) learn()
  const all = known.get(key(g)); if (!all) return null
  const w = all.map(k => k.who.includes(style[0]) ? 4 : 1); let r = rnd() * w.reduce((a, b) => a + b, 0); return all[Math.max(0, w.findIndex(x => (r -= x) < 0))]
}
export function fromBook(g, m) { // is this a known opening move here?
  if (g.twist || !MODES[g.mode].plain || g.n > 18) return false
  if (!known) learn()
  return !!known.get(key(g))?.some(k => k.from === m.from && k.to === m.to)
}
export function named(g) { // the opening this position belongs to, or null while it could still become several. The family ('Caro-Kann'), and the variation as well only where just one is known
  if (g.twist || !MODES[g.mode].plain || g.n > 18) return null
  if (!known) learn()
  const all = [...after.get(key(g)) || []]; if (!all.length) return null
  const families = new Set(all.map(n => n.split(',')[0])); if (families.size > 1) return null // 1.e4 e5 could still become many openings: no name yet
  return all.length === 1 ? all[0] : [...families][0]
}
