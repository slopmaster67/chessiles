// The color picker: a field of shades and a bar of colors. Everything happens while you drag.
import { nameFor, LOOKS } from './colors.js'
const hex = (h, s, v) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0') }).join('')
function split(c) { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); return [d ? (60 * (v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360 : null, v ? d / v : 0, v] }
export function createPicker(box, on) { // on: { now() -> color, taken(color) -> name or null, set(color) }
  box.innerHTML = '<div class="shade" tabindex="0" role="slider" aria-label="Shade"><i></i></div><div class="hue" tabindex="0" role="slider" aria-label="Color"><i></i></div><p role="status" hidden></p><div class="looks">' + Object.values(LOOKS).map(([k, name]) => `<button type="button" class="rain" data-${k} aria-label="${name}" title="${name}" hidden></button>`).join('') + '</div>'
  const [shade, hue, word, rains] = box.children; let h = 0, s = 1, v = 1, held = null, last = ''
  function show() { box.style.setProperty('--hue', hex(h, 1, 1)); box.style.setProperty('--pick', hex(h, s, v)); shade.firstChild.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%`; hue.firstChild.style.left = h / 3.6 + '%'; for (const e of [shade, hue]) e.setAttribute('aria-valuetext', nameFor(hex(h, s, v))) }
  function sync() { const c = on.now(); if (held || c === hex(h, s, v)) return; const p = split(c); if (p[0] !== null) h = p[0]; [, s, v] = p; last = c; show() }
  function change() { show(); const c = hex(h, s, v), by = on.taken(c); word.hidden = !by; if (by) word.textContent = 'Too close to ' + by; else if (c !== last) on.set(last = c) }
  function drag(e) { const r = held.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); if (held === hue) h = Math.min(x * 360, 359.9); else { s = x; v = 1 - y } change() }
  for (const e of [shade, hue]) {
    e.onpointerdown = p => { held = e; e.setPointerCapture(p.pointerId); drag(p) }
    e.onpointermove = p => { if (held === e) drag(p) }
    e.onpointerup = e.onpointercancel = () => { held = null; sync() } // let go on a taken color: back to the real one
    e.onkeydown = k => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k.key]; if (!d) return; k.preventDefault(); if (e === hue) h = (h + (d[0] + d[1]) * 5 + 360) % 360; else { s = Math.max(0, Math.min(1, s + d[0] * 0.034)); v = Math.max(0, Math.min(1, v + d[1] * 0.034)) } change() }
  }
  Object.keys(LOOKS).forEach((c, i) => rains.children[i].onclick = () => { const by = on.taken(c); word.hidden = !by; if (by) word.textContent = 'Too close to ' + by; else on.set(last = c) })
  return { sync, open() { Object.values(LOOKS).forEach(([k], i) => rains.children[i].hidden = !on.has(k)); word.hidden = true; box.hidden = false; sync(); show() }, close() { held = null; box.hidden = true }, pick(c) { [h, s, v] = split(c).map((x, i) => x ?? h); change() } }
}
