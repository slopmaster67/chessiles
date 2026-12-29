// Plays the recordings in sounds/: a real board game piece on a wooden table (CC0). Volumes are the numbers to tweak.
const SOUNDS = {
  land: { files: ['move1', 'move2', 'move3', 'move4'], vol: 0.6 },
  take: { files: ['take1', 'take2'], vol: 0.85 },
  check: { files: ['check'], vol: 0.7 },
  turn: { files: ['move3'], vol: 0.14, rate: 1.3 },
  say: { files: ['move1'], vol: 0.18, rate: 1.4 },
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
export const getVolume = () => volume
export function setVolume(v) { volume = v; try { localStorage.setItem('volume', v) } catch {} }
