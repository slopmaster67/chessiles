// The Chaos button while it is on: a black box with a bright edge. Purple noise drifts through the edge with a faint rainbow sheen. The slight glow around it is in style.css
const LOOK = {
  rim: 1.6,      // width of the bright line, in pixels
  sheen: 0.26,   // how much rainbow runs through it
  pace: 0.1,     // speed of the noise
}
const FRAG = `precision highp float;
uniform vec2 size; uniform float t, px, round, rim, sheen;
float h(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787)); q += dot(q, q.yzx + 19.19); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return n(p) * .56 + n(p * 2.1 + 5.) * .29 + n(p * 4.3 - 3.) * .15; }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  vec2 p = gl_FragCoord.xy / px - size * .5, q = p / size.y; float edge = box(p, size * .5, round);
  float a = fbm(q * 1.1 + vec2(t, -t * .6)), b = fbm(q * 1.5 + a * 1.7 - vec2(t * .7, -t * .4));
  vec3 purple = mix(mix(vec3(.44, .22, .96), vec3(.68, .40, 1.), smoothstep(.25, .55, b)), vec3(.95, .80, 1.), smoothstep(.5, .8, b));
  vec3 rainbow = .7 + .3 * cos(6.2832 * (dot(q, vec2(.21, .34)) + a * .5 + t * .5 + vec3(0., .33, .67)));
  vec3 line = mix(purple, rainbow, sheen);
  vec3 col = mix(line + .1, vec3(.043, .04, .06), smoothstep(rim - .6, rim + .6, -edge));
  float cover = clamp(.5 - edge * px, 0., 1.); gl_FragColor = vec4(col * cover, cover); }`
export function chaosGlass(button) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let canvas = null, gl = null, on = {}, timer = 0
  function make() {
    canvas = document.createElement('canvas'); canvas.className = 'glass'; canvas.setAttribute('aria-hidden', 'true')
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return
    const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('chaos glass', gl.getProgramInfoLog(p)); gl = null; return }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    for (const k of ['size', 't', 'px', 'round', 'rim', 'sheen']) on[k] = gl.getUniformLocation(p, k)
    button.prepend(canvas)
  }
  function draw() {
    const w = button.offsetWidth, h = button.offsetHeight; if (!w) return
    const px = Math.max(2, Math.min(3, devicePixelRatio)), now = performance.now() / 1000; if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px) }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(on.size, w, h); gl.uniform1f(on.px, px); gl.uniform1f(on.round, parseFloat(getComputedStyle(button).borderTopLeftRadius) || 13)
    gl.uniform1f(on.t, calm ? 3 : now % 3600 * LOOK.pace); for (const k of ['rim', 'sheen']) gl.uniform1f(on[k], LOOK[k]); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function loop() { timer = 0; if (button.getAttribute('aria-pressed') !== 'true') return; if (!canvas) make(); if (!gl) return; if (!document.hidden) draw(); if (!calm) timer = setTimeout(() => requestAnimationFrame(loop), button.offsetWidth ? 24 : 400) } // about 25 to 30 pictures a second is plenty
  new MutationObserver(() => { if (!timer) loop() }).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] }); loop()
}
