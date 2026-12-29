import { MODES, VALUE, boardFor, inCheck, attackersOf } from './rules.js'
// What the lamps around the Helmets board say. Each letter is five columns of seven lamps, as on old displays; the lowest bit is the top lamp
const FONT = { '!': '00005F0000', "'": '0000030000', ',': '0050300000', '-': '0808080808', '.': '0060600000', '?': '0201590906', '&': '3649562050', '+': '08083E0808', '=': '1414141414', ':': '0036360000', '/': '2010080402',
  0: '3E5149453E', 1: '00427F4000', 2: '7249494946', 3: '2141494D33', 4: '1814127F10', 5: '2745454539', 6: '3C4A494931', 7: '4121110907', 8: '3649494936', 9: '464949291E',
  A: '7C1211127C', B: '7F49494936', C: '3E41414122', D: '7F4141413E', E: '7F49494941', F: '7F09090901', G: '3E41415173', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F021C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '2649494932', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0304780403', Z: '615149454B',
  '*': '0E1F3F7E3F1F0E', '^': '4060767F766040', '~': '08040810080408' } // * a heart, ^ a pawn, ~ a wave
const IDLE = ['CHESSILES', '*', 'CHESSILES', '^', 'CHESSILES', '* * *', 'CHESSILES', '~', 'CHESSILES', '^ ^ ^'] // when nothing happens
export const SAY = { // what happened: one of these lines is picked. Change them freely, in capitals
  start: ['LADIES AND GENTLEMEN...', 'LADIES AND GENTLEMEN...', 'LADIES AND GENTLEMEN...', 'GL HF *'], // written more often = said more often
  magnus: ['OKAY MAGNUS', 'MAGNUS, IS THAT YOU ?', 'STOCKFISH ? IN MY LOBBY ?'], theirs: ['WHO IS THIS, MAGNUS ?', 'THAT WAS CLEAN'], rook: ['AND HE SACRIFICES... THE ROOK !!!', 'THE ROOOOOOOK'],
  hikaru: ['CHILL, HIKARU', 'HIKARU ON THE BOARD', 'SLOW DOWN HIKARU'], oops: ["IT'S FINE. EVERYTHING IS FINE.", 'NANI ?!', 'LADIES AND GENTLEMEN... A BLUNDER'], gift: ['A GIFT ? FOR ME ?', 'NANI ?!'],
  passant: ['EN PASSANT IS FORCED', 'HOLY HELL'], castle: ['HARDER. BETTER. CASTLE.', 'CASTLE UNLOCKED'], queenLost: ['OH NO MY QUEEN', 'THE QUEEN IS IN ANOTHER CASTLE'], queenFree: ['FREE QUEEN !!!'], queenWon: ['BYE BYE QUEEN', 'QUEEN DOWN !'], queens: ['QUEENS GONE. NOW IT GETS REAL'],
  rookLost: ['I TOOK A ROOK TO THE KNEE'], queened: ['FINAL FORM !!!', 'PAWN USED EVOLVE', '5 STAR PULL !!!'], other: ['NOT A QUEEN ?!'], bongcloud: ['BONGCLOUD !!!'], london: ['LONDON SYSTEM. AGAIN.'], rim: ['A KNIGHT ON THE RIM IS DIM'], check: ['CHECK !'], takes: ['TAKES TAKES TAKES'],
  scholar: ["SCHOLAR'S MATE ?!"], fool: ["FOOL'S MATE ?!"], quit: ['THEY GAVE UP. GG *', 'RESIGNED ! GG * * *'], crushed: ['TOO EASY FOR MAGNUS', 'ELO OVER 9000 !!!'], won: ['CHECKMATE * * *', 'GG * * *'], lost: ['GG. ONE MORE GAME ?', 'CONTINUE ? 10 9 8 7'], mate: ['CHECKMATE'], draw: ['A DRAW ? OK. PEACE *'], repeat: ['SAME MOVE. SAME MOVE. SAME MOVE.'], flag: ['FLAGGED !!!'] }
const one = (k, rnd = Math.random) => SAY[k][Math.floor(rnd() * SAY[k].length)]
export function remark(a, g, you, { fast = 0, takes = 0, rnd = Math.random } = {}) { // what to say about the move that led from a to g, seen by one side: [line, how much it matters] or null
  const say = (k, n) => [one(k, rnd), n], T = MODES[g.mode].teams, why = g.events.map(e => e.why)
  if (g.over) {
    if (g.over.team < 0) return say(g.over.why === 'repeat' ? 'repeat' : 'draw', 9); if (why.includes('time')) return say('flag', 9)
    const worth = s => g.at.reduce((n, p) => n + (p && p.k !== 'k' && T[p.s] === s ? VALUE[p.k] : 0), 0), won = you >= 0 && T[you] === g.over.team, mate = why.includes('mate'), hit = g.last && g.at[g.last.to], spot = hit && boardFor(g.mode).cells[g.last.to].mid
    if (mate && g.mode !== 'pair' && T.length === 2 && hit?.k === 'q') { if (g.n <= 4) return say('fool', 9); if (g.n <= 10 && Math.round(spot[0] + 3.5) === 5 && Math.abs(spot[1]) === 2.5) return say('scholar', 9) } // the queen on f7 or f2
    return you < 0 ? mate ? say('mate', 9) : null : !won ? say('lost', 9) : !mate && !why.includes('taken') ? say('quit', 9) : say(worth(T[you]) - worth(1 - T[you]) >= 9 ? 'crushed' : 'won', 9)
  }
  if (!g.last || g.n !== a.n + 1 || why.includes('resign') || why.includes('time')) return null
  const { from, to } = g.last, p = a.at[from], q = g.at[to]; if (!p || !q || q.id !== p.id) return null
  const mine = p.s === you, gone = a.at.find(x => x && x.k !== 'k' && !g.at.some(y => y?.id === x.id)), C = boardFor(g.mode).cells, file = i => Math.round(C[i].mid[0] + 3.5), rank = i => { const z = Math.round(4.5 - C[i].mid[1]); return p.s === 0 ? z : 9 - z } // rank: seen by the one who moved
  if (p.k === 'p' && gone?.k === 'p' && gone.s !== p.s && !a.at[to]) return say('passant', 6)
  if (p.k === 'p' && q.k !== 'p') return say(q.k === 'q' ? 'queened' : 'other', 6)
  if (p.k === 'k' && Math.abs(file(from) - file(to)) === 2 && rank(from) === rank(to)) return say('castle', 5)
  if (gone?.k === 'q' && gone.s !== p.s) return !g.at.some(x => x?.k === 'q') ? say('queens', 5) : gone.s === you ? say('queenLost', 6) : mine || you < 0 ? say(attackersOf(g, to, p.s).length ? 'queenWon' : 'queenFree', 6) : null
  if (gone?.k === 'r' && gone.s === you && !mine) return say('rookLost', 5)
  if (mine && fast >= 4) return say('hikaru', 5)
  if (takes >= 3) return say('takes', 4)
  if (p.k === 'k' && g.n <= 6 && file(from) === 4 && file(to) === 4 && rank(to) === 2) return say('bongcloud', 5)
  if (p.k === 'b' && p.s === 0 && MODES[g.mode].board === 'square' && g.n <= 14 && file(from) === 2 && rank(from) === 1 && file(to) === 5 && rank(to) === 4 && a.at.some((x, i) => x?.k === 'p' && x.s === p.s && file(i) === 3 && rank(i) === 4)) return say('london', 4)
  if (inCheck(g, g.turn)) return say('check', 5)
  return MODES[g.mode].board === 'square' && p.k === 'n' && (file(to) === 0 || file(to) === 7) && rnd() < 0.4 ? say('rim', 2) : null
}
export const hello = () => [one('start'), 3]
export const praise = (mark, mine, k, rnd = Math.random) => mark === '!!' ? [one(k === 'r' ? 'rook' : mine ? 'magnus' : 'theirs', rnd), 7] : mark === '??' && rnd() < 0.5 ? [one(mine ? 'oops' : 'gift', rnd), 4] : null
export function columns(line) { // one number per column, the lowest bit is the top lamp
  const cols = []; for (const c of line) { if (c === ' ') { cols.push(0, 0, 0); continue } const f = FONT[c]; if (!f) throw Error('no letter ' + c); for (let i = 0; i < f.length; i += 2) cols.push(parseInt(f.slice(i, i + 2), 16)); cols.push(0) } return cols
}
export const TAPE = 1024, idle = IDLE.flatMap(l => [...columns(l), ...Array(15).fill(0)])
export const write = (d, band, cols) => { for (let x = 0; x < TAPE; x++) for (let y = 0; y < 7; y++) d[(band * 7 + y) * TAPE + x] = (cols[x] || 0) >> y & 1 ? 255 : 0 } // band 0: what always runs. Band 1: the line of the moment
