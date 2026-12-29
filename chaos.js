// The Chaos button while it is on: an infinity mirror. A bevelled rim, purple noise that slowly shifts behind the glass,
// and the rim repeating inwards, each one smaller and fainter. The repeats slide with the pointer, red and blue a little apart
const LOOK = {
  rim: 3,        // width of the bevelled edge, in pixels
  repeats: 7,    // rims you can see in the mirror
  depth: 0.17,   // how much smaller each one is
  fade: 0.66,    // how much light each one keeps
  fringe: 0.09,  // how far red and blue drift apart
  slide: 5,      // pixels the first repeat moves with the pointer
  pace: 0.16,    // speed of the noise
}
const FRAG = `precision highp float;
uniform vec2 size, eye; uniform float t, px, round, rim, depth, fade, fringe;
float h(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787)); q += dot(q, q.yzx + 19.19); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return n(p) * .56 + n(p * 2.1 + 5.) * .29 + n(p * 4.3 - 3.) * .15; }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float ring(vec2 p, float k, float shift) { // one repeat of the rim, k steps into the mirror
  float s = 1. + depth * k * (1. + fringe * shift); vec2 b = size * .5 - rim;
  float d = abs(box((p - eye * k * (1. + fringe * 2. * shift) / s) * s, b, round - rim)) / s;
  return exp(-d * d * 1.1) + .34 * exp(-d * .42); }
void main() {
  vec2 p = gl_FragCoord.xy / px - size * .5; float edge = box(p, size * .5, round);
  vec2 q = p / size.y; float a = fbm(q * 1.15 + vec2(t, -t * .6)), b = fbm(q * 1.7 + a * 1.9 - vec2(t * .7, -t * .4)), c = smoothstep(.22, .78, b);
  vec3 col = mix(vec3(.075, .03, .19), vec3(.31, .10, .62), c); col = mix(col, vec3(.62, .25, .88), smoothstep(.58, .86, b + .18 * a)); col = mix(col, vec3(.16, .12, .52), smoothstep(.55, .8, a) * .55);
  col *= mix(.62, 1., smoothstep(0., 1., length(p / size * 2.))); // calmer behind the word
  float light = 1.;
  for (int i = 1; i <= ${LOOK.repeats}; i++) { float k = float(i); light *= fade; vec3 r = vec3(ring(p, k, 1.), ring(p, k, 0.), ring(p, k, -1.)); col += r * mix(vec3(.80, .52, 1.), vec3(.55, .40, 1.), k / 7.) * light * (.62 + .5 * a); }
  float in1 = -edge, up = clamp(.5 + p.y / size.y, 0., 1.), wide = clamp(in1 / rim, 0., 1.); // the rim: rounded like a tube, lit from above
  vec2 e = vec2(.6, 0.); vec2 g = normalize(vec2(box(p + e, size * .5, round) - box(p - e, size * .5, round), box(p + e.yx, size * .5, round) - box(p - e.yx, size * .5, round)) + 1e-5);
  vec3 nrm = normalize(vec3(g * (1. - 2. * wide), .75)); float lit = max(0., dot(nrm, normalize(vec3(-.35, .8, .55))));
  vec3 tube = mix(vec3(.20, .09, .42), vec3(.74, .55, 1.), lit) + vec3(1., .94, 1.) * pow(lit, 9.) * .55; tube *= .86 + .3 * fbm(q * 1.4 - t);
  col = mix(tube, col * mix(.55, 1., smoothstep(rim, rim + 3., in1)), smoothstep(rim - .5, rim + .5, in1)); // and its shadow on the glass
  float cover = clamp(.5 - edge * px, 0., 1.); gl_FragColor = vec4(col * cover, cover); }`
export function chaosGlass(button) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, to = [0, 0], at = [0, 0]
  let canvas = null, gl = null, on = {}, timer = 0
  function make() {
    canvas = document.createElement('canvas'); canvas.className = 'glass'; canvas.setAttribute('aria-hidden', 'true')
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return
    const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('chaos glass', gl.getProgramInfoLog(p)); gl = null; return }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    for (const k of ['size', 'eye', 't', 'px', 'round', 'rim', 'depth', 'fade', 'fringe']) on[k] = gl.getUniformLocation(p, k)
    button.prepend(canvas)
  }
  function draw() {
    const w = button.offsetWidth, h = button.offsetHeight; if (!w) return
    const px = Math.max(2, Math.min(3, devicePixelRatio)), now = performance.now() / 1000; if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px) }
    for (const i of [0, 1]) at[i] += (to[i] - at[i]) * 0.12
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(on.size, w, h); gl.uniform1f(on.px, px); gl.uniform1f(on.round, parseFloat(getComputedStyle(button).borderTopLeftRadius) || 13)
    gl.uniform2f(on.eye, (at[0] + (calm ? 0 : Math.sin(now * 0.5) * 0.3)) * LOOK.slide, (-at[1] * 0.5 + (calm ? 0 : Math.cos(now * 0.37) * 0.12)) * LOOK.slide) // drifts by itself too, for touch screens
    gl.uniform1f(on.t, calm ? 3 : now % 3600 * LOOK.pace); for (const k of ['rim', 'depth', 'fade', 'fringe']) gl.uniform1f(on[k], LOOK[k]); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function loop() { timer = 0; if (button.getAttribute('aria-pressed') !== 'true') return; if (!canvas) make(); if (!gl) return; if (!document.hidden) draw(); if (!calm) timer = setTimeout(() => requestAnimationFrame(loop), button.offsetWidth ? 24 : 400) } // about 25 to 30 pictures a second is plenty
  addEventListener('pointermove', e => { if (!timer) return; const r = button.getBoundingClientRect(), f = (v, a, s) => Math.max(-1, Math.min(1, (v - a - s / 2) / s)); to[0] = f(e.clientX, r.left, r.width); to[1] = f(e.clientY, r.top, r.height * 2) }, { passive: true })
  new MutationObserver(() => { if (!timer) loop() }).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] }); loop()
}
