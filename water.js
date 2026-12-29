// The net of light on the floor of a pool, worked out live on the graphics card: 22 small waves bend the sunlight, and where the bent light falls together it is bright.
// Red, green and blue bend a little differently, so the lines have real coloured edges. It tiles in space and repeats every 5.3 seconds. The foam travels along in the fourth channel.
import * as T from './lib/three.module.min.js'
const WAVES = [[2, 4, -1, 3.2378, 0.00158], [-2, 1, -1, 0.2845, 0.00588], [-4, 2, 1, 2.7328, 0.00219], [-3, -4, 1, 5.3043, 0.00133], [2, 0, 1, 0.3820, 0.00987], [2, 5, -1, 5.5268, 0.00094], [-2, 2, -1, 1.4282, 0.00556], [5, -3, -1, 4.4452, 0.00076], [-6, 0, -1, 1.2770, 0.00087], [-1, -3, 1, 1.9883, 0.00303], [-3, 3, 1, 5.0197, 0.00172], [-1, -6, -1, 5.0256, 0.00093], [-3, 0, 1, 0.0913, 0.00499], [-3, 5, -1, 5.3087, 0.00095], [2, -1, -1, 3.4944, 0.00661], [3, -4, 1, 4.2989, 0.00138], [-2, 2, 1, 4.3492, 0.00495], [-2, -2, 1, 1.2191, 0.00438], [-4, 4, 1, 4.4814, 0.00114], [-2, -4, 1, 6.2307, 0.00197], [-2, 4, -1, 4.4791, 0.00208], [-1, -1, 1, 3.0126, 0.02444]] // across, along, which way, where it starts, how strong
const LOOP = 32 / 6, SIZE = 256

export function createLight(gl, foam, phone) {
  const n = phone ? 110 : 224, far = 0.2, at = new Float32Array((n + 1) ** 2 * 3), idx = new Uint32Array(n * n * 6)
  for (let j = 0, i = 0; j <= n; j++) for (let k = 0; k <= n; k++, i += 3) { at[i] = k / n * (1 + 2 * far) - far; at[i + 1] = j / n * (1 + 2 * far) - far } // wider than the tile: light bends in from next door
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k; idx.set([a, a + 1, a + n + 2, a, a + n + 2, a + n + 1], i); i += 6 }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.instanceCount = 3 // once for red, green and blue
  const rays = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    uniforms: { turn: { value: 0 } }, vertexShader: `uniform float turn; varying vec2 was, now1; flat varying vec3 part;
    void main() { vec2 p = position.xy, d = vec2(0.0); ${WAVES.map(([a, b, w, s, h]) => `d += vec2(${a}.0, ${b}.0) * ${h.toFixed(5)} * cos(6.2831853 * (dot(p, vec2(${a}.0, ${b}.0)) + ${w}.0 * turn) + ${s.toFixed(4)});`).join(' ')}
      was = p; now1 = p + d * (0.93 + 0.07 * float(gl_InstanceID)); part = vec3(gl_InstanceID == 0, gl_InstanceID == 1, gl_InstanceID == 2); gl_Position = vec4(now1 * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: 'varying vec2 was, now1; flat varying vec3 part; float wide(vec2 a, vec2 b) { return abs(a.x * b.y - a.y * b.x); } void main() { gl_FragColor = vec4(part * min(wide(dFdx(was), dFdy(was)) / max(wide(dFdx(now1), dFdy(now1)), 1e-9), 24.0), 1.0); }' }) // squeezed together: brighter
  const soft = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { raw: { value: null }, foam: { value: foam } }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D raw, foam; varying vec2 at; void main() { const float P = 1.0 / ${SIZE}.0; vec3 near = vec3(0.0), wide = vec3(0.0); float n1 = 0.0, n2 = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); float w = exp(-dot(o, o) / 0.72), v = exp(-dot(o, o) * 9.0 / 18.0); near += textureLod(raw, fract(at + o * P), 1.0).rgb * w; n1 += w; wide += textureLod(raw, fract(at + o * P * 3.0), 3.0).rgb * v; n2 += v; }
      gl_FragColor = vec4(min(0.75 * near / n1 + 0.25 * wide / n2, 6.0), texture2D(foam, at).r); }` }) // a sharp part and a soft one around it
  const target = size => { const t = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }); return t }
  const raw = target(SIZE * 2), out = target(SIZE), one = new T.Scene(), two = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), net = new T.Mesh(g, rays), page = new T.Mesh(new T.PlaneGeometry(2, 2), soft); net.frustumCulled = page.frustumCulled = false; one.add(net); two.add(page); out.texture.anisotropy = 4; soft.uniforms.raw.value = raw.texture
  let last = -1
  return { texture: out.texture, tick(s) { // seconds. At most 60 times each second, however fast the picture runs
    if (last >= 0 && Math.abs(s - last) < 0.0155) return; last = s; rays.uniforms.turn.value = s / LOOP % 1; const was = gl.getClearColor(new T.Color()), a = gl.getClearAlpha(); gl.setClearColor(0x000000, 0); gl.setRenderTarget(raw); gl.clear(); gl.render(one, eye); gl.setRenderTarget(out); gl.render(two, eye); gl.setRenderTarget(null); gl.setClearColor(was, a) } }
}
