// The Chaos button while it is on: made of the same stuff as Jerome Winston's pieces (see candy in scene.js), a clear dark shell with light drifting inside, here in violet, magenta and deep blue. The slight glow around it is in style.css
const LOOK = {
  bend: 0.42,    // how round the edge is, as a part of the height
  glow: 0.9,     // how bright the light inside is
  film: 1.15,    // how bright the skin shines along the edge
  pace: 0.42,    // speed of the drifting
}
const FRAG = `precision highp float;
uniform vec2 size; uniform float t, px, round, bend, glow, film;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 hue(float h) { return max(vec3(0.), vec3(.45, .22, .78) + vec3(.33, .20, .22) * cos(6.28318 * (h + vec3(0., .38, .14)))); } // violet, magenta, deep blue, never green or yellow
float spark(vec3 p) { vec3 c = floor(p), f = fract(p) - .5, h = fract(sin(vec3(dot(c, vec3(12.99, 78.23, 37.72)), dot(c, vec3(39.35, 11.14, 83.16)), dot(c, vec3(73.16, 52.24, 9.15)))) * 43758.55); return step(.8, h.x) * smoothstep(.2, 0., length(f - (h - .5) * .6)) * (.2 + .8 * pow(.5 + .5 * sin(t * (2. + 4. * h.y) + h.z * 40.), 3.)); }
void main() {
  vec2 p = gl_FragCoord.xy / px - size * .5, e = vec2(.5, 0.); float edge = box(p, size * .5, round), x = clamp(-edge / (size.y * bend), 0., 1.);
  vec2 out1 = vec2(box(p + e.xy, size * .5, round) - box(p - e.xy, size * .5, round), box(p + e.yx, size * .5, round) - box(p - e.yx, size * .5, round));
  vec3 N = normalize(vec3(out1 * (1. - x), sqrt(1. - (1. - x) * (1. - x)) + .02)), ray = refract(vec3(0., 0., -1.), N, .68), at = vec3(p / size.y * .85, 0.);
  float facing = N.z, rim = pow(1. - facing, 2.2); vec3 deep = vec3(0.), soft = vec3(0.);
  for (int i = 0; i < 6; i++) { float d = .03 + .085 * float(i); vec3 s = (at + ray * d) * 1.75 + vec3(3.1, 1.7, 5.3); s += .42 * sin(s.yzx * 2.1 + t * vec3(1., 1.3, .8)); s += .2 * sin(s.zxy * 4.3 - t * vec3(1.7, 1.1, 1.4));
    float f = dot(sin(s * 2.), cos(s.zxy * 1.6)), veil = pow(.5 + .5 * sin(f * 4.4 + t), 4.); vec3 c = hue(f * .3 + s.y * .24 + t * .35 + .05 * float(i)); deep += c * veil * (1. - .11 * float(i)); soft += c; }
  soft /= 6.; vec3 skin = hue(facing * 1.5 + .35 * at.y + .3 * at.x + t * .5);
  vec3 col = vec3(.045, .025, .09) + glow * (soft * soft * .34 + deep * .34) + film * skin * rim + vec3(.86, .8, 1.) * rim * rim * .5 + vec3(.9, .85, 1.) * (spark((at + ray * .12) * 9. + 7.) + .8 * spark((at + ray * .3) * 13. + 5.));
  col += vec3(.8, .72, 1.) * .2 * smoothstep(.72, 1., dot(N, normalize(vec3(-.12, .8, .6)))); // the lamp above it
  float cover = clamp(.5 - edge * px, 0., 1.); gl_FragColor = vec4(min(col, 1.) * cover, cover); }`
export function chaosGlass(button) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let canvas = null, gl = null, on = {}, timer = 0
  function make() {
    canvas = document.createElement('canvas'); canvas.className = 'glass'; canvas.setAttribute('aria-hidden', 'true')
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return
    const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('chaos glass', gl.getProgramInfoLog(p)); gl = null; return }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    for (const k of ['size', 't', 'px', 'round', 'bend', 'glow', 'film']) on[k] = gl.getUniformLocation(p, k)
    button.prepend(canvas)
  }
  function draw() {
    const w = button.offsetWidth, h = button.offsetHeight; if (!w) return
    const px = Math.max(2, Math.min(3, devicePixelRatio)), now = performance.now() / 1000; if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px) }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(on.size, w, h); gl.uniform1f(on.px, px); gl.uniform1f(on.round, parseFloat(getComputedStyle(button).borderTopLeftRadius) || 13)
    gl.uniform1f(on.t, calm ? 3 : now % 3600 * LOOK.pace); for (const k of ['bend', 'glow', 'film']) gl.uniform1f(on[k], LOOK[k]); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function loop() { timer = 0; if (button.getAttribute('aria-pressed') !== 'true') return; if (!canvas) make(); if (!gl) return; if (!document.hidden) draw(); if (!calm) timer = setTimeout(() => requestAnimationFrame(loop), button.offsetWidth ? 24 : 400) } // about 25 to 30 pictures a second is plenty
  new MutationObserver(() => { if (!timer) loop() }).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] }); loop()
}
