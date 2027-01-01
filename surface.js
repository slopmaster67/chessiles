// The surfaces of the special boards, as text for the graphics card. Every surface (the number called skin) becomes a small program of its own.
import * as T from './lib/three.module.min.js'
import { RAINBOW, GLOOM, RIFT } from './colors.js'
import photo from './skins/photo.js'
import ember from './skins/ember.js'
import cpu from './skins/cpu.js'
import jungle from './skins/jungle.js'
import swamp from './skins/swamp.js'
import redrock, { CANYON } from './skins/redrock.js'
import quartz from './skins/quartz.js'
import nondescript from './skins/nondescript.js'
import jade from './skins/jade.js'
import pool from './skins/pool.js'
import zen from './skins/zen.js'
import neon from './skins/neon.js'
import glass from './skins/glass.js'
import lawn from './skins/lawn.js'
import disco from './skins/disco.js'
import town from './skins/town.js'
import sakura from './skins/sakura.js'
import helmets from './skins/helmets.js'
import rio from './skins/rio.js'
import frost from './skins/frost.js'
import satellite from './skins/satellite.js'
import pearl from './skins/pearl.js'
export const G = 1.618, BEND = 1 / G ** 3 // outer corners of the field; the frame around it curves by this plus its own width, so the border stays equally wide
export const DREAMY = [RAINBOW, GLOOM, RIFT], WAVE = d => `(0.5 + 0.5 * cos(6.28318 * (h + ${d})))`, SPECTRUM = { // the colours of the light that drifts inside, h goes around once
  [RAINBOW]: 'vec3 spectrum(float h) { return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.67, 0.33))); }',
  [GLOOM]: `vec3 spectrum(float h) { return mix(vec3(0.05, 0.047, 0.06) + 0.3 * pow(${WAVE('0.0')}, 3.0), vec3(0.72, 0.012, 0.025), smoothstep(0.9, 1.0, ${WAVE('0.42')})); }`, // smoke, with an ember in it
  [RIFT]: `vec3 spectrum(float h) { vec3 c = mix(vec3(0.02, 0.0, 0.06), vec3(0.42, 0.06, 0.95), pow(${WAVE('0.0')}, 1.6)); c = mix(c, vec3(0.03, 0.12, 1.0), smoothstep(0.72, 1.0, ${WAVE('0.3')})); return mix(c, vec3(1.0, 0.2, 0.03), smoothstep(0.93, 1.0, ${WAVE('0.56')})); }` } // violet out of black, ultra blue, a crack of fire
// The lawn's own ground: the colour of the earth under the blades. The foot of every blade takes its colour from here too, so floor and grass are one
export const TURF = `
float turfnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 k = fract(sin(vec4(dot(i, vec2(12.71, 78.23)), dot(i + vec2(1.0, 0.0), vec2(12.71, 78.23)), dot(i + vec2(0.0, 1.0), vec2(12.71, 78.23)), dot(i + 1.0, vec2(12.71, 78.23)))) * 43758.5453);
  return mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y);
}
float turfhash(vec2 p) {
  return fract(sin(dot(p, vec2(12.71, 78.23))) * 43758.5453);
}
// the grass grows in soft round clumps: 1 in the middle of one, 0 between them
float turfclump(vec2 q, out vec2 from1) {
  vec2 g1 = q * 3.6;
  from1 = vec2(0.0);
  float d1 = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 o = floor(g1) + vec2(x, y), c = o + 0.5 + 0.7 * (vec2(turfhash(o), turfhash(o + 17.0)) - 0.5);
    float d = distance(g1, c);
    if (d < d1) {
      d1 = d;
      from1 = g1 - c;
    }
  }
  return 1.0 - smoothstep(0.0, 0.8, d1);
}
// 1 in a lime square, 0 in a deep one, blending over a fifth of a square
float turfpale(vec2 q) {
  vec2 w = q + 0.05 * (vec2(turfnoise(q * 9.0), turfnoise(q * 9.0 + 19.0)) - 0.5),
       t = smoothstep(-0.31, 0.31, sin(clamp(w, -3.5, 3.5) * 3.14159265)) * 2.0 - 1.0;
  return 0.5 + 0.5 * t.x * t.y;
}
// mixed as the eye sees it, so the middle is halfway
vec3 turftint(vec3 lime, vec3 deep1, float pale) {
  vec3 a = mix(sqrt(deep1), sqrt(lime), pale);
  return a * a;
}
vec3 turfground(sampler2D tex, vec2 q, float scale, float lod, vec3 lime, vec3 deep1, float foot, float night) {
  vec3 look = textureLod(tex, q * scale, lod).rgb / max(textureLod(tex, vec2(0.5), 12.0).rgb, vec3(0.004));
  // soft light and dark patches
  float blot = turfnoise(q * 1.7) * 0.65 + turfnoise(q * 4.3) * 0.35 - 0.5;
  // darker between the clumps, and a soft shadow beside a piece
  vec2 away1;
  float ball = turfclump(q, away1);
  return turftint(lime, deep1, turfpale(q)) * mix(vec3(1.0), look, 0.5) * mix(0.55, 0.57, night) * (0.68 + 0.46 * ball) * (1.0 + 0.14 * blot) * (1.0 - 0.4 * foot * smoothstep(0.52, 0.24, length(fract(q) - 0.5 - vec2(0.07, -0.06))));
}
`
export const NOISE = `
float h3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 rainbow(float h) {
  vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return c * c * (3.0 - 2.0 * c);
}
#define HUE(c) fract(0.56 + tick * 0.013 + 1.15 * (n3(vec3((c) * 0.2 + vec2(tick * 0.035, 0.0), tick * 0.06)) - 0.45) + 0.1 * (h3(vec3(floor(c), 3.0)) - 0.5))
#define GLOW(h) (rainbow(h) * mix(1.0, 0.62 / (0.18 + dot(rainbow(h), vec3(0.25, 0.62, 0.13))), 0.5) + vec3(0.02, 0.05, 0.07))
` // GLOW: yellow is not allowed to outshine blue
export const DANCE = 'for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0 && distance(tile, beats[i].xy) < 0.5) { float t = beats[i].z, w1 = smoothstep(0.0, 0.06, t) * smoothstep(2.4, 0.4, t) * (0.72 + 0.28 * cos(t * 15.7)); if (w1 > hit) { hit = w1; wave = landed[i]; } }' // the square a piece lands on, and only that one, flashes to the beat in the colour of the piece

// every skin is one block of the program, in ./skins; the order is the order they are tried in
const SKINS = [photo, ember, cpu, jungle, swamp, redrock, quartz, nondescript, jade, pool, zen, neon, glass, lawn, disco(DANCE), town, sakura, helmets, rio, frost, satellite, pearl].map((s, i) => i ? s.replace(/^if \(skin/m, 'else if (skin') : s).join('\n')
// mirrored: gives a material the soft reflection of the pieces. shared: values every board reads and scene.js keeps up to date
export const surfaces = (mirrored, shared) => function dressed(m, deep) {
  mirrored(m)
  const base = m.onBeforeCompile, skin = { value: 0 }
  const own = { // what only this material knows: its scans, its look and the shape of the field it lies on
    scan: { value: null }, web: { value: null }, waves: { value: null }, real: { value: new T.Vector4() },
    cutAt: { value: 0 }, inlay: { value: new T.Color(0) }, vary: { value: 1 }, pal: { value: [new T.Color(), new T.Color()] },
    room: { value: new T.Vector4(4, BEND, 0, 0) } // half the width of the field, the bend of its corners
  }
  m.userData.own = own
  // every surface is its own small program: one big one took seconds to compile
  m.customProgramCacheKey = () => 'dressed' + skin.value
  m.onBeforeCompile = p => {
    base(p); Object.assign(p.uniforms, own, shared, { deep: { value: deep } })
    p.vertexShader = p.vertexShader
      .replace('#include <common>', `#include <common>
varying vec2 vWhere; varying float vTall, vSpan; varying vec4 vSlab;
attribute vec4 slab; attribute float span;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  vWhere = transformed.xz; vTall = transformed.y; vSlab = slab; vSpan = span;`)
    // how a surface mirrors the pieces follows from how rough it is: polished = clear and strong, rough = blurred and faint. Metal mirrors most, in its own colour
    p.fragmentShader = p.fragmentShader.replace('* 0.0008;', '* (skin > 0 ? 0.0006 + 0.013 * roughnessFactor : 0.0008);')
      .replace('  outgoingLight = outgoingLight * (1.0 - seen.a * strength)', `  if (skin > 0) {
    float polish = 1.0 - min(roughnessFactor, 1.0), rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
    strength = mix(polish * polish * (0.46 + 0.5 * rim), polish * (0.8 + 0.2 * rim), shiny);
    if (skin == 6) strength = min(strength * 1.5, 0.8);
    if (skin == 19) strength = min(strength * 2.1, 0.85);
    seen.rgb *= mix(vec3(1.0), min(diffuseColor.rgb * 1.15, vec3(1.0)), shiny);
    if (skin == 10 || skin > 15) outgoingLight = max(outgoingLight - haze1 * seen.a, vec3(0.0));
  }
  outgoingLight = outgoingLight * (1.0 - seen.a * strength)`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vWhere.y * cutAt < 0.0) discard;') // each half of the frame belongs to one player
      .replace('#include <common>', `
#include <common>
// room: half the width, corner, which side of the middle is a wall, 1 = a small sample
varying vec2 vWhere;
varying float vTall, vSpan;
varying vec4 vSlab;
uniform float fine;
uniform sampler2D grain, party;
uniform vec3 tape1, tape2;
uniform sampler2D scan;
uniform vec4 real;
uniform vec3 inlay;
uniform float vary, cutAt;
const int skin = ${skin.value};
uniform float deep, tick;
uniform vec3 pal[2], heat, teams[2], page, beats[3], landed[3];
uniform vec4 room, sky;
uniform sampler2D feet, waves, prints;
uniform sampler2D web;
// distance to the crack, tone, lean
${NOISE}${TURF}vec4 cells(vec2 c) {
  vec2 cell = floor(c), who = vec2(0.0);
  float a = 9.0, b = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 o = cell + vec2(x, y), at = o + vec2(h3(vec3(o, 1.0)), h3(vec3(o, 2.0)));
    float d = distance(c, at);
    if (d < a) {
      b = a;
      a = d;
      who = o;
    }  else b = min(b, d);
  }
  return vec4(b - a, h3(vec3(who, 7.0)), h3(vec3(who, 4.0)) - 0.5, h3(vec3(who, 6.0)) - 0.5);
}
// how far along the border a point lies, once around the board. At a corner the wave swings inwards and hugs it in one curve, so no small shape has to bend around the tight point. The pattern is centred on the diagonal and flows into both straight sides without a kink
float promenade(vec2 q, float b0) {
  vec2 box = abs(q) - b0;
  const float A = 0.236382, L = 8.000628;
  float t;
  if (box.y <= 0.0) t = abs(q.y);
  else if (box.x <= 0.0) t = L - abs(q.x);
  else {
    float x = atan(box.y, box.x) / 0.785398,
          a = min(length(box) * 0.785398 / A, 2.9),
          e = max(0.0, 1.6 - 0.6 * a),
          y = x > 1.0 ? 2.0 - x : x,
          g = A * (a * y * (1.0 - y) * (1.0 - y) + y * y * (3.0 - 2.0 * y) - e * y * y * (1.0 - y));
    t = x > 1.0 ? L - b0 - g : b0 + g;
  }
  // only the last half square gives a little of its length to the corner, so the waves beside it stay upright
  {
    const float D1 = 0.5;
    bool flip = box.y > box.x;
    vec2 c = flip ? box.yx : box;
    float r = c.y > 0.0 ? length(c) : c.x,
          far = r * (0.785398 - (c.y > 0.0 ? atan(c.y, c.x) : 0.0)) + max(-c.y, 0.0),
          S = r * 0.785398 + D1,
          T = A + D1,
          k = far / S,
          e = c.y <= -D1 ? A - c.y : T * (k + (S / T - 1.0) * (k * k * k - k * k));
    t = mix(t, 0.5 * L + (flip ? e : -e), 0.4);
  }
  return q.y >= 0.0 ? (q.x >= 0.0 ? t : 2.0 * L - t) : (q.x < 0.0 ? 2.0 * L + t : 4.0 * L - t);
}
${SPECTRUM[skin.value === 22 ? GLOOM : RIFT]}
// the colour of the pieces as a light: the same hue, dark ones only a little brighter
vec3 lamp1(vec3 c) {
  float hi = max(c.r, max(c.g, c.b));
  return c * mix(1.0, 0.85 / max(hi, 0.05), 0.7 * smoothstep(0.02, 0.2, hi));
}
// how far to the nearest bar of a hemp-leaf lattice
float lattice1(vec2 m) {
  vec2 p = m * 3.4641, sk = vec2(p.x - p.y * 0.57735, p.y * 1.1547), f = fract(sk);
  vec3 ba = f.x + f.y < 1.0 ? vec3(1.0 - f.x - f.y, f) : vec3(f.x + f.y - 1.0, 1.0 - f);
  float lo = min(ba.x, min(ba.y, ba.z)), hi = max(ba.x, max(ba.y, ba.z));
  return min(lo * 0.866, (1.0 - lo * 2.0 - hi) * 0.5) / 3.4641;
}
// real walnut
vec3 plank1(vec2 p, float s1) {
  vec2 u = p * vec2(0.36, 0.5) + vec2(h3(vec3(s1, 2.0, 3.0)), h3(vec3(s1, 5.0, 7.0)));
  vec3 m = max(textureLod(waves, vec2(0.5), 10.0).rgb, vec3(0.004));
  return textureGrad(waves, u, dFdx(p) * vec2(0.36, 0.5), dFdy(p) * vec2(0.36, 0.5)).rgb / m;
}
// a big soft window mirrored in polished stone
float sheen(vec3 V, vec2 tilt) {
  vec3 R = reflect(-V, normalize(vec3(tilt.x, 1.0, tilt.y)));
  float a = dot(R.xz / max(R.y, 0.2), vec2(0.8, 0.6));
  return smoothstep(-0.75, 0.05, a) * smoothstep(0.75, 0.05, a) * (0.35 + 0.65 * pow(1.0 - saturate(V.y), 1.5));
}
float high1(vec2 uv, vec2 gx, vec2 gy) {
  vec4 t = textureGrad(scan, uv, gx, gy);
  return skin == 7 ? t.g : t.a;
}
// walk down the line of sight until it meets the stone: near things cover what lies behind them
vec3 dig(vec2 uv, vec2 go, vec2 gx, vec2 gy) {
  float level = 1.0, was = 1.0, h = high1(uv, gx, gy), before = h;
  vec2 d = go / 14.0;
  for (int i = 0; i < 14; i++) {
    if (h >= level) break;
    was = level;
    before = h;
    level -= 1.0 / 14.0;
    uv += d;
    h = high1(uv, gx, gy);
  }
  float t = clamp((h - level) / (h - level + was - before + 0.00001), 0.0, 1.0);
  return vec3(uv - d * t, h);
}
// does something higher stand in the light
float shaded1(vec2 uv, float h, vec2 to, vec2 gx, vec2 gy) {
  float s1 = 1.0;
  for (int i = 1; i < 6; i++) {
    float up = h + (1.0 - h) * float(i) / 6.0;
    s1 = min(s1, 1.0 - 3.0 * (high1(uv + to * (up - h), gx, gy) - up));
  }
  return clamp(s1, 0.0, 1.0);
}
vec2 leanof(vec2 uv, vec2 gx, vec2 gy, float e) {
  float h = high1(uv, gx, gy);
  return vec2(high1(uv + vec2(e, 0.0), gx, gy), high1(uv + vec2(0.0, e), gx, gy)) - h;
}
float mask1(int i, vec2 uv, float soft1) {
  float w = max(max(length(dFdx(uv)), length(dFdy(uv))), soft1);
  vec4 t = textureGrad(scan, uv, vec2(w, 0.0), vec2(0.0, w));
  return i == 3 ? t.a : pow(i == 0 ? t.r : i == 1 ? t.g : t.b, 0.4545);
}
float ridge(vec3 p, float sharp) {
  return pow(1.0 - abs(2.0 * n3(p) - 1.0), sharp);
}
// how far outside the playing field
float outward(vec2 q) {
  vec2 b = abs(q) - (room.x - room.y);
  return length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - room.y;
}
// the round corner of the field: xy = the way out, z = how far to its edge. Everywhere else z is far away. So the corner gets the same edge as the straight sides
vec3 corner(vec2 q) {
  vec2 c = abs(q) - (room.x - room.y);
  return min(c.x, c.y) > 0.0 ? vec3(normalize(c) * sign(q), room.y - length(c)) : vec3(0.0, 0.0, 9.0);
}
// how far along the border, once around the field, one smooth run through the corners: nothing changes at a diagonal
float contour(vec2 q) {
  float R = max(room.y, 0.05), s = room.x - R, qd = 1.5708 * R, L = 2.0 * s;
  vec2 c = abs(q) - s;
  if (c.x > 0.0 && c.y > 0.0) {
    if (q.y > 0.0) return q.x > 0.0 ? s + R * atan(c.x, c.y) : s + 3.0 * qd + 3.0 * L + R * atan(c.y, c.x);
    return q.x > 0.0 ? s + qd + L + R * atan(c.y, c.x) : s + 2.0 * qd + 2.0 * L + R * atan(c.x, c.y);
  }
  if (c.x <= 0.0 && c.y > 0.0) {
    if (q.y > 0.0) return q.x >= 0.0 ? q.x : s + 4.0 * qd + 3.0 * L + q.x + s;
    return s + 2.0 * qd + L + s - q.x;
  }
  return q.x > 0.0 ? s + qd + s - q.y : s + 3.0 * qd + 2.0 * L + q.y + s;
}
// a hard edge, as soft as one pixel
float cut(float at, float v) {
  float w = max(fwidth(v), 0.001);
  return smoothstep(at - w, at + w, v);
}
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#define FLOORSHADE
#endif
// r = veins of our crystal lab, g = a scan of real ice, b = the height of real snow
vec3 frozen(vec2 uv, vec2 dx, vec2 dy) {
  return sqrt(textureGrad(scan, uv, dx, dy).rgb);
}
// how high the snow lies, in squares
const float DEEP = 0.2;
// how far it is to the next square; the outer border of the field does not count
vec2 inner(vec2 cell, vec2 f) {
  vec2 g = f * (1.0 - f) * 1.4;
  g = mix(g, f, step(room.x - 1.5, cell));
  return mix(g, 1.0 - f, step(cell, vec2(0.5 - room.x)));
}
// height of the snow: big soft billows sculpted like a cloud, piled on every light square and running out over the ice
float heap(vec2 at, vec2 home, float mine, float blur) {
  vec2 near = clamp(at, 0.001 - room.x, room.x - 0.001), cell = floor(near), g = inner(cell, near - cell), c = abs(cell - home);
  float out1 = length(at - near),
        d = min(g.x * g.y / sqrt(dot(g, g) + 1e-5), mix(1.0, 0.34, smoothstep(0.0, 0.1, out1))) * (mod(c.x + c.y, 2.0) < 0.5 ? mine : -mine) - out1 * mix(1.5, 2.3, h3(vec3(cell, 6.0))),
        real = sqrt(textureLod(scan, at * 0.25, blur).b);
  return sqrt(smoothstep(-0.06, 0.22, d + (real - 0.5) * 0.13)) * (0.35 + 0.65 * real) * DEEP;
}
// light on the floor of a pool: one texture laid down twice, drifting two ways; only where both are bright does it stay
// Running water after three.js Water2 (flow map, two samples that take turns so the pull never shows) and Water (several wave sizes), MIT. The current here is worked out: it parts around every piece that stands in it
vec2 wave(vec2 uv) {
  return pow(texture2D(waves, uv).rg, vec2(0.4545)) * 2.0 - 1.0;
}
// which way the water runs, how foamy, how far the nearest piece is
vec4 current(vec2 q, float small) {
  vec2 run = vec2(1.0, 0.0);
  float foam = 0.0, near = 9.0;
  if (small > 0.5) return vec4(run, 0.0, 9.0);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 c = floor(q) + vec2(x, y);
    if (max(abs(c.x + 0.5), abs(c.y + 0.5)) > 4.0) continue;
    float f = texelFetch(feet, ivec2(c + 4.0), 0).r;
    if (f < 0.01) continue;
    vec2 d = q - c - 0.5;
    float r = length(d), s2 = max(r * r, 0.1);
    run -= f * 0.09 * vec2(d.x * d.x - d.y * d.y, 2.0 * d.x * d.y) / (s2 * s2);
    near = min(near, r + (1.0 - f));
    float wide = 0.13 + 0.16 * max(d.x, 0.0);
    foam = max(foam, f * max(smoothstep(0.43, 0.31, r) * (0.72 - 0.28 * d.x / max(r, 0.01)), 0.62 * smoothstep(0.0, 0.3, d.x) * smoothstep(1.05, 0.3, d.x) * exp(-d.y * d.y / (wide * wide))));
  }
  return vec4(clamp(run, -1.4, 1.4), foam, near);
}
${CANYON}// how much light arrives, 1 = as without water. Worked out live in water.js
vec3 caustic(vec2 uv) {
  return texture2D(web, uv).rgb;
}
float froth(vec2 uv) {
  return texture2D(web, uv).a;
}
// from our crystal lab (v0.8): flat cuts through the stone, three rounds, every piece leans its own way and flashes as you look around
float h1(float x) {
  return fract(sin(x * 12.71 + 3.117) * 43758.5453);
}
vec3 leaning(float s) {
  return normalize(vec3(h1(s), h1(s + 17.3), h1(s + 41.9)) - 0.4999);
}
vec3 mirrors(vec3 q, vec3 d, float id) {
  for (int r = 0; r < 3; r++) {
    float bits = 0.0;
    for (int i = 0; i < 3; i++) {
      float s = float(i) + id * 3.0 + float(r) * 50.0;
      bits += exp2(float(i)) * step(0.0, dot(q, leaning(s)) + (h1(s + 7.7) - 0.5) * 1.5);
    }
    id = floor(h1(id * 8.0 + bits + float(r) * 31.0) * 400.0);
  }
  float turn = 6.283 * h1(id + 0.3) + 2.5 * dot(d, leaning(id + 0.5));
  vec3 t = 0.5 + 0.5 * sin(turn + vec3(-0.14, 0.0, 0.14) * 1.4);
  return max(t * t * t - 0.1, 0.0) * 1.11;
}
`)
      .replace('#include <envmap_physical_pars_fragment>', `
#include <envmap_physical_pars_fragment>
#ifdef USE_ENVMAP
vec3 roomlight(vec3 d, float rough) {
  vec3 v = normalize((viewMatrix * vec4(d, 0.0)).xyz);
  return getIBLRadiance(v, v, rough);
}
#else
vec3 roomlight(vec3 d, float rough) {
  return vec3(0.4 + 0.4 * max(d.y, 0.0));
}
#endif
`)
      .replace('#include <roughnessmap_fragment>', `
#include <roughnessmap_fragment>
// polished stone is flat, rough things are not
vec2 q = vWhere;
vec3 lit = vec3(0.0), haze1 = vec3(0.0);
vec2 bump = vec2(0.0);
float shiny = 0.0, uneven = 0.0, mirror9 = 1.0;
if (fine > 0.0 && (skin == 0 || (skin == 11 && real.w < 0.5))) {
  vec3 g3 = texture2D(grain, q * 0.7).rgb - 0.5;
  uneven = skin == 0 ? 0.12 : real.w < -2.5 ? 1.0 : 0.6 * smoothstep(0.26, 0.45, real.z);
  bump += g3.xy * 0.05 * fine * uneven;
  roughnessFactor = max(roughnessFactor + g3.z * 0.34 * fine * uneven, 0.04);
}
if (skin > 0) {
  vec2 square = floor(q);
  float one = h3(vec3(square, 3.0)), n = n3(vec3(q * 1.3, 1.0)) * 0.6 + n3(vec3(q * 3.1, 5.0)) * 0.4;
  vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  ${SKINS}
}
`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = max(metalnessFactor, shiny);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, bump.y, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= mirror9 * (1.0 + 1.1 * pow(1.0 - min(roughnessFactor, 1.0), 2.0));') // the room in the water: the same room the pieces reflect, a little stronger on the glossy boards so their reflection is not dead
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += lit;')
  }
  return [m, skin]
}
