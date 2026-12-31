// The collection board. Every piece of this position is a part of your collection: take one and it opens, castle and the days open.
// White to move. Each black piece below is taken by a different white piece, and the white king and rook can castle.
import { newGame, play, movesFrom } from './rules.js'

// a king is never taken in chess: here it is, because the whole board is only a way into your collection
const takeKing = (g, from, to) => { const at = [...g.at]; at[to] = at[from]; at[from] = null; return { ...g, at, last: { from, to, s: 0 }, n: g.n + 1, turn: 1 } }

export const POSITION = '7b/k2q4/1P3Q2/8/B1n1R2r/8/1N6/4K2R'

// what each piece opens, the one word that floats over it (and the full name for the panel), and the white piece (by: its square) that takes it
export const PARTS = {
  k: { section: 'record', label: 'Record', title: 'Wins and losses', by: 17 },
  q: { section: 'pieces', label: 'Pieces', title: 'Pieces taken and lost', by: 32 },
  r: { section: 'games', label: 'Games', title: 'Your games', by: 36 },
  b: { section: 'gallery', label: 'Openings', by: 21 },
  n: { section: 'openings', label: 'Yours', title: 'Your openings', by: 49 },
  K: { section: 'days', label: 'Days', title: 'Days' },
}

function drawn(rows) {
  const g = newGame('duel'), at = g.at.map(() => null); let id = 0
  rows.split('/').forEach((row, y) => { let x = 0; for (const c of row) if (c > '0' && c < '9') x += +c; else at[y * 8 + x++] = { id: id++, s: c < 'a' ? 0 : 1, k: c.toLowerCase() } })
  return { ...g, at, turn: 0, last: null, ep: [] }
}

// a fresh board: the game, and for every part the move that opens it (quiet: it takes nothing)
export function lay() {
  const game = drawn(POSITION), parts = []
  for (let i = 0; i < 64; i++) {
    const p = game.at[i]; if (!p) continue
    if (p.s === 1 && p.k in PARTS) {
      const from = PARTS[p.k].by, after = p.k === 'k' ? takeKing(game, from, i) : play(game, { from, to: i })
      parts.push({ ...PARTS[p.k], id: p.id, cell: i, from, to: i, after })
    }
    if (p.s === 0 && p.k === 'k') { const m = movesFrom(game, i).find(m => m.rook); parts.push({ ...PARTS.K, id: p.id, cell: i, from: i, to: m.to, quiet: true, after: play(game, { from: i, to: m.to }) }) }
  }
  return { game, parts }
}
