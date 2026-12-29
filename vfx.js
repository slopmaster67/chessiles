// Glowing effects, drawn by small programs on flat shapes, no pictures: moving noise that is cut off sharply, so it breaks into wisps
// instead of fading like smoke, coloured dark -> bright -> nearly white. Where a piece is taken, and now and then out of a crack in the Ember board.
import * as T from './lib/three.module.min.js'
// The four big ones come from their own kits (see the head of each file). They bring their own glow and are drawn over the finished picture
import { beam } from './crimson.js'
import { vortex } from './singularity.js'
import { thunder } from './thunder.js'
import { fire } from './fire.js'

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
const SPOTS = ['hole', 'fire', 'ice', 'blast', 'bolt']
const HUES = { hole: ['#2508a8', '#7a35ff', '#f4eaff'], fire: ['#c01c08', '#ff7a12', '#ffeaa0'], ice: ['#1c62b8', '#6cc8ff', '#f2fcff'], blast: ['#b8200a', '#ff8a1c', '#fff4c8'], bolt: ['#2438c0', '#5c9cff', '#ffffff'] }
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
export const LASTS = { hole: 2, fire: 1.5, ice: 1.4, blast: 1.2, bolt: 0.8, beam: 0.7 }
const KITS = { // attach(piece, push x, push z): the effect takes the piece apart itself
  hole: (x, z, big) => vortex(x, z, big * 0.81, LASTS.hole), beam: (x, z, big, by) => beam(x, z, big * 0.72, Math.random() * Math.PI * 2, by),
  bolt: (x, z, big) => thunder(x, z, big, LASTS.bolt, Math.floor(Math.random() * 2147483647)), fire: (x, z, big) => fire(x, z, big, LASTS.fire, Math.random() * 127) }
export const isKit = kind => Object.hasOwn(KITS, kind)
const flatShape = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tallShape = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
const LIE = 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const STAND = 'uniform vec2 size; varying vec2 p; void main() { p = vec2(uv.x * 2.0 - 1.0, uv.y); vec4 s = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); s.xyz += vec3(position.x * size.x, 0.0, 0.0) + up * position.y * size.y; gl_Position = projectionMatrix * s; }'
const GROUND = `varying vec2 p; uniform float life, seed;
  void main() {
    float r = length(p), a = atan(p.y, p.x), k = 0.0, in1 = clamp(life * 5.0, 0.0, 1.0), out1 = clamp((1.0 - life) * 3.5, 0.0, 1.0); vec3 c = vec3(0.0); vec2 way = p / max(r, 0.001);
    if (kind == 0) { // black hole: opens, turns, snaps shut
      float open = (1.0 - pow(1.0 - in1, 3.0)) * (1.0 - pow(1.0 - clamp((1.0 - life) * 4.0, 0.0, 1.0), 3.0)); r /= max(open, 0.001); float eye = 0.17, near = clamp(1.0 - (r - eye) / 0.83, 0.0, 1.0);
      float f = arms(a, r * 2.2, t * 2.4, 2.3), w = smoothstep(0.8 - 0.42 * near, 0.88 - 0.34 * near, f) * step(eye, r) * smoothstep(1.0, 0.8, r);
      c = heat(clamp(w * near * near * 1.7, 0.0, 1.0)) * w * 1.4 + mid * near * near * near * 0.7 + hot * smoothstep(0.055, 0.0, abs(r - eye - 0.015)) * 1.3; c *= smoothstep(eye - 0.03, eye + 0.01, r);
      k = max(w * 0.85, max(smoothstep(eye + 0.02, eye - 0.01, r), near * 0.75)); k *= smoothstep(1.0, 0.9, r);
    } else if (kind == 1) { float reach = in1 * 0.8, f = fbm(vec3(way * 3.5, r * 3.0 - t * 2.6)), s = f + reach * 0.55 - r * 1.25 - 0.32 - (1.0 - out1) * 0.6; k = smoothstep(0.0, 0.08, s); c = heat(clamp(s * 2.4, 0.0, 1.0)) * k + low * exp(-r * 4.0) * out1; }
    else if (kind == 2) { // ice: spikes shoot out over the board
      float n = n3(vec3(way * 4.2, seed)), fine = n3(vec3(way * 11.0, seed + 5.0)), reach = (0.3 + 0.42 * n + 0.3 * fine * fine) * (1.0 - pow(1.0 - clamp(life * 7.0, 0.0, 1.0), 3.0)); k = smoothstep(0.0, 0.03, reach - r) * out1;
      float line = pow(1.0 - abs(2.0 * n3(vec3(way * 7.0, r * 1.6 + seed)) - 1.0), 7.0); c = (mid * 0.5 + low * 0.35 + hot * (line * 0.7 + smoothstep(0.07, 0.0, reach - r) * 0.9)) * k; k *= 0.75;
    } else if (kind == 3) { float e = 1.0 - pow(1.0 - life, 3.0), ring = (1.0 - smoothstep(0.0, 0.075 * (1.0 - life) + 0.001, abs(r - e * 0.9))); float f = fbm(vec3(p * 4.0, t * 1.5)); c = (hot * ring * 1.2 + mid * ring) * out1 + mid * exp(-r * 3.2) * pow(1.0 - life, 2.0) * 1.8; k = smoothstep(0.5, 0.1, r + f * 0.35) * out1 * 0.55; }
    else { float beat = floor(t * 16.0), z = a + (n3(vec3(way * 3.0, r * 6.0 + beat)) - 0.5) * 1.3, l = pow(1.0 - abs(2.0 * n3(vec3(cos(z) * 2.6, sin(z) * 2.6, beat)) - 1.0), 16.0) * smoothstep(1.0, 0.2, r) * smoothstep(0.02, 0.1, r); c = (hot * l + mid * sqrt(l) * 0.7 + mid * exp(-r * 5.0)) * out1 * out1 * 1.5; k = 0.0; }
    gl_FragColor = vec4(c, k) * smoothstep(1.0, 0.7, length(p));
    #include <colorspace_fragment>
  }`
const COLUMN = `varying vec2 p; uniform float life, seed;
  void main() {
    float x = p.x, y = p.y, k = 0.0, out1 = clamp((1.0 - life) * 3.0, 0.0, 1.0), in1 = clamp(life * 6.0, 0.0, 1.0); vec3 c = vec3(0.0);
    if (kind == 1) { float f = fbm(vec3(x * 2.0 + seed, y * 2.2 - t * 2.4, t * 0.7)), s = f + 0.62 * in1 * out1 - y * 0.85 - abs(x) * (1.25 + y) - 0.18; k = smoothstep(0.0, 0.08, s) * smoothstep(0.0, 0.16, y); c = heat(clamp(s * 2.3, 0.0, 1.0)) * k * 1.15; k *= 0.7; }
    else if (kind == 3) { vec2 q = vec2(x, y * 2.0 - 0.42); float grow = 1.0 - pow(1.0 - clamp(life * 2.4, 0.0, 1.0), 3.0), f = fbm(vec3(q * 2.4 - vec2(0.0, t * 0.7), seed + life * 2.0)), s = 0.16 + 0.62 * grow - length(q) - f * 0.55 + 0.2 - life * 0.75; k = smoothstep(0.0, 0.07, s); c = heat(clamp(s * 2.4 * (1.25 - life), 0.0, 1.0)) * k * (1.4 - life); k *= 0.9; c += hot * exp(-length(q) * 5.0) * pow(1.0 - life, 8.0) * 3.0; }
    else if (kind == 4) { float beat = floor(t * 18.0), m = (n3(vec3(y * 5.0, beat, seed)) - 0.5) * 0.75 * y + (n3(vec3(y * 17.0, beat, seed + 3.0)) - 0.5) * 0.24 * min(1.0, y * 6.0), l = abs(x - m), b = abs(x - m - (y - 0.45) * (n3(vec3(y * 9.0, beat, 8.0)) - 0.2) * step(y, 0.45)), on = (mod(beat, 4.0) < 3.0 ? 1.0 : 0.25) * out1; c = (hot * smoothstep(0.045, 0.015, l) * 1.6 + mid * 0.05 / (l + 0.03) * smoothstep(0.7, 0.0, l) + hot * smoothstep(0.02, 0.0, b) * step(y, 0.45)) * on * smoothstep(1.0, 0.8, y); }
    else if (kind == 2) { float f = fbm(vec3(x * 1.6 + seed, y * 1.4 - t * 0.5, 2.0)); c = mid * smoothstep(0.45, 0.85, f) * (1.0 - abs(x)) * (1.0 - y) * in1 * out1 * 0.8; }
    gl_FragColor = vec4(c, k);
    #include <colorspace_fragment>
  }`
export function strike(kind, x, z, big = 1, by) { // { group, tick(seconds since it began) -> still going }
  if (isKit(kind)) return KITS[kind](x, z, big, by)
  const u = { t: { value: 0 }, life: { value: 0 }, seed: { value: Math.random() * 50 }, kind: { value: SPOTS.indexOf(kind) }, size: { value: new T.Vector2(...{ hole: [0.01, 0.01], fire: [1.9, 2.9], ice: [2, 1.8], blast: [3.4, 3.4], bolt: [2.2, 7] }[kind]).multiplyScalar(big) }, low: { value: new T.Color(HUES[kind][0]) }, mid: { value: new T.Color(HUES[kind][1]) }, hot: { value: new T.Color(HUES[kind][2]) } }, group = new T.Group()
  const ground = new T.Mesh(flatShape, glowing(LIE, GROUND, u)); ground.scale.setScalar({ hole: 4.2, fire: 2.8, ice: 3.4, blast: 4.6, bolt: 3 }[kind] * big); ground.position.y = 0.012; ground.renderOrder = 3; group.add(ground)
  if (kind !== 'hole') { const column = new T.Mesh(tallShape, glowing(STAND, COLUMN, u)); column.frustumCulled = false; column.renderOrder = 7; column.position.y = 0.02; group.add(column) }
  group.position.set(x, 0, z); group.traverse(o => o.raycast = () => {})
  const lasts = LASTS[kind] * (big > 1 ? 1.7 : 1)
  return { group, kind, tick(s) { u.t.value = s + u.seed.value; u.life.value = Math.min(1, s / lasts); return s < lasts }, end() { group.removeFromParent(); group.children.forEach(m => m.material.dispose()) } }
}
