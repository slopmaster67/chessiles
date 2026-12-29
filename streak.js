// Days in a row with a finished game: our own pawn, on fire while today counts, grey and cold until then.
// The flames grow out of the shape of the pawn itself: its outline is pulled upwards and torn by rising noise
const SIZE = [58, 72], PAWN = [38, 46] // of the picture and of the pawn in it, in pixels
const FRAG = `precision highp float;
uniform sampler2D pawn; uniform float t, lit; uniform vec2 size, body;
float h(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787)); q += dot(q, q.yzx + 19.19); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
vec4 at(vec2 p) { vec2 u = (p - vec2(size.x * .5 - body.x * .5, 1.)) / body; return u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1. ? vec4(0.) : texture2D(pawn, vec2(u.x, 1. - u.y)); }
void main() {
  vec2 p = gl_FragCoord.xy / 2.; vec4 me = at(p); float heat = 0., mid = size.x * .5;
  for (int i = 0; i < 18; i++) { float k = float(i) / 17., sway = (n(vec2(p.x * .05 + 3., p.y * .07 - t * 1.7)) - .5) * 13. * k + (n(vec2(p.x * .16, p.y * .14 - t * 2.9)) - .5) * 8. * k; // each step looks lower down the pawn, so its outline stretches up into tongues that narrow and lean both ways
    vec2 w = vec2(mid + (p.x - mid) * (.8 + .75 * k) + sway, p.y + 1.5 - k * 31.); heat = max(heat, at(w).a * (1. - k) * (1.3 - .75 * n(vec2(p.x * .15 + 7., p.y * .1 - t * 3.1)))); }
  heat *= lit;
  vec3 fire = mix(mix(vec3(.85, .13, .03), vec3(1., .45, .05), smoothstep(.12, .42, heat)), vec3(1., .82, .34), smoothstep(.45, .95, heat)); float veil = smoothstep(.07, .24, heat);
  vec3 cold = vec3(dot(me.rgb, vec3(.3, .55, .15)) * .55 + .36 * me.a), own = mix(cold, me.rgb * 1.06, lit); // the picture comes with its colours already multiplied
  vec3 col = own + fire * veil * (1. - me.a); gl_FragColor = vec4(min(col, 1.), max(me.a, veil)); }`
export function streakPawn(canvas) { // returns show(picture of the pawn, burning or not)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return () => {}
  canvas.width = SIZE[0] * 2; canvas.height = SIZE[1] * 2
  const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('streak', gl.getProgramInfoLog(p)); return () => {} }
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'), u = k => gl.getUniformLocation(p, k); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  gl.uniform2f(u('size'), ...SIZE); gl.uniform2f(u('body'), ...PAWN); const clock = u('t'), glow = u('lit'); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  let want = 0, now = 0, timer = 0, url = '', ready = false
  const draw = () => { gl.uniform1f(clock, calm ? 4 : performance.now() / 1000 % 600); gl.uniform1f(glow, now); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  function loop() { timer = 0; if (!ready) return; now = calm ? want : now + (want - now) * 0.08; if (Math.abs(want - now) < 0.01) now = want; if (canvas.offsetWidth && !document.hidden) draw(); if (!calm && (now || want)) timer = setTimeout(() => requestAnimationFrame(loop), canvas.offsetWidth ? 26 : 500) }
  return (picture, burning) => { want = +burning; if (picture !== url) { url = picture; const i = new Image(); i.onload = () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); ready = true; if (!timer) loop() }; i.src = picture } else if (!timer) loop() }
}
