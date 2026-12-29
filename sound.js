// Plays the recordings in sounds/: a real board game piece on a wooden table (CC0). Volumes are the numbers to tweak.
const SOUNDS = {
  land: { files: ['move1', 'move2', 'move3', 'move4'], vol: 0.6 },
  take: { files: ['take1', 'take2'], vol: 0.85 },
  check: { files: ['check'], vol: 0.7 },
  turn: { files: ['move3'], vol: 0.14, rate: 1.3 },
  lift: { files: ['move3', 'move4'], vol: 0.16, rate: 1.75 }, // a light tick when a piece is picked up
  out: { files: ['out'], vol: 0.6 },
  end: { files: ['end'], vol: 0.6 },
}
const DEEPER = { p: 1.08, n: 1, b: 1, r: 0.94, q: 0.92, k: 0.9 } // big pieces land a touch lower
const clips = new Map()
let ctx = null, volume = 0.6 // 0 to 1, from the slider
try { volume = +(localStorage.getItem('volume') ?? 0.6) } catch {}

function wake() { // browsers only allow sound after the first click or key
  if (!ctx) {
    ctx = new AudioContext()
    for (const f of new Set(Object.values(SOUNDS).flatMap(s => s.files)))
      fetch(`sounds/${f}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => clips.set(f, b)).catch(() => {})
  }
  if (ctx.state === 'suspended') ctx.resume()
}
for (const e of ['pointerup', 'keydown']) addEventListener(e, wake, true)
export function sound(name, piece, wait = 0) {
  const s = SOUNDS[name], clip = clips.get(s.files[Math.floor(Math.random() * s.files.length)])
  if (!volume || !clip || ctx.state !== 'running') return
  const src = ctx.createBufferSource(), g = ctx.createGain()
  src.buffer = clip; g.gain.value = s.vol * volume * volume * 2.4 // squared: even steps to the ear
  src.playbackRate.value = (s.rate || 1) * (DEEPER[piece] || 1) * (0.98 + Math.random() * 0.04)
  src.connect(g).connect(ctx.destination); src.start(ctx.currentTime + wait)
}
export function pop(voice = 0) { // chat: a little bubble that goes "bloop", each player at their own pitch
  if (!volume || ctx?.state !== 'running') return
  const t = ctx.currentTime, base = 392 * 2 ** ([0, 4, 7, 12][voice % 4] / 12)
  for (const [at, f, len, loud] of [[0, base, 0.09, 1], [0.075, base * 1.5, 0.13, 0.7]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'
    o.frequency.setValueAtTime(f * 0.72, t + at); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + at + len * 0.7)
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.13 * loud * volume * volume * 2.4, t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len)
    o.connect(g).connect(ctx.destination); o.start(t + at); o.stop(t + at + len + 0.02)
  }
}
const NOTES = { '!!': [659.3, 987.8, 1318.5], '!': [659.3, 880], '?': [370, 349.2], '??': [329.6, 246.9] } // move marks: a soft mallet, rising when good, sinking when bad
export function ding(mark, wait = 0) {
  if (!volume || ctx?.state !== 'running') return
  NOTES[mark].forEach((f, i) => { for (const [times, loud, len] of [[1, 1, 0.42], [3.93, 0.16, 0.09]]) {
    const t = ctx.currentTime + wait + i * 0.075, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * times
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * loud * volume * volume * 2.4, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02)
  } })
}
export function rise(i, loud = 1) { // one step of a promotion: a short soft note, each a step up
  if (!volume || ctx?.state !== 'running') return
  const f = [523.3, 659.3, 784, 1046.5, 1318.5, 1568][i % 6]; for (const [times, part, len] of [[1, 1, 0.16], [2, 0.3, 0.09], [3.93, 0.12, 0.05]]) { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * times
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * loud * part * volume * volume * 2.4, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02) }
}
export const getVolume = () => volume
export function setVolume(v) { volume = v; try { localStorage.setItem('volume', v) } catch {} }
