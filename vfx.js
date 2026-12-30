// Glowing effects, drawn by small programs on flat shapes, no pictures: moving noise that is cut off sharply, so it breaks into wisps
// instead of fading like smoke, coloured dark -> bright -> nearly white. Where a piece is taken, and now and then out of a crack in the Ember board.
import * as T from './lib/three.module.min.js'
// The four big ones come from their own kits (see the head of each file). They bring their own glow and are drawn over the finished picture
import { beam } from './crimson.js'
import { vortex } from './singularity.js'
import { thunder } from './thunder.js'
import { fire } from './fire.js'
import { explosion } from './explosion.js'
import { freeze } from './freeze.js'

const NOISE = `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { return n3(p) * 0.54 + n3(p * 2.1 + 7.3) * 0.28 + n3(p * 4.3 + 3.1) * 0.18; }
  // spiral arms around the middle: the angle turns further the nearer you get, and everything drifts inward
  float arms(float a, float r, float t, float wind) { float b = a + log(max(r, 0.02)) * wind + t; return fbm(vec3(cos(b) * 1.9, sin(b) * 1.9, r * 0.35 + t * 0.6)) * 0.62 + fbm(vec3(cos(b) * 5.2, sin(b) * 5.2, r * 0.9 + t * 1.1)) * 0.5; }
  vec4 cells(vec2 c) { vec2 cell = floor(c), who = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = cell + vec2(x, y), at = o + vec2(h3(vec3(o, 1.0)), h3(vec3(o, 2.0))); float d = distance(c, at); if (d < a) { b = a; a = d; who = o; } else b = min(b, d); } return vec4(b - a, h3(vec3(who, 7.0)), h3(vec3(who, 4.0)) - 0.5, h3(vec3(who, 6.0)) - 0.5); } // distance to the crack, tone, lean
  vec3 heat(float k) { return k < 0.5 ? mix(low, mid, k * 2.0) : mix(mid, hot, k * 2.0 - 1.0); } // dark, bright, nearly white
`
const glowing = (vertexShader, body, uniforms, more = {}) => new T.ShaderMaterial({
  uniforms, vertexShader, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false,
  blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, // the colour adds light, the alpha covers
  fragmentShader: `uniform float t; uniform int kind; uniform vec3 low, mid, hot;\n${NOISE}\n${body}`, ...more })

// ---------- a small fire on a crack ----------
// A cartoon flame: drop shapes that lick upwards, in flat colours with hard edges. Blue where it leaves the stone, like a real flame, orange and yellow above.
export const FLARE = { wait: 0.5, life: 7, out: 0.45 } // seconds: the crack glows first, then it burns, then it goes out
export function flare(x, z, tall = 1) {
  const u = { t: { value: 0 }, kind: { value: 0 }, one: { value: Math.random() * 50 }, size: { value: 0 }, low: { value: new T.Color('#ff5a1f') }, mid: { value: new T.Color('#ff9d2e') }, hot: { value: new T.Color('#ffe88c') } }
  const mesh = new T.Mesh(new T.PlaneGeometry(1.2, 1.3).translate(0, 0.6, 0), glowing(`varying vec2 p; void main() { p = position.xy; vec4 at = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); at.xyz += vec3(1.0, 0.0, 0.0) * position.x * ${tall.toFixed(2)} + up * position.y * ${tall.toFixed(2)}; gl_Position = projectionMatrix * at; }`, `
    varying vec2 p; uniform float one, size;
    float drop(vec2 at, float wide, float high, float seed) { // 1 in the middle, 0 at the rim
      float v = at.y / high; if (v < -0.12 || v > 1.0) return -1.0; float up = max(v, 0.0);
      float sway = (n3(vec3(up * 1.7 - t * 2.3, seed, 1.0)) - 0.5) * 0.34 * up * up + sin(t * 3.1 + seed) * 0.025 * up; at.x += sway;
      float w = wide * 2.05 * pow(max(v + 0.12, 0.0), 0.62) * pow(1.0 - up, 0.95); return 1.0 - abs(at.x) / max(w, 0.001) - n3(vec3(at.x * 7.0 + seed, at.y * 5.0 - t * 3.4, t * 0.6)) * 0.55 * smoothstep(0.25, 1.0, up); }
    void main() {
      float beat = 1.0 + 0.07 * sin(t * 7.3 + one) + 0.05 * sin(t * 12.7), high = 0.86 * size * beat; if (size < 0.02) discard;
      float k = max(drop(p, 0.17 * size, high, one), max(drop(p - vec2(-0.105 * size, 0.0), 0.095 * size, high * (0.5 + 0.1 * sin(t * 4.1)), one + 5.0), drop(p - vec2(0.115 * size, 0.0), 0.085 * size, high * (0.42 + 0.1 * sin(t * 5.3 + 2.0)), one + 9.0)));
      float w = 0.05, flame = smoothstep(0.0, w, k), v = p.y / 0.86 / max(size, 0.01), in1 = smoothstep(0.26, 0.26 + w, k), in2 = smoothstep(0.55, 0.55 + w, k);
      vec3 warm = mix(mix(low, mid, in1), hot, in2), cold = mix(mix(vec3(0.02, 0.1, 0.95), vec3(0.05, 0.36, 1.0), in1), vec3(0.4, 0.82, 1.0), in2);
      float line = v + 0.3 * k - 0.1 + (n3(vec3(p.x * 9.0, t * 1.6, one)) - 0.5) * 0.12; vec3 c = mix(cold, warm, smoothstep(0.33, 0.39, line)); // the middle turns yellow sooner, the rim stays blue longer
      for (int i = 0; i < 3; i++) { float n = float(i), a = t * 0.55 + n / 3.0, b = fract(a), id = floor(a) + n * 7.0; vec2 at = vec2((h3(vec3(id, one, 2.0)) - 0.5) * 0.3 + sin(b * 6.0 + n) * 0.04, 0.5 + b * 0.65); float r = 0.018 * (1.0 - b) * size, spark = smoothstep(r, r * 0.7, length(p - at)) * step(0.05, b); c = mix(c, mid, spark * (1.0 - flame)); flame = max(flame, spark); }
      if (flame < 0.01) discard; gl_FragColor = vec4(c * flame, flame);
      #include <colorspace_fragment>
    }`, u)), group = new T.Group(); group.position.set(x, 0.01, z); group.add(mesh); mesh.renderOrder = 5; mesh.frustumCulled = false; mesh.raycast = () => {}
  return { group, x, z, tick(t) { const a = t - FLARE.wait, b = Math.min(1, Math.max(0, a / 0.45)), pop = b < 1 ? 1 - Math.pow(1 - b, 3) * Math.cos(b * 5) : 1; u.t.value = a; u.size.value = pop * Math.min(1, Math.max(0, FLARE.life - a) / FLARE.out); mesh.visible = a > 0; return a < FLARE.life }, end() { group.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose() } }
}

// ---------- where a piece is taken ----------
export const LASTS = { hole: 2, fire: 1.5, ice: 1.5, blast: 1.5, bolt: 0.8, beam: 0.7 }
const KITS = { // attach(piece, push x, push z): the effect takes the piece apart itself
  hole: (x, z, big) => vortex(x, z, big * 0.81, LASTS.hole), beam: (x, z, big, by) => beam(x, z, big * 0.72, Math.random() * Math.PI * 2, by),
  bolt: (x, z, big) => thunder(x, z, big, LASTS.bolt, Math.floor(Math.random() * 2147483647)), fire: (x, z, big) => fire(x, z, big, LASTS.fire, Math.random() * 127),
  ice: (x, z, big) => freeze(x, z, big, LASTS.ice, Math.floor(Math.random() * 127), matchMedia('(pointer: coarse)').matches),
  blast: (x, z, big) => explosion(x, z, big, LASTS.blast, Math.floor(Math.random() * 127), matchMedia('(pointer: coarse)').matches) }
export const isKit = kind => Object.hasOwn(KITS, kind)
export function strike(kind, x, z, big = 1, by) { return KITS[kind](x, z, big, by) } // { group, tick(seconds since it began) -> still going }
