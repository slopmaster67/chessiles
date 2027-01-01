// Your numbers, kept in this browser only: games won, lost and drawn, the days you came, and the pieces taken on each side.
const KEY = 'record', KINDS = ['p', 'n', 'b', 'r', 'q'], DAYS = 3650
const day = () => Math.floor(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440) // days turn at your own midnight
let mine = null
const blank = () => ({ wins: 0, losses: 0, draws: 0, days: [], took: Object.fromEntries(KINDS.map(k => [k, 0])), lost: Object.fromEntries(KINDS.map(k => [k, 0])) })
const load = () => mine ||= (() => { let r = blank(); try { r = { ...r, ...JSON.parse(localStorage.getItem(KEY)) } } catch {} r.proud ??= r.wins; return r })() // proud: the wins that count for silver and gold
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch {} }
export const record = () => load()
export const lawnWaiting = () => !!load().lawn // you were away for three days or more, and have not stepped on the grass yet
export const lawnDone = () => { load().lawn = false; keep() }
export const KIND_NAMES = { p: 'Pawns', n: 'Knights', b: 'Bishops', r: 'Rooks', q: 'Queens' }

// the game was opened today
export function visit() { const r = load(), d = day(); if (r.days.includes(d)) return; if (r.days.length && d - r.days.at(-1) >= 3) r.lawn = true; r.days.push(d); if (r.days.length > DAYS) r.days.shift(); keep() }

// a move was made in a game of two: before and after are the boards, mover the seat that moved, me my seat. Counts what was taken
export function moved(before, after, mover, me) {
  const tally = g => { const m = {}; for (const p of g.at) if (p) m[p.s + p.k] = (m[p.s + p.k] || 0) + 1; return m }, was = tally(before), now = tally(after), r = load(); let changed = false
  for (const key of Object.keys(was)) { const seat = +key[0], kind = key.slice(1); if (seat === mover || !KINDS.includes(kind)) continue; const gone = was[key] - (now[key] || 0); if (gone <= 0) continue
    if (mover === me) r.took[kind] += gone; else if (seat === me) r.lost[kind] += gone; changed = true }
  if (changed) keep()
}

// the wins that bring pieces of real metal, in every kind of game. Against people only three a day, and only after about ten moves each: nobody gets there with a friend who loses on purpose
export const METAL_WINS = [['silver', 50], ['gold', 200]], FRIENDLY = 3, ROUNDS = 10
export function counted(people, rounds) { // people: how many of those you beat were not the computer
  const r = load(), d = day()
  if (people) { if (rounds < ROUNDS) return; const today = r.beat?.[0] === d ? r.beat[1] : 0; if (today >= FRIENDLY) return; r.beat = [d, today + 1] }
  r.proud++; keep()
}

// a game of two ended: 1 won, 0 drawn, -1 lost
export function finished(result) { const r = load(); if (result > 0) r.wins++; else if (result < 0) r.losses++; else r.draws++; keep() }
