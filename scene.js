// The 3D board: tiles, pieces, camera, picking. Knows nothing about rooms or rules beyond the board layout.
import * as T from './lib/three.module.min.js'
import { flare, FLARE, strike, isKit } from './vfx.js'
import { falling } from './drop.js'
import { BOARDS } from './stuff.js'
import { boardFor, MODES, HEXAGON } from './rules.js'
import { RAINBOW } from './colors.js'
import { TAPE, columns, idle, write } from './ticker.js'

const G = 1.618
const THEMES = { // the board, the page behind it, and the lobby floor (tile, tile2: its two squares)
  light: { light: '#e6e9ef', dark: '#a3adbc', lane: '#bdc5d1', lane2: '#cad1db', frame: '#66728a', shade: '#39415a', bounce: '#e8edf5', stone: '#8d939e', back: '#dfe3ea', page: '#ffffff', tile: '#ffffff', tile2: '#b4bfd0', gain: [1.075, 1.095, 1.12], sun: 2.1, sky: 0.72 },
  dark: { light: '#747e92', dark: '#485164', lane: '#586175', lane2: '#616b80', frame: '#2c3341', shade: '#05070b', bounce: '#8f9ab0', stone: '#666d7b', back: '#171b24', page: '#12151c', tile: '#1c212c', tile2: '#303850', gain: [1, 1, 1], sun: 1.75, sky: 0.6 },
}
const LOOK = { ...THEMES.light }
const between = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((v, i) => between(v, b[i], k)) : '#' + [1, 3, 5].map(i => Math.round(between(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('')
const lookAt = k => { for (const n in LOOK) LOOK[n] = between(THEMES.light[n], THEMES.dark[n], k) } // 0 day, 1 night, and everything between

// ---------- shapes ----------
function rounded(points, r, steps = 12) { // rounds every corner of an open or closed outline
  const out = []
  points.forEach((p, i) => {
    const a = points[i - 1], b = points[i + 1], rad = p[2] ?? r
    if (!a || !b || !rad) { out.push([p[0], p[1]]); return }
    const cut = q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(rad, d / 2) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] }
    const s = cut(a), e = cut(b)
    for (let n = 0; n <= steps; n++) { const t = n / steps, u = 1 - t; out.push([0, 1].map(k => u * u * s[k] + 2 * u * t * p[k] + t * t * e[k])) }
  })
  return out
}
function loopShape(pts, r) {
  const n = pts.length, wide = rounded([pts[n - 1], ...pts, pts[0]], r).slice(1, -1)
  return new T.Shape(wide.map(p => new T.Vector2(p[0], p[1])))
}
function smooth(geo, crease = 42) { // shares normals across faces that meet at a shallow angle, so curves stop showing their flat faces
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, faces = [], near = new Map()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), key = i => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4)
  const keys = Array.from({ length: n }, (_, i) => key(i)), min = Math.cos(crease * Math.PI / 180), out = new Float32Array(n * 3)
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a)
    const big = b.clone().cross(c); faces.push({ big, unit: big.clone().normalize() }) // big: longer for larger faces, so flat areas stay flat
    for (let k = 0; k < 3; k++) near.has(keys[i + k]) ? near.get(keys[i + k]).push(i / 3) : near.set(keys[i + k], [i / 3])
  }
  for (let i = 0; i < n; i++) {
    const me = faces[(i / 3) | 0].unit; a.set(0, 0, 0)
    for (const f of near.get(keys[i])) if (faces[f].unit.dot(me) > min) a.add(faces[f].big)
    a.normalize().toArray(out, i * 3)
  }
  g.setAttribute('normal', new T.BufferAttribute(out, 3))
  return g
}
function merge(list) {
  const parts = list.map(g => g.index ? g.toNonIndexed() : g), out = new T.BufferGeometry()
  for (const name of ['position', 'normal']) {
    const all = new Float32Array(parts.reduce((s, g) => s + g.attributes[name].array.length, 0))
    let at = 0
    for (const g of parts) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length }
    out.setAttribute(name, new T.BufferAttribute(all, 3))
  }
  return out
}
export { smooth, loopShape, candy }
const dream = { value: 0 } // the clock of the rainbow pieces
let relief = null // the pieces are simple shapes; this picture holds the fine direction of their surface, and in alpha how shaded each spot is
export async function loadShapes(file) { // made by bake.mjs: every piece is one closed skin. Older sets (versions/) have no picture and are finer instead
  const r = await fetch(new URL(file, import.meta.url)); if (!r.ok) throw Error(file + ' ' + r.status)
  const buf = await r.arrayBuffer(), S = {}, simple = /(^|\/)pieces\.bin$/.test(file); let at = 0
  for (const k of 'pnbrqk') {
    const [n, m] = new Uint32Array(buf, at, 2), g = new T.BufferGeometry(), color = new Float32Array(n * 3).fill(1); at += 8
    const pos = Float32Array.from(new Int16Array(buf, at, n * 3), v => v / 8192), wide = simple ? 3 : 4; at += (n * 3 + n % 2) * 2
    const nor = new Int16Array(buf, at, n * wide), normal = new Float32Array(n * 3); at += (n * wide + n * wide % 2) * 2
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, Math.max(0, pos[i * 3 + 1] / 0.38))
      for (let a = 0; a < 3; a++) { normal[i * 3 + a] = nor[i * wide + a] / 32767; if (!simple) color[i * 3 + a] = (0.62 + 0.38 * t * t * (3 - 2 * t)) * (0.8 + 0.2 * nor[i * 4 + 3] / 32767) }
    }
    if (simple) { g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(buf, at, n * 2).slice(), 2, true)); at += n * 4 }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3)); g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at, m).slice(), 1)); at += (m + m % 2) * 2; S[k] = g
  }
  return S
}
async function loadRelief() {
  const r = await fetch(new URL('./pieces.webp', import.meta.url)); if (!r.ok) throw Error('pieces.webp ' + r.status)
  const t = new T.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t
}
const skinned = m => { m.normalMap = relief; m.normalMapType = T.ObjectSpaceNormalMap; return m }
let SHAPES; [SHAPES, relief] = await Promise.all([loadShapes('./pieces.bin'), loadRelief()])
export const phone = matchMedia('(pointer: coarse)').matches
const bounces = { value: [new T.Color(LOOK.bounce), new T.Color(LOOK.bounce)] }, feels = { value: [0, 0] }, tints = { value: Array.from({ length: 4 }, () => new T.Color(1, 1, 1)) } // tints: the colour each square throws up: far light, far dark, near light, near dark. light from the board, for the far and the near half. feels: how strongly its colour shows on the pieces
const NOISE = `float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 rainbow(float h) { vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return c * c * (3.0 - 2.0 * c); }
#define HUE(c) fract(0.56 + tick * 0.013 + 1.15 * (n3(vec3((c) * 0.2 + vec2(tick * 0.035, 0.0), tick * 0.06)) - 0.45) + 0.1 * (h3(vec3(floor(c), 3.0)) - 0.5))
#define GLOW(h) (rainbow(h) * mix(1.0, 0.62 / (0.18 + dot(rainbow(h), vec3(0.25, 0.62, 0.13))), 0.5) + vec3(0.02, 0.05, 0.07))
` // GLOW: yellow is not allowed to outshine blue
const DANCE = 'for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) { float d = distance(tile, beats[i].xy), front = d - beats[i].z * 3.6, w1 = (front > 0.0 ? exp(-front * front * 3.0) : exp(front * 0.5)) * exp(-d * 0.13); wave += rainbow(0.92 - front * 0.17) * w1; hit += w1; } hit = min(hit, 1.0);'
const underfoot = { value: [0, 0] }, party = { value: null } // the dance floor lights the pieces: one picture of eight by eight dots with the colour of every square right now, which each piece reads where it stands
const upside = { value: 0 } // above 0 while the reflection is drawn: how far up it reaches
export const fine = { value: 1 }, grain = { value: new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) }; grain.value.needsUpdate = true // one small picture shared by the pieces and the plain boards: red and green a very fine unevenness, blue where the gloss is a little duller
fetch(new URL('./scans/grain.webp', import.meta.url)).then(r => r.blob()).then(createImageBitmap).then(b => { const t = new T.Texture(b); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; grain.value = t; fine.ready?.() }).catch(() => {})
function grounded(m) { // pieces know how high they are: light bounces up from the board, and reflections fade with height
  m.customProgramCacheKey = () => 'grounded'
  m.onBeforeCompile = p => {
    p.uniforms.upside = upside; p.uniforms.underfoot = underfoot; p.uniforms.party = party; p.uniforms.bounces = bounces; p.uniforms.feels = feels; p.uniforms.tints = tints; p.uniforms.fine = fine; p.uniforms.grain = grain
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vSide, vPale; varying vec3 vSpot, vFace; varying vec2 vStand;').replace('#include <project_vertex>', '#include <project_vertex>\n  vSpot = position; vFace = normal;\n  vec4 put = modelMatrix * vec4(transformed, 1.0); vHigh = abs(put.y); vStand = put.xz; vSide = smoothstep(-0.4, 0.4, put.z); vec2 foot = modelMatrix[3].xz * 3.14159265; vPale = smoothstep(-0.35, 0.35, sin(foot.x) * sin(foot.y));')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vSide, vPale; varying vec3 vSpot, vFace; varying vec2 vStand; uniform float underfoot[2]; uniform sampler2D party; uniform float fine; uniform sampler2D grain; uniform float upside; uniform vec3 bounces[2], tints[4]; uniform float feels[2];')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  vec2 peel = vec2(0.0); if (fine > 0.0 && upside < 0.5) { vec3 f3 = abs(vFace); f3 = pow(f3, vec3(4.0)); f3 /= f3.x + f3.y + f3.z; vec3 g3 = texture2D(grain, vSpot.zy * 1.6).rgb * f3.x + texture2D(grain, vSpot.xz * 1.6).rgb * f3.y + texture2D(grain, vSpot.xy * 1.6).rgb * f3.z; peel = (g3.xy - 0.5) * fine; roughnessFactor += (g3.z - 0.5) * 0.42 * fine; }`)
      .replace('#include <normal_fragment_maps>', '#ifdef USE_NORMALMAP_OBJECTSPACE\n  vec4 fine = texture2D(normalMap, vNormalMapUv); vec3 bend = (fine.xyz * 255.0 - 128.0) / 127.0;\n  normal = normalize(normal + normalMatrix * (bend * abs(bend) * 2.0)); diffuseColor.rgb *= fine.a;\n#endif')
      .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n  normal = normalize(normal + vec3(peel * 0.15, 0.0)); clearcoatNormal = normalize(normal - vec3(peel * 0.05, 0.0));\n#endif')
      .replace('#include <opaque_fragment>', `
  vec3 out9 = inverseTransformDirection(normal, viewMatrix), disco1 = vec3(0.0); float down = 0.5 - 0.5 * out9.y, lamp9 = mix(underfoot[0], underfoot[1], vSide), feel = mix(feels[0], feels[1], vSide), fall = exp(-vHigh * mix(1.9, 0.85, feel));
  vec3 from = mix(mix(tints[1], tints[0], vPale), mix(tints[3], tints[2], vPale), vSide), bounce = mix(mix(bounces[0], bounces[1], vSide), from, step(0.001, feel) * 0.7); // the colour of the square right under the piece
  if (lamp9 > 0.001) { disco1 = texture2D(party, (vStand + out9.xz * 0.9) / 8.0 + 0.5).rgb; bounce = disco1 * 1.3; } // each side of a piece takes the light of the squares it faces
  outgoingLight *= mix(vec3(1.0), bounce * 1.1, feel * 0.85 * fall * (0.4 + 0.6 * down)); // the foot of a piece takes on the colour of the board
  outgoingLight += mix(diffuseColor.rgb, vec3(1.0), feel * 0.6) * bounce * down * mix(down, 1.0, feel * 0.5) * fall * (0.75 + feel * 0.95);
  { float box = 1.0 - smoothstep(0.0, 0.85, vHigh); box *= box; outgoingLight = mix(outgoingLight, outgoingLight * bounce * 1.25 + bounce * 0.16, feel * 0.62 * box); } // a soft box of that light around the foot, fading out upwards
  outgoingLight += lamp9 * disco1 * (diffuseColor.rgb * 0.75 + 0.13) * exp(-vHigh * 0.75) * (0.3 + 0.7 * down);
  #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (upside > 0.5) { float k = clamp(1.0 - vHigh / (0.9 * upside), 0.0, 1.0); gl_FragColor *= k * k; }')
  }
  return m
}
function candy(color, fx, bare) { // bare: a shape without the baked picture // fx: a taken piece, which flashes and then crumbles away in small cubes // glossy coat, plus a soft glow of its own colour along the edges
  const rain = color === RAINBOW, m = grounded(new T.MeshPhysicalMaterial({ color: rain ? '#ffffff' : color, vertexColors: true, roughness: rain ? 0.16 : 0.3, clearcoat: 1, clearcoatRoughness: rain ? 0.03 : 0.07 })), base = m.onBeforeCompile
  if (!bare) skinned(m)
  m.customProgramCacheKey = () => 'candy'
  if (fx) m.customProgramCacheKey = () => 'crumble'
  if (rain) { m.userData.rain = true; m.customProgramCacheKey = () => fx ? 'raincrumble' : 'rain' }
  m.onBeforeCompile = p => {
    base(p)
    if (rain) { // not paint: you look through a clear skin into light that drifts inside. Worked out from the place in space, so nothing pinches at the top, and each piece shows another part of the same sky
      p.uniforms.dream = dream; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye, vSky;').replace('#include <project_vertex>', '#include <project_vertex>\n  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position; vSky = modelMatrix[3].xyz * vec3(0.37, 0.2, 0.53);')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vEye, vSky; uniform float dream; uniform mat4 modelMatrix; vec3 dreamlight;
vec3 spectrum(float h) { return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.67, 0.33))); }
float spark(vec3 p) { vec3 c = floor(p), f = fract(p) - 0.5; vec3 h = fract(sin(vec3(dot(c, vec3(12.99, 78.23, 37.72)), dot(c, vec3(39.35, 11.14, 83.16)), dot(c, vec3(73.16, 52.24, 9.15)))) * 43758.55); return step(0.72, h.x) * smoothstep(0.16, 0.0, length(f - (h - 0.5) * 0.6)) * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(dream * (1.0 + 2.0 * h.y) + h.z * 40.0), 3.0)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb = vec3(0.07, 0.05, 0.13);`)
        .replace('#include <opaque_fragment>', `  { vec3 N1 = normalize(inverseTransformDirection(normal, viewMatrix) * mat3(modelMatrix)), V1 = normalize(vEye), ray = refract(-V1, N1, 0.68); float t1 = dream * 0.3, facing = saturate(dot(N1, V1)); vec3 deep1 = vec3(0.0), soft1 = vec3(0.0);
    for (int i = 0; i < 6; i++) { float d1 = 0.03 + 0.085 * float(i); vec3 s = (vSpot + ray * d1) * 1.75 + vSky; s += 0.42 * sin(s.yzx * 2.1 + t1 * vec3(1.0, 1.3, 0.8)); s += 0.2 * sin(s.zxy * 4.3 - t1 * vec3(1.7, 1.1, 1.4)); float f1 = dot(sin(s * 2.0), cos(s.zxy * 1.6)), veil = pow(0.5 + 0.5 * sin(f1 * 4.4 + t1), 4.0); vec3 hue1 = spectrum(f1 * 0.3 + s.y * 0.24 + t1 * 0.35 + 0.05 * float(i)); deep1 += hue1 * veil * (1.0 - 0.11 * float(i)); soft1 += hue1; }
    vec3 film = spectrum(facing * 1.5 + 0.35 * vSpot.y + 0.3 * vSpot.x + t1 * 0.5); float rim1 = pow(1.0 - facing, 2.2); soft1 /= 6.0;
    vec3 star1 = vec3(spark((vSpot + ray * 0.12) * 9.0 + vSky * 7.0) + 0.8 * spark((vSpot + ray * 0.3) * 13.0 + vSky * 5.0));
    dreamlight = soft1 * soft1 * 0.42 + deep1 * 0.4 + film * rim1 * 1.25 + vec3(0.85, 0.9, 1.0) * rim1 * rim1 * 0.6 + star1 * 1.7; outgoingLight += dreamlight; }
#include <opaque_fragment>`) }
    if (fx) {
      Object.assign(p.uniforms, fx)
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position;')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float cut, flash; uniform vec3 glow;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 cube = floor(vAt * 13.0 + 0.5);\n  if (fract(sin(dot(cube, vec3(12.99, 78.23, 37.72))) * 43758.55) * 0.7 + (1.0 - vAt.y / 1.5) * 0.3 < cut) discard;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, glow, flash);')
    }
    p.fragmentShader = p.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6) * 0.22;')
  }
  return m
}

export function createScene(canvas, on) { // on: { tap(cell or -1), grab(cell) -> bool, drop(cell), frame(), sound(name, piece) }
  const gl = new T.WebGLRenderer({ canvas, antialias: true, stencil: true })
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1
  gl.shadowMap.enabled = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(); scene.background = new T.Color(LOOK.back)
  const cam = new T.PerspectiveCamera(32, 1, 1, 120)
  { // soft studio: a bright ceiling panel and two side panels, only for reflections and fill
    const room = new T.Scene(), box = (c, k, s, p) => { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...p); room.add(m) }
    box('#c9d0dc', 0.62, [40, 40, 40], [0, 0, 0]); box('#ffffff', 5, [14, 0.2, 10], [0, 16, 0]); box('#ffffff', 2.4, [0.2, 9, 14], [-17, 5, 0]); box('#dfe8ff', 1.6, [14, 8, 0.2], [2, 4, -17])
    const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, 0.03).texture; pm.dispose()
    scene.environmentIntensity = 0.72
  }
  const sun = new T.DirectionalLight('#fff6ea', 2.1); sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 })
  sun.position.set(-8, 19, 7); scene.add(sun)

  const shapes = { ...SHAPES }, world = new T.Group(), marks = new T.Group(), pieces = new Map()
  scene.add(world, marks)
  let board, mode, mats = [], colors = [], seat = 0, dirty = true, grabbed = null
  // selected piece: the same shape, a hair fatter, showing only its back faces = a thin outline
  const line = new T.MeshBasicMaterial({ color: '#ffffff', side: T.BackSide, toneMapped: false, transparent: true, opacity: 0.8, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc })
  line.onBeforeCompile = p => { p.vertexShader = p.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.024;') }
  const outline = new T.Mesh(shapes.p, line)
  const inside = new T.Mesh(shapes.p, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp }))
  inside.renderOrder = 1; outline.renderOrder = 2 // the piece masks itself, so only the outer edge is drawn
  outline.raycast = inside.raycast = () => {}
  const ringShape = new T.RingGeometry(0.42, 0.455, 64).rotateX(-Math.PI / 2)
  let own = -1, ringMat = null
  const late = new T.Scene(), lateKey = new T.DirectionalLight(0xffffff, 2.6); lateKey.position.set(-4, 8, 4); late.add(new T.HemisphereLight(0xe7efff, 0x263457, 1.7), lateKey) // the effects from the kits, with the light they were made in
  function plainly(fn) { const was = [gl.autoClear, gl.toneMapping, gl.shadowMap.needsUpdate]; gl.autoClear = false; gl.toneMapping = T.NoToneMapping; gl.shadowMap.needsUpdate = false; try { return fn() } finally { [gl.autoClear, gl.toneMapping, gl.shadowMap.needsUpdate] = was } }
  const lateShow = () => { if (late.children.length > 2) plainly(() => gl.render(late, cam)) } // over the finished picture, so our own glow and contrast do not touch their colours; the pieces still cover them
  const kept = new Map() // one of each stays alive, so its programs do: without it every capture would build them again and stutter
  function prime(kind) {
    if (!shapes.p) return
    if (!kept.has('')) { // the plain way to go: the piece that flashes, and its chips
      const g = new T.Group(), a = new T.Mesh(shapes.p, candy('#ffffff', { cut: { value: 0 }, flash: { value: 1 }, glow: { value: new T.Color('#fff') } })); a.receiveShadow = true; g.add(a, new T.InstancedMesh(chip, new T.MeshStandardMaterial({ roughness: 0.4 }), 1), strike('blast', 0, 0).group, flare(0, 0).group); kept.set('', g) // with the older effects and Ember's little fire
      const build = to => { gl.setRenderTarget(to); try { return gl.compileAsync(g, cam, scene) } finally { gl.setRenderTarget(null) } }
      build(null).then(() => build(glass)).catch(() => {})
    }
    if (!isKit(kind) || kept.has(kind)) return
    const s = strike(kind, 0, 0, 1), room = new T.Scene(), small = new T.WebGLRenderTarget(32, 32); kept.set(kind, s); s.attach?.(new T.Mesh(shapes.p, new T.MeshBasicMaterial()), 0, 0); s.tick(0.3)
    for (const o of late.children.slice(0, 2)) room.add(o.clone()); room.add(s.group)
    const build = to => plainly(() => { gl.setRenderTarget(to); try { return gl.compileAsync(room, cam) } finally { gl.setRenderTarget(null) } })
    build(null).then(() => { room.children.filter(o => o.isLight).forEach(o => o.removeFromParent()); return build(small) }) // their glow is drawn without lamps, which is another program
      .then(() => { plainly(() => { gl.setRenderTarget(small); gl.render(room, cam); gl.setRenderTarget(null) }); small.dispose(); dirty = true }).catch(() => {})
  }
  const strikes = new T.Group(); scene.add(strikes); let alive = false, lived = 0 // alive: the board moves by itself
  const chip = new T.BoxGeometry(0.075, 0.075, 0.075)
  const stone = skinned(grounded(new T.MeshPhysicalMaterial({ color: LOOK.stone, roughness: 0.75, vertexColors: true })))

  // soft reflection: the pieces are drawn once more upside down, and the board shows that picture faintly
  const army = new T.Group(), glass = new T.WebGLRenderTarget(4, 4, { samples: 4, type: T.HalfFloatType }), mirror = { on: { value: 1 }, shot: { value: glass.texture }, area: { value: new T.Vector2(1, 1) } }
  scene.add(army)

  const opening = { value: new T.Vector4(0, 0, 99, 1) } // how far the board has unfolded: around which spot, how many squares, 1 = square by square
  function mirrored(m) {
    m.onBeforeCompile = p => {
      Object.assign(p.uniforms, mirror, { opening })
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <project_vertex>', '#include <project_vertex>\n  vFloor = (modelMatrix * vec4(transformed, 1.0)).xz;')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor; uniform vec4 opening;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (opening.z < 40.0) { vec2 mid = floor(vFloor) + 0.5, off = abs(vFloor - mid); if (opening.w > 0.5 ? max(off.x, off.y) > 0.5 * clamp((opening.z - distance(mid, opening.xy)) * 0.8, 0.0, 1.0) : distance(vFloor, opening.xy) > opening.z) discard; }')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float on; uniform sampler2D shot; uniform vec2 area;')
        .replace('#include <opaque_fragment>', `
  if (on > 0.5) {
  vec4 seen = vec4(0.0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + 0.5) * 0.0008; seen += texture2D(shot, gl_FragCoord.xy / area + vec2(cos(a) * area.y / area.x, sin(a)) * r); }
  seen /= 12.0;
  float strength = 0.34 + 0.3 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
  outgoingLight = outgoingLight * (1.0 - seen.a * strength) + seen.rgb * strength;
  }
  #include <opaque_fragment>`)
    }
    return m
  }
  function reflect() {
    const back = scene.background, others = [world, splash, marks, danger, looking, arrows, signsUp, spots, outline, inside, strikes]
    others.forEach(o => o.visible = false); scene.background = null; army.scale.y = -1; upside.value = mode === 'hall' ? 1.6 : 1; const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false
    gl.setRenderTarget(glass); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null)
    others.forEach(o => o.visible = true); scene.background = back; army.scale.y = 1; upside.value = 0; gl.shadowMap.needsUpdate = due
  }
  // contact shadow: one wide, soft spot under every piece
  const soft = (() => {
    const n = 64, d = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 31.5, k = r >= 1 ? 0 : Math.exp(-r * r * 3.2) * (1 - r * r) ** 2; d.set([255, 255, 255, 255 * k], i * 4) }
    const t = new T.DataTexture(d, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t
  })()
  const footing = (() => { // the wide spot, and a small darker line right where the foot meets the board
    const n = 128, d = new Uint8Array(n * n * 4), mid = (n - 1) / 2
    for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - mid, Math.floor(i / n) - mid) / mid, wide = r >= 1 ? 0 : 0.42 * Math.exp(-r * r * 3.2) * (1 - r * r) ** 2, tight = r >= 1 ? 0 : 0.26 * Math.exp(-((Math.max(0, r - 0.4) / 0.1) ** 1.5)); d.set([255, 255, 255, 255 * (1 - (1 - wide) * (1 - tight))], i * 4) }
    const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
  })()
  const spots = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: footing, transparent: true, depthWrite: false, toneMapped: false }), 80)
  spots.frustumCulled = false; spots.renderOrder = -1; scene.add(spots)
  const auras = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { dream }, vertexShader: 'uniform float dream; varying vec2 vA; varying vec3 vC; void main() { vA = uv * 2.0 - 1.0; vec4 c = instanceMatrix[3]; vC = 0.55 + 0.45 * cos(6.28318 * (dream * 0.1 + dot(c.xz, vec2(0.13, 0.21)) + 0.12 * dot(position.xz, vec2(1.0, 1.0)) + vec3(0.0, 0.67, 0.33))); gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vA; varying vec3 vC; void main() { float r = min(dot(vA, vA), 1.0); gl_FragColor = vec4(vC, 0.34 * exp(-r * 3.0) * (1.0 - r)); }' }), 80); auras.frustumCulled = false; auras.renderOrder = -0.5; auras.count = 0; scene.add(auras) // the light of the rainbow pieces on the board
  const dim = new T.Color(LOOK.shade), put = new T.Matrix4(), where = new T.Vector3(), wide = new T.Vector3(), still = new T.Quaternion()
  const wideOf = g => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.max.x } // how wide a piece stands
  const FOOT = { p: 1.5, n: 1.65, b: 1.62, r: 1.68, q: 1.74, k: 1.8 }
  function shade() {
    let n = 0
    for (const p of pieces.values()) {
      const up = Math.max(0, p.mesh.position.y), size = FOOT[p.k] * Math.max(0, 1 - up * 0.9) * (p.grow ?? 1)
      if (size < 0.02) continue
      put.compose(where.set(p.mesh.position.x, 0.003, p.mesh.position.z), still, wide.set(size, 1, size))
      spots.setMatrixAt(n, put); spots.setColorAt(n++, dim)
    }
    { let k = 0; for (const p of pieces.values()) { if (!p.mesh.material.userData.rain) continue; const s = 1.9 * Math.max(0, 1 - 0.6 * Math.max(0, p.mesh.position.y)) * (p.grow ?? 1); if (s < 0.02) continue; put.compose(where.set(p.mesh.position.x, 0.005, p.mesh.position.z), still, wide.set(s, 1, s)); auras.setMatrixAt(k++, put) } auras.count = k; auras.instanceMatrix.needsUpdate = true }
    spots.material.opacity = 1 - 0.6 * sheer; spots.count = n; spots.instanceMatrix.needsUpdate = true; if (spots.instanceColor) spots.instanceColor.needsUpdate = true
  }
  const polygon = (pts, inset, r) => {
    const c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length)
    return loopShape(pts.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), k = 1 - inset / d; return [c[0] + (p[0] - c[0]) * k, -(c[1] + (p[1] - c[1]) * k), p[2]] }), r)
  }
  const BEND = 1 / G ** 3 // outer corners of the field; the frame around it curves by this plus its own width, so both run parallel
  const pane = (c, inset, r) => polygon(c.pts.map((p, e) => c.outer?.[e] ? [...p, Math.max(BEND - inset, r)] : p), inset, r)
  function build(m, list) {
    const layout = boardFor(m), rebuilt = layout !== board
    mode = m; board = layout; colors = list; pools.clear(); scene.background.set(LOOK.back)
    mats.forEach(x => x.dispose())
    mats = list.map(c => candy(c)) // not map(candy): the index would arrive as fx
    for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
    own = -1; close = null; unhand()
    pieces.clear(); prepare(); paint()
    if (!rebuilt) return
    world.traverse(o => o.geometry?.dispose()); world.clear(); palms.length = hung.length = 0
    const uses = new Map(); for (const c of board.cells) for (const k of c.keys) uses.set(k, (uses.get(k) || 0) + 1)
    for (const c of board.cells) c.outer = c.keys.map(k => uses.get(k) === 1)
    const notches = [...uses].filter(([, n]) => n === 3).map(([k]) => { // an inner corner, filled with a small curve in the colour of the square diagonal to it
      const near = board.cells.filter(c => c.keys.includes(k)), p = near[0].pts[near[0].keys.indexOf(k)], R = BEND + 1 / G ** 2
      const d = [0, 1].map(a => near.reduce((s, c) => s + c.mid[a] - p[a], 0)), [x, y] = [p[0] - Math.sign(d[0]) * R, p[1] - Math.sign(d[1]) * R], s = new T.Shape()
      s.moveTo(p[0], -p[1]); s.lineTo(x, -p[1]); s.quadraticCurveTo(p[0], -p[1], p[0], -y); s.closePath()
      return { shape: s, dark: near.find(c => Math.abs(c.mid[0] - p[0] - d[0]) + Math.abs(c.mid[1] - p[1] - d[1]) < 0.01).dark }
    })
    const split = MODES[m].board === 'square' ? [0, 1] : [0] // two halves, far and near, each with its player's board
    for (const half of split) for (const dark of [false, true]) {
      const g = merge(board.cells.filter(c => c.dark === dark && (split.length < 2 || (c.mid[1] > 0 ? 1 : 0) === half)).map(c => new T.ShapeGeometry(pane(c, 0, 0))).concat(notches.filter(n => n.dark === dark).map(n => new T.ShapeGeometry(n.shape))))
      const fresh = new T.MeshStandardMaterial({ color: dark ? LOOK.dark : LOOK.light, roughness: 0.5 }), [mat, skin] = split.length > 1 ? dressed(fresh, dark ? 1 : 0) : [mirrored(fresh)], mesh = new T.Mesh(g.rotateX(-Math.PI / 2), mat)
      mesh.userData.half = half; mesh.userData.skin = skin
      mesh.userData.look = dark ? 'dark' : 'light'; mesh.receiveShadow = true; world.add(mesh)
    }
    if (MODES[m].board === 'tri' && !HEXAGON) { // the middle: nobody stands here, its lanes show which column leads into which
      const far = 8 / Math.sqrt(3), corner = i => { const t = Math.PI / 2 + i * Math.PI * 2 / 3; return [far * Math.cos(t), far * Math.sin(t), t] }, lay = (g, look, y) => { const o = new T.Mesh(g.rotateX(-Math.PI / 2).translate(0, y, 0), mirrored(new T.MeshStandardMaterial({ color: LOOK[look], roughness: 0.5 }))); o.userData.look = look; o.receiveShadow = true; world.add(o) }
      lay(new T.ShapeGeometry(new T.Shape([0, 1, 2].map(i => new T.Vector2(...corner(i).slice(0, 2))))), 'lane', -0.0015)
      for (let i = 0; i < 3; i++) for (let r = 0; r < 4; r++) { const [x, y, t] = corner(i), w = r === 3 ? 0 : 1 / G ** 8 / 2, from = t + Math.PI - Math.PI / 6
        lay(new T.RingGeometry(r, r + 1 - w, 48, 1, from, Math.PI / 3).translate(x, y, 0), r % 2 ? 'lane' : 'lane2', 0)
        lay(new T.RingGeometry(r + 1 - 1 / G ** 8, r + 1, 48, 1, from, Math.PI / 3).translate(x, y, 0), 'light', 0.001) }
    }
    const rim = e => { const a = 4 + e, b = 7 + e, h = 4 + 4 / Math.sqrt(3) + e, k = 8 + e / 0.866, turn = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]; return MODES[m].board === 'square' ? [[-a, -a], [a, -a], [a, a], [-a, a]] : MODES[m].board === 'cross'
      ? [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]
      : HEXAGON ? Array.from({ length: 6 }, (_, i) => turn(k, 0, i * Math.PI / 3))
      : [0, 1, 2].flatMap(i => [[-a, -h], [a, -h], [a, -a / Math.sqrt(3)]].map(p => turn(...p, i * Math.PI * 2 / 3))) }
    // One frame around one flat field, no steps or lines between them. All sizes come from the square (1):
    // width and corner radius 1/G^2, so the curve is concentric with the square corner of the field; thickness 1/G^3.
    const W = 1 / G ** 2, D = 1 / G ** 3, soft = 1 / G ** 6
    const slab = new T.Mesh(smooth(new T.ExtrudeGeometry(loopShape(rim(W - soft).map((p, i, l) => { const a = l.at(i - 1), b = l[(i + 1) % l.length]; return [...p, (p[0] - a[0]) * (b[1] - p[1]) > (p[1] - a[1]) * (b[0] - p[0]) ? BEND + W - soft : BEND + soft] }), W), { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 10 })).rotateX(-Math.PI / 2).translate(0, -0.003 - D - soft, 0), mirrored(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 })))
    slab.userData.look = 'frame'; slab.receiveShadow = slab.castShadow = true
    if (split.length > 1) { const other = slab.clone(); [slab, other].forEach((o, half) => { const [mat, skin] = dressed(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 }), 2); o.material = mat; o.userData = { look: 'frame', half, skin }; mat.userData.own.cutAt.value = half ? 1 : -1 }); world.add(other) }
    if (split.length > 1) for (const curb of [false, true]) for (const half of split) {
      const s = curb ? 0.034 : 0.021, wide = curb ? 0.004 : 0.16, gap = curb ? -0.01 : 0.034, O = 4 + W + wide - s, I = 4 + gap + s, R = BEND + W + wide - s, r = BEND + gap + s, z = s + (curb ? 0 : 0.0015), up = curb ? 0.09 : 0.1, low = -D - soft - 0.02, e = half ? -1 : 1
      const g = smooth(new T.ExtrudeGeometry(loopShape([[-O, e * z, 0], [-O, e * O, R], [O, e * O, R], [O, e * z, 0], [I, e * z, 0], [I, e * I, r], [-I, e * I, r], [-I, e * z, 0]], 0), { depth: up - low - 2 * s, bevelEnabled: true, bevelSize: s, bevelThickness: s, bevelSegments: 8 })).rotateX(-Math.PI / 2).translate(0, low + s, 0)
      const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), 2), o = new T.Mesh(g, mat); o.userData = { look: 'rail', half, skin, curb }; o.receiveShadow = o.castShadow = true; o.visible = false; world.add(o)
    }
    if (split.length > 1) for (const half of split) world.add(grass(half), lamps(half), rainfall(half), palmTrees(half), temple(half), petalfall(half))
    world.add(slab); paint() // the board floats: there is no table under it, so no shadow may ever fall outside it
  }

  // ---------- a small piece of every board, for the picker: two by two squares in a frame, with the very same surfaces ----------
  let mini = null; const shown = new Map()
  function previs(id, back) { // a picture, or null while its surface is still loading
    const key = id + back + night; if (shown.has(key)) return shown.get(key)
    const now = dusk; dusk = +night; lookAt(dusk); try { return portrait(id, back, key) } finally { dusk = now; lookAt(dusk) }
  }
  function portrait(id, back, key) {
    if (!mini) {
      const W = 0.3, D = 1 / G ** 3, soft = 0.05, R = 0.24, room = new T.Scene(), cam = new T.PerspectiveCamera(16.6, 1, 0.1, 40), lamp = sun.clone(); lamp.castShadow = false; lamp.position.set(-8, 15, 9); room.add(lamp); cam.up.set(0, 0, -1); cam.position.set(0, 8.92, 0); cam.lookAt(0, 0, 0)
      const parts = [0, 1].map(dark => [merge([[-1, -1], [0, 0], [-1, 0], [0, -1]].filter(([x, z]) => ((x + z) % 2 !== 0 ? 1 : 0) === dark).map(([x, z]) => new T.ShapeGeometry(loopShape([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(p => [...p, Math.abs(p[0]) + Math.abs(p[1]) === 2 ? R : 0]), 0)))), dark ? 'dark' : 'light', dark])
      const a = 1 + W - soft; parts.push([smooth(new T.ExtrudeGeometry(loopShape([[-a, -a], [a, -a], [a, a], [-a, a]], R + W - soft), { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 6 })).translate(0, 0, -0.003 - D - soft), 'frame', 2])
      for (const [g, look, deep] of parts) { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(g.rotateX(-Math.PI / 2), mat); mat.userData.own.room.value.set(1, R, 0, 1); o.userData = { look, skin, mini: true }; room.add(o) }
      room.environment = scene.environment; room.environmentRotation.set(1.15, 0, 0); mini = { room, cam, parts: room.children.filter(o => o.isMesh) }
    }
    const b = BOARDS[id], ready = mini.parts.map(o => put_on(o, b)).every(Boolean); if (!ready) return null
    const n = Math.min(264, gl.domElement.width, gl.domElement.height), k = gl.getPixelRatio(), hold = [mirror.on.value, clockwork.value, heat.value.z], c = document.createElement('canvas'); c.width = c.height = n
    mini.room.background = new T.Color(back); mini.room.environmentIntensity = LOOK.sky; mirror.on.value = 0; clockwork.value = 3; heat.value.z = 0; const team = teams.value.map(c => c.clone()); teams.value[0].set('#2f9fe8'); teams.value[1].set('#e04fd0'); page.value.set(LOOK.back)
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setViewport(0, 0, n / k, n / k); gl.setScissor(0, 0, n / k, n / k); gl.setScissorTest(true); gl.render(mini.room, mini.cam); gl.setScissorTest(false); c.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - n, n, n, 0, 0, n, n)
    gl.setViewport(0, 0, gl.domElement.width / k, gl.domElement.height / k); gl.shadowMap.needsUpdate = due; [mirror.on.value, clockwork.value, heat.value.z] = hold; teams.value.forEach((c, i) => c.copy(team[i])); dirty = true // the real picture is drawn again before anyone sees this one
    const url = c.toDataURL('image/webp', 0.92); shown.set(key, url); return url
  }

  // ---------- the hall: everyone's piece on one endless chess board, which fades away around them ----------
  let crowd = []
  const pools = new Map(), light = { pool: { value: Array.from({ length: 4 }, () => new T.Vector3()) }, tile: { value: new T.Color(LOOK.tile) }, tile2: { value: new T.Color(LOOK.tile2) }, gain: { value: new T.Vector3(...LOOK.gain) } } // pools: how far the board shows around each piece
  function hall(people, list, seed = 0) { // people: { s, k, group, x, z }: a square of their own, or one is worked out
    if (mode !== 'hall') {
      world.traverse(o => o.geometry?.dispose()); world.clear(); mode = 'hall'; close = null; pools.clear()
      for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
      unhand(); struck.forEach(s => s.end()); struck = []; alive = false
      bounces.value.forEach(b => b.set(LOOK.bounce).multiplyScalar(quality === 'high' ? 1 : 0)); feels.value.fill(0); pieces.clear(); own = -1; ended = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0)
      mats.forEach(x => x.dispose()); mats = list.map(c => candy(c)); colors = list; prepare(); crowd = []
      const floor = new T.Mesh(new T.CircleGeometry(24, 64).rotateX(-Math.PI / 2), endless(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, transparent: true })))
      floor.receiveShadow = true; world.add(floor); scene.background.set(LOOK.page); board = { cells: [], home: [], pawns: [] }; view.turn = view.to = 0
    } else if (colors.join() !== list.join()) recolor(list)
    crowd = people.map(p => ({ seed, ...p })); settle(false)
  }
  function settle(instant) { // works out where everyone stands; pieces that have to make room hop over
    const slim = rect.width < rect.height * 0.8, spots = [], now = performance.now(); let at = 0, z = 9
    crowd.forEach((p, i) => { // whole squares, scattered a little to the front and back, the same for everyone in the room
      if (i && p.group !== crowd[i - 1].group) at++
      let row = crowd.length < 2 ? 0 : (p.seed * 7 + p.s * 5 + (p.seed >> 3) * p.s) % 3 - 1; if (row === z) row = row === 1 ? -1 : row + 1
      z = row; spots.push(p.x !== undefined ? [p.x, p.z] : [at, row]); at += slim ? 1 : 2
    })
    board.cells = spots.map(([x, z]) => ({ mid: [x, z], pts: [[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x + 0.5, z + 0.5], [x - 0.5, z + 0.5]] }))
    const known = new Set(pieces.keys())
    crowd.forEach((c, i) => {
      const p = pieces.get(c.s), [x, z] = spots[i]; if (!p) return
      p.cell = i; if (Math.hypot(p.x - x, p.z - z) < 0.01) return
      p.x = x; p.z = z; if (instant || calm) { p.x0 = x; p.z0 = z; p.move = null; p.awake = true; p.sv += 0.01 } else jump(p, x, z, now)
    })
    setGame({ at: crowd.map(p => ({ id: p.s, s: p.s, k: p.k || 'k' })), alive: crowd.map(() => true).concat(true, true, true, true), last: null }, instant)
    crowd.forEach((c, i) => {
      const p = pieces.get(c.s); if (!known.has(c.s) && !calm && !instant) { p.y0 = 5; p.mesh.position.y = 5; p.move = { x: p.x, y: 5, z: p.z, t: now + i * 90, ms: 420, up: 0 } } // drops in
      if (!pools.has(c.s)) pools.set(c.s, { x: p.x, z: p.z, k: instant || calm ? 1 : 0 })
    })
    for (const s of pools.keys()) if (!pieces.has(s)) pools.delete(s)
    fit(); glide()
  }
  function glide() { // the lit part of the floor follows the pieces, and so does the camera
    let busy = false, i = 0
    for (const [s, l] of pools) {
      const p = pieces.get(s), dx = p.x - l.x, dz = p.z - l.z, dk = 1 - l.k
      if (Math.abs(dx) + Math.abs(dz) + dk < 0.004) { l.x = p.x; l.z = p.z; l.k = 1 } else { l.x += dx * 0.12; l.z += dz * 0.12; l.k += dk * 0.07; busy = true }
      light.pool.value[i++]?.set(l.x, l.z, l.k * (trip && !trip.landed ? s === trip.f?.s ? 1 - 0.4 * trip.k : 1 - trip.k : 1))
    }
    for (; i < 4; i++) light.pool.value[i].set(0, 0, 0)
    if (Math.abs(view.want - view.d) > 0.01) { view.d += (view.want - view.d) * 0.12; aim(); busy = true }
    if (busy) dirty = true
    return busy
  }
  function endless(m) {
    mirrored(m); const base = m.onBeforeCompile; m.customProgramCacheKey = () => 'endless'
    m.onBeforeCompile = p => {
      base(p); Object.assign(p.uniforms, light)
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWhere;').replace('#include <project_vertex>', '#include <project_vertex>\n  vWhere = transformed.xz;')
      p.fragmentShader = p.fragmentShader.replace('0.34 + 0.3 *', '0.5 + 0.3 *').replace('#include <common>', '#include <common>\nvarying vec2 vWhere; uniform vec3 pool[4], tile, tile2, gain;')
        .replace('#include <color_fragment>', `#include <color_fragment>
  float near = 0.0; for (int i = 0; i < 4; i++) { vec2 d = vWhere - pool[i].xy; float far = dot(d, d); near += pool[i].z * (0.62 * exp(-far / 9.0) + 0.38 / ((1.0 + far / 24.0) * (1.0 + far / 24.0))); }
  near = 1.0 - exp(-near * 1.7); near *= 1.0 - smoothstep(9.0, 21.0, length(vWhere - pool[0].xy)); float grit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5;
  vec2 q = vWhere + 0.5, w = max(fwidth(q), 0.0001), c = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w; // squares with soft edges at any distance
  diffuseColor.rgb = mix(tile, tile2, (0.5 - 0.5 * c.x * c.y) * near); diffuseColor.a *= clamp(near * near * (3.0 - 2.0 * near) * 1.12 + grit / 90.0 * step(0.004, near), 0.0, 1.0);`)
        .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb * gain, vec3(1.0)); // the lamp is warm, the page is white')
    }
    return m
  }
  // each half of the classic board belongs to a player and wears their board; other boards keep the plain look
  let burning = [false, false], wet = false, nextFlare = 0 // which halves throw a flare now and then; water shows foam around the pieces
  let night = false, dusk = 0, fade = null, halves = ['slate', 'slate']
  const near = s => board?.home?.[s] && board.cells[board.home[s][0]].mid[1] > 0 ? 1 : 0 // which half is theirs: 1 = towards the first player
  const classic = () => mode && mode !== 'hall' && MODES[mode].board === 'square'
  const pooled = b => b?.skin === 3 || b?.skin === 14 // boards you look down into through water
  const teams = { value: [new T.Color('#2f9fe8'), new T.Color('#b06cf0')] }, page = { value: new T.Color() }, sky = { value: new T.Vector4() } // sky: the daylight at the top of the screen, and one over its height in pixels. teams: the light under the Neon board, far and near player. page: the floor under a glass one
  const zenith = [new T.Color('#fbfdff'), new T.Color('#2c374b')], up1 = new T.Color()
  function paint() { // puts the right colours on everything that is not a piece
    lookAt(dusk); const high = quality === 'high', sides = classic() ? [halves[near(0) ? 1 : 0], halves[near(0) ? 0 : 1]].map(b => BOARDS[b]) : [null, null] // far, near
    sides.forEach((b, i) => { bounces.value[i].set(b?.feel ? b.bounce : LOOK.bounce).multiplyScalar(high ? 1 : 0); feels.value[i] = high && b ? b.feel * (b.skin === 3 ? 1 + 0.618 * dusk : 1) : 0; if (b) ['light', 'dark'].forEach((k, j) => { const c = tints.value[i * 2 + j].set(b.skin === 7 ? b.bounce : b.skin === 12 && colors.length > 1 ? colors[(near(0) === 1 ? 0 : 1) ^ i ? 0 : 1] : b[k]); c.multiplyScalar((b.skin === 3 ? 1 : 1 - 0.5 * dusk) / Math.max(0.3, c.r, c.g, c.b)) }) })
    underfoot.value = sides.map(b => high && b?.skin === 16 ? 0.5 + 0.12 * dusk : 0); shine()
    const same = sides[0] && sides[0] === sides[1], moves = b => pooled(b) || b?.skin === 7 || b?.skin > 14; alive = high && !calm && sides.some(moves); burning = high && !calm ? sides.map(b => b?.skin === 7) : [false, false]; sheer = high ? sides.filter(b => b?.skin === 10).length / 2 : 0; wet = sides.some(b => pooled(b) || b?.skin === 15 || b?.skin > 17); dancing = sides.some(b => b?.skin === 16 || b?.skin === 20 || pooled(b)); splash.visible = sides.some(pooled) && alive; { const was = pools3.join(); pools3 = sides.map(pooled); if (was !== pools3.join()) for (const p of pieces.values()) p.awake = true }
    page.value.set(LOOK.back); up1.copy(zenith[0]).lerp(zenith[1], dusk); sky.value.set(up1.r, up1.g, up1.b, 1 / gl.domElement.height)
    if (classic() && colors.length > 1) teams.value.forEach((c, i) => c.set(colors[near(0) === i ? 0 : 1]))
    sun.intensity = LOOK.sun; scene.environmentIntensity = LOOK.sky
    dim.set(LOOK.shade); stone.color.set(LOOK.stone); light.tile.value.set(LOOK.tile); light.tile2.value.set(LOOK.tile2); light.gain.value.set(...LOOK.gain); scene.background.set(mode === 'hall' ? LOOK.page : LOOK.back)
    lawns = sides.map(b => b?.skin === 15); towns = sides.map(b => b?.skin === 17); rios = sides.map(b => b?.skin === 18); sakuras = sides.map(b => b?.skin === 19); flame.uniforms.dusk1.value = dusk; halo.opacity = 0.16 + 0.5 * dusk; const green = sides.find(b => b?.skin === 15); if (green) ['light', 'dark'].forEach((k, i) => turfUse.pal.value[i].set(green[k]).multiplyScalar(1 - 0.5 * dusk))
    for (const o of world.children) { const u = o.userData; if (u.extra === 'lawn') { o.visible = lawns[u.half]; o.geometry.instanceCount = Math.round(o.geometry.userData.all * (high ? phone ? 0.6 : 1 : 0.45)) } else if (u.extra === 'town') o.visible = towns[u.half]; else if (u.extra === 'rio') o.visible = rios[u.half]; else if (u.extra === 'temple') o.visible = sakuras[u.half]; else if (u.extra === 'petals') o.visible = sakuras[u.half] && alive; else if (u.extra === 'rain') o.visible = towns[u.half] && alive }
    for (const o of world.children) if (o.userData.look) {
      const b = sides[o.userData.half]; if (o.userData.skin) o.material.userData.own.room.value.set(4, BEND, b && !same ? o.userData.half ? 1 : -1 : 0, 0)
      put_on(o, b)
    }
    shade(); dirty = true
  }
  function put_on(o, b) { // gives a light, dark or frame part the surface of a board
    const l = o.userData.look === 'frame' && o.userData.mini && b?.rail ? 'rail' : o.userData.look, m = o.material, plain = !b || b === BOARDS.slate; m.color.set((plain ? LOOK[l] : b[l]) || '#888888'); if (!plain) m.color.multiplyScalar(1 - 0.5 * dusk)
    if (l === 'rail') { o.visible = !!b?.rail && (o.userData.mini || o.userData.curb === pooled(b)); if (!b?.rail) return true }
    if (o.userData.skin) {
      const r = b?.real?.[['light', 'dark', 'frame', 'rail'].indexOf(l)], t = r && photo(r[0]), own = m.userData.own, was = o.userData.skin.value; o.userData.skin.value = r ? t ? b.skin === 6 || b.skin === 7 || b.skin > 15 || ((pooled(b) || b.skin > 14) && l !== 'frame' && l !== 'rail') ? b.skin : 11 : 0 : b && (l !== 'frame' || b.skin === 10 || b.skin === 12 || b.skin === 13) ? b.skin : 0
      if (was !== o.userData.skin.value) m.needsUpdate = true
      if (b.skin === 20) own.waves.value = ticker()
      if (b.skin === 19 && l === 'frame') wallmap.value = t
      if (pooled(b)) { own.web.value = nets(); own.waves.value = photo(b.skin === 14 ? 'waves' : 'splash') }
      if (t) { own.inlay.value.set(b.inlay || 0); own.vary.value = b.vary || 1; own.scan.value = t; own.real.value.set(r[1], r[2], r[3], r[4]) }
      if (b) ['light', 'dark'].forEach((k, i) => { own.pal.value[i].set(b[k]).multiplyScalar(1 - 0.5 * dusk) })
    }
    if (l === 'frame') { m.metalness = b?.metal || 0; m.roughness = b?.metal > 0.2 ? 0.32 : 0.5 }
    return !(b?.real || []).some(r => r && !scans[r[0]]) && (!pooled(b) || !!net && !!scans[b.skin === 14 ? 'waves' : 'splash'])
  }
  const setDark = (on, atOnce) => { night = on; if (!board || calm || atOnce) { dusk = +on; fade = null; paint() } else fade = { from: dusk, t: performance.now() }; dirty = true }
  function blendIn(now) { const k = Math.min(1, Math.max(0, now - fade.t) / 610); dusk = fade.from + (+night - fade.from) * (0.5 - 0.5 * Math.cos(Math.PI * k)); if (k === 1) fade = null; paint() } // in step with the page around it
  // A surface is made ready out of sight: its pictures are loaded and its program is compiled while the game runs on. Only then does the board change
  const readied = new Map(), ready = new Set()
  const warm = id => {
    if (!BOARDS[id]) return Promise.resolve(); if (readied.has(id)) return readied.get(id)
    const job = (async () => {
      const b = BOARDS[id], names = (b.real || []).filter(Boolean).map(r => r[0]); if (pooled(b)) names.push(b.skin === 14 ? 'waves' : 'splash'); names.forEach(photo); if (pooled(b)) nets(); await Promise.all(names.map(n => loads[n]).concat(pooled(b) ? loads.net : []))
      const g = new T.Group(); ['light', 'dark', 'frame'].forEach((look, deep) => { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(new T.PlaneGeometry(1, 1), mat); o.receiveShadow = true; o.userData = { look, skin }; put_on(o, b); g.add(o) })
      for (const n of names) if (scans[n]) { gl.initTexture(scans[n]); await new Promise(k => setTimeout(k)) }
      if (b.skin === 15) { const o = grass(1); o.visible = true; g.add(o) } if (b.skin === 19) { const o = temple(1), r = petalfall(1); o.visible = r.visible = true; g.add(o, r) } if (b.skin === 18) { const o = palmTrees(1); o.visible = true; g.add(o) } if (b.skin === 17) { const o = lamps(1), r = rainfall(1); o.visible = r.visible = true; g.add(o, r) }
      await gl.compileAsync(g, cam, scene); ready.add(id); return g // kept, so the program is kept
    })().catch(() => { ready.add(id) })
    readied.set(id, job); return job
  }
  let want = ''
  const setBoards = (b, swap = f => f()) => { const now = b.join(); if (now === want) return; want = now; const go = () => { if (want === now && halves.join() !== now) swap(() => { halves = b; paint() }) }; if (b.every(i => ready.has(i))) go(); else Promise.all(b.map(warm)).then(go) }
  // the surface of the special boards: 3 water, 4 cut crystal, 6 ice, 7 basalt with glowing cracks, 8 stormy blue stone, 9 night glass, 10 glass table, 12 neon, 13 jade, 11 a photographed surface
  const scans = {}, loads = {}
  const photo = name => { // loaded when a board first needs it
    if (scans[name] === undefined) { scans[name] = null; loads[name] = fetch(new URL('./scans/' + name + '.webp', import.meta.url)).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none' })).then(b => { const t = new T.Texture(b); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; scans[name] = t; paint() }).catch(() => {}) }
    return scans[name]
  }
  let tape = null; const ticker = () => { if (!tape) { const d = new Uint8Array(TAPE * 14); write(d, 0, idle); tape = new T.DataTexture(d, TAPE, 14, T.RedFormat); tape.needsUpdate = true } return tape }
  const tape1 = { value: new T.Vector3(idle.length, 1, 0) }, tape2 = { value: new T.Vector3(0, 0, 0) }; let line1 = null // tape1: length of both texts, how far the line has moved. tape2: how far the line has opened from the middle, and closed again; where its first letter stands
  const speak = (text, weight = 1) => { if (!halves.includes('helmets') || !alive) return; const now = performance.now(); if (line1 && weight < line1.weight && now - line1.t < line1.life * 1000) return
    const c = columns(text), long = Math.min(TAPE, c.length + 40); write(ticker().image.data, 1, c); tape.needsUpdate = true; line1 = { t: now, weight, life: Math.min(8.5, Math.max(4.5, 1.6 + c.length / 26)) }; tape1.value.set(idle.length, long, 0); tape2.value.set(0, 0, Math.round(c.length / 2)) }
  const talk = now => { if (!line1) return; const t = (now - line1.t) / 1000; tape1.value.z = Math.floor(Math.max(0, t - 1.6) * 13); tape2.value.x = t * 800; tape2.value.y = Math.max(0, t - line1.life) * 800; if (tape2.value.y > 1100) { line1 = null; tape2.value.set(0, 0, 0) } }
  let net = null // light on the floor of a pool: 32 pictures of one net that changes shape, in a loop
  const nets = () => {
    if (net === null) { net = false; loads.net = fetch(new URL('./scans/caustics.webp', import.meta.url)).then(r => r.blob()).then(createImageBitmap).then(b => { const c = document.createElement('canvas'), n = 256, all = new Uint8Array(n * n * 33 * 4); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0)
      for (let i = 0; i < 33; i++) all.set(g.getImageData(i % 8 * n, (i >> 3) * n, n, n).data, i * n * n * 4) // 32 moments of the light, then one picture of foam
      const t = new T.DataArrayTexture(all, n, n, 33); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; net = t; paint() }).catch(() => {}) }
    return net || null
  }
  const clockwork = { value: 0 }, heat = { value: new T.Vector3() } // heat: where a flare is about to come out, and how strongly it glows
  // where the pieces stand, for the foam around them: one number for each square
  const feet = new Uint8Array(64), feetMap = new T.DataTexture(feet, 8, 8, T.RedFormat), stood = new Float32Array(64)
  // The lawn's blades: one small tuft, drawn thousands of times in one go. The graphics card places, bends and colours them; nothing is computed here while playing
  const turfUse = { pal: { value: [new T.Color(), new T.Color()] }, paint1: { value: null }, night1: { value: 0 } }, painted = new Uint8Array(256), paintMap = new T.DataTexture(painted, 8, 8); turfUse.paint1.value = paintMap; paintMap.needsUpdate = true
  const turf = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.9 }); let lawns = [false, false], towns = [false, false], rios = [false, false]
  turf.onBeforeCompile = p => {
    Object.assign(p.uniforms, turfUse, { opening, tick: clockwork, feet: { value: feetMap } })
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 plot; attribute vec4 blade; uniform sampler2D feet, paint1; uniform vec3 pal[2]; uniform vec4 opening; uniform float tick; varying vec3 vBlade;
float r1(vec2 p) { return fract(sin(dot(p, vec2(12.71, 78.23))) * 43758.5453); }`)
      .replace('#include <beginnormal_vertex>', `vec2 cell = floor(plot.xy), off = plot.xy - cell - 0.5; float pale = 1.0 - mod(cell.x + cell.y, 2.0), c1 = cos(plot.z), s1 = sin(plot.z), up1 = blade.w; mat2 turn1 = mat2(c1, s1, -s1, c1);
  ivec2 at1 = ivec2(clamp(cell + 4.0, 0.0, 7.0)); float foot = texelFetch(feet, at1, 0).r, away = length(off), trod = foot * smoothstep(0.43, 0.3, away), grown = opening.z > 40.0 ? 1.0 : clamp((opening.z - distance(cell + 0.5, opening.xy)) * 0.8 - 0.6, 0.0, 1.0);
  float gust = sin(tick * 1.1 + plot.x * 1.3 + plot.y * 0.7) * 0.5 + sin(tick * 2.3 + plot.x * 2.9 - plot.y * 2.1) * 0.22; vec2 out1 = turn1 * vec2(blade.z, 0.0), bend = out1 * 0.5 + vec2(0.13 + 0.17 * gust, pale > 0.5 ? -0.34 : 0.34) + off / max(away, 0.05) * trod * 1.6;
  vec3 objectNormal = normalize(vec3(out1.x * 0.9 + bend.x * 0.3, 1.0, out1.y * 0.9 + bend.y * 0.3));`)
      .replace('#include <begin_vertex>', `float clump = r1(floor(plot.xy * 5.0 + 0.7 * sin(plot.yx * 7.0)) + 3.0), full = smoothstep(0.35, 0.95, clump); float tall = plot.w * (0.62 + 1.05 * full) * (1.0 - 0.8 * trod) * grown; vec2 root = plot.xy + turn1 * blade.xy * grown * (1.0 - 0.25 * up1); vec3 transformed = vec3(root.x + bend.x * up1 * up1 * tall, -0.004 + up1 * tall * (1.0 - 0.16 * up1), root.y + bend.y * up1 * up1 * tall);
  vec4 sign1 = texelFetch(paint1, at1, 0); float r2 = r1(plot.xy); vBlade = pal[pale > 0.5 ? 0 : 1] * mix(vec3(0.9, 1.0, 0.8), vec3(1.16, 1.06, 0.95), r2) * mix(0.36, 1.3, up1) * (0.8 + 0.34 * full) * (1.0 + 0.16 * gust * up1) * (1.0 - 0.5 * foot * smoothstep(0.58, 0.3, away)); vBlade = mix(vBlade, sign1.rgb * mix(0.4, 1.25, up1), sign1.a);`)
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;').replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // both sides of a blade are lit alike
  }
  const TUFTS = 13 // per side of a square
  function grass(half) {
    const at1 = [], place = [], idx = [], N = 6; let seed = 7 + half; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let b = 0; b < N; b++) { const t = (b + rnd() * 0.6) / N * 6.283, r = 0.012 + 0.026 * rnd(), w = 0.0075 + 0.0035 * rnd(), l = 0.72 + 0.28 * rnd(), x = Math.cos(t) * r, y = Math.sin(t) * r, n = at1.length / 4, lean = 0.4 + rnd() * 0.6, f = rnd() * 3.14, dx = Math.cos(f) * w, dy = Math.sin(f) * w
      at1.push(x - dx, y - dy, lean, 0, x + dx, y + dy, lean, 0, x - dx * 0.8, y - dy * 0.8, lean, l * 0.55, x + dx * 0.8, y + dy * 0.8, lean, l * 0.55, x, y, lean, l); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4) }
    for (let x = -4; x < 4; x++) for (let z = half ? 0 : -4; z < (half ? 4 : 0); z++) for (let i = 0; i < TUFTS; i++) for (let j = 0; j < TUFTS; j++) { const px = x + 0.035 + 0.93 * (i + rnd()) / TUFTS, pz = z + 0.035 + 0.93 * (j + rnd()) / TUFTS, cx = Math.abs(px) - 4 + BEND, cz = Math.abs(pz) - 4 + BEND; if (cx > 0 && cz > 0 && Math.hypot(cx, cz) > BEND - 0.05) continue; place.push([px, pz, rnd() * 6.283, 0.075 + 0.06 * rnd() ** 2]) }
    for (let i = place.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [place[i], place[j]] = [place[j], place[i]] } // shuffled: drawing only the first half of them thins the lawn evenly
    const g = new T.InstancedBufferGeometry(); g.setIndex(idx); g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 15), 3)); g.setAttribute('blade', new T.BufferAttribute(new Float32Array(at1), 4)); g.setAttribute('plot', new T.InstancedBufferAttribute(new Float32Array(place.flat()), 4)); g.userData.all = g.instanceCount = place.length
    const o = new T.Mesh(g, turf); o.frustumCulled = false; o.receiveShadow = true; o.raycast = () => {}; o.userData = { extra: 'lawn', half }; o.visible = false; return o
  }
  // Old Town: four old lanterns hang in the air over each half, two on each side, and the rain
  const iron = new T.MeshPhysicalMaterial({ color: '#31456b', transparent: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07 }), brass = new T.MeshPhysicalMaterial({ color: '#ffb21f', transparent: true, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.07 }), halo = new T.SpriteMaterial({ map: soft, color: '#ff9a35', transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }) // the glow lies over everything but is drawn before the lantern itself, so nothing cuts through it
  const flame = new T.ShaderMaterial({ transparent: true, toneMapped: false, uniforms: { tick: clockwork, dusk1: { value: 0 } }, vertexShader: 'varying vec3 at, eye1, n1; void main() { at = position; eye1 = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; n1 = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', // old glass with a flame behind it: bright where you look straight at the flame, amber towards the edges
    fragmentShader: 'uniform float tick, dusk1; varying vec3 at, eye1, n1; void main() { vec3 ray = normalize(at - eye1); vec2 r2 = ray.xz; float k = clamp(-dot(at.xz, r2) / max(dot(r2, r2), 0.05), 0.0, 0.6); vec3 near1 = at + ray * k; float sideways = near1.x * ray.z - near1.z * ray.x; sideways /= max(length(r2), 0.1); float up = (near1.y - 0.22) / 0.27, w = 0.085 * sqrt(max(up, 0.0)) * (1.0 - up) * 2.3, off = abs(sideways + 0.012 * sin(tick * 5.0 + up * 4.0) * up) - w; float drop = smoothstep(0.012, -0.012, off) * step(0.0, up) * step(up, 1.0), heart = smoothstep(0.012, -0.012, off + 0.03) * step(up, 0.62); float face = abs(dot(ray, normalize(n1))), high = smoothstep(0.02, 0.6, at.y); vec3 c = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.71, 0.2), smoothstep(0.15, 0.95, face)); c = mix(c, vec3(1.0, 0.86, 0.36), drop); c = mix(c, vec3(1.0, 0.98, 0.84), heart); c += vec3(0.9, 0.85, 0.7) * smoothstep(0.93, 0.975, dot(normalize(n1), normalize(vec3(-0.45, 0.62, 0.64)))) * 0.55; gl_FragColor = vec4(c, 1.0); }' })
  function fuse(list) { const g = new T.BufferGeometry(), flat = list.map(x => x.index ? x.toNonIndexed() : x); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { const all = new Float32Array(flat.reduce((t, x) => t + x.attributes[k].array.length, 0)); let i = 0; for (const x of flat) { all.set(x.attributes[k].array, i); i += x.attributes[k].array.length } g.setAttribute(k, new T.BufferAttribute(all, n)) } return g }
  const LAMPS = [1.55, 3.98], hung = []; let lantern = null // where they hang along the side
  function lamps(half) {
    if (!lantern) { const turned = (pts, n = 40) => { const c = new T.SplineCurve((pts[0][1] > pts.at(-1)[1] ? pts.reverse() : pts).map(p => new T.Vector2(...p))); return new T.LatheGeometry(c.getPoints(pts.length * 6).map(p => new T.Vector2(Math.max(0, p.x), p.y)), n) }, ribs = []
      for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2 + Math.PI / 4, c = new T.CatmullRomCurve3([[0.13, 0.07], [0.215, 0.16], [0.243, 0.3], [0.215, 0.44], [0.14, 0.53]].map(([r, y]) => new T.Vector3(Math.cos(t) * r, y, Math.sin(t) * r))); ribs.push(new T.TubeGeometry(c, 18, 0.024, 10)) }
      const cap = turned([[0, 0.7], [0.07, 0.695], [0.16, 0.655], [0.235, 0.58], [0.262, 0.525], [0.25, 0.492], [0.2, 0.482], [0.1, 0.49], [0, 0.49]]), foot = turned([[0, 0.115], [0.12, 0.115], [0.18, 0.095], [0.192, 0.06], [0.165, 0.02], [0.09, -0.015], [0, -0.022]])
      const trim = [new T.SphereGeometry(0.078, 28, 20).translate(0, 0.765, 0), new T.TorusGeometry(0.062, 0.022, 14, 32).rotateX(Math.PI / 2).translate(0, 0.7, 0), new T.TorusGeometry(0.176, 0.021, 14, 40).rotateX(Math.PI / 2).translate(0, 0.108, 0), new T.SphereGeometry(0.045, 20, 14).translate(0, -0.045, 0)]
      lantern = [[fuse([cap, foot, ...ribs]), iron], [fuse(trim), brass], [turned([[0.1, 0.08], [0.175, 0.13], [0.217, 0.22], [0.226, 0.3], [0.217, 0.38], [0.18, 0.47], [0.1, 0.52]]), flame]] }
    const all = new T.Group(); for (const side of [-1, 1]) LAMPS.forEach((z, i) => { const g = new T.Group(), glow = new T.Sprite(halo); for (const [geo, mat] of lantern) { const o = new T.Mesh(geo, mat); o.renderOrder = 4; g.add(o) } glow.renderOrder = 3; glow.position.y = 0.33; glow.scale.setScalar(1.9); g.add(glow); g.scale.setScalar(1.1); g.position.set(side * 4.12, 0.62, half ? z : -z); g.rotation.y = side * 0.3 + i; g.userData.n = [side, half ? z : -z, i]; hung.push(g); all.add(g) })
    all.traverse(o => { o.raycast = () => {} }); all.userData = { extra: 'town', half }; all.visible = false; return all
  }
  // Things that stand around a board. All share one material: soft gloss like the pieces, a fine grain, a light rim, and colours painted in code from the shape's own coordinates
  const lin = h => { const c = new T.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})` }
  function toy(name, look, code, move = '') {
    const m = new T.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.16, ...look }); m.customProgramCacheKey = () => 'toy' + name
    m.onBeforeCompile = p => { Object.assign(p.uniforms, { tick: clockwork, grain, dusk1: flame.uniforms.dusk1 })
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec3 vP, vF; uniform float tick;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vU = uv; vP = position; vF = normal; { ' + move + ' }')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vU; varying vec3 vP, vF; uniform float tick, dusk1; uniform sampler2D grain;
float h1(float x) { return fract(sin(x * 12.9898) * 43758.5453); } float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
vec3 rub(float s) { vec3 w = pow(abs(vF), vec3(4.0)); w /= w.x + w.y + w.z + 1e-4; return texture2D(grain, vP.zy * s).rgb * w.x + texture2D(grain, vP.xz * s).rgb * w.y + texture2D(grain, vP.xy * s).rgb * w.z; }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  float high = 0.0, gloss = 0.0; vec3 glow1 = vec3(0.0), skin1 = rub(1.7); { ' + code + ' }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + gloss + (skin1.b - 0.5) * 0.4, 0.06, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (dFdx(high) * r1 + dFdy(high) * r2)); normal = normalize(normal + vec3((skin1.xy - 0.5) * 0.16, 0.0)); }')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n  clearcoatNormal = normalize(mix(clearcoatNormal, normal, 0.6));\n#endif')
        .replace('#include <opaque_fragment>', 'outgoingLight += glow1 + diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6) * 0.3;\n  #include <opaque_fragment>') }
    return m }
  function weave(nu, nv, at, uv) { const pos = [], uvs = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); uvs.push(...uv(i / nu, j / nv)); if (i < nu && j < nv) { const n = j * (nu + 1) + i, k = n + nu + 1; idx.push(n, k, n + 1, n + 1, k, k + 1) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uvs), 2)); g.setIndex(idx); g.computeVertexNormals(); return g }
  const tag = (g, id) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, id + 0.5); return g }
  const spun = (pts, n = 40) => new T.LatheGeometry(new T.SplineCurve(pts.map(p => new T.Vector2(...p))).getPoints(pts.length * 5).map(p => new T.Vector2(Math.max(0, p.x), p.y)), n)
  const tube = (pts, r, n = 8, m = 20) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), m, r, n)
  function plump(w, h, d, r, x, y, z, id = 0) { const g = new T.BoxGeometry(1, 1, 1, 5, 5, 5).toNonIndexed(), p = g.attributes.position, o = g.attributes.normal, u = g.attributes.uv, v = new T.Vector3(); r = Math.min(r, w / 2, h / 2, d / 2); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const s = [Math.sign(v.x) * (w / 2 - r), Math.sign(v.y) * (h / 2 - r), Math.sign(v.z) * (d / 2 - r)]; v.normalize(); o.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, s[0] + v.x * r + x, s[1] + v.y * r + y, s[2] + v.z * r + z); u.setXY(i, id + 0.5, 0.5) } return g } // a block with soft round edges
  // Copacabana: fat little coconut palms. Nothing under them: the trunk fades in
  const palms = [], FIBRE = 'float fib = 0.6 * n1(vU.x * 78.0) + 0.4 * n1(vU.x * 190.0 + 7.0);'
  const bark = toy('bark', { roughness: 0.55, clearcoat: 0.25, transparent: true }, `${FIBRE} if (vU.y > 1.5) { float v = vU.y - 2.0; diffuseColor.rgb = mix(${lin('#a35f28')}, ${lin('#efb668')}, v) * (0.8 + 0.4 * fib); high = fib * 0.003; } else { float b = vU.y * 6.0 + 0.16 * (n1(vU.x * 26.0) - 0.5), f = fract(b); vec3 c = mix(${lin('#b9712f')}, ${lin('#e9a24c')}, smoothstep(0.05, 0.75, f)) * (0.84 + 0.32 * fib); c = mix(c, ${lin('#ffd48a')}, 0.75 * smoothstep(0.84, 0.9, f)); c = mix(c, ${lin('#7d4720')}, 0.7 * smoothstep(0.16, 0.0, f)); diffuseColor.rgb = c ; high = fib * 0.003; } diffuseColor.a *= smoothstep(0.02, 0.52, vP.y);`)
  const leaf = toy('leaf', { roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.35, side: T.DoubleSide }, `if (vU.y < 0.0) diffuseColor.rgb = mix(${lin('#e3e55a')}, ${lin('#3fb540')}, smoothstep(0.05, 0.55, -vU.y)); else { float a = vU.y, id = floor(vU.x), u = fract(vU.x), s = u * 2.0 - 1.0, fib = 0.6 * n1(u * 17.0 + id * 9.0) + 0.4 * n1(u * 41.0 + id * 5.0), e = a + 0.09 * (fib - 0.5);
    vec3 c = mix(${lin('#128a43')}, ${lin('#2fbb48')}, smoothstep(0.4, 0.5, e)); c = mix(c, ${lin('#c3f04a')}, smoothstep(0.7, 0.86, e)); c = mix(c, ${lin('#8fdc9c')}, 0.42 * smoothstep(0.5, 0.9, fib) * smoothstep(0.8, 0.15, a)); c *= (0.86 + 0.28 * h1(id)) * (1.0 - 0.4 * smoothstep(0.16, 0.0, a)) * (1.0 - 0.28 * pow(abs(s), 5.0)); diffuseColor.rgb = c; glow1 = c * 0.08 * (1.0 - 0.6 * dusk1); high = 0.0032 * fib; }`,
    'float far = length(position.xz), ph = dot(modelMatrix[3].xz, vec2(0.9, 1.3)), an = atan(position.z, position.x); transformed.y += far * far * (0.13 * sin(tick * 1.5 + ph + an) + 0.05 * sin(tick * 3.3 + ph * 3.0 + an * 2.0)); transformed.xz += far * 0.07 * vec2(sin(tick * 1.1 + ph), cos(tick * 0.9 + ph * 1.4)); if (uv.y > 0.0) transformed += normal * 0.022 * uv.y * uv.y * sin(tick * 4.0 + floor(uv.x) * 1.9);')
  const nut = toy('nut', { roughness: 0.4 }, `float fib = n1(vU.x * 46.0) * 0.6 + 0.4 * n1(vU.x * 110.0); diffuseColor.rgb = mix(${lin('#6f9e2a')}, ${lin('#c3dd55')}, smoothstep(0.15, 0.85, vU.y)) * (0.85 + 0.3 * fib); high = fib * 0.002;`)
  let palm = null
  function growPalm() {
    const crown = [], V = (...a) => new T.Vector3(...a), up = V(0, 1, 0); let id = 1
    for (let f = 0; f < 6; f++) { const turn = f / 6 * 6.283 + 0.35 + 0.12 * (f % 2), reach = 0.56 - 0.06 * (f % 2), lift = 0.3 - 0.1 * (f % 2), out = V(Math.cos(turn), 0, Math.sin(turn)), spine = t => out.clone().multiplyScalar(0.04 + reach * t * (1 - 0.1 * t)).add(V(0, lift * Math.sin(2.6 * t) - 0.05 * t * t, 0)), flat = V(-out.z, 0, out.x)
      crown.push(weave(7, 14, (u, v) => { const c = spine(v), r = 0.03 * (1 - 0.72 * v), a = u * 6.283; return [c.x + flat.x * Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + flat.z * Math.cos(a) * r] }, (u, v) => [0, -0.01 - 0.98 * v]))
      for (let k = 0; k <= 6; k++) for (const e of k === 6 ? [0] : [-1, 1]) { const t = 0.24 + 0.76 * k / 6, base = spine(t), along = spine(Math.min(1, t + 0.02)).sub(spine(t - 0.02)).normalize(), way = e ? flat.clone().multiplyScalar(e * 0.88).add(out.clone().multiplyScalar(0.42)).normalize() : out.clone(), across = e ? along : flat, L = (0.15 + 0.2 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.7 * t))) * (e ? 1 : 0.8), W = 0.054, n = id++
        crown.push(weave(4, 7, (u, a) => { const s = u * 2 - 1, w = W * Math.min(1, 0.55 + 2.2 * a) * (1 - a ** 2.1 * 0.985) ** 0.62, h = L * (Math.sin(1.35 * a + 0.2) - Math.sin(0.2)) / 1.35, d = L * (Math.cos(0.2) - Math.cos(1.35 * a + 0.2)) / 1.35, p = base.clone().addScaledVector(way, h).addScaledVector(across, s * w).addScaledVector(up, -d + 0.34 * w * (1 - s * s)); return [p.x, p.y, p.z] }, (u, a) => [n + 0.02 + 0.96 * u, Math.max(a, 0.002)])) } }
    const bend = new T.CatmullRomCurve3([V(0, 0, 0), V(0.01, 0.3, 0), V(0.06, 0.66, 0), V(0.18, 1.0, 0)]), ring = v => (0.128 - 0.045 * v + 0.05 * Math.exp(-v * 9)) * (0.95 + 0.1 * (v * 6 % 1)), wood = [weave(28, 66, (u, v) => { const c = bend.getPoint(v), d = bend.getTangent(v), a = -u * 6.283, r = ring(Math.min(v, 0.9999)); return [c.x + d.y * Math.cos(a) * r, c.y - d.x * Math.cos(a) * r, Math.sin(a) * r] }, (u, v) => [u, v])]
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.2, l = 0.13 + 0.05 * (i % 2); wood.push(weave(4, 4, (u, v) => { const b = a + (u - 0.5) * (0.95 - 0.35 * v), r = 0.082 + 0.05 * v * v + 0.012 * (1 - (2 * u - 1) ** 2); return [0.18 + Math.cos(b) * r, 0.94 + l * v - 0.02 * (2 * u - 1) ** 2 * v, Math.sin(b) * r] }, (u, v) => [i + u * 0.3, 2 + v])) }
    const husk = wood.map(g => g); palm = { wood: fuse(husk), crown: fuse(crown), nuts: fuse([0, 1, 2].map(i => new T.SphereGeometry(0.094, 26, 18).scale(1, 0.95, 1).rotateZ(0.4).rotateY(-i * 2.1).translate(Math.cos(i * 2.1 + 0.6) * 0.145, -0.055, Math.sin(i * 2.1 + 0.6) * 0.145))) } }
  function palmTrees(half) { if (!palm) growPalm(); const all = new T.Group(); for (const side of [-1, 1]) [1.55, 4.02].forEach((z, i) => { const g = new T.Group(), crown = new T.Group(); crown.position.set(0.18, 1.02, 0); crown.add(new T.Mesh(palm.crown, leaf), new T.Mesh(palm.nuts, nut)); const tree1 = new T.Group(); tree1.position.y = -0.2; tree1.add(new T.Mesh(palm.wood, bark), crown); tree1.rotation.y = Math.PI / 2 + side * 0.6 + 0.3 * i; g.add(tree1); g.position.set(side * 4.9, 0, half ? z : -z); g.traverse(o => { o.receiveShadow = !!o.isMesh; o.raycast = () => {} }); palms.push([crown, side * 1.7 + z * (half ? 1 : -1)]); all.add(g) })
    all.userData = { extra: 'rio', half }; all.visible = false; return all }
  // Sakura: a brick wall under a temple roof, a chunky lantern standing on each corner with the same roof for a hat, cherry trees behind it that fade out towards the ground
  const REDGLOW = 'vec3 to9 = vec3(4.36 * sign(vP.x), 0.58, 4.36) - vP; float d9 = dot(to9, to9); glow1 += dusk1 * vec3(1.0, 0.05, 0.02) * (0.05 + diffuseColor.rgb) * (0.06 + 0.94 * max(dot(normalize(vF), normalize(to9)), 0.0)) * 1.7 / (0.25 + d9 * 2.2);' // at night the lanterns paint the wall red
  // bricks and roof tiles are drawn onto simple smooth shapes: colour, height and gloss come from the pattern
  const wallmap = { value: null }, brick = toy('brick', { transparent: true, roughness: 0.46, clearcoat: 0.5, clearcoatRoughness: 0.24 }, `vec3 n9 = abs(vF); vec2 at9 = n9.y > max(n9.x, n9.z) ? vP.xz : vec2(n9.x > n9.z ? vP.z : vP.x, vP.y + 0.052); vec2 u9 = at9 / 0.8; vec2 gx9 = dFdx(at9) / 0.8, gy9 = dFdy(at9) / 0.8; float jump = max(length(gx9), length(gy9)); if (jump > 0.05) { gx9 *= 0.05 / jump; gy9 *= 0.05 / jump; }
    vec4 s9 = textureGrad(wallmap, u9, gx9, gy9); vec3 mean9 = max(textureLod(wallmap, vec2(0.5), 10.0).rgb, vec3(0.01)), c = s9.rgb / mean9; float block = smoothstep(0.42, 0.62, s9.a); c = mix(vec3(dot(c, vec3(0.333))), c, 0.45); c = pow(c, vec3(1.3));
    diffuseColor.rgb = ${lin('#b7b3ae')} * c * mix(0.42, 1.0, block); high = 0.02 * smoothstep(0.3, 0.75, s9.a) + 0.012 * s9.a; gloss = mix(0.4, 0.0, block); ${REDGLOW}`)
  { const base = brick.onBeforeCompile; brick.onBeforeCompile = p => { base(p); p.uniforms.wallmap = wallmap; p.fragmentShader = 'uniform sampler2D wallmap;\n' + p.fragmentShader } }
  const glazed = toy('glazed', { transparent: true, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.16 }, `float k = h1(floor(vU.x)), k2 = h1(floor(vU.x) * 3.7 + 4.0), v = clamp(vU.y, 0.0, 1.0); vec3 r9 = rub(2.6), r8 = rub(8.0), c = mix(${lin('#474c56')}, ${lin('#5c626d')}, k2); c *= (0.92 + 0.16 * k) * (0.88 + 0.24 * r9.b) * (0.96 + 0.08 * r8.r); c *= mix(0.62, 1.0, smoothstep(0.0, 0.45, v)); c += ${lin('#c3c9d3')} * 0.16 * smoothstep(0.8, 0.92, v) * smoothstep(1.0, 0.97, v); // smoked clay, silvery grey: each tile fired a little differently, dark where the next one lies over it, pale along its lip
    if (vU.x < 2.0) c *= 0.5; diffuseColor.rgb = c; high = 0.0016 * r9.b + 0.0006 * r8.b; gloss = 0.16 * (k2 - 0.5) + (vU.x < 2.0 ? 0.4 : 0.0); ${REDGLOW}`), timber = toy('timber', { transparent: true, color: '#8e3324', roughness: 0.4, clearcoat: 0.6 }, 'float f9 = n1((abs(vF.x) > 0.6 ? vP.y : vP.x) * 6.0 + vP.y * 90.0 + vP.z * 60.0); diffuseColor.rgb *= 0.82 + 0.32 * f9; high = f9 * 0.0015; ' + REDGLOW), gilt = toy('gilt', { color: '#ffb52e', transparent: true, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.07 }, ''), lacquer = toy('lacquer', { color: '#2b1a1c', transparent: true, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.1 }, 'glow1 += dusk1 * vec3(0.12, 0.004, 0.0);')
  const paperlamp = toy('paperlamp', { color: '#b3120d', transparent: true, roughness: 0.6, clearcoat: 0.15 }, 'float h9 = (vP.y - 0.57) / 0.16, f = saturate(dot(normalize(vNormal), normalize(vViewPosition))), hot = exp(-h9 * h9 * 1.5) * (0.45 + 0.55 * f); diffuseColor.rgb *= 0.9 + 0.2 * skin1.b; glow1 = mix(vec3(0.5, 0.008, 0.006), vec3(1.0, 0.2, 0.05), hot * hot) * mix(0.42, 1.5, dusk1) * (0.94 + 0.06 * sin(tick * 2.3 + sin(tick * 5.1)));')
  const twig = toy('twig', { color: '#6d4239', roughness: 0.5, clearcoat: 0.35, transparent: true }, 'float f9 = n1(vP.y * 46.0 + 3.0 * n1(vU.y * 9.0)); diffuseColor.rgb *= 0.75 + 0.5 * f9; high = f9 * 0.003; diffuseColor.a *= smoothstep(-0.3, 0.34, vP.y);') // no ground under a tree: the trunk fades and you imagine it
  const FLUTTER = 'float ph = dot((modelMatrix * instanceMatrix[3]).xz, vec2(1.1, 1.7)) + instanceMatrix[3].y * 3.0; transformed.y += uv.y * uv.y * (0.03 * sin(tick * 2.1 + ph) + 0.014 * sin(tick * 4.7 + ph * 2.3)); transformed.x += uv.y * 0.014 * sin(tick * 1.4 + ph);'
  const bloom1 = toy('petal', { roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35, side: T.DoubleSide }, `float a = vU.y, s = vU.x * 2.0 - 1.0; vec3 c = mix(${lin('#e4508e')}, ${lin('#ff9cc3')}, smoothstep(0.05, 0.62, a)); c = mix(c, ${lin('#ffc9de')}, smoothstep(0.62, 1.0, a)); c *= 1.0 - 0.12 * smoothstep(0.16, 0.0, abs(s)) * smoothstep(0.95, 0.5, a);
    #ifdef USE_INSTANCING_COLOR
    c *= vColor;
    #endif
    diffuseColor.rgb = c; glow1 = c * mix(0.1, 0.05, dusk1);`, FLUTTER), puff = toy('puff', { color: '#d9528a', roughness: 0.8, clearcoat: 0 }, '')
  let sakuras = [false, false], tree = null, wall = null
  function buildWall() { // for the near half; the far one is the same, turned round. Measured from the middle of the board
    const M = 4.36, A = 0.52, body = [], roof = [], wood = [], gold = [], black = [], lamp1 = []; let id = 10
    const barrel = [[0, -0.09], [0.042, -0.09], [0.047, -0.08], [0.05, 0.06], [0.054, 0.072], [0.055, 0.086], [0.05, 0.095], [0, 0.095]].map(p => new T.Vector2(...p)), run = (len, place) => { const put = (list, g) => list.push(place(g)), down = (g, e, t, x) => g.rotateX(e * (Math.PI / 2 + A)).translate(x, 0.44 - t * Math.sin(A), e * t * Math.cos(A))
      put(body, plump(len, 0.3, 0.5, 0.045, 0, -0.2, 0)); put(body, plump(len, 0.4, 0.29, 0.03, 0, 0.1, 0)); put(wood, plump(len, 0.06, 0.35, 0.022, 0, 0.285, 0)) // a broad foot, the wall on it, a beam, and the roof well above
      for (const e of [-1, 1]) for (let c = 0; c < 2; c++) put(roof, plump(len, 0.03, 0.125, 0.012, 0, 0, 0, 1).rotateX(e * (A - 0.08)).translate(0, 0.418 - (0.055 + c * 0.1) * Math.sin(A), e * (0.055 + c * 0.1) * Math.cos(A)))
      const n = Math.round(len / 0.17); for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const x = (i + 0.5) / n * len - len / 2; put(roof, tag(down(new T.LatheGeometry(barrel, 14).scale(1, 0.7, 1), e, 0.165, x), id++)); put(roof, tag(down(new T.LatheGeometry(barrel, 14).scale(1.05, 0.7, 1.05), e, 0.065, x), id++)); put(roof, tag(down(new T.SphereGeometry(0.057, 16, 10).scale(1, 0.4, 1), e, 0.232, x), id++)) }
      put(roof, plump(len, 0.07, 0.13, 0.025, 0, 0.462, 0, 6)); put(roof, tag(new T.CapsuleGeometry(0.05, len - 0.1, 8, 18).rotateZ(Math.PI / 2).translate(0, 0.51, 0), 7)); for (const [k, y] of [[7, 0]]) { const m = Math.round(len / 0.68); for (let i = 0; i < m; i++) put(roof, tag(new T.TorusGeometry(0.05, 0.013, 10, 24).rotateY(Math.PI / 2).translate((i + 0.5) / m * len - len / 2, 0.51, y), k + 1)) } }
    const L = 4.08; for (const e of [-1, 1]) run(L, g => g.rotateY(Math.PI / 2).translate(e * M, 0, L / 2)); run(2 * L, g => g.translate(0, 0, M))
    const dome = t => [0.05 + 0.25 * t ** 0.86, 1.05 - 0.29 * Math.sin(t * 1.5) ** 0.8 + 0.05 * t ** 4], round = (a, r) => { const c = Math.cos(a), q = Math.sin(a), k = (Math.abs(c) ** 7 + Math.abs(q) ** 7) ** (-1 / 7); return [c * k * r, q * k * r] }
    for (const e of [-1, 1]) { const at = (list, g) => list.push(g.translate(e * M, 0, M)); at(body, plump(0.6, 0.72, 0.6, 0.06, 0, -0.02, 0)); at(body, plump(0.68, 0.075, 0.68, 0.034, 0, 0.365, 0)) // a brick pillar with a stone on top, and the lantern standing on that
      at(black, plump(0.44, 0.05, 0.44, 0.024, 0, 0.425, 0)); at(lamp1, plump(0.35, 0.34, 0.35, 0.045, 0, 0.6, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) at(black, plump(0.06, 0.34, 0.06, 0.024, x * 0.168, 0.6, z * 0.168)); for (const [w, d] of [[0.33, 0.364], [0.364, 0.33]]) at(black, plump(w, 0.02, d, 0.009, 0, 0.61, 0)); at(black, plump(0.42, 0.045, 0.42, 0.02, 0, 0.765, 0))
      const curve = (x, q, r0) => { const list = []; for (let i = 0; i <= 8; i++) { const t = r0 + (1 - r0) * i / 8, [r, y] = dome(t); list.push(x === null ? (() => { const [a, b] = round(Math.PI / 4, r); return [a, y + 0.045 * t ** 3 + 0.01, b] })() : [x, y + 0.045 * t ** 3 * (Math.abs(x) / r) ** 3 + 0.004, r]) } return list }
      at(roof, tag(weave(64, 22, (u, v) => { const t = Math.min(1, v / 0.9), [r, y] = dome(t), k = Math.max(0, v - 0.9) / 0.1, [x, z] = round(-u * 6.2832, r - 0.05 * k * k), c = Math.min(Math.abs(x), Math.abs(z)) / r; return [x, y + 0.045 * t ** 3 * c ** 3 - 0.06 * k, z] }, (u, v) => [0, 0.3 + 0.45 * v]), 3))
      for (let q = 0; q < 4; q++) { const turn = g => g.rotateY(q * Math.PI / 2); at(roof, tag(turn(tube(curve(null, q, 0.08), 0.032, 12, 18)), 4)); const [cx, cy, cz] = curve(null, q, 0.08).at(-1); at(roof, tag(turn(new T.SphereGeometry(0.043, 18, 12).translate(cx, cy, cz)), 5)); for (const x of [-0.125, 0, 0.125]) { const p = curve(x, q, x ? 0.5 : 0.12); at(roof, tag(turn(tube(p, 0.024, 10, 14)), 4)); at(roof, tag(turn(new T.SphereGeometry(0.033, 14, 10).translate(...p.at(-1))), 5)) } }
      at(gold, new T.TorusGeometry(0.052, 0.021, 12, 32).rotateX(Math.PI / 2).translate(0, 1.055, 0)); at(gold, new T.SphereGeometry(0.072, 28, 20).translate(0, 1.12, 0)) }
    wall = [[fuse(body), brick], [fuse(roof), glazed], [fuse(wood), timber], [fuse(gold), gilt], [fuse(black), lacquer], [fuse(lamp1), paperlamp]] }
  function buildTree() { // a few round clouds of large simple petals
    const blobs = [[0, 0.98, 0, 0.31], [0.29, 0.86, 0.06, 0.23], [-0.27, 0.88, 0.1, 0.24], [0.05, 0.84, 0.3, 0.22], [-0.04, 0.86, -0.3, 0.23], [0.17, 1.16, -0.09, 0.2], [-0.13, 1.17, 0.07, 0.2]], seats = [], hues = [], n = new T.Vector3(), tip = new T.Vector3(), side = new T.Vector3(), c = new T.Vector3(), mid = new T.Vector3(0, 0.95, 0); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
    blobs.forEach((b, k) => { const N = Math.round(b[3] ** 2 * 760); for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.39996 + k, r = Math.sqrt(1 - y * y); n.set(Math.cos(a) * r, y, Math.sin(a) * r); c.set(b[0], b[1], b[2]).addScaledVector(n, b[3]); if (blobs.some((o, j) => j !== k && Math.hypot(c.x - o[0], c.y - o[1], c.z - o[2]) < o[3] * 0.9)) continue
      tip.copy(c).sub(mid).setY(0).normalize().multiplyScalar(0.6).add(new T.Vector3((rnd() - 0.5) * 0.7, -1, (rnd() - 0.5) * 0.7)); tip.addScaledVector(n, -tip.dot(n)).normalize(); n.addScaledVector(tip, -0.2).normalize(); tip.addScaledVector(n, -tip.dot(n)).normalize(); side.crossVectors(n, tip); const s = 1.38 + 0.3 * rnd(); seats.push(new T.Matrix4().makeBasis(side, n, tip).scale(new T.Vector3(s, s, s)).setPosition(c)); hues.push(new T.Color(1, 1, 1).lerp(new T.Color('#ffc2dc'), rnd() * 0.8)) } })
    const flower = weave(4, 5, (u, a) => { const s = u * 2 - 1, w = 0.076 * Math.sin(Math.PI * (0.13 + 0.77 * a)) ** 0.7; return [s * w, 0.02 * (1 - s * s) + 0.014 * a, 0.158 * a * (1 - 0.09 * (1 - Math.abs(s)) * a ** 4) - 0.05] }, (u, a) => [u, a])
    tree = { limbs: fuse([tube([[0.03, -0.36, 0], [0.0, 0.0, 0.01], [-0.03, 0.4, 0.02], [0.01, 0.8, 0]], 0.074, 16, 26), tube([[-0.02, 0.42, 0.01], [0.13, 0.62, 0.03], [0.27, 0.82, 0.05]], 0.042, 10), tube([[-0.02, 0.48, 0.01], [-0.14, 0.66, 0.05], [-0.26, 0.84, 0.1]], 0.04, 10)]), puffs: fuse(blobs.map(([x, y, z, r]) => new T.SphereGeometry(r * 0.97, 20, 14).translate(x, y, z))), flower, seats, hues } }
  function temple(half) { if (!wall) buildWall(); if (!tree) buildTree(); const all = new T.Group(), w = new T.Group(); for (const [g, m] of wall) { const o = new T.Mesh(g, m); o.castShadow = true; o.receiveShadow = m !== paperlamp; if (m.transparent) o.renderOrder = 4; w.add(o) } if (!half) w.rotation.y = Math.PI; all.add(w)
    for (const side of [-1, 1]) [0.95, 2.75].forEach((z, i) => { const g = new T.Group(), crown = new T.Group(), many = new T.InstancedMesh(tree.flower, bloom1, tree.seats.length); tree.seats.forEach((m, j) => { many.setMatrixAt(j, m); many.setColorAt(j, tree.hues[j]) }); const mesh = (x, m) => { const o = new T.Mesh(x, m); o.receiveShadow = true; return o }; many.receiveShadow = true; // no shadow of a tree on the empty background: there is no ground there
      many.frustumCulled = false; crown.add(mesh(tree.puffs, puff), many); g.add(crown, mesh(tree.limbs, twig)); g.scale.setScalar(i ? 0.86 : 0.84); g.position.set(side * 4.97, -0.02, half ? z : -z); g.rotation.y = side * 1.3 + z + half; palms.push([crown, side * 1.7 + z]); all.add(g) })
    all.traverse(o => { o.raycast = () => {} }); all.userData = { extra: 'temple', half }; all.visible = false; return all }
  const drifting = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { tick: clockwork, dusk1: flame.uniforms.dusk1 }, vertexShader: 'attribute vec4 plot; uniform float tick; varying vec2 vAt; varying float vLit; void main() { float t = tick * (0.085 + 0.05 * plot.w) + plot.z, fall = fract(t), a = tick * (1.1 + plot.w) + plot.z * 40.0, b = tick * (0.7 + plot.z) + plot.w * 30.0; vec3 p = vec3(position.x * 0.62, 0.22 * position.y * position.y, position.y) * 0.088 * smoothstep(0.0, 0.05, fall) * smoothstep(1.0, 0.985, fall); float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b); p = vec3(p.x, ca * p.y - sa * p.z, sa * p.y + ca * p.z); p = vec3(cb * p.x - sb * p.z, p.y, sb * p.x + cb * p.z); vLit = 0.93 + 0.07 * ca * cb; vAt = position.xy; vec3 at = vec3(plot.x + 0.35 * sin(t * 9.0 + plot.w * 20.0) + 0.9 * (fall - 0.5), 1.75 * (1.0 - fall) + 0.01, plot.y + 0.3 * cos(t * 7.0 + plot.z * 20.0)); gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0); }', fragmentShader: 'uniform float dusk1; varying vec2 vAt; varying float vLit; void main() { vec3 c = mix(vec3(0.94, 0.45, 0.63), vec3(1.0, 0.82, 0.89), 0.5 + 0.5 * vAt.y) * vLit; gl_FragColor = vec4(c * mix(vec3(1.0), vec3(0.72, 0.6, 0.78), dusk1), 1.0); }' })
  function petalfall(half) { const N = 46, g = new T.InstancedBufferGeometry(), plot = new Float32Array(N * 4); for (let i = 0; i < N; i++) plot.set([(Math.random() * 2 - 1) * 4.7, Math.random() * 4.4 * (half ? 1 : -1), Math.random(), Math.random()], i * 4)
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, -0.75, -0.2, 0, -0.8, 0.45, 0, -0.3, 1, 0, 0, 0.72, 0, 0.3, 1, 0, 0.8, 0.45, 0, 0.75, -0.2, 0]), 3)); g.setIndex([0, 1, 7, 1, 2, 7, 2, 6, 7, 2, 3, 4, 2, 4, 6, 4, 5, 6]); g.setAttribute('plot', new T.InstancedBufferAttribute(plot, 4)); g.instanceCount = N; const o = new T.Mesh(g, drifting); o.frustumCulled = false; o.raycast = () => {}; o.userData = { extra: 'petals', half }; o.visible = false; return o }
  function breeze() { const t = clockwork.value; for (const [c, k] of palms) if (c.parent.parent?.visible) c.rotation.set(0.05 * Math.sin(t * 1.1 + k), 0.06 * Math.sin(t * 0.6 + k * 2), 0.055 * Math.sin(t * 0.83 + k * 1.4)) }
  function hover() { const t = clockwork.value; for (const g of hung) { if (!g.parent?.visible) continue; const [x, z, i] = g.userData.n, p = x * 1.3 + z * 2.1; g.position.y = 0.62 + 0.055 * Math.sin(t * 1.1 + p); g.rotation.set(0.035 * Math.sin(t * 0.8 + p * 1.7), x * 0.3 + i + 0.12 * Math.sin(t * 0.31 + p), 0.035 * Math.sin(t * 0.67 + p)) } } // the same rise and fall as in the light on the stones
  const pouring = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { tick: clockwork }, vertexShader: `attribute vec4 plot; uniform float tick; varying float vUp, vWarm; void main() { float fall = fract(tick * (1.5 + 0.5 * plot.w) + plot.z); vec3 at = vec3(plot.x + position.x * 0.0075 + 0.12 * (1.0 - fall), 3.4 * (1.0 - fall) + position.y * 0.34, plot.y); vUp = position.y * smoothstep(0.0, 0.08, 1.0 - fall) * smoothstep(0.0, 0.25, fall); vec3 lamp = vec3(sign(at.x) * 4.12, 1.0, sign(at.z) * (abs(at.z) < 2.76 ? 1.55 : 3.98)); vWarm = exp(-distance(lamp, at) * 0.9); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`, fragmentShader: 'varying float vUp, vWarm; void main() { gl_FragColor = vec4(mix(vec3(0.62, 0.72, 0.86), vec3(1.0, 0.72, 0.4), min(vWarm * 2.0, 1.0)), vUp * (0.2 + 0.7 * vWarm)); }' })
  function rainfall(half) { const N = 210, g = new T.InstancedBufferGeometry(), plot = new Float32Array(N * 4); for (let i = 0; i < N; i++) plot.set([Math.random() * 8.6 - 4.3, (Math.random() * 4.3) * (half ? 1 : -1), Math.random(), Math.random()], i * 4)
    g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setAttribute('plot', new T.InstancedBufferAttribute(plot, 4)); g.instanceCount = N; const o = new T.Mesh(g, pouring); o.frustumCulled = false; o.renderOrder = 5; o.raycast = () => {}; o.userData = { extra: 'rain', half }; o.visible = false; return o }
  const overLawn = i => lawns[board.cells[i].mid[1] > 0 ? 1 : 0] ? 0.075 : 0 // marks lie on the tips of the grass, not under it
  function brush(list) { painted.fill(0); const c = new T.Color(); for (const [i, color, k] of list) { const [x, z] = board.cells[i].mid, n = ((Math.floor(z) + 4) * 8 + Math.floor(x) + 4) * 4; if (n < 0 || n > 252) continue; c.set(color); painted.set([c.r * 255, c.g * 255, c.b * 255, Math.max(painted[n + 3], k * 255)], n) } paintMap.needsUpdate = true } // the blades of a marked square take its colour
  let sheer = 0, pools3 = [false, false] // which half, far and near, is a pool
  const sunk = (x, z) => (pools3[0] || pools3[1]) && Math.max(Math.abs(x), Math.abs(z)) < 4 ? 0.034 * (() => { const k = Math.min(1, Math.max(0, (z + 0.3) / 0.6)); return pools3[0] * (1 - k) + pools3[1] * k })() : 0
  function wade() {
    const here = new Set(); for (const p of pieces.values()) if (p.mesh.position.y < 0.12) here.add(p.cell)
    let moved = false; for (let i = 0; i < 64; i++) { stood[i] += ((here.has(i) ? 1 : 0) - stood[i]) * 0.1; const v = Math.round(stood[i] * 255); if (v !== feet[i]) { feet[i] = v; moved = true } }
    if (moved) feetMap.needsUpdate = true
  }
  // the cracks of the Ember board: two for each half, drawn once. Brightness = how near the crack is, so the shader can give it a clean edge and a glow
  let lava = null
  function cracked() {
    if (lava) return lava
    const n = 1024, c = document.createElement('canvas'), g = c.getContext('2d'), k = n / 8, open = []; c.width = c.height = n; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighten'; g.lineCap = 'round'
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const run = (x, z, a, steps, size, side) => { const pts = [[x, z]]; let b = a; for (let i = 0; i < steps; i++) { b = a + (rnd() - 0.5) * 1.7; const l = 0.2 + rnd() * 0.34; x += Math.cos(b) * l; z += Math.sin(b) * l; pts.push([x, z]) }
      for (let i = 1; i < pts.length; i++) { const t = i / (pts.length - 1), s = size * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.02))); for (let w = 40; w > 0; w--) { const v = Math.max(0, s - w / 40) * 255 | 0; if (!v) continue; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = w / 40 * 0.34 * 2 * k; g.beginPath(); g.moveTo((pts[i - 1][0] + 4) * k, (pts[i - 1][1] + 4) * k); g.lineTo((pts[i][0] + 4) * k, (pts[i][1] + 4) * k); g.stroke() } if (s > 0.9) open.push([...pts[i], side]) }
      return pts }
    for (const side of [-1, 1]) { const on = side > 0 ? 0 : Math.PI, a = run(-4 * side, 1.75 * side, on - 0.16, 13, 1, side), m = a[6]; run(m[0], m[1], on + 0.8, 5, 0.93, side); run(4 * side, 0.55 * side, on + Math.PI - 0.3, 6, 0.97, side) }
    const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.colorSpace = T.NoColorSpace; return lava = { map: t, open: open.filter(p => Math.abs(p[0]) < 3.7 && Math.abs(p[1]) < 3.7 && p[1] * p[2] > 0.2) }
  }
  // the Disco floor: where the last three pieces came down, and how many seconds ago
  const beats = [0, 1, 2].map(() => new T.Vector3(0, 0, -1)), struckAt = [0, 0, 0]; const soaked = [0, 0, 0]; let dancing = false, turnBeat = 0
  const beat = (x, z) => { if (!dancing || !alive) return; soaked[turnBeat] = +pools3[z > 0 ? 1 : 0]; beats[turnBeat].set(x, z, 0); struckAt[turnBeat] = performance.now(); turnBeat = (turnBeat + 1) % 3 }
  const partyShot = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }), partyRoom = new T.Scene(); party.value = partyShot.texture
  { const o = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, uniforms: { tick: clockwork, beats: { value: beats } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform float tick; uniform vec3 beats[3];\n${NOISE}void main() { vec2 square = floor(gl_FragCoord.xy) - 4.0, tile = square + 0.5; float hit = 0.0; vec3 wave = vec3(0.0); ${DANCE}
    gl_FragColor = vec4(mix(GLOW(HUE(tile)), wave * 1.3, hit * 0.85) * mix(1.0, 0.16, mod(square.x + square.y, 2.0)), 1.0); }` })); o.frustumCulled = false; partyRoom.add(o) }
  const shine = () => { if (!underfoot.value[0] && !underfoot.value[1]) return; gl.setRenderTarget(partyShot); gl.render(partyRoom, cam); gl.setRenderTarget(null) }
  const pulse = now => beats.forEach((b, i) => { if (b.z >= 0) { b.z = Math.max(0, (now - struckAt[i]) / 1000); if (b.z > 4) b.z = -1 } })
  const splash = (() => { // drops thrown up in a ring; the graphics card moves them
    const N = 32, g = new T.InstancedBufferGeometry(), ball = new T.IcosahedronGeometry(1, 1), plot = new Float32Array(N * 3 * 4); g.setAttribute('position', ball.getAttribute('position')); for (let i = 0; i < N * 3; i++) plot.set([i % 3, (i / 3 | 0) / N * 6.283 + Math.random() * 0.25, Math.random(), Math.random()], i * 4)
    g.setAttribute('plot', new T.InstancedBufferAttribute(plot, 4)); g.instanceCount = N * 3
    const o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, uniforms: { beats: { value: beats }, soaked: { value: soaked }, page }, vertexShader: `attribute vec4 plot; uniform vec3 beats[3]; uniform float soaked[3]; varying float vLight, vAlpha; void main() { int i = int(plot.x + 0.5); vec3 b = beats[i]; float t = b.z, up = 1.15 + 1.25 * plot.z, out1 = 0.35 + 0.5 * plot.w, high = up * t - 4.6 * t * t, on = step(0.0, t) * step(0.0, high + 0.02) * soaked[i]; vec2 dir = vec2(cos(plot.y), sin(plot.y));
      vec3 at = vec3(b.x, 0.0, b.y) + vec3(dir.x, 0.0, dir.y) * (0.3 + out1 * t) + vec3(0.0, high, 0.0), p = position * (0.011 + 0.017 * plot.w * plot.w) * on; p.y *= 1.0 + 0.5 * abs(up - 9.2 * t); vLight = 0.5 + 0.5 * position.y; vAlpha = 0.9 * on; gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0); }`,
      fragmentShader: 'uniform vec3 page; varying float vLight, vAlpha; void main() { gl_FragColor = vec4(mix(vec3(0.42, 0.74, 0.95), vec3(0.96, 1.0, 1.0), vLight) * mix(0.8, 1.0, smoothstep(0.02, 0.7, page.r)), vAlpha); }' })); o.frustumCulled = false; o.visible = false; o.raycast = () => {}; scene.add(o); return o })()
  function smoulder(now) { // every few seconds one small flare, never under a piece
    if (!burning.some(Boolean) || ended) { return }
    if (!nextFlare) nextFlare = now + 1200
    if (now > nextFlare) { nextFlare = now + (FLARE.wait + FLARE.life) * 1000 + 1500 + Math.random() * 3000; const free = cracked().open.filter(p => burning[p[2] > 0 ? 1 : 0] && ![...pieces.values()].some(q => Math.hypot(q.x - p[0], q.z - p[1]) < 0.5)), p = free[Math.floor(Math.random() * free.length)]; if (p) { const s = flare(p[0], p[1], 0.9 + Math.random() * 0.25); s.at = now; s.warm = true; strikes.add(s.group); struck.push(s) } }
    const s = struck.find(s => s.warm), end = FLARE.wait + FLARE.life; if (s && (now - s.at) / 1000 < end - FLARE.out && [...pieces.values()].some(q => Math.hypot(q.x - s.x, q.z - s.z) < 0.5)) s.at = now - (end - FLARE.out) * 1000 // a piece steps on it: out
    const t = s ? (now - s.at) / 1000 : 0; heat.value.set(s?.x || 0, s?.z || 0, s ? Math.min(1, t / FLARE.wait) ** 2 * Math.min(1, Math.max(0, end - t) / FLARE.out) : 0)
  }
  function dressed(m, deep) {
    mirrored(m); const base = m.onBeforeCompile, skin = { value: 0 }, own = { scan: { value: null }, cutAt: { value: 0 }, web: { value: null }, waves: { value: null }, real: { value: new T.Vector4() }, inlay: { value: new T.Color(0) }, vary: { value: 1 }, pal: { value: [new T.Color(), new T.Color()] }, room: { value: new T.Vector4(4, BEND, 0, 0) } }; m.userData.own = own; m.customProgramCacheKey = () => 'dressed' + skin.value // every surface is its own small program: one big one took seconds to compile
    m.onBeforeCompile = p => {
      base(p); Object.assign(p.uniforms, own, { fine, grain, deep: { value: deep }, tick: clockwork, teams, page, sky, heat, party, tape1, tape2, beats: { value: beats }, feet: { value: feetMap }, lava: { value: skin.value === 7 ? cracked().map : null } })
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWhere; varying float vTall;').replace('#include <project_vertex>', '#include <project_vertex>\n  vWhere = transformed.xz; vTall = transformed.y;')
      // how a surface mirrors the pieces follows from how rough it is: polished = clear and strong, rough = blurred and faint. Metal mirrors most, in its own colour
      p.fragmentShader = p.fragmentShader.replace('* 0.0008;', '* (skin > 0 ? 0.0006 + 0.013 * roughnessFactor : 0.0008);')
        .replace('  outgoingLight = outgoingLight * (1.0 - seen.a * strength)', '  if (skin > 0) { float polish = 1.0 - min(roughnessFactor, 1.0), rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0); strength = mix(polish * polish * (0.46 + 0.5 * rim), polish * (0.8 + 0.2 * rim), shiny); if (skin == 6) strength = min(strength * 1.5, 0.8); if (skin == 19) strength = min(strength * 2.1, 0.85); seen.rgb *= mix(vec3(1.0), min(diffuseColor.rgb * 1.15, vec3(1.0)), shiny); if (skin == 10 || skin > 15) outgoingLight = max(outgoingLight - haze1 * seen.a, vec3(0.0)); }\n  outgoingLight = outgoingLight * (1.0 - seen.a * strength)')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vWhere.y * cutAt < 0.0) discard;') // each half of the frame belongs to one player
        .replace('#include <common>', `#include <common>
varying vec2 vWhere; varying float vTall; uniform float fine; uniform sampler2D grain, party; uniform vec3 tape1, tape2; uniform sampler2D scan; uniform vec4 real; uniform vec3 inlay; uniform float vary, cutAt; const int skin = ${skin.value}; uniform float deep, tick; uniform vec3 pal[2], heat, teams[2], page, beats[3]; uniform vec4 room, sky; uniform sampler2D feet, lava, waves; uniform mediump sampler2DArray web; // room: half the width, corner, which side of the middle is a wall, 1 = a small sample
${NOISE}vec4 cells(vec2 c) { vec2 cell = floor(c), who = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = cell + vec2(x, y), at = o + vec2(h3(vec3(o, 1.0)), h3(vec3(o, 2.0))); float d = distance(c, at); if (d < a) { b = a; a = d; who = o; } else b = min(b, d); } return vec4(b - a, h3(vec3(who, 7.0)), h3(vec3(who, 4.0)) - 0.5, h3(vec3(who, 6.0)) - 0.5); } // distance to the crack, tone, lean
float ridge(vec3 p, float sharp) { return pow(1.0 - abs(2.0 * n3(p) - 1.0), sharp); }
float cut(float at, float v) { float w = max(fwidth(v), 0.001); return smoothstep(at - w, at + w, v); } // a hard edge, as soft as one pixel
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#define FLOORSHADE
#endif
vec3 frozen(vec2 uv, vec2 dx, vec2 dy) { return sqrt(textureGrad(scan, uv, dx, dy).rgb); } // r = veins of our crystal lab, g = a scan of real ice, b = the height of real snow
const float DEEP = 0.2; // how high the snow lies, in squares
vec2 inner(vec2 cell, vec2 f) { vec2 g = f * (1.0 - f) * 1.4; g = mix(g, f, step(room.x - 1.5, cell)); return mix(g, 1.0 - f, step(cell, vec2(0.5 - room.x))); } // how far it is to the next square; the outer border of the field does not count
float heap(vec2 at, vec2 home, float mine, float blur) { vec2 near = clamp(at, 0.001 - room.x, room.x - 0.001), cell = floor(near), g = inner(cell, near - cell), c = abs(cell - home); float out1 = length(at - near), d = min(g.x * g.y / sqrt(dot(g, g) + 1e-5), mix(1.0, 0.34, smoothstep(0.0, 0.1, out1))) * (mod(c.x + c.y, 2.0) < 0.5 ? mine : -mine) - out1 * mix(1.5, 2.3, h3(vec3(cell, 6.0))), real = sqrt(textureLod(scan, at * 0.25, blur).b); return sqrt(smoothstep(-0.06, 0.22, d + (real - 0.5) * 0.13)) * (0.35 + 0.65 * real) * DEEP; } // height of the snow: big soft billows sculpted like a cloud, piled on every light square and running out over the ice
// light on the floor of a pool: one texture laid down twice, drifting two ways; only where both are bright does it stay
// Running water after three.js Water2 (flow map, two samples that take turns so the pull never shows) and Water (several wave sizes), MIT. The current here is worked out: it parts around every piece that stands in it
vec2 wave(vec2 uv) { return pow(texture2D(waves, uv).rg, vec2(0.4545)) * 2.0 - 1.0; }
vec4 current(vec2 q, float small) { // which way the water runs, how foamy, how far the nearest piece is
  vec2 run = vec2(1.0, 0.0); float foam = 0.0, near = 9.0; if (small > 0.5) return vec4(run, 0.0, 9.0);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = floor(q) + vec2(x, y); if (max(abs(c.x + 0.5), abs(c.y + 0.5)) > 4.0) continue; float f = texelFetch(feet, ivec2(c + 4.0), 0).r; if (f < 0.01) continue;
    vec2 d = q - c - 0.5; float r = length(d), s2 = max(r * r, 0.1); run -= f * 0.09 * vec2(d.x * d.x - d.y * d.y, 2.0 * d.x * d.y) / (s2 * s2); near = min(near, r + (1.0 - f));
    float wide = 0.13 + 0.16 * max(d.x, 0.0); foam = max(foam, f * max(smoothstep(0.43, 0.31, r) * (0.72 - 0.28 * d.x / max(r, 0.01)), 0.62 * smoothstep(0.0, 0.3, d.x) * smoothstep(1.05, 0.3, d.x) * exp(-d.y * d.y / (wide * wide)))); }
  return vec4(clamp(run, -1.4, 1.4), foam, near); }
vec3 caustic(vec2 uv, float t) { float at = mod(t * 6.0, 32.0), a = floor(at); vec3 c = mix(texture(web, vec3(uv, a)).rgb, texture(web, vec3(uv, mod(a + 1.0, 32.0))).rgb, at - a); return c * c * 6.0; } // how much light arrives, 1 = as without water. Red, green and blue were bent differently when it was made, so the lines have real coloured edges
float froth(vec2 uv) { return texture(web, vec3(uv, 32.0)).r; }

// from our crystal lab (v0.8): flat cuts through the stone, three rounds, every piece leans its own way and flashes as you look around
float h1(float x) { return fract(sin(x * 12.71 + 3.117) * 43758.5453); }
vec3 leaning(float s) { return normalize(vec3(h1(s), h1(s + 17.3), h1(s + 41.9)) - 0.4999); }
vec3 mirrors(vec3 q, vec3 d, float id) { for (int r = 0; r < 3; r++) { float bits = 0.0; for (int i = 0; i < 3; i++) { float s = float(i) + id * 3.0 + float(r) * 50.0; bits += exp2(float(i)) * step(0.0, dot(q, leaning(s)) + (h1(s + 7.7) - 0.5) * 1.5); } id = floor(h1(id * 8.0 + bits + float(r) * 31.0) * 400.0); }
  float turn = 6.283 * h1(id + 0.3) + 2.5 * dot(d, leaning(id + 0.5)); vec3 t = 0.5 + 0.5 * sin(turn + vec3(-0.14, 0.0, 0.14) * 1.4); return max(t * t * t - 0.1, 0.0) * 1.11; }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  vec2 q = vWhere; vec3 lit = vec3(0.0), haze1 = vec3(0.0); vec2 bump = vec2(0.0); float shiny = 0.0; if (fine > 0.0 && (skin == 0 || (skin == 11 && real.w < 0.5))) { vec3 g3 = texture2D(grain, q * 0.7).rgb - 0.5; bump += g3.xy * 0.05 * fine; roughnessFactor = max(roughnessFactor + g3.z * 0.34 * fine, 0.04); }
  if (skin > 0) {
    vec2 square = floor(q); float one = h3(vec3(square, 3.0)), n = n3(vec3(q * 1.3, 1.0)) * 0.6 + n3(vec3(q * 3.1, 5.0)) * 0.4; vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
    if (skin == 11 || skin == 7) { // a photographed surface, cut and laid like the real thing: every square is its own piece, the frame has mitred corners
      bool edge = deep > 1.5, poured = real.w < -2.5, slabs = real.w < -0.5 && !poured, tall = edge && abs(q.x) > abs(q.y); vec2 p = edge ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q, away = edge && slabs ? vec2(h3(vec3(floor(tall ? q.y : q.x), tall ? 1.0 : 2.0, sign(tall ? q.x : q.y))), 0.3) * 5.0 : edge ? vec2(tall ? 0.37 : 0.0, sign(tall ? q.x : q.y) * 0.21) : vec2(one, h3(vec3(square, 8.0))) * 7.0;
      vec2 spot = p * real.y + (poured ? vec2(0.0) : away); // poured concrete is one piece, not cut
      vec3 look = textureGrad(scan, spot, dFdx(p * real.y), dFdy(p * real.y)).rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)); if (real.w > 0.5) look = vec3(look.g); if (skin == 7) look = vec3(look.r); float cloud = 1.0; if (poured && real.w > -3.5) { cloud = clamp(textureLod(scan, p * 0.13 + 0.3, 5.0).g / max(textureLod(scan, vec2(0.5), 12.0).g, 0.01), 0.7, 1.3); cloud = pow(cloud, 4.5); look *= cloud; } // big soft clouds, as a trowel leaves them
      diffuseColor.rgb *= max(mix(vec3(1.0), look, real.x), vec3(0.03)); roughnessFactor = clamp(real.z + (1.0 - look.g) * 0.12 + (real.w > 0.5 ? 0.0 : (texture2D(grain, q * 0.7).b - 0.5) * 0.16 * fine), 0.05, 1.0); shiny = max(real.w, 0.0);
      if (edge && real.w < -0.03 && real.w > -0.09) { // fine varnished wood. Its fibres rise and dip in waves, so bands of it light up and go dark as you look around (after Marschner and others, 2005)
        vec3 N1 = inverseTransformDirection(normalize(vNormal), viewMatrix); float run = p.x + (tall ? 40.0 : 0.0), wander = n3(vec3(run * 0.8, p.y * 2.0, 7.0)), wave1 = n3(vec3(run * 3.1 + wander * 3.0, p.y * 1.3 + wander * 1.5, 2.0)) * 0.7 + n3(vec3(run * 11.0 + wander * 7.0, p.y * 2.6, 5.0)) * 0.3 - 0.5;
        vec3 G1 = normalize((tall ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) + N1 * wave1 * 0.8), v2 = -refract(-V, N1, 0.667); float shimmer = 0.0;
        for (int i = 0; i < 2; i++) { vec3 L1 = i == 0 ? normalize(vec3(-8.0, 19.0, 7.0)) : normalize(vec3(6.0, 10.0, -9.0)); float a1 = asin(clamp(dot(G1, v2), -1.0, 1.0)) + asin(clamp(dot(G1, -refract(-L1, N1, 0.667)), -1.0, 1.0)); shimmer += exp(-a1 * a1 / 0.045) * saturate(dot(N1, L1)) * (i == 0 ? 0.75 : 0.5); }
        diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.08)) * (0.86 + 0.34 * shimmer); lit += diffuseColor.rgb * vec3(1.0, 0.86, 0.62) * shimmer * 0.16 * smoothstep(-0.4, 0.7, page.r);
        #ifdef USE_ENVMAP
          float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))); lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.1) * (0.02 + 0.5 * pow(side, 4.0)); // clear varnish
        #endif
      }
      if (poured) { roughnessFactor = clamp(real.z + 0.1 * (1.0 - cloud), 0.08, 0.6);
        #ifdef USE_ENVMAP
          float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))); lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.32) * vec3(1.0, 0.98, 0.95) * (0.09 + 0.55 * side * side) * clamp(0.3 + 0.75 * cloud, 0.3, 1.7); // a sealed floor: soft light of the room lies on it
        #endif
      }
      if (slabs) { vec2 box = abs(q) - (room.x - room.y); float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y, along = tall ? q.y : q.x, joint = min(abs(along - floor(along + 0.5)), 9.0); if (room.x - abs(along) < 0.5) joint = 9.0; joint = min(joint, abs(abs(q.x) - abs(q.y)) * 0.7);
        diffuseColor.rgb *= (1.0 - 0.3 * smoothstep(0.013, 0.005, joint)); shiny = 0.0;
        diffuseColor.rgb *= 0.95 + 0.1 * h3(vec3(floor(along + 0.5), tall ? 1.0 : 2.0, sign(tall ? q.x : q.y) + 5.0)); // no two stones are quite the same
        float wet = 0.0;
        if (real.w < -1.2) { // splashed by the pool, from a photograph of real splashes: soaked right at the water, then patches, then single drops further out. Around them the stone has drunk some of it: darker, but no longer shiny
          vec2 u2 = q * 0.31 + 0.13; vec4 thrown = texture2D(waves, u2); float off2 = max(out1, 0.0), heavy = smoothstep(0.3, 0.7, n3(vec3(q * 0.7, 3.0))), far2 = 0.16 + 0.36 * heavy;
          float level = thrown.r * 0.9 + 0.75 * smoothstep(far2, 0.0, off2) + 0.3 * (thrown.g - 0.4) * smoothstep(0.55, 0.0, off2) - 0.46 - 0.5 * smoothstep(far2 * 0.8, far2 * 1.9, off2) - 1.2 * (1.0 - smoothstep(0.55, 0.92, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), w2 = max(fwidth(level), 0.02); // one height for drops and soaked edge together, so near drops melt into the edge like water does
          wet = smoothstep(-w2, w2, level); float damp1 = smoothstep(-0.34, 0.0, level) * 0.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.35)) * vec3(0.72, 0.72, 0.72), max(wet, damp1)); roughnessFactor = mix(mix(roughnessFactor, 0.4, damp1), 0.04, wet);
          vec2 slope2 = (vec2(texture2D(waves, u2 + vec2(0.008, 0.0)).r, texture2D(waves, u2 + vec2(0.0, 0.008)).r) - thrown.r) * vec2(-1.0, 1.0); float brim = wet * smoothstep(0.3, 0.0, level); bump += slope2 * brim * 0.9; // the water has a round edge that catches the light
          lit += wet * vec3(0.75, 0.9, 1.0) * (0.05 + 0.2 * brim * smoothstep(0.05, 0.3, dot(slope2, vec2(-0.7, 0.7)))) * mix(1.0, 0.55, smoothstep(0.02, 0.7, page.r));
          #ifdef USE_ENVMAP
            vec3 N2 = normalize(normalize(vNormal) + vec3(bump, 0.0)); lit += getIBLRadiance(normalize(vViewPosition), N2, 0.08) * wet * (0.05 + 0.6 * pow(1.0 - saturate(dot(N2, normalize(vViewPosition))), 4.0));
          #endif
        }
        if (real.w < -1.2) { // round a pool: light from the water plays over the stone, and after dark the lamps in it shine on the edge
          float day = smoothstep(0.02, 0.7, page.r), off1 = max(out1, 0.0), r1 = 1.0 - abs(2.0 * n3(vec3(q * 2.3, tick * 0.35)) - 1.0), r2 = 1.0 - abs(2.0 * n3(vec3(q * 3.7 + 9.0, tick * 0.5)) - 1.0), play1 = pow(r1 * r2, 4.0) * exp(-off1 * 3.0), grey1 = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          lit += diffuseColor.rgb * play1 * vec3(0.7, 0.8, 0.75) * day + (1.0 - day) * grey1 * vec3(0.05, 0.42, 1.0) * (0.95 * exp(-off1 * 3.8) + 1.4 * play1); diffuseColor.rgb = mix(mix(vec3(grey1), diffuseColor.rgb, 0.4) * vec3(0.5, 0.52, 0.6), diffuseColor.rgb, day); } }
      else if (edge) { float mitre = abs(q.x) - abs(q.y); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.014, 0.004, abs(mitre));
        if (real.w < -0.1 && !poured) { // construction plywood: a plain face, its thin layers show on the side, screwed down
          float side = 1.0 - smoothstep(0.3, 0.65, abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y)), ply = (vTall + 0.4) / 0.052, odd = mod(floor(ply), 2.0), glue = min(fract(ply), 1.0 - fract(ply));
          diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.012, 0.004, abs(q.y)); diffuseColor.rgb *= mix(1.0, mix(1.06, 0.6, odd) * (1.0 - 0.4 * smoothstep(0.14, 0.02, glue)), side);
          float along = abs(p.x), over = (tall ? abs(q.x) : abs(q.y)) - 4.29 - (room.x - 4.0); vec2 head = vec2(abs(along - 3.236) < abs(along - 1.236) ? along - 3.236 : along - 1.236, over); float r = length(head), w = fwidth(r), a = 0.4 + 3.0 * h3(vec3(floor(p.x), sign(q))); vec2 slot = abs(mat2(cos(a), -sin(a), sin(a), cos(a)) * head); // four screws on every side
          r *= 0.7; float disc = (1.0 - smoothstep(0.05 - w, 0.05, r)) * (1.0 - side), cross1 = (1.0 - smoothstep(0.007, 0.007 + w, min(slot.x, slot.y))) * step(max(slot.x, slot.y), 0.03); diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.068, 0.05, r) * (1.0 - side);
          float turn1 = atan(head.y, head.x) - 0.9 + (V.x + V.z) * 0.8, streaks = pow(abs(cos(turn1)), 7.0), dome = smoothstep(0.05, 0.036, r) * smoothstep(0.0, 0.02, r); float lamp1 = dot(diffuseColor.rgb, vec3(0.55)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.205, 0.215) * lamp1 * (1.0 - 0.85 * cross1), disc); lit += disc * (1.0 - 0.9 * cross1) * lamp1 * vec3(0.95, 0.98, 1.04) * (0.42 + 1.15 * streaks * dome + 0.6 * smoothstep(0.036, 0.044, r) * smoothstep(-0.2, 0.9, dot(normalize(head + 0.0001), vec2(-0.6, -0.8)))); shiny = 0.7 * disc; roughnessFactor = mix(0.62, 0.22, disc); bump += sign(q) * vec2(1.0, -1.0) * sign(mitre) * smoothstep(0.022, 0.0, abs(mitre)) * 0.08; } }
      else { vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float gap = min(far.x, far.y); diffuseColor.rgb *= (1.0 + 0.1 * vary * (h3(vec3(square, 5.0)) - 0.5)) * (1.0 - (poured ? 0.3 * smoothstep(0.009, 0.003, gap) : 0.5 * smoothstep(0.016, 0.004, gap))); if (!poured) bump += (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.02 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16;
        if (real.w < -4.5) { diffuseColor.rgb *= (1.0 - 0.5 * smoothstep(0.02, 0.007, gap)) * (0.97 + 0.06 * h3(vec3(square, 5.0))); vec2 gx = dFdx(p * real.y), gy = dFdy(p * real.y); const float E = 0.003; float h0 = textureGrad(scan, spot, gx, gy).g; vec2 rise = (vec2(textureGrad(scan, spot + vec2(E, 0.0), gx, gy).g, textureGrad(scan, spot + vec2(0.0, E), gx, gy).g) - h0) / E * real.y;
          bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.014 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.045, 0.004, far) * 0.21 - clamp(rise * 0.022, -0.1, 0.1); }
        if (inlay.r > 0.0) { float w = fwidth(gap), strip = 1.0 - smoothstep(0.018 - w * 0.5, 0.018 + w, gap); diffuseColor.rgb = mix(diffuseColor.rgb, inlay, strip); shiny = mix(shiny, 1.0, strip); roughnessFactor = mix(roughnessFactor, 0.3, strip); } }
      if (shiny > 0.0) { float sheen = q.x * 0.16 - q.y * 0.1; lit += diffuseColor.rgb * shiny * (0.3 + 0.3 * exp(-sheen * sheen * 5.0)); } // metal has nothing bright to mirror from above, so it gets a soft broad light across it
      if (skin == 7) { // dark rock, a scan with its own height, and real lava that lies deep in the cracks
        vec2 gx = dFdx(p * real.y), gy = dFdy(p * real.y); const float E = 0.004; float h0 = sqrt(textureGrad(scan, spot, gx, gy).g); vec2 rise = (vec2(sqrt(textureGrad(scan, spot + vec2(E, 0.0), gx, gy).g), sqrt(textureGrad(scan, spot + vec2(0.0, E), gx, gy).g)) - h0) / E * real.y * 0.11; if (tall) rise = rise.yx; bump -= clamp(rise, -0.5, 0.5);
        diffuseColor.rgb *= 0.72 + 0.5 * h0;
        float near = texture2D(lava, (q + vec2(-2.1, 1.5) * room.w) / 8.0 + 0.5).r, hot = heat.z * smoothstep(0.8, 0.0, distance(q, heat.xy)), slow = n3(vec3(q * 1.1, tick * 0.22)), v = near + (h0 - 0.6) * 0.2 + (slow - 0.5) * 0.03;
        vec2 dive = -V.xz / max(V.y, 0.35), at = q + dive * 0.08; float crack = cut(0.5, v), wall = smoothstep(0.66, 0.5, v), mid = smoothstep(0.55, 0.95, v); // wide rivers; the rock's own shape breaks their banks
        at += (vec2(n3(vec3(at * 1.6, tick * 0.09)), n3(vec3(at * 1.6 + 9.0, tick * 0.09))) - 0.5) * 0.5; // it is thick and folds as it creeps
        float a1 = sqrt(texture2D(scan, at * 0.34 + vec2(tick * 0.012, tick * 0.004)).b), a2 = sqrt(texture2D(scan, at * 0.8 + 0.4 - vec2(tick * 0.007, tick * 0.010)).b), T = clamp(0.2 + (a1 * 0.6 + a2 * 0.4 - 0.5) * 1.5 + 0.55 * mid + 0.25 * hot - 0.35 * wall, 0.0, 1.0);
        if (crack > 0.0) { vec4 plate = cells(at * 4.2 + vec2(tick * 0.05, tick * 0.02)); float skinned = smoothstep(0.1, 0.17, plate.x) * step(0.5, plate.y); T = mix(T, 0.1 + 0.14 * a2, skinned * (0.92 - 0.25 * hot)); } // plates of cooled crust drift on it
        vec3 magma = mix(mix(vec3(0.05, 0.006, 0.002), vec3(0.85, 0.07, 0.004), smoothstep(0.08, 0.38, T)), mix(vec3(1.0, 0.33, 0.02), vec3(1.0, 0.82, 0.34), smoothstep(0.62, 0.95, T)), smoothstep(0.36, 0.66, T));
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.6 * smoothstep(0.34, 0.49, v)), vec3(0.01), crack); roughnessFactor = mix(roughnessFactor, 0.7, crack); bump *= 1.0 - crack;
        lit += magma * crack * (1.15 + 0.3 * hot) + vec3(1.0, 0.22, 0.03) * near * near * (1.0 - crack) * (0.34 + 0.14 * slow) * (0.4 + h0) + diffuseColor.rgb * mix(vec3(1.0, 0.42, 0.12), vec3(0.2, 0.5, 1.0), smoothstep(0.35, 0.05, distance(q, heat.xy)) * 0.7) * hot * hot * 2.2; }
    }
    else if (skin == 3) { // a shallow pool: you look down through the surface at tiles on its floor. Depth gives the colour, light draws lines on the floor, foam sits wherever the water touches something
      vec2 flow = vec2(tick * 0.05, tick * 0.035); float e = 0.05, w0 = n3(vec3(q * 1.5 + flow, tick * 0.28)), wx = n3(vec3((q + vec2(e, 0.0)) * 1.5 + flow, tick * 0.28)), wz = n3(vec3((q + vec2(0.0, e)) * 1.5 + flow, tick * 0.28)); vec2 slope = vec2(w0 - wx, w0 - wz) / e;
      vec3 N = normalize(vec3(slope.x * 0.09, 1.0, slope.y * 0.09)), ray = refract(-V, N, 0.752); float depth = 0.618, low = depth / max(-ray.y, 0.2), side = 9.0; vec2 wall = vec2(ray.x > 0.0 ? room.x : -room.x, ray.z > 0.0 ? room.x : -room.x); if (room.z * ray.z < 0.0) wall.y = 0.0;
      vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001)); side = max(min(reach.x, reach.y), 0.0); bool onWall = side < low; float far = min(low, side), down = far * -ray.y / depth; vec2 at = q + ray.xz * far; if (onWall) at -= sign(ray.xz) * 0.003;
      vec2 tile = floor(at); float dark = mod(tile.x + tile.y, 2.0); vec2 in1 = fract(at), rest = min(in1, 1.0 - in1); float line = min(rest.x, rest.y);
      // glazed tiles on the floor and, in the same rows, up the walls. Each lies a hair crooked and has rounded edges, so the light from the left catches it a little differently
      vec3 floor1 = (onWall ? mix(pal[0], pal[1], 0.16 + 0.42 * down) : pal[dark > 0.5 ? 1 : 0] * (0.96 + 0.08 * h3(vec3(tile, 5.0))) * (1.0 - 0.16 * smoothstep(0.03, 0.012, line))); float glint = 0.0;
      { vec2 bit = onWall ? vec2((reach.x < reach.y ? at.y : at.x) * 6.0, down * 1.5) : at * 6.0, in2 = fract(bit) - 0.5, a2 = abs(in2); float w2 = max(length(fwidth(q)) * 6.0, 0.02), clear = 1.0 - smoothstep(0.25, 0.7, w2), k2 = h3(vec3(floor(bit), 8.0)); vec2 tilt = (vec2(k2, h3(vec3(floor(bit), 9.0))) - 0.5) * 0.5 + sign(in2) * smoothstep(0.33, 0.48, a2) * 0.85; tilt += (vec2(n3(vec3(bit * 1.3, 2.0)), n3(vec3(bit * 1.3, 7.0))) - 0.5) * 0.35; // hand-made glaze is never quite flat
        float face = dot(tilt, vec2(-0.62, 0.52)), joint = smoothstep(0.45 - w2, 0.485, max(a2.x, a2.y)); floor1 *= mix(1.0, (0.93 + 0.14 * k2) * (1.0 + 0.34 * face) * (1.0 - 0.2 * joint), clear); glint = clear * (1.0 - joint) * pow(saturate(0.55 + face), 6.0); floor1 += pal[0] * glint * 0.16; }
      vec2 on2 = at + slope * 0.05; vec3 web1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 2.05 - vec2(tick * 0.012, 0.0), tick), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 2.63 + vec2(0.37, tick * 0.01), tick + 2.3), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05)))); // the light of the Zen river: two copies take turns, no repeat to be seen
      floor1 = floor1 * mix(vec3(1.0), 0.72 + 0.3 * web1, onWall ? 0.5 : 1.0) + 0.035 * max(web1 - 1.0, 0.0) * dot(pal[0], vec3(0.45));
      vec2 lamp = at - vec2(0.26, -0.23) * down, stand = fract(lamp) - 0.5; float rimShade = max(smoothstep(0.34, 0.14, at.x + room.x), smoothstep(0.3, 0.12, room.x - at.y)), under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.42, 0.24, length(stand)); // the lamp shines in from one side
      floor1 *= 1.0 - (onWall ? 0.0 : 0.3 * max(rimShade, under));
      diffuseColor.rgb = mix(floor1, pal[1] * vec3(0.5, 0.82, 1.0), 0.3 * down + 0.1 * (1.0 - V.y)); diffuseColor.rgb *= 0.95 + 0.1 * smoothstep(0.35, 0.65, w0);
      vec2 box = abs(q) - (room.x - room.y); float edge = -(length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y); if (room.z != 0.0) edge = min(edge, abs(q.y));
      vec2 mid = fract(q) - 0.5; float shore = edge + 0.03; if (room.w < 0.5) for (int i = 0; i < 4; i++) { vec2 c = floor(q - 0.5) + vec2(i % 2, i / 2); if (max(abs(c.x + 0.5), abs(c.y + 0.5)) > 4.0) continue; float foot = texelFetch(feet, ivec2(c + 4.0), 0).r, s2 = length(q - c - 0.5) - 0.29 + (1.0 - foot) * 0.8; shore = min(shore, s2); }
      float rough1 = n3(vec3(q * 5.5 + flow * 3.0, tick * 0.45)) * 0.65 + n3(vec3(q * 11.0 - flow * 4.0, tick * 0.6)) * 0.35, breath = 0.5 + 0.5 * sin(tick * 1.1 + n * 5.0);
      float px = length(fwidth(q)) * 0.8, foam = 1.0 - smoothstep(-px, px, shore + (rough1 - 0.5) * 0.13 - 0.068 - 0.038 * breath), here = smoothstep(0.34, 0.68, n3(vec3(q * 2.1, tick * 0.3))), lace = (1.0 - smoothstep(-px, px, abs(shore - 0.17 - 0.06 * breath + (rough1 - 0.5) * 0.07) - 0.031 * sqrt(here))) * smoothstep(0.0, 0.55, here) * 0.85;
      float white = max(foam, lace); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), white); roughnessFactor = mix(0.09, 0.7, max(foam, lace)); bump = slope * 0.045;
      for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) { float d = distance(q, beats[i].xy), x1 = d - 0.3 - beats[i].z * 1.05, fade1 = exp(-beats[i].z * 1.9), ring1 = smoothstep(0.034 * fade1 + px, 0.034 * fade1 - px, abs(x1 + (rough1 - 0.5) * 0.07)) * smoothstep(0.08, 0.35, fade1) * smoothstep(0.25, 0.6, n3(vec3(q * 2.1, 3.0 + tick * 0.3)) + fade1 * 0.4); white = max(white, ring1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), ring1); } // a clean ring runs out from where a piece came down
      float night = clamp(2.0 - 2.0 * pal[0].g / 0.79, 0.0, 1.0), beam = 0.17, bulb = 0.0, first = floor((at.y - 1.0) * 0.5) * 2.0 + 1.0; // after dark lamps in both side walls light the water from inside
      if (night > 0.01) for (int i = 0; i < 4; i++) { float z = first + float(i % 2) * 2.0; if (abs(z) > room.x || (room.z != 0.0 && z * at.y < 0.0)) continue; vec2 d = at - vec2(i < 2 ? -room.x : room.x, z); float r = length(d) + 0.01, ang = atan(d.y, abs(d.x));
        float rays = 0.3 + 1.5 * smoothstep(0.3, 0.8, n3(vec3(ang * 5.5 + float(i) * 7.0, r * 0.3, tick * 0.25)) * 0.6 + n3(vec3(ang * 13.0 + float(i) * 3.0, r * 0.2, tick * 0.4)) * 0.4); beam += 1.35 * exp(-r * 0.6) * pow(cos(ang), 1.4) * mix(1.0, rays, smoothstep(0.1, 0.9, r)) + 0.35 * exp(-r * r * 5.0);
        if (onWall && abs(d.x) < 0.02) bulb += smoothstep(0.125, 0.095, length(vec2(d.y, (down - 0.5) * depth))); }
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.28, 0.42), night);
      lit += night * (pow(max(floor1, vec3(0.0)), vec3(1.1)) * vec3(0.16, 0.8, 1.25) * beam * 1.45 * (1.0 - 0.7 * white) + vec3(0.0, 0.045, 0.1) * beam * (1.0 - white) + white * vec3(0.1, 0.24, 0.32) * (0.5 + beam) + bulb * vec3(0.75, 0.95, 1.0)); }
    else if (skin == 14) { // a clear shallow river over a bed of single wet stones, dark ones and light ones
      vec4 run = current(q, room.w); float turn = fract(tick * 0.22), turn2 = fract(tick * 0.22 + 0.5), swap = abs(turn - 0.5) * 2.0; vec2 pull = run.xy * (turn - 0.5) * 0.9, pull2 = run.xy * (turn2 - 0.5) * 0.9;
      vec2 big = mix(wave((q - pull) * 0.17), wave((q - pull2) * 0.17 + 0.37), swap), fine = mix(wave((q - pull) * vec2(0.36, 0.41)), wave((q - pull2) * vec2(0.36, 0.41) + 0.61), swap); vec2 slope = big * 0.62 + fine * 0.38;
      vec3 N = normalize(vec3(slope.x * 0.5, 1.0, slope.y * 0.5)), ray = refract(-V, N, 0.752); float depth = 0.1, low = depth / max(-ray.y, 0.2); vec2 wall = vec2(ray.x > 0.0 ? room.x : -room.x, ray.z > 0.0 ? room.x : -room.x); if (room.z * ray.z < 0.0) wall.y = 0.0;
      vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001)); float side = max(min(reach.x, reach.y), 0.0); bool onWall = side < low; float far = min(low, side), down = far * -ray.y / depth;
      vec2 gx = dFdx(q * 0.25), gy = dFdy(q * 0.25), at = q + ray.xz * far, lean = ray.xz / max(-ray.y, 0.2) * 0.12; float h = 0.5; for (int i = 0; i < 4; i++) h = mix(h, textureGrad(scan, (at + lean * (0.5 - h)) * 0.25, gx, gy).a, 0.7); vec2 on1 = at + lean * (0.5 - h);
      vec4 st = textureGrad(scan, on1 * 0.25, gx, gy); const float E = 0.0025; vec2 rise = (vec2(textureGrad(scan, on1 * 0.25 + vec2(E, 0.0), gx, gy).a, textureGrad(scan, on1 * 0.25 + vec2(0.0, E), gx, gy).a) - st.a) / E * 0.25 * 0.16;
      float day = pal[0].g / 0.515; float pale = smoothstep(0.08, 0.45, st.g); vec3 wet = pow(st.rgb, vec3(1.12)) * mix(vec3(0.76, 1.0, 0.97), vec3(0.86, 0.76, 0.6), pale), floor1 = wet * day * clamp(1.0 + dot(-rise, vec2(-0.75, 0.66)) * 0.75, 0.5, 1.45); if (onWall) floor1 = vec3(0.11, 0.115, 0.11) * day * (1.0 - 0.4 * down);
      vec2 on2 = on1 + slope * 0.05; vec3 light1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 2.05 - vec2(tick * 0.012, 0.0), tick), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 2.63 + vec2(0.37, tick * 0.01), tick + 2.3), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05)))); // two copies, turned and sized differently, take turns over the board: no repeat to be seen
      floor1 = floor1 * mix(vec3(1.0), 0.6 + 0.54 * light1 * vec3(1.08, 1.0, 0.84), onWall ? 0.5 : 1.0) + 0.016 * max(light1 - 1.0, 0.0) * vec3(1.1, 1.0, 0.75) * day;
      vec2 lamp = at - vec2(0.26, -0.23) * 0.38 * down, stand = fract(lamp) - 0.5; float rimShade = max(smoothstep(0.2, 0.05, at.x + room.x), smoothstep(0.18, 0.04, room.x - at.y)), under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.4, 0.22, length(stand)); floor1 *= 1.0 - (onWall ? 0.0 : 0.45 * max(rimShade, under));
      vec3 seen1 = floor1 * exp(-vec3(1.2, 0.3, 0.46) * far * 1.7) + vec3(0.0, 0.015, 0.013) * day; // water takes the red out of the light first, the longer the way the more
      float theta = saturate(dot(V, N)), sky = 0.02 + 0.98 * pow(1.0 - theta, 5.0); float face = dot(slope, vec2(-0.55, -0.835)); // small sharp glints where a ripple faces the light, and a faint sheen beside them
      diffuseColor.rgb = seen1 * (1.0 - sky); lit += vec3(0.8, 0.92, 1.0) * day * (sky * 0.6 + 0.05 * smoothstep(0.12, 0.44, face) + 0.16 * smoothstep(0.46, 0.6, face));
      vec2 sway = 0.16 * (vec2(n3(vec3(q * 2.3, tick * 0.12)), n3(vec3(q * 2.3 + 31.0, tick * 0.12))) - 0.5) + 0.05 * (vec2(n3(vec3(q * 7.0, tick * 0.2)), n3(vec3(q * 7.0 + 17.0, tick * 0.2))) - 0.5), fa = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull) / 1.2, fb = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull2) / 1.2 + 0.43; float lace = mix(froth(fa), froth(fb), swap);
      float edge = room.x - max(abs(q.x), abs(q.y)) + 0.012 * big.x, ebb = 0.5 + 0.5 * sin(tick * 0.5 + 6.0 * n3(vec3(q * 0.7, 9.0))), patch1 = smoothstep(0.3, 0.75, n3(vec3(q * 1.1 - vec2(tick * 0.05, 0.0), 2.0))), wide = room.w > 0.5 ? 1.0 : 0.0; // foam comes and goes in patches, never all around
      float m = max(run.z * (0.56 + 0.3 * patch1), (1.0 - wide) * (0.45 + 0.5 * patch1) * exp(-max(edge, 0.0) / (0.07 + 0.1 * ebb * patch1))), foam = 0.62 * lace * smoothstep(0.0, 0.9, 1.35 * m + 0.75 * lace - 0.85) * smoothstep(0.03, 0.4, m) + 0.1 * m;
      float rest1 = abs(run.w - 0.325 - 0.012 * fine.x), wpx = length(fwidth(q)); float line = (1.0 - wide) * max(smoothstep(0.012 + wpx, 0.0, abs(edge - 0.018)), 0.8 * smoothstep(0.01 + wpx, 0.0, rest1)); lit += vec3(0.86, 0.95, 1.0) * day * line * 0.2; // the water climbs a hair up whatever stands in it, and that edge catches the light
      diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - wide) * smoothstep(0.09, 0.0, edge); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.86) * day, foam); roughnessFactor = mix(0.04, 0.6, foam); bump = slope * 0.16 * (1.0 - foam); }
    else if (skin == 10) { // (night look picked by the owner, 29 December: leave it) clear glass, not paint: you see the floor below through it, with the real shadows of the pieces lying down there and not on the glass. Half of the tiles are lightly etched
      vec3 tint = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66); float etched = deep < 0.5 ? 1.0 : 0.0, shade = 0.0, day = smoothstep(0.02, 0.7, page.r); vec3 back = page;
      // what the glass mirrors: no picture, just one big soft light high up behind the board. Each point looks up at it from its own angle, so it falls off across the glass and moves a little with the camera
      vec2 aside = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), above = q - V.xz / max(V.y, 0.3) * 9.0; above = vec2(dot(above, aside), dot(above, vec2(-aside.y, aside.x)));
      float glow = room.w > 0.5 ? 0.55 : exp(-dot((above - vec2(-6.0, -15.0)) * vec2(0.062, 0.088), (above - vec2(-6.0, -15.0)) * vec2(0.062, 0.088))); { vec2 mid = (q - V.xz / max(V.y, 0.3) * 0.7) * 0.19; glow = mix(room.w > 0.5 ? 0.55 : 0.34 + 0.5 * exp(-dot(mid, mid)), glow, day); } vec3 gleam = mix(mix(vec3(0.2, 0.58, 0.6), vec3(0.42, 0.94, 0.88), glow), vec3(1.0), day); float tight = room.w > 0.5 ? 0.3 : mix(0.2 + 0.4 * glow, smoothstep(0.5, 0.92, glow), day); float sheen = mix(mix(0.02 + 0.045 * glow, 0.03 + 0.11 * glow, etched), glow * glow * 0.46 * mix(1.0, 0.78, etched), day);
#ifdef FLOORSHADE
      { float low = 0.4, wide = mix(0.075, 0.12, etched), spin = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); vec2 at = q - V.xz / max(V.y, 0.35) * low + vec2(-0.42, 0.37) * low; // from the spot on the floor back up along the light, to where that light came through the glass
        for (int i = 0; i < 24; i++) { float a = float(i) * 2.4 + spin, r = sqrt((float(i) + 0.5) / 24.0) * wide * 1.06; vec4 c2 = directionalShadowMatrix[0] * vec4(at.x + cos(a) * r, 0.004, at.y + sin(a) * r, 1.0); c2.xyz /= c2.w; shade += 1.0 - texture2DCompare(directionalShadowMap[0], c2.xy, c2.z + directionalLightShadows[0].shadowBias); } shade /= 24.0; }
#endif
      vec3 through = back * mix(mix(vec3(0.86), vec3(0.84, 0.98, 0.94), day), vec3(1.0), glow) * (1.0 - 0.28 * shade) * mix(vec3(1.0), tint * vec3(0.98, 1.05, 1.03), 0.72) + tint * 0.02; through *= mix(mix(vec3(0.34, 0.56, 0.56), vec3(0.72, 0.9, 0.9), etched), vec3(1.0), day);
      if (deep > 1.5) { float up = smoothstep(0.0, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y); diffuseColor.rgb = vec3(0.0); lit = mix(mix(vec3(0.02, 0.17, 0.13), vec3(0.09, 0.42, 0.33), day), mix(through, gleam, sheen * 0.8), up); roughnessFactor = 0.06; lit += (1.0 - day) * vec3(0.0, 0.012, 0.011); } // looking into the sheet from the side you see the green of the glass
      else { vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float grain = n3(vec3(q * 90.0, 1.0)) - 0.5, gap = min(far.x, far.y);
        vec2 low = fract(q + ray.xz / -ray.y * 0.13), l2 = min(low, 1.0 - low); float below = min(l2.x, l2.y); // the lower edge of the tile, seen through its thickness
        through *= mix(vec3(0.62, 0.85, 0.79), vec3(1.0), smoothstep(0.0, mix(0.03, 0.05, etched), below)); through *= 1.0 - 0.5 * smoothstep(0.016, 0.004, gap);
        diffuseColor.rgb = mix(vec3(0.5, 0.95, 0.84), vec3(0.9, 1.0, 0.98), day) * etched * mix(0.05, 0.12, day) * (1.0 + 0.15 * grain); roughnessFactor = mix(0.03, 0.2, etched);
        haze1 = gleam * sheen; lit = mix(through * (1.0 - 0.06 * etched), gleam, sheen) + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 180.0 * day;  bump = etched * 0.012 * (vec2(grain, n3(vec3(q * 90.0 + 20.0, 1.0)) - 0.5)) + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16; } }
    else if (skin == 15) { // a lawn: a scan of real grass with its own height. Walking down the line of sight makes near blades cover what is behind them. Light squares are mown away from you, dark ones towards you
      const float TALL = 0.085; vec2 slide = V.xz / max(V.y, 0.35), px = vec2(length(dFdx(q)), length(dFdy(q))); float blur = max(log2(max(px.x, px.y) * real.y * 1024.0), 0.0), gust = n3(vec3(q * 0.55 - vec2(tick * 0.42, tick * 0.17), tick * 0.1)) + 0.4 * n3(vec3(q * 1.9 - tick * 0.7, 3.0)) - 0.7, level = 1.0, h = 0.0; vec2 at = q, uv = q; float pale = 1.0;
      for (int i = 0; i < 12; i++) { level = 1.0 - float(i) / 12.0; at = q + slide * level * TALL; vec2 cell = floor(q + 0.0001); pale = 1.0 - mod(cell.x + cell.y, 2.0); vec2 lean = vec2(0.5 * gust, (pale > 0.5 ? -1.0 : 1.0) * 0.75 + 0.35 * gust); uv = (at - lean * level * TALL) * real.y + (pale > 0.5 ? vec2(0.0) : vec2(0.37, 0.61)); h = textureLod(scan, uv, blur).a; if (h >= level) break; }
      vec3 look = textureLod(scan, uv, blur).rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)); vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float foot = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(q + 4.0), 0.0, 7.0)), 0).r, trod = foot * smoothstep(0.47, 0.27, length(in1 - 0.5));
      diffuseColor.rgb = pal[pale > 0.5 ? 0 : 1] * mix(vec3(1.0), look, 0.85) * (0.42 + 0.85 * level) * (0.94 + 0.12 * h3(vec3(square, 5.0))) * (1.0 - 0.5 * trod) * (1.0 + 0.16 * gust);
      lit += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * 0.14 * level * smoothstep(0.02, 0.7, page.r); bump = (vec2(dFdx(level), -dFdy(level)) * 0.5 + vec2(gust * 0.05, pale > 0.5 ? -0.05 : 0.05)); roughnessFactor = 0.92; } // thin blades let some sun through
    else if (skin == 16) { // an infinity mirror dance floor. Light squares: milky plastic lit from below, colours drift and breathe. Black squares: a mirrored shaft with small lights along its walls, repeated down until they are lost. Where a piece lands a rainbow runs out, square by square
      float day = smoothstep(0.02, 0.7, page.r); vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix); bool rim = deep > 1.5, tall = abs(q.x) > abs(q.y);
      if (rim) { // the frame: black plastic, rubbed grey along its edges where feet and hands touch it. The marks are scans
        vec2 p = tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall); vec3 mark1 = texture2D(scan, p * 0.31 + (tall ? 0.4 : 0.0)).rgb, fine = texture2D(scan, p * 0.83 + 0.2).rgb; float curve = smoothstep(0.985, 0.8, up1.y) * smoothstep(0.02, 0.35, up1.y), rubbed = smoothstep(0.62, 0.95, curve * 0.72 + mark1.b * 1.5 + 0.35 * fine.r - 0.12), scratch = clamp(mark1.r * 1.5 + fine.g * 0.7, 0.0, 1.0);
        diffuseColor.rgb = vec3(0.012, 0.0125, 0.015) + rubbed * vec3(0.12, 0.122, 0.13) + scratch * 0.075 * (0.35 + curve); roughnessFactor = clamp(0.24 + 0.5 * mark1.b + 0.3 * rubbed + 0.2 * scratch, 0.1, 0.8);
        if (room.w < 0.5) { float off9 = max(max(abs(q.x), abs(q.y)) - room.x, 0.0); lit += texture2D(party, clamp(q, -3.5, 3.5) / 8.0 + 0.5).rgb * exp(-off9 * 4.5) * (0.03 + 0.14 * rubbed + 0.1 * scratch) * mix(1.0, 0.7, day); } } // the squares shine onto the frame
      else {
      vec2 in1 = fract(q), far = min(in1, 1.0 - in1), mid = in1 - 0.5; float gap = min(far.x, far.y), on1 = deep < 0.5 ? 1.0 : 0.0, turn1 = one > 0.5 ? 1.0 : -1.0; if (room.w > 0.5) on1 = 1.0; vec2 uv = (one > 0.75 || one < 0.25 ? q.yx : q) * 0.31 * turn1 + vec2(one, h3(vec3(square, 8.0))) * 5.0; vec3 mark1 = texture2D(scan, uv).rgb, fine = texture2D(scan, uv * 2.3).rgb;
      float near = exp(-gap * 13.0), rubbed = smoothstep(0.5, 0.9, near * 0.62 + mark1.b * 1.45 + 0.3 * fine.r - 0.1) * near, scratch = clamp(mark1.r * (2.0 + 2.0 * near) + fine.g * 0.8, 0.0, 1.0), seam = smoothstep(0.012, 0.022, gap + 0.006 * (fine.b - 0.3));
      vec2 tile = square + 0.5; vec3 wave = vec3(0.0); float hit = 0.0;
      ${DANCE}
      if (on1 > 0.5) { // milky plastic over a light: soft and even, brighter where the strips sit along its edges, a clear bright rim
        vec3 own = GLOW(HUE(tile)); if (room.w > 0.5) own = q.x < 0.0 ? (q.y < 0.0 ? vec3(1.0, 0.1, 0.5) : vec3(1.0, 0.62, 0.04)) : (q.y < 0.0 ? vec3(0.06, 0.6, 1.0) : vec3(0.42, 0.16, 1.0)); float breath = 0.84 + 0.16 * sin(tick * 1.25 + one * 6.283 + dot(tile, vec2(0.7, 0.4))); vec3 c = mix(own * breath, wave * 1.3, hit * 0.85); float strips = exp(-far.x * 6.0) + exp(-far.y * 6.0), even = 0.27 + 0.6 * strips + 0.1 * (0.5 - mid.y) + 0.035 * (n3(vec3(q * 60.0, 2.0)) - 0.5); c = mix(pow(c, vec3(1.35)), c, smoothstep(0.2, 1.0, strips));
        lit = c * even * mix(1.0, 1.12, day) + dot(c, vec3(0.33)) * 0.09 * strips; lit += (c * 0.55 + 0.1) * smoothstep(0.05, 0.036, gap) * smoothstep(0.018, 0.03, gap); // the rim
        lit = lit * (1.0 - 0.45 * rubbed) + scratch * (0.05 + 0.16 * c); lit *= seam; }
      else { // a shaft that goes straight down into the board, a mirror at the bottom doubles it again and again. Your look is followed down to the wall it meets, so it lies in the board and only perspective changes it
        vec2 slope = -V.xz / max(V.y, 0.25); slope = mix(vec2(-0.0004), slope, step(0.0004, abs(slope))); vec2 wall1 = (sign(slope) * 0.478 - mid) / slope; bool sideways = wall1.x < wall1.y; float sink = max(min(wall1.x, wall1.y), 0.0); vec2 low = mid + slope * sink;
        const float R9 = 0.105; float steep = max(sideways ? abs(slope.x) : abs(slope.y), 0.05), px = fwidth(q.x), px2 = fwidth(q.y), row = sink / R9 - 0.45, along = (sideways ? low.y : low.x) / 0.956 * 15.0 + 0.5, thin = (sideways ? px : px2) / steep / R9, wide = (sideways ? px2 : px) * 15.0;
        vec3 own = mix(GLOW(HUE(tile)), wave * 1.5, hit * 0.85), pale9 = mix(own, vec3(0.75, 0.8, 0.9) * (0.4 + 0.6 * dot(own, vec3(0.33))), 0.3); vec2 dot1 = vec2(fract(along) - 0.5, fract(row) - 0.5); float level = max(floor(row), 0.0), lose = 0.3 - 0.07 * sin(tick * 0.55 + one * 6.283); // how fast the rows are lost in the dark; it swells and sinks slowly
        vec2 fat = vec2(0.2 + 0.5 * wide, 0.2 + 0.5 * thin); float bead = exp(-dot(dot1 / fat, dot1 / fat)) * (0.04 / (fat.x * fat.y)), sharp = 1.0 - smoothstep(0.4, 1.0, max(thin, wide)); bead = mix(0.126, bead, sharp) * step(0.0, row);
        lit = pale9 * bead * exp(-level * lose) * 0.95 + own * (0.1 * exp(-sink * 2.4) + 0.12 * exp(-sink * 16.0)); // the lamps, and a breath of their light on the wall
        lit *= mix(1.0, 0.85, day);
        lit = lit * seam + (rubbed * 0.05 + scratch * 0.045) * mix(vec3(0.5, 0.55, 0.7), vec3(1.0), day); }
      haze1 = mix(vec3(0.12, 0.13, 0.2), vec3(0.6), day) * (0.02 + 0.5 * pow(1.0 - saturate(V.y), 5.0)) * seam;
      diffuseColor.rgb = vec3(0.006) + (scratch * 0.05 + rubbed * 0.09) * seam; lit += haze1; roughnessFactor = clamp(0.06 + 0.4 * scratch + 0.45 * rubbed + 0.16 * mark1.b, 0.05, 0.8); bump = (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.034, 0.014, far) * 0.25; } }
    else if (skin == 17) { // an old street in the rain at dusk: paving slabs and setts, both scans with their own height. Everything is wet, water stands where the ground is low, and the street lamps break up over the stones
      bool kerb = deep > 1.5, tall = abs(q.x) > abs(q.y); vec2 box = abs(q) - (room.x - room.y); float out1 = kerb ? length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y : 0.0, run1 = tall ? q.y : q.x, stone1 = clamp(floor(run1), -room.x, room.x - 1.0), day = smoothstep(0.02, 0.7, page.r);
      vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix); vec2 uv, gx = dFdx(q * real.y), gy = dFdy(q * real.y), in1 = fract(q), far = min(in1, 1.0 - in1), turn1 = vec2(1.0, 0.0); float gap = min(far.x, far.y), water = 0.0, high = 1.0, dim1 = 1.0;
      const float DEEP = 0.065; // light and dark squares are both street stones, laid across each other
      #define STONE(p) smoothstep(0.1, 0.86, textureGrad(scan, p, gx, gy).a)
      if (kerb) { square = vec2(stone1, tall ? 20.0 + sign(q.x) : 30.0 + sign(q.y)); one = h3(vec3(square, 3.0)); float pick1 = h3(vec3(square, 8.0)); vec2 slab1 = pick1 < 0.25 ? vec2(0.255, 0.165) : pick1 < 0.5 ? vec2(0.245, 0.505) : pick1 < 0.75 ? vec2(0.56, 0.505) : vec2(0.81, 0.84), on1 = vec2(run1 - stone1 - 0.5, out1 - vTall - 0.38);
        if (stone1 < -room.x + 0.5) on1.x += 0.27; if (stone1 > room.x - 1.5) on1.x -= 0.27; bool corner = stone1 < -room.x + 0.5 || stone1 > room.x - 1.5; uv = slab1 + on1 * (corner ? 0.2 : real.y); float s2 = length(fwidth(q)) * 0.2 + 0.0001; gx = vec2(s2, 0.0); gy = vec2(0.0, s2); }
      else { bool pale = deep < 0.5; if (pale) turn1 = vec2(0.0, 1.0); mat2 lay1 = mat2(turn1.x, turn1.y, -turn1.y, turn1.x); uv = lay1 * q * real.y + (pale ? vec2(0.37, 0.21) : vec2(0.0)); gx = lay1 * gx; gy = lay1 * gy;
        water = mix(0.06, 0.5, smoothstep(0.42, 0.66, n3(vec3(q * 0.75, 11.0)) * 0.68 + n3(vec3(q * 1.9, 4.0)) * 0.32)); // rain stands between the stones, deeper in some places. The stones stick out of it
        vec2 slide = lay1 * (-V.xz / max(V.y, 0.35)) * DEEP * real.y; float before = 0.0, k = 0.0, last1 = 1.0; // walk down the line of sight until it meets a stone or the water
        float steps = ceil(mix(24.0, 9.0, smoothstep(0.35, 0.95, V.y))); for (int i = 1; i <= 24; i++) { if (float(i) > steps) break; k = float(i) / steps; float under1 = k - 1.0 + max(STONE(uv + slide * k), water); if (under1 >= 0.0) { last1 = k - under1 / max(under1 - before, 0.001) / steps; break; } before = under1; }
        uv += slide * last1; high = 1.0 - last1; }
      const float E = 0.004; vec4 look = textureGrad(scan, uv, gx, gy); vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)); vec2 rise = vec2(STONE(uv + vec2(E, 0.0)) - STONE(uv - vec2(E, 0.0)), STONE(uv + vec2(0.0, E)) - STONE(uv - vec2(0.0, E))) / (2.0 * E); float h0 = STONE(uv), pool = kerb ? smoothstep(0.62, 0.2, n3(vec3(q * 0.9, 11.0)) * 0.6 + n3(vec3(q * 3.1, 4.0)) * 0.4) * 0.7 * smoothstep(0.9, 0.99, up1.y) : smoothstep(water + 0.03, water - 0.02, h0);
      rise = kerb ? (tall ? rise.yx * sign(q.x) : vec2(rise.x, rise.y * sign(q.y))) * 0.014 * up1.y : vec2(dot(rise, turn1), dot(rise, vec2(-turn1.y, turn1.x))) * DEEP * real.y * 0.85;
      vec2 ring = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 p1 = q * (2.3 + 1.1 * float(i)) + float(i) * 5.7, c1 = floor(p1); float t1 = tick * 0.8 + h3(vec3(c1, 3.0 + float(i))) * 9.0, k1 = fract(t1); vec2 d1 = fract(p1) - 0.3 - 0.4 * vec2(h3(vec3(c1, floor(t1))), h3(vec3(c1 + 7.0, floor(t1)))); float r1 = length(d1) + 0.001, x1 = (r1 - k1 * 0.3) * 42.0; ring += d1 / r1 * sin(x1) * exp(-x1 * x1 * 0.08) * (1.0 - k1) * step(0.45, h3(vec3(c1, floor(t1) + 5.0))); } // drops
      vec2 lean = -rise * (1.0 - pool) + ring * mix(0.03, 0.15, pool); vec3 N = normalize((kerb ? up1 : vec3(0.0, 1.0, 0.0)) + vec3(lean.x, 0.0, lean.y)), spot3 = vec3(q.x, kerb ? vTall : (high - 1.0) * DEEP, q.y), own = diffuseColor.rgb;
      float shut = kerb ? 1.0 : mix(1.0, smoothstep(-0.1, 0.75, h0), 1.0 - pool); vec3 grey1 = look.rgb / mean1; own *= mix(vec3(1.0), mix(vec3(dot(grey1, vec3(0.33))), grey1, 0.6), 0.95);
      diffuseColor.rgb = own * mix(vec3(0.2, 0.3, 0.52), vec3(0.5, 0.54, 0.6), day) * mix(0.16, 1.0, shut) * (1.0 - 0.35 * pool); roughnessFactor = mix(0.34, 0.06, pool);
      vec3 R = reflect(-V, N); float f1 = 0.035 + 0.965 * pow(1.0 - saturate(dot(N, V)), 5.0); float gloss = (f1 * 1.5 + mix(kerb ? 0.07 : 0.3, 0.16, max(deep < 0.5 ? 0.0 : 1.0, pool * 0.6))) * mix(0.25, 1.0, shut) * (0.7 + 0.6 * n3(vec3(q * 2.6, 2.0))), calm1 = kerb ? 1.0 : smoothstep(0.6, 0.9, N.y); gloss *= calm1; // steep sides of a stone do not sparkle
      vec2 aside = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), back1 = vec2(-aside.y, aside.x); vec3 R1 = vec3(dot(R.xz, aside), R.y, dot(R.xz, back1)); float run2 = (dot(q, back1) + room.x * 1.5) / max(-R1.z, 0.12), street = (dot(q, aside) + R1.x * run2) / room.x * 4.0, up2 = max(R1.y, 0.0) * run2 / room.x * 4.0, shop = floor(street / 1.7), in3 = abs(fract(street / 1.7) - 0.5) * 2.0, pick2 = h3(vec3(shop, 4.0, 9.0));
      vec3 front = pick2 < 0.6 ? vec3(1.0, 0.62, 0.24) : pick2 < 0.74 ? vec3(1.0, 0.16, 0.1) : pick2 < 0.86 ? vec3(0.12, 0.42, 1.0) : pick2 < 0.94 ? vec3(1.0, 0.42, 0.08) : vec3(1.0, 0.82, 0.55); float lit1 = pow(1.0 - in3, 1.3) * 1.5 * exp(-up2 * 0.2) * step(0.0, R1.y) * step(R1.z, -0.05);
      haze1 = (mix(vec3(0.07, 0.2, 0.52), vec3(0.62, 0.72, 0.86), day) * mix(1.0, 0.55, saturate(R.y)) * smoothstep(-0.3, 0.15, R.y) + front * lit1 * mix(3.0, 0.9, day)) * gloss; // the sky after sunset, and the shops below it
      float size1 = room.x / 4.0; for (int i = 0; i < 8; i++) { vec2 side1 = vec2(i % 2 == 0 ? -1.0 : 1.0, (i < 4 ? -1.0 : 1.0) * (i % 4 < 2 ? 1.55 : 3.98)); if (abs(room.z) > 0.5 && side1.y * room.z < 0.0) continue; // the lanterns that hang over both sides
        vec3 to = vec3(side1.x * 4.12, 0.98 + 0.055 * sin(tick * 1.1 + side1.x * 1.3 + side1.y * 2.1), side1.y) * size1 - spot3; float d2 = dot(to, to) / (size1 * size1), reach1 = smoothstep(26.0, 8.0, d2); if (reach1 <= 0.0) continue; to = normalize(to); float s1 = saturate(dot(N, normalize(to + V))), dark1 = 1.0;
        if (!kerb && d2 < 14.0) { vec2 go = mat2(turn1.x, turn1.y, -turn1.y, turn1.x) * to.xz / max(to.y, 0.3) * DEEP * real.y; for (int j = 1; j <= 3; j++) { float up2 = (1.0 - high) * float(j) / 3.5; dark1 = min(dark1, 1.0 - 2.6 * max(STONE(uv + go * up2) - high - up2, 0.0)); } dark1 = max(dark1, 0.0); } // stones throw shadows away from the lamp
        haze1 += vec3(1.0, 0.52, 0.15) * (0.5 * pow(s1, 60.0) + 3.2 * pow(s1, 500.0)) / (0.55 + 0.07 * d2) * reach1 * dark1 * calm1 * mix(0.3, 1.0, shut) * mix(1.0, 0.4, day); lit += own * vec3(1.0, 0.55, 0.2) * saturate(dot(N, to)) * dark1 * mix(0.2, 1.0, shut) * 11.0 * reach1 / (1.3 + d2 * (1.0 + 0.1 * d2)) * mix(1.0, 0.25, day); }
      if (kerb) { gap = abs(run1 - floor(run1 + 0.5)); if (room.x - abs(run1) < 0.5) gap = 9.0; gap = min(gap, abs(abs(q.x) - abs(q.y)) * 0.7); float seam = 1.0 - 0.6 * smoothstep(0.022, 0.006, gap); diffuseColor.rgb *= seam; lit *= seam; haze1 *= seam; }
      lit += haze1; }
    else if (skin == 19) { // the court of a temple: large pale slabs and charcoal ones laid in fours, a scan of granite, polished like a mirror, with a few cherry petals lying on them
      float day = smoothstep(0.02, 0.7, page.r), little = step(0.5, room.w), low = room.x; bool rim = deep > 1.5;
      if (rim) { bool tall = abs(q.x) > abs(q.y); float run = tall ? q.y : q.x, x1 = abs(fract(run / 0.17) - 0.5) * 2.0; if (little > 0.5) { diffuseColor.rgb = vec3(0.095, 0.103, 0.122) * mix(0.6, 1.0, day) * mix(0.55, 1.3, 1.0 - x1 * x1); bump = (tall ? vec2(0.0, 1.0) : vec2(1.0, 0.0)) * (fract(run / 0.17) - 0.5) * 0.9; roughnessFactor = 0.3; } else { diffuseColor.rgb = vec3(0.3, 0.3, 0.32) * mix(vec3(0.42, 0.42, 0.62), vec3(1.0), day); roughnessFactor = 0.4; } }
      else {
        float pale = 1.0 - step(0.5, deep); vec2 cell = floor(q), in1 = q - cell, who = vec2(0.0), side1 = in1 - 0.5; if (pale < 0.5) { who = floor(in1 * 2.0); side1 = (fract(in1 * 2.0) - 0.5) * 0.5; } vec2 far1 = (pale > 0.5 ? 0.5 : 0.25) - abs(side1), lean = far1.x < far1.y ? vec2(sign(side1.x), 0.0) : vec2(0.0, sign(side1.y)); float gap = min(far1.x, far1.y);
        float k1 = h3(vec3(who + cell * 7.0, 5.0)), k2 = h3(vec3(who + cell * 7.0, 6.0)), w = fwidth(q.x) + fwidth(q.y); vec3 kind = pale > 0.5 ? vec3(0.6, 0.582, 0.555) : vec3(0.082, 0.087, 0.099); // one pale granite, one charcoal
        float a1 = k2 * 6.283; mat2 r1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1)); vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)), look = textureGrad(scan, r1 * q * real.y + k1 * 7.0, r1 * dFdx(q) * real.y, r1 * dFdy(q) * real.y).rgb / mean1; look = mix(vec3(dot(look, vec3(0.333))), look, 0.35);
        vec3 own = kind * mix(vec3(1.0), look, pale > 0.5 ? 1.0 : 1.15) * (0.95 + 0.1 * k2); own *= mix(vec3(0.36, 0.37, 0.56), vec3(1.0), day); float flat1 = smoothstep(0.006 - w * 0.3, 0.012 + w * 0.5, gap); own = mix(own * 0.24, own, flat1);
        float foot = little > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(q + 4.0), 0.0, 7.0)), 0).r; diffuseColor.rgb = own; roughnessFactor = mix(0.5, 0.05 + 0.05 * k2, flat1); bump = lean * smoothstep(0.034, 0.006, gap) * 0.34 + (vec2(k1, k2) - 0.5) * 0.01;
        vec3 N = normalize(vec3(bump.x, 1.0, bump.y)), R = reflect(-V, N); float f1 = 0.035 + 0.965 * pow(1.0 - saturate(dot(N, V)), 5.0), side2 = smoothstep(0.35, 1.05, abs(q.x + R.x * 0.9) / low), crown = side2 * smoothstep(0.3, 0.62, n3(vec3(q * vec2(1.1, 1.5) + k1 * 0.3, 6.0)));
        haze1 = flat1 * mix(mix(vec3(0.16, 0.14, 0.38), vec3(0.86, 0.92, 1.0), day) * (mix(0.05, 0.1, day) + 2.6 * f1), mix(vec3(0.5, 0.16, 0.4), vec3(1.0, 0.56, 0.74), day), crown * mix(0.08, 0.14, day)) * mix(0.8, 0.42, day); lit += haze1;
        for (int i = 0; i < 4; i++) { vec2 at1 = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); if (abs(room.z) > 0.5 && at1.y * room.z < 0.0) continue; vec3 to = vec3(at1.x * 4.36, 0.58, at1.y * 4.36) * low / 4.0 - vec3(q.x, 0.0, q.y); float d2 = dot(to, to); to = normalize(to); float s1 = saturate(dot(N, normalize(to + V))); lit += (1.0 - day) * (1.0 - 0.85 * little) * vec3(1.0, 0.07, 0.03) * (own * 15.0 / (0.5 + d2 * (0.6 + 0.08 * d2)) + 1.8 * flat1 * pow(s1, 160.0) / (0.6 + 0.2 * d2)); } // the red lanterns on the corners
        for (int i = 0; i < 2; i++) { float size1 = 1.7 + 0.7 * float(i); vec2 p1 = q * size1 + float(i) * 13.7, c1 = floor(p1); float k3 = h3(vec3(c1, 1.0 + float(i))), want1 = mix(0.05, 0.4, smoothstep(0.55, 1.0, max(abs(q.x), abs(q.y)) / low)); if (k3 > want1) continue;
          vec2 d1 = fract(p1) - 0.25 - 0.5 * vec2(h3(vec3(c1, 21.0)), h3(vec3(c1, 22.0))); float a2 = h3(vec3(c1, 23.0)) * 6.283, co = cos(a2), si = sin(a2); vec2 l1 = mat2(co, -si, si, co) * d1 / size1 / 0.082, l2 = mat2(co, -si, si, co) * (d1 / size1 - vec2(0.013, 0.016)) / 0.082;
          #define PETAL(v) (length(vec2((v).x * (1.5 - 0.4 * (v).y), (v).y)) - 1.0 + 0.45 * smoothstep(0.32, 0.0, abs((v).x)) * smoothstep(0.5, 1.0, (v).y))
          float f2 = PETAL(l1), w2 = max(fwidth(q.x) / 0.082 * 1.3, 0.03), on1 = smoothstep(w2, -w2, f2), shade1 = smoothstep(0.35, -0.35, PETAL(l2)) * (1.0 - on1); diffuseColor.rgb *= 1.0 - 0.4 * shade1; lit *= 1.0 - 0.4 * shade1;
          vec3 pink1 = mix(vec3(0.9, 0.3, 0.52), vec3(1.0, 0.72, 0.83), saturate(0.5 + 0.55 * l1.y)); diffuseColor.rgb = mix(diffuseColor.rgb, pink1 * mix(vec3(0.5, 0.4, 0.62), vec3(0.95), day), on1); lit *= 1.0 - on1; haze1 *= 1.0 - on1; roughnessFactor = mix(roughnessFactor, 0.6, on1); bump = mix(bump, l1 * 0.12, on1); } } }
    else if (skin == 20) { // two robots: every player has silver on one hand and gold on the other, both brushed, with squares of black glossy plastic between, and around it all a ticker of real lamps that moves by whole lamps
      float day = smoothstep(0.02, 0.7, page.r), low = room.x, little = step(0.5, room.w), gold = step(0.0, q.x); bool rim = deep > 1.5; vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix), metal1 = mix(vec3(0.73, 0.755, 0.79), vec3(0.86, 0.57, 0.2), gold); bool mirror1 = false; float edge2 = 0.0; vec2 bend2 = vec2(0.0);
      if (rim) {
        vec2 box = abs(q) - (room.x - room.y); float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y, face = cameraPosition.z < 0.0 ? -1.0 : 1.0, P1 = mix(0.0335, 0.05, little), v1 = (out1 - mix(0.04, 0.03, little)) / P1, rows = mix(9.0, 5.0, little), aa = (fwidth(q.x) + fwidth(q.y)) * 0.5 / P1; vec2 p = q * face; bool sides1 = abs(p.x) > abs(p.y);
        float inside = min(v1, rows - v1), row = v1, C1 = room.x - room.y, R1 = room.y + 0.19, s1 = p.x, turn1 = 1.5708 * R1; bool over1 = abs(p.x) < C1 && p.y < 0.0; // it runs down one side, past you and up the other, and round the corners as a bent strip does: measured along its middle line. The far side stands upright for you too
        if (over1) row = rows - v1; else if (abs(p.x) >= C1) s1 = sign(p.x) * (p.y > C1 ? C1 + R1 * atan(abs(p.x) - C1, p.y - C1) : p.y > -C1 ? C1 + turn1 + C1 - p.y : 3.0 * C1 + turn1 + R1 * atan(-C1 - p.y, abs(p.x) - C1));
        if (inside > 0.0 && up1.y > 0.9) {
          float col = floor(s1 / P1), r1 = floor(row), on1; float away1 = abs(col + 0.5) + (over1 ? 420.0 : 0.0), moved = floor(tick * 13.0); bool line9 = away1 < tape2.x && away1 >= tape2.y; float at1 = line9 ? mod(col + tape2.z + tape1.z, tape1.y) : mod(col + moved + (over1 ? 77.0 : 0.0), tape1.x);
          on1 = little > 0.5 ? 1.0 : r1 > 0.5 && r1 < 7.5 ? texelFetch(waves, ivec2(int(at1), int(r1) - 1 + (line9 ? 7 : 0)), 0).r : 0.0; if (little < 0.5) { float edge9 = min(abs(away1 - tape2.x + 2.0), tape2.y > 0.0 ? abs(away1 - tape2.y + 2.0) : 9.0); if (edge9 < 2.0 && tape2.x > 0.0) on1 = 1.0; } // a bar of light opens the line and closes it
          if (!sides1) gold = step(0.0, (col + 0.5) * face); // no letter is cut through the middle of a lamp
          float d1 = length(vec2(fract(s1 / P1), fract(row)) - 0.5), dot1 = mix(smoothstep(0.44 + aa * 0.6, 0.38 - aa * 0.6, d1), 0.56, smoothstep(0.4, 0.9, aa)), hot1 = smoothstep(0.32, 0.0, d1); vec3 hue1 = gold > 0.5 ? rainbow(fract(col * 0.011 - floor(tick * 13.0) * 0.0035)) + 0.04 : vec3(1.0, 0.055, 0.03);
          diffuseColor.rgb = vec3(0.006); roughnessFactor = 0.2; lit = (hue1 * (0.95 + 0.25 * hot1) + 0.22 * hot1) * on1 * dot1 * smoothstep(0.0, 0.6, inside + 0.4) + vec3(0.02, 0.02, 0.023) * dot1; lit *= mix(1.15, 1.0, day); }
        else { mirror1 = true; edge2 = max(up1.y > 0.9 ? smoothstep(-0.4, 0.0, inside) : 0.0, sides1 ? 0.0 : smoothstep(0.012, 0.005, abs(q.x))); } }
      else {
        vec2 in1 = fract(q), mid = in1 - 0.5, far = min(in1, 1.0 - in1); float gap = min(far.x, far.y); vec2 toward = far.x < far.y ? vec2(sign(mid.x), 0.0) : vec2(0.0, sign(mid.y));
        if (deep < 0.5) { mirror1 = true; bend2 = toward * smoothstep(0.03, 0.008, gap) * 0.3; edge2 = smoothstep(0.012, 0.004, gap); }
        else { // black glossy plastic. The lamps behind it only show in the rings that run out where a piece lands
          const float N1 = 13.0; vec2 g1 = in1 * N1, c1 = floor(g1), tile = floor(q) + (c1 + 0.5) / N1; float aa = fwidth(q.x) * N1, dot1 = mix(smoothstep(0.4 + aa * 0.5, 0.34 - aa * 0.5, length(fract(g1) - 0.5)), 0.4, smoothstep(0.4, 1.0, aa)), hit = 0.0, inset = step(0.5, min(c1.x, c1.y)) * step(max(c1.x, c1.y), N1 - 1.5);
          for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) { float front = distance(tile, beats[i].xy) - beats[i].z * 4.2; hit += exp(-front * front * (front > 0.0 ? 30.0 : 5.0)) * exp(-beats[i].z * 1.5); }
          vec3 hue1 = gold > 0.5 ? rainbow(fract((tile.x + 4.0) * 0.125 + 0.02)) + 0.04 : vec3(1.0, 0.055, 0.03);
          diffuseColor.rgb = vec3(0.0075, 0.0075, 0.009); roughnessFactor = 0.09; bump = toward * smoothstep(0.04, 0.008, gap) * 0.35; lit = hue1 * min(hit * 1.2, 1.2) * dot1 * inset;
          #ifdef USE_ENVMAP
            float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))); haze1 = getIBLRadiance(normalize(vViewPosition), normalize((viewMatrix * vec4(bump.x + mid.x * 0.05, 1.0, bump.y + mid.y * 0.05, 0.0)).xyz), 0.12) * (0.045 + 0.7 * pow(side, 4.0)) * mix(0.6, 1.0, day); lit += haze1; // the room lies on it as on a black phone
          #endif
        } }
      if (mirror1) { // brushed metal, the scan of the Silver board. Its fine lines smear the light into a streak across them, which moves as you look around; every sheet lies a hair differently
        bool tall = rim && abs(q.x) > abs(q.y); vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q; vec2 away = rim ? vec2(tall ? 0.37 : 0.0, sign(tall ? q.x : q.y) * 0.21) : vec2(one, h3(vec3(square, 8.0))) * 7.0, g1 = p * 0.5 + away, g2 = p * vec2(0.22, 1.5) + away.yx; float mean1 = max(textureLod(scan, vec2(0.5), 12.0).g, 0.004), look = texture2D(scan, g1).g / mean1, line1 = texture2D(scan, g2).g / mean1;
        float t1 = rim ? 0.0 : (h3(vec3(square, 11.0)) - 0.5) * 0.3, x1 = (tall ? V.z - 0.45 : V.x) + t1 + (line1 - 1.0) * 0.22, streak = exp(-x1 * x1 * 16.0) + 0.45 * exp(-(x1 - 0.42) * (x1 - 0.42) * 26.0) + 0.3 * exp(-(x1 + 0.46) * (x1 + 0.46) * 26.0);
        metal1 = mix(metal1, pow(metal1, vec3(1.25)), day); diffuseColor.rgb = metal1 * mix(0.5, 0.66, day) * clamp(mix(1.0, look, 1.25) * mix(1.0, line1, 0.7), 0.3, 1.5) * (rim ? 1.0 : 0.94 + 0.12 * h3(vec3(square, 5.0))) * (1.0 - 0.8 * edge2); roughnessFactor = clamp(0.36 + (1.0 - look) * 0.2, 0.2, 0.6); shiny = 1.0; bump = bend2 + vec2(0.0, (line1 - 1.0) * 0.12);
        lit = diffuseColor.rgb * (mix(0.13, 0.05, day) + 0.62 * streak) + mix(vec3(1.0), metal1, 0.6) * streak * streak * 0.06 * (1.0 - edge2); } }
    else if (skin == 18) { // Copacabana: squares of dry and of wet sand, and around them the wave pavement of the promenade in small hand-cut stones
      float day = smoothstep(0.02, 0.7, page.r);
      if (deep > 1.5) {
        bool tall = abs(q.x) > abs(q.y); vec2 box = abs(q) - (room.x - room.y); float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y, run = tall ? q.y : q.x, down1 = out1 - vTall, S = 0.036, side3 = (tall ? 1.0 : 3.0) + (tall ? sign(q.x) : sign(q.y)); // the promenade of Copacabana: tall waves lying one inside the other, laid in small stones cut to fit the line
        vec2 g = vec2(run, down1) / S, c0 = floor(g), who = vec2(0.0), at0 = vec2(0.0); float best = 9.0, gap = 9.0; vec2 lean = vec2(0.0);
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = c0 + vec2(x, y), pt = o + 0.5 + 0.5 * (vec2(h3(vec3(o, side3)), h3(vec3(o, side3 + 9.0))) - 0.5); float d = distance(g, pt); if (d < best) { best = d; who = o; at0 = pt; } }
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { if (x == 0 && y == 0) continue; vec2 o = who + vec2(x, y), pt = o + 0.5 + 0.5 * (vec2(h3(vec3(o, side3)), h3(vec3(o, side3 + 9.0))) - 0.5), way = normalize(pt - at0); float d = dot(0.5 * (at0 + pt) - g, way) * S; if (d < gap) { gap = d; lean = way; } }
        float k1 = h3(vec3(who, side3 + 20.0)), k2 = h3(vec3(who, side3 + 40.0)), w = fwidth(run) + fwidth(down1), over = (at0.y * S + 0.19 * cos(at0.x * S * 6.2832 / 1.3333)) / 0.19, black = mod(floor(over), 2.0), stone1 = smoothstep(0.0018 - w * 0.4, 0.0046 + w * 0.4, gap);
        vec3 one1 = black > 0.5 ? vec3(0.03, 0.032, 0.038) * (0.6 + 0.9 * k1) : vec3(0.84, 0.82, 0.78) * (0.84 + 0.2 * k1) * mix(vec3(1.0), vec3(1.02, 0.97, 0.88), k2); float speck = texture2D(scan, q * 0.9).a - 0.5; one1 *= 1.0 + speck * 0.2;
        diffuseColor.rgb = mix(black > 0.5 ? vec3(0.09, 0.085, 0.08) : vec3(0.4, 0.38, 0.34), one1, stone1) * mix(vec3(0.42, 0.47, 0.62), vec3(1.0), day); roughnessFactor = mix(0.9, 0.26 + 0.2 * k2, stone1);
        vec2 l0 = lean * smoothstep(0.013, 0.002, gap) * 0.32 + (vec2(k1, k2) - 0.5) * 0.12; bump = (tall ? vec2(l0.y * sign(q.x), l0.x) : vec2(l0.x, l0.y * sign(q.y))) * stone1; }
      else {
        bool damp1 = deep > 0.5; vec2 in1 = fract(q), uv = (damp1 ? q.yx : q) * real.y + (damp1 ? 0.37 : 0.0), gx = dFdx(q) * real.y, gy = dFdy(q) * real.y; if (damp1) { gx = gx.yx; gy = gy.yx; } const float E = 0.004; vec4 look = textureGrad(scan, uv, gx, gy); vec2 rise = (vec2(textureGrad(scan, uv + vec2(E, 0.0), gx, gy).a, textureGrad(scan, uv + vec2(0.0, E), gx, gy).a) - look.a) / E * real.y; if (damp1) rise = rise.yx;
        float foot = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(q + 4.0), 0.0, 7.0)), 0).r, r = length(in1 - 0.5), heap = exp(-pow((r - 0.385) / 0.045, 2.0)) * foot; vec2 off2 = (in1 - 0.5) / max(r, 0.01); // a piece stands in the sand and has pushed up a little rim around itself
        vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)); diffuseColor.rgb = pal[damp1 ? 1 : 0] * mix(vec3(1.0), look.rgb / mean1, 0.42) * (0.95 + 0.1 * look.a) * mix(vec3(0.5, 0.56, 0.76), vec3(1.0), day) * (1.0 + 0.12 * heap);
        float grit = h3(vec3(floor(q * 210.0), 3.0)); diffuseColor.rgb *= 0.95 + 0.1 * grit; { vec2 g8 = q * 38.0, c8 = floor(g8); float a8 = h3(vec3(c8, 11.0)), b8 = h3(vec3(c8, 12.0)), d8 = length(fract(g8) - 0.3 - 0.4 * vec2(b8, a8)), w8 = max(fwidth(g8.x), 0.12); lit += step(0.7, a8) * smoothstep(w8, w8 * 0.2, d8) * pow(0.5 + 0.5 * sin(tick * (0.7 + 1.5 * b8) + a8 * 90.0 + dot(V.xz, vec2(37.0, 53.0))), 9.0) * vec3(1.0, 0.94, 0.8) * mix(0.4, 1.3, day); } // single grains catch the light and lose it again
        bump = -rise * (damp1 ? 0.014 : 0.03) + off2 * heap * 0.0 + off2 * foot * 0.55 * (smoothstep(0.385, 0.43, r) * smoothstep(0.48, 0.43, r) - smoothstep(0.33, 0.36, r) * smoothstep(0.385, 0.36, r)); roughnessFactor = damp1 ? mix(0.3, 0.55, look.a) : 0.95; } }
    else if (skin == 13) { // jade: soft clouds at two depths, and light that sinks in at the edges and glows through the stone
      vec3 own = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.62); bool rim = deep > 1.5; vec2 off = rim ? vec2(0.0) : vec2(one, h3(vec3(square, 8.0))) * 23.0, p = q + off; vec2 drift = vec2(n3(vec3(p * 0.9, 1.0)), n3(vec3(p * 0.9, 7.0))) * 1.5;
      float high = n3(vec3(p * 0.8 + drift + ray.xz * 0.15, 2.0)), low = n3(vec3(p * 1.7 + drift * 1.4 + ray.xz * 0.6, 5.0)), cloud = smoothstep(0.2, 0.8, high * 0.6 + low * 0.4), wisp = smoothstep(0.55, 0.95, n3(vec3(p * vec2(2.2, 3.4) + drift * 2.2, 9.0)));
      diffuseColor.rgb = mix(own * vec3(0.7, 0.8, 0.78), own * 1.04 + 0.03, cloud) + own * wisp * 0.12;
      vec2 v1 = p * 0.9 + drift * 0.9 + ray.xz * 0.12; float vein = ridge(vec3(v1 * 1.3, 4.0), 22.0) * smoothstep(0.35, 0.7, n3(vec3(p * 0.7, 12.0))) + 0.5 * ridge(vec3(v1 * 2.9 + 5.0, 6.0), 26.0) * smoothstep(0.45, 0.75, n3(vec3(p * 1.1, 15.0))); diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(own) * vec3(0.8, 0.92, 0.72), vein * 0.3); diffuseColor.rgb *= 1.0 - 0.16 * ridge(vec3(v1 * 1.9 + 9.0, 8.0), 16.0) * (1.0 - cloud);
      float e = 0.012, m0 = n3(vec3(p * 26.0, 3.0)) + 1.8 * n3(vec3(p * 6.0, 5.0)); vec2 micro = vec2(n3(vec3((p + vec2(e, 0.0)) * 26.0, 3.0)) + 1.8 * n3(vec3((p + vec2(e, 0.0)) * 6.0, 5.0)), n3(vec3((p + vec2(0.0, e)) * 26.0, 3.0)) + 1.8 * n3(vec3((p + vec2(0.0, e)) * 6.0, 5.0))) - m0; bump = micro * 0.05; roughnessFactor = 0.14 + 0.09 * n3(vec3(p * 3.3, 11.0)) + 0.03 * vein; vec3 warm = own * vec3(0.95, 1.12, 0.62) + vec3(0.03, 0.06, 0.0); float enter;
      if (rim) enter = 1.0 - smoothstep(0.0, 0.95, inverseTransformDirection(normalize(vNormal), viewMatrix).y) * 0.85;
      else { vec2 in1 = fract(q), far = min(in1, 1.0 - in1); enter = exp(-min(in1.x, 1.0 - in1.y) * 4.2) + 0.35 * exp(-min(far.x, far.y) * 7.0); diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.016, 0.004, min(far.x, far.y)); bump += (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.05, 0.0, far) * 0.18; } // the lamp stands on the left, near the viewer
      lit = warm * (0.05 + 0.3 * enter * (0.65 + 0.35 * cloud)) * mix(0.55, 1.0, smoothstep(0.02, 0.7, page.r)); }
    else if (skin == 12) { // neon: frosted glass over a light in each player's colour. A solid shape too
      vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66); float grain = n3(vec3(q * 46.0, vTall * 46.0)) * 0.6 + n3(vec3(q * 95.0, vTall * 95.0)) * 0.4, big = room.x; vec2 low = q + ray.xz * 1.1; // low: where you look at the light, well below the glass
      float half1 = smoothstep(-0.8, 0.8, low.y / big * 1.15 + 0.35 * (n3(vec3(low / big * 1.6, 2.0)) - 0.5)); vec3 glow = mix(teams[0], teams[1], half1);
      float pool = exp(-1.1 * dot(low - vec2(0.42, -0.5) * big, low - vec2(0.42, -0.5) * big) / (big * big * 0.42)) + exp(-1.1 * dot(low - vec2(-0.42, 0.5) * big, low - vec2(-0.42, 0.5) * big) / (big * big * 0.42)); vec3 through = mix(page, mix(vec3(1.0), glow, 0.8) * max(page, vec3(0.25)), clamp(0.52 + 0.5 * pool, 0.0, 1.0));
      if (deep > 1.5) { // the rim: the same glass, a little brighter to the side
        float side = 1.0 - smoothstep(0.0, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y); diffuseColor.rgb *= through * mix(vec3(1.0), glow, 0.35 + 0.4 * side); lit = glow * (0.1 + 0.25 * side); roughnessFactor = 0.2; }
      else {
        float clear = step(0.5, deep);
        vec3 milk = mix(mix(vec3(0.3), glow, 0.3) * 0.85, vec3(0.95, 0.98, 1.0), smoothstep(0.02, 0.7, page.r)); diffuseColor.rgb = mix(milk, through * mix(vec3(1.0), glow, 0.25) * 0.8, mix(0.32, 0.95, clear)) * (0.96 + 0.08 * grain);
        lit = glow * (0.03 + 0.07 * pool) * (0.55 + 0.45 * clear); roughnessFactor = 0.5 - 0.3 * clear; bump = 0.04 * (vec2(grain, n3(vec3(q * 46.0 + 20.0, 1.0))) - 0.5);
        vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float gap = min(far.x, far.y); diffuseColor.rgb *= (0.97 + 0.06 * h3(vec3(square, 5.0))) * (1.0 - 0.55 * smoothstep(0.017, 0.006, gap)); lit += glow * (0.13 * exp(-gap * 21.0) - 0.05 * smoothstep(0.017, 0.006, gap));
        bump += (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.02 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.055, 0.004, far) * 0.24; } }
    else if (skin == 6) { // a frozen lake: squares of clear ice between squares of fresh snow
      vec3 own = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.76); vec2 dive = ray.xz / max(-ray.y, 0.3); bool rim = deep > 1.5; float day = mix(0.4, 1.0, smoothstep(0.02, 0.7, page.r));
      vec2 in1 = fract(q), far = min(in1, 1.0 - in1); vec2 open1 = inner(square, in1); float gap = rim ? 1.0 : min(open1.x, open1.y), flat1 = rim ? inverseTransformDirection(normalize(vNormal), viewMatrix).y : 1.0;
      vec2 slide = V.xz / max(V.y, 0.35), at = q; vec2 home = rim ? vec2(0.0) : square; float mine = deep < 0.5 || rim ? 1.0 : -1.0, blur = max(log2(max(length(dFdx(q)), length(dFdy(q))) * 256.0) + 0.5, 1.0), high = 0.0, shut = 0.0; const vec2 SUN = vec2(-0.42, 0.37);
      if (flat1 > 0.97) { // walk down along the line of sight until it meets the snow, so near lumps really cover what is behind them
        float before = DEEP, gone = 0.0, h = 0.0, level = DEEP; for (int i = 1; i <= 12; i++) { level = DEEP * (1.0 - float(i) / 12.0); h = heap(q + slide * level, home, mine, blur); if (h > level) { float k = (before - gone) / max(before - gone + h - level, 1e-4); high = mix(before, level, k); break; } before = level; gone = h; }
        if (high < 0.012) high = 0.0; at = q + slide * high;
        for (int i = 1; i <= 5; i++) { float up = DEEP * float(i) / 5.0; shut = max(shut, (heap(at + SUN * 1.5 * up, home, mine, blur) - high - up * 0.8) / 0.035); } shut = clamp(shut, 0.0, 1.0); } // does a lump stand between here and the sun
      if (deep < 0.5) own = vec3(0.028, 0.212, 0.423); // ice also lies under the rims of the snow squares
      if (high > 0.0) { // snow: white in the sun, sky blue away from it. Its whole form is the scan, nothing is drawn on
        float e = 0.018, h0 = heap(at, home, mine, blur); vec2 rise = vec2(heap(at + vec2(e, 0.0), home, mine, blur) - h0, heap(at + vec2(0.0, e), home, mine, blur) - h0) / e; vec2 broad = vec2(heap(at + vec2(0.05, 0.0), home, mine, blur + 2.5) - heap(at - vec2(0.05, 0.0), home, mine, blur + 2.5), heap(at + vec2(0.0, 0.05), home, mine, blur + 2.5) - heap(at - vec2(0.0, 0.05), home, mine, blur + 2.5)) / 0.1; rise = mix(rise, broad, 0.45); float facing = (1.0 - 1.7 * dot(rise, SUN)) / sqrt(1.0 + dot(rise, rise)), low = smoothstep(0.55, 0.15, high / DEEP), sky = clamp(clamp((1.18 - facing) * 0.85, 0.0, 0.8) + shut * 0.22 + smoothstep(0.75, 0.3, high / DEEP) * 0.3, 0.0, 1.0);
        diffuseColor.rgb = sky < 0.4 ? mix(vec3(0.62, 0.63, 0.635), vec3(0.5, 0.6, 0.73), sky / 0.4) : mix(vec3(0.5, 0.6, 0.73), vec3(0.3, 0.46, 0.7), (sky - 0.4) / 0.6); lit = vec3(0.16, 0.42, 0.62) * (0.16 * low + 0.05 * sky) * day + vec3(0.02, 0.05, 0.11) * (1.0 - day); // what went in comes out bluer, most of all where the snow is thin
        vec2 w = at * 7.0, g = floor(w); float star = step(0.945, h3(vec3(g, 2.0))) * smoothstep(0.14, 0.08, distance(fract(w), 0.2 + 0.6 * vec2(h3(vec3(g, 3.0)), h3(vec3(g, 4.0))))) * (0.6 + 0.4 * pow(0.5 + 0.5 * sin(23.0 * dot(V, leaning(h3(vec3(g, 5.0)) * 70.0))), 3.0)); lit += star * vec3(1.3, 1.45, 1.6) * day; // two or three stray crystals on a square
        roughnessFactor = 0.9; bump = -rise * 0.22; } // light goes through the thin rim and comes out blue
      else { // ice: the same cracks read again and again further down the line of sight, so every crack is a wall that goes down into it
        bool tall = rim && abs(q.x) > abs(q.y); vec2 p = (rim ? (tall ? vec2(q.x - vTall, q.y) : vec2(q.x, q.y - vTall)) : q) + 9.3, dx = dFdx(p), dy = dFdy(p); float K = rim ? 0.095 : 0.17; vec3 skin1 = frozen(p * K, dx * K, dy * K); vec2 soft = vec2(0.022, 0.0);
        float top = frozen(p * K, dx * K * 0.6, dy * K * 0.6).g, blurred = frozen(p * K, soft, soft.yx).g, under = frozen((p + dive * 0.2) * K * 1.3 + 0.4, dx * 0.35, dy * 0.35).g, open = 1.0;
        vec3 black = own * vec3(0.05, 0.1, 0.17), deepBlue = own * vec3(0.3, 0.62, 0.8), cyan = own * vec3(1.9, 2.3, 1.9) + vec3(0.01, 0.06, 0.08), pale = vec3(0.8, 0.94, 1.0), walls = vec3(0.0);
        float plate = smoothstep(0.3, 0.62, blurred) * 0.65 + smoothstep(0.3, 0.75, under) * 0.35, shine = smoothstep(0.62, 0.95, top * 0.75 + under * 0.25);
        for (int i = 0; i < 10; i++) { float t = float(i) / 9.0, c = smoothstep(0.32, 0.52, sqrt(textureLod(scan, (p + dive * 0.17 * t) * K * 1.25, 1.8).r)) * mix(0.5, 0.16, t); walls += open * c * (t < 0.5 ? mix(pale, cyan, t * 2.0) : mix(cyan, deepBlue, t * 2.0 - 1.0)); open *= 1.0 - c; } // a crack is white at the surface, then cyan, then blue, then gone in the black
        diffuseColor.rgb = mix(black, deepBlue, smoothstep(0.12, 0.7, plate)); diffuseColor.rgb = mix(diffuseColor.rgb, cyan, smoothstep(0.62, 1.0, plate) * 0.6 + shine * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, pale, smoothstep(0.1, 0.2, top - blurred) * 0.7); // few clean steps of colour
        diffuseColor.rgb = diffuseColor.rgb * open + walls; lit = vec3(0.01, 0.14, 0.2) * (smoothstep(0.45, 0.85, blurred) + 0.5 * smoothstep(0.5, 0.9, under)) * mix(0.8, 1.0, day); // light that went into the ice and comes back out at the cracks
        float edge1 = gap; if (rim) { vec2 box = abs(q) - (room.x - room.y); edge1 = 0.3 - 0.27 * smoothstep(0.99, 0.8, flat1) * smoothstep(0.1, 0.5, flat1); diffuseColor.rgb *= 0.62; lit *= 0.6; }
        float frost = smoothstep(0.42, 0.95, exp(-edge1 * 11.0) * (rim ? 0.95 : 0.45) + (skin1.g - 0.42) * 0.6); // frost creeps in from the snow around it
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 0.99) * mix(0.35, 1.0, day), frost * 0.72); lit *= 1.0 - 0.7 * frost; roughnessFactor = mix(0.05, 0.75, frost);
        vec2 r1 = p * 0.42, r2 = mat2(0.54, 0.84, -0.84, 0.54) * p * 0.71 + 0.3; const float E = 0.0016; float a0 = textureGrad(scan, r1, dx * 0.34, dy * 0.34).a, b0 = textureGrad(scan, r2, dx * 0.57, dy * 0.57).a, worn = smoothstep(0.44, 0.74, sqrt(textureLod(scan, p * 0.115 + 0.55, 4.0).g)), near = rim ? 0.0 : exp(-gap * 11.0), wear = clamp(0.1 + 0.25 * worn + 0.6 * near, 0.0, 1.0);
        float dense = textureLod(scan, r1 * 1.7, 3.5).a, rasp = clamp((a0 + 0.7 * b0) * wear, 0.0, 1.0), haze = clamp((worn * 0.12 + near * 0.6) * (0.3 + 1.4 * dense), 0.0, 0.42);
        vec2 groove = vec2(textureGrad(scan, r1 + vec2(E, 0.0), dx * 0.34, dy * 0.34).a, textureGrad(scan, r1 + vec2(0.0, E), dx * 0.34, dy * 0.34).a) - a0; bump = -groove * 0.9 * wear;
        float white = clamp(haze + rasp * 0.5, 0.0, 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.1, 0.5, 0.85), vec3(0.72, 0.88, 0.97), smoothstep(0.0, 0.45, white)) * mix(0.65, 1.0, day), white); // thin wear stays blue, so nothing turns grey
        lit *= 1.0 - 0.6 * haze; roughnessFactor = clamp(max(roughnessFactor, 0.06 + haze * 0.75 + rasp * 0.25), 0.0, 1.0);
        #ifdef USE_ENVMAP
          vec3 upward = rim ? normalize(vNormal) : normalize((viewMatrix * vec4(bump.x * 0.6, 1.0, bump.y * 0.6, 0.0)).xyz); float side = 1.0 - saturate(dot(upward, normalize(vViewPosition))); lit += getIBLRadiance(normalize(vViewPosition), upward, roughnessFactor) * vec3(0.25, 0.7, 1.0) * (0.03 + 0.5 * side * side) * (1.0 - 0.7 * haze); // the light of the room in the ice
        #endif
        { vec2 box = abs(q); float line = abs(max(box.x, box.y) - room.x); diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.02, 0.006, line); } diffuseColor.rgb *= 1.0 - 0.5 * shut; lit *= 1.0 - 0.5 * shut; } } // the snow shades the ice next to it
    else { // slabs of clear or polished stone: you look a little way into them
      vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.65), here = vec3((fract(q) - 0.5) * 2.0, 0.0).xzy; vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float gap = min(far.x, far.y); vec3 own = diffuseColor.rgb;
      if (skin == 4) { // amethyst
        // from our crystal lab, made cheap: bits of clear quartz packed together. Each has its own tilted face; through it you see the cuts on its far side. Thickness gives the colour, tilted cuts flash, mist hangs inside
        vec2 c = q * 0.92 + vec2(one, h3(vec3(square, 8.0))) * 31.0; vec4 bit = cells(c); vec3 N1 = normalize(vec3(bit.z * 0.7, 1.0, bit.w * 0.7)); ray = refract(-V, N1, 0.65); float down = 1.0 / max(-ray.y, 0.3);
        vec4 cut1 = cells(c * 1.35 + ray.xz * down * 0.7 + bit.y * 40.0); vec3 N2 = normalize(vec3(cut1.z * 1.9, 1.0, cut1.w * 1.9)), back = reflect(ray, N2); float thick = down * (0.35 + 0.75 * cut1.y + 0.5 * bit.y);
        vec3 body = pow(max(own, vec3(0.012)), vec3(0.62 + 0.36 * thick)), turn = 6.283 * cut1.y + 5.0 * dot(back, leaning(floor(bit.y * 90.0))) + vec3(-0.22, 0.0, 0.22), flash = 0.5 + 0.5 * sin(turn); flash *= flash * flash;
        float mist = smoothstep(0.5, 0.85, n3(vec3(c * 2.0 + ray.xz * 0.9, 3.0)) * 0.6 + n3(vec3(c * 5.0 + ray.xz * 1.6, 6.0)) * 0.4) * smoothstep(0.25, 0.75, n3(vec3(c * 0.7, 8.0)));
        diffuseColor.rgb = body * (0.74 + 0.5 * flash); diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(own) * 0.8 + 0.12, mist * 0.26); diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.05, 0.0, cut1.x) * (1.0 - mist);
        diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.03, 0.0, bit.x); lit = sqrt(own) * flash * 0.09; bump = vec2(bit.z, bit.w) * 0.16; roughnessFactor = 0.07; }
      else if (skin == 8) { // a dark blue stone with bands that catch the light as you look around
        vec2 a1 = q + ray.xz * 0.4, g = mat2(0.86, 0.5, -0.5, 0.86) * a1 + one * 9.0; float fibre = n3(vec3(g.x * 1.6, g.y * 15.0, 3.0)) * 0.5 + n3(vec3(g.x * 4.0, g.y * 34.0, 5.0)) * 0.3 + n3(vec3(g * 1.3, 8.0)) * 0.4, sheen = smoothstep(0.42, 0.95, fibre + 0.32 * sin(dot(g, vec2(0.4, 1.1)) + 5.0 * dot(V, leaning(floor(one * 60.0)))) - 0.05);
        diffuseColor.rgb = own * (0.78 + 0.4 * fibre); lit = vec3(0.03, 0.12, 0.27) * sheen * 0.75; roughnessFactor = 0.16; }
      else { // black glass with a little dust of stars at two depths
        float cloud = n3(vec3(q + ray.xz * 0.8, 4.0)) * n3(vec3((q + ray.xz * 0.5) * 2.1, 9.0)); diffuseColor.rgb = own * 0.9; lit = vec3(0.045, 0.02, 0.12) * smoothstep(0.05, 0.75, cloud);
        for (int i = 0; i < 2; i++) { vec2 g = (q + ray.xz * (0.3 + float(i) * 0.6)) * (4.0 + 3.0 * float(i)) + float(i) * 7.3, c = floor(g); float big = h3(vec3(c, 6.0)); lit += mix(vec3(0.7, 0.6, 1.0), vec3(1.0, 0.85, 0.6), h3(vec3(c, 4.0))) * smoothstep(0.05 + 0.06 * big, 0.0, distance(fract(g), 0.25 + 0.5 * vec2(h3(vec3(c, 1.0)), h3(vec3(c, 2.0))))) * step(0.84, h3(vec3(c, 3.0))) * (0.25 + 0.55 * big); }
        roughnessFactor = 0.1; }
      diffuseColor.rgb *= (0.96 + 0.08 * h3(vec3(square, 5.0))) * (1.0 - 0.45 * smoothstep(0.016, 0.004, gap)); bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.015 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.04, 0.0, far) * 0.2; }
  }`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = max(metalnessFactor, shiny);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, bump.y, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += lit;')
    }
    return [m, skin]
  }

  // ---------- pieces and their motion ----------
  // Every piece has springs for squash, lift and lean. Moves only push on them, so nothing starts or stops dead.
  const FEEL = {
    crouch: 90,                       // ms of wind-up before a jump
    speed: { p: 230, n: 330, b: 270, r: 300, q: 310, k: 330 }, perTile: 24, // ms in the air, more for heavy pieces
    height: { p: 0.42, n: 1.25, b: 0.5, r: 0.32, q: 0.46, k: 0.3 },
    squash: { p: 3.6, n: 4.2, b: 3.4, r: 2.6, q: 2.8, k: 2.4 },  // how hard a landing flattens it
    spring: 420, damp: 19,            // squash settles in about two wobbles
    lift: 0.16, wave: 55,             // selected piece; ms per tile when an army turns to stone
  }
  const at = new T.Matrix4(), spot = new T.Vector3(), big = new T.Vector3()
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fading = [], UP = new T.Vector3(0, 1, 0), lean = new T.Quaternion(), face = new T.Quaternion(), axis = new T.Vector3()
  const angle = s => mode === 'hall' ? 0 : Math.PI / 2 * { cross: s, tri: s * 4 / 3, square: s * 2 }[MODES[mode].board], facing = s => mode === 'hall' ? 0.42 : Math.PI - angle(s) // everyone looks at the enemy
  const jump = (p, x, z, now, quick) => {
    const d = Math.hypot(p.x0 - x, p.z0 - z)
    p.move = { x: p.x0, y: p.y0, z: p.z0, t: now + (quick ? 0 : FEEL.crouch), ms: quick ? 130 : FEEL.speed[p.k] + d * FEEL.perTile, up: quick ? 0 : FEEL.height[p.k] * (p.k === 'n' ? 1 : Math.min(1, 0.6 + d * 0.1)) }
    return p.move.t + p.move.ms
  }
  let struck = [] // effects playing now
  function hitWith(kind, x, z, big, at = performance.now(), by) { const s = strike(kind, x, z, big, by); s.at = at; s.group.visible = false; (isKit(kind) ? late : strikes).add(s.group); struck.push(s); dirty = true; return s }
  function playing(now) { for (const s of [...struck]) { const t = (now - s.at) / 1000; if (t < 0) continue; s.group.visible = true; if (!s.tick(t)) { s.end(); struck = struck.filter(x => x !== s) } dirty = true } }
  function setGame(game, instant, effect, gift) { // effect: what the player who just moved plays when taking; gift: { id, open } falls out of the taken piece
    const now = performance.now(), seen = new Set()
    instant ||= calm
    if (!game.over && ended) { ended = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0); unhand(); for (const p of pieces.values()) { p.burst = p.swell = p.joy = 0; p.awake = true } }
    let hitAt = now, mover = null
    last = game.last
    game.at.forEach((q, i) => {
      if (!q) return
      seen.add(q.id)
      const [x, z] = board.cells[i].mid
      let p = pieces.get(q.id)
      if (!p) {
        p = { mesh: new T.Mesh(shapes[q.k], mats[q.s]), k: q.k, s: q.s, cell: i, x, z, x0: x, y0: 0, z0: z, sq: 0, sv: 0, lift: 0, lv: 0, want: 0, tx: 0, tz: 0, face: facing(q.s) }
        p.mesh.castShadow = p.mesh.receiveShadow = true; p.mesh.position.set(x, 0, z); p.mesh.rotation.y = p.face
        pieces.set(q.id, p); army.add(p.mesh); if (!instant && mode !== 'hall') p.born = now
      }
      const off = Math.hypot(p.x0 - x, p.z0 - z)
      if (p.cell !== i) {
        p.cell = i; p.x = x; p.z = z
        if (instant) { p.x0 = x; p.z0 = z; p.y0 = 0; p.move = null; p.awake = true } else { const end = jump(p, x, z, now, p === grabbed || p.dropped); if (game.last?.to === i) { hitAt = end - 45; mover = p } }
        p.dropped = false; p.want = 0
      } else if (!p.move && p !== grabbed && off > 0.01) jump(p, x, z, now, true) // put back after a refused drop
      if (p.k !== q.k) { p.k = q.k; p.swap = p.move ? p.move.t + p.move.ms : now }
      if (p.burst) {} else if (game.alive[q.s]) { p.mesh.material = mats[q.s]; p.stone = 0 } else if (p.mesh.material !== stone && !p.stone) {
        const k = game.at.findIndex(r => r?.k === 'k' && r.s === q.s), c = board.cells[k >= 0 ? k : board.home[q.s][4]].mid
        p.stone = instant ? 1 : hitAt + 160 + Math.hypot(c[0] - x, c[1] - z) * FEEL.wave
      }
    })
    for (const [id, p] of pieces) if (!seen.has(id)) {
      pieces.delete(id); p.ring?.removeFromParent()
      const l = game.last && [board.cells[game.last.from].mid, board.cells[game.last.to].mid], d = l ? Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) || 1 : 1
      if (mover?.move) mover.move.mute = true // the capture makes the sound
      if (instant || !l) p.mesh.removeFromParent()
      else fading.push({ mesh: p.mesh, t: hitAt, x: p.x, z: p.z, late: p.move && { t: now, x: p.x0, y: p.y0, z: p.z0 }, dx: (l[1][0] - l[0][0]) / d, dz: (l[1][1] - l[0][1]) / d, k: p.k, s: p.s, color: p.mesh.material.userData.rain ? RAINBOW : p.mesh.material.color, by: colors[game.at[game.last?.to]?.s], how: effect, gift })
    }
    dirty = true
  }
  function recolor(list) { // same board, new colours
    colors = list; list.forEach((c, i) => { if (!!mats[i].userData.rain !== (c === RAINBOW)) { const old = mats[i], now = mats[i] = candy(c); for (const p of pieces.values()) if (p.mesh.material === old) p.mesh.material = now; old.dispose() } else if (c !== RAINBOW) mats[i].color.set(c) }); if (classic()) paint(); if (own >= 0) ringMat.color.set(colors[own]); dirty = true
  }
  // ---------- the end: the losers explode and are left standing in grey stone, confetti flies in from outside the picture ----------
  // chunks and paper: written once, then the graphics card alone works out where each one is at any moment
  const MANY = 1300, MINIS = 90, tone = new T.Color(), clock = { value: 0 }, paperShape = new T.InstancedBufferGeometry().copy(new T.BoxGeometry(1, 1, 1)), slots = { from: 3, push: 4, when: 4, turn: 4, ink: 3 }
  for (const k in slots) paperShape.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(MANY * slots[k]), slots[k]))
  paperShape.instanceCount = 0
  const ink = (near, solid) => new T.ShaderMaterial({ side: solid ? T.FrontSide : T.DoubleSide, toneMapped: false, uniforms: { clock }, defines: { ...(near && { NEAR: 1 }), ...(solid && { SOLID: 1 }) }, vertexShader: `
    attribute vec3 from, ink; attribute vec4 push, when, turn; uniform float clock; varying vec3 tint, face, eye; // push: speed, drag; when: start, life, fall, flutter; turn: axis, spin
    void main() {
      float t = clock - when.x, k = push.w, e = (1.0 - exp(-k * t)) / k;
      vec3 at = vec3(from.x + push.x * e, from.y + (push.y + when.z / k) * e - when.z / k * t, from.z + push.z * e);
      at.x += when.w * (1.0 - cos(t * 5.0 + turn.w)) * 0.1;
      float floorAt = 0.02;
      #ifdef NEAR
      floorAt = -1e4;
      #endif
      float size = t < 0.0 || at.y < floorAt ? 0.0 : clamp(min(t * 12.0, (when.y - t) * 3.0), 0.0, 1.0), a = abs(turn.w) * t, c = cos(a), s = sin(a);
      vec3 u = normalize(turn.xyz), p = position * length(turn.xyz) * size, n = vec3(0.0, 0.0, 1.0);
      #ifdef SOLID
      n = normal;
      #ifdef NEAR
      p.y -= 0.45 * length(turn.xyz) * size;
      #else
      at.y = max(at.y, 0.03); if (t < 0.0) size = 0.0; else size = clamp((when.y - t) * 3.0, 0.0, 1.0); p = position * length(turn.xyz) * size; // chunks land on the board
      #endif
      #else
      p.y *= 1.5;
      #endif
      p = p * c + cross(u, p) * s + u * dot(u, p) * (1.0 - c); n = n * c + cross(u, n) * s + u * dot(u, n) * (1.0 - c);
      tint = ink * (0.72 + 0.34 * abs(n.y));
      #ifdef NEAR
      vec4 seen = vec4(at + p, 1.0); // already as the camera sees it
      #else
      vec4 seen = viewMatrix * vec4(at + p, 1.0);
      #endif
      #ifdef SOLID
      tint = ink; face = n; eye = -seen.xyz;
      #endif
      gl_Position = projectionMatrix * seen;
    }`, fragmentShader: `varying vec3 tint, face, eye; void main() { gl_FragColor = vec4(tint, 1.0);
      #ifdef SOLID
      vec3 n = normalize(face), v = normalize(eye), l = normalize(vec3(-0.45, 0.85, 0.5)); float up = 0.5 + 0.5 * n.y;
      gl_FragColor.rgb = tint * (0.42 + 0.3 * up + 0.5 * max(dot(n, l), 0.0)) + vec3(0.7) * pow(max(dot(n, normalize(l + v)), 0.0), 60.0) + tint * 0.25 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
      #endif
      #include <colorspace_fragment>
    }` })
  const paper = new T.Mesh(paperShape, ink(false, true)) // the chunks of exploding pieces
  // two more layers right in front of the camera, so it falls over the whole screen: paper, and small solid pawns
  const layer = (geo, n) => { const g = new T.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal']) g.setAttribute(k, geo.attributes[k]); for (const k in slots) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(n * slots[k]), slots[k])); g.instanceCount = 0; g.most = n; return g }
  const rain = [new T.Mesh(layer(new T.PlaneGeometry(1, 1), MANY), ink(true)), new T.Mesh(layer(SHAPES.p, MINIS), ink(true, true))]
  for (const o of [paper, ...rain]) { o.frustumCulled = false; o.raycast = () => {} }
  let ended = false, endAt = 0, last = null
  const hot = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  function prepare() { // builds the drawing programs of captures and the finale ahead of time, so nothing stalls when they first show
    const g = new T.Group(), fx = { cut: { value: 0 }, flash: { value: 0 }, glow: { value: new T.Color('#fff') } }
    g.add(new T.Mesh(SHAPES.p, hot), new T.Mesh(SHAPES.p, candy(colors[0], fx)), new T.Mesh(SHAPES.p, stone), new T.InstancedMesh(chip, new T.MeshStandardMaterial({ roughness: 0.4 }), 1), new T.Mesh(paperShape, paper.material), ...rain.map(r => new T.Mesh(r.geometry, r.material)))
    g.add(new T.Mesh(signs['!'][0], glaze['!'])); gl.compile(g, cam, scene)
  }
  const any = (a, b) => a + Math.random() * (b - a)
  function bit(o, shape = paperShape) { // o: x y z, vx vy vz, t (ms), life, drag, g, a (size), sway, color
    const i = shape.instanceCount; if (i >= (shape.most || MANY)) return
    const A = shape.attributes, u = new T.Vector3(any(-1, 1), any(-1, 1), any(-1, 1)).setLength(o.a), c = tone.set(o.color)
    A.from.setXYZ(i, o.x, o.y, o.z); A.push.setXYZW(i, o.vx, o.vy, o.vz, o.drag); A.when.setXYZW(i, (o.t - endAt) / 1000, o.life, o.g, o.sway || 0); A.turn.setXYZW(i, u.x, u.y, u.z, any(3, 12)); A.ink.setXYZ(i, c.r, c.g, c.b)
    shape.instanceCount = i + 1
  }
  function finish(winners, instant, plain) { // armies that won. plain: no confetti, the computer beat you
    if (ended) return
    ended = true; endAt = performance.now()
    const from = pieces.size && last ? board.cells[last.to].mid : [0, 0], rich = quality === 'high', far = p => Math.hypot(p.x - from[0], p.z - from[1])
    for (const p of pieces.values()) {
      if (winners.includes(p.s)) { if (!instant && !calm && !plain) p.joy = endAt + 1500 + far(p) * 55; continue }
      if (p.mesh.material === stone) continue
      p.stone = 0; if (instant || calm) p.mesh.material = stone; else p.burst = endAt + 700 + far(p) * 80 + (p.k === 'k' ? 350 : 0) // a wave from the last move, their king goes last
    }
    dirty = true
    if (instant || calm) return
    for (const p of pieces.values()) if (p.burst) for (let i = 0, n = (rich ? 20 : 9) * (p.k === 'k' ? 2 : 1); i < n; i++) {
      const u = any(0, 6.28), w = any(0.7, 3.4), high = any(0.1, TALL[p.k] * 0.9)
      bit({ x: p.x + Math.cos(u) * 0.16, y: high, z: p.z + Math.sin(u) * 0.16, vx: Math.cos(u) * w, vy: any(1.6, 5.6), vz: Math.sin(u) * w, t: p.burst, life: any(0.8, 1.7), drag: 1.1, g: 13, a: any(0.05, 0.13) * (i % 5 ? 1 : 1.5), color: i % 3 ? colors[p.s] : LOOK.stone })
    }
    if (!plain) {
      // two cannons beside the lower corners, then a long fall from above. Everything starts outside the picture. Near ones are big and quick, far ones small and slow
      const inks = [...winners.map(s => colors[s]), ...winners.map(s => colors[s]), '#ffffff', '#ffcf24', '#ff7ab8', '#10a9eb'], t = Math.tan(cam.fov * Math.PI / 360), midX = 2 * view.x / rect.width, midY = -2 * view.y / rect.height
      for (const [k, most] of [[0, rich ? 760 : 260], [1, rich ? 80 : 30]]) for (let i = 0; i < most; i++) {
        const d = 5 + 15 * Math.random() ** 0.8, h = d * t, w = h * cam.aspect, X = midX * w, Y = midY * h, shot = i % 2, side = i % 4 < 2 ? 1 : -1, slow = Math.sqrt(h), a = k ? any(0.26, 0.42) : any(0.09, 0.17), out = a * 1.5, volley = i % 3
        const color = inks[Math.floor(Math.random() * inks.length)]
        bit(shot ? { x: X + side * (w * any(1.04, 1.2) + out), y: Y - h * any(0.35, 1.05), z: -d, vx: -side * w * any(0.7, 3), vy: h * any(2.6, 5.6), vz: 0, t: endAt + 1300 + volley * 520 + any(0, 200), life: 9, drag: 1.7, g: slow * 2.6, a, sway: 1, color }
          : { x: X + w * any(-1.15, 1.15), y: Y + h * any(1.08, 1.4) + out, z: -d, vx: any(-0.4, 0.4), vy: -slow * any(0.3, 0.9), vz: 0, t: endAt + 1900 + any(0, 5200), life: 10, drag: 1.7, g: slow * any(1.7, 2.8), a, sway: 2, color }, rain[k].geometry)
      }
    }
    for (const g of [paperShape, ...rain.map(r => r.geometry)]) for (const k in slots) g.attributes[k].needsUpdate = true
  }
  function finale(now) {
    for (const p of pieces.values()) {
      if (p.burst && now >= p.burst - 150 && !p.swell) { p.swell = 1; p.sv += 5; p.awake = true } // draws breath, flashes, bursts
      if (p.burst && now >= p.burst - 60) p.mesh.material = hot
      if (p.burst && now >= p.burst) { p.burst = p.swell = 0; p.mesh.material = stone; p.sv = -3; p.move = { x: p.x, y: 0, z: p.z, t: now, ms: p.k === 'k' ? 520 : 380, up: p.k === 'k' ? 0.75 : any(0.25, 0.5), mute: p.k !== 'k' }; p.awake = true }
      if (p.joy && now >= p.joy) { p.joy = 0; p.move = { x: p.x, y: 0, z: p.z, t: now, ms: p.k === 'k' ? 560 : 400, up: p.k === 'k' ? 0.9 : 0.4, mute: true }; p.awake = true } // the winners jump for joy
    }
    clock.value = (now - endAt) / 1000
    dirty = true
  }
  // a prize after a win: your pawn takes a queen and the new board falls out of her
  let gift = null, wrapped = null
  const throwAway = b => { b.removeFromParent(); b.children.forEach(m => m.material.dispose()) }
  async function wrap(id) { // made before the scene starts, so nothing has to wait when she bursts
    await warm(id); mini || portrait(id, '#ffffff', ''); const box = new T.Group(), up = 1 / G ** 3 / 2 + 0.05
    for (const o of mini.parts) { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), { light: 0, dark: 1 }[o.userData.look] ?? 2), base = mat.onBeforeCompile, m = new T.Mesh(o.geometry, mat); mat.onBeforeCompile = p => { base(p); p.uniforms.on = { value: 0 } }; mat.userData.own.room.value.copy(o.material.userData.own.room.value); m.userData = { look: o.userData.look, skin, mini: true }; m.position.y = up; m.castShadow = m.receiveShadow = true; put_on(m, BOARDS[id]); box.add(m) }
    await gl.compileAsync(box, cam, scene).catch(() => {}); if (wrapped) throwAway(wrapped); wrapped = box
  }
  function hand(g, x, z, at) {
    gift = { ...g, at, told: false }; if (!g.id || !wrapped) return // an effect has nothing to drop
    const up = 1 / G ** 3 / 2 + 0.05; gift.box = wrapped; wrapped = null; gift.box.visible = false; scene.add(gift.box)
    gift.body = falling([1.3, up, 1.3], [x * 0.6, 1, z], [-x * 0.6, 6.2, 1.9], [6, 0.9, 0.3]) // tried out: one full flip, lands face up in front of the pawn
  }
  function unhand() { if (gift?.box) throwAway(gift.box); gift = null }
  function handing(now, dt) {
    const g = gift, t = (now - g.at) / 1000; if (t < 0) return; if (!g.told && t > (g.body ? 1.1 : 0.9)) { g.told = true; g.open() }
    if (!g.body || g.rest) return
    const { hit, rest } = g.body.tick(dt), grow = Math.min(1, t / 0.21); if (hit > 1) on.sound('land', hit > 3 ? 'k' : 'p')
    g.box.visible = true; g.box.position.copy(g.body.pos); g.box.quaternion.copy(g.body.rot); g.box.scale.setScalar(Math.max(0.01, 1 - (1 - grow) ** 3)); g.rest = rest; return true // its shadow moves with it
  }
  function setOwn(s) { // rings under one player's pieces (2v2: which ones are mine)
    if (s === own && [...pieces.values()].every(p => !!p.ring === (p.s === s && p.mesh.material !== stone))) return
    own = s; ringMat?.dispose(); ringMat = s < 0 ? null : new T.MeshBasicMaterial({ color: colors[s], toneMapped: false, transparent: true, opacity: 0.55, depthWrite: false })
    for (const p of pieces.values()) {
      p.ring?.removeFromParent(); p.ring = null
      if (p.s !== s) continue
      p.ring = new T.Mesh(ringShape, ringMat); p.ring.position.set(p.x0, 0.01, p.z0); p.ring.raycast = () => {}; scene.add(p.ring)
    }
    dirty = true
  }
  const land = p => { p.sv -= FEEL.squash[p.k] }
  let before = 0
  function animate(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - before) / 1000)); before = now
    let busy = false
    for (const p of pieces.values()) {
      let flat = 0, x = p.x0, y = 0, z = p.z0, ox = p.x0, oz = p.z0, active = false
      if (p.move) {
        const m = p.move, t = (now - m.t) / m.ms
        active = true
        if (t < 0) { flat = -0.2; y = m.y } // wind-up
        else if (t < 1) {
          const k = t * t * (3 - 2 * t) * 0.5 + t * 0.5 // leaves and arrives with speed, a little slower at both ends
          x = m.x + (p.x - m.x) * k; z = m.z + (p.z - m.z) * k
          y = m.y * (1 - t) + 4 * t * (1 - t) * m.up
          flat = m.up ? 0.13 * Math.abs(1 - 2 * t) : 0 // stretched while fast, round at the top
        } else { x = p.x; z = p.z; if (!p.move.mute) on.sound('land', p.k); p.move = null; land(p); beat(x, z) }
      } else if (p === grabbed) { active = true; x = p.gx; z = p.gz; x = p.x0 + (x - p.x0) * Math.min(1, dt * 28); z = p.z0 + (z - p.z0) * Math.min(1, dt * 28); y = p.y0 + (0.42 - p.y0) * Math.min(1, dt * 16) }
      if (p.hop) { // the king bounces when its player talks: one big hop, one small
        const t = now - p.hop
        active = true
        if (t < 80) flat = -0.18
        else if (t < 350) { const k = (t - 80) / 270; y = 4 * k * (1 - k) * 0.42; flat = 0.1 * Math.abs(1 - 2 * k) }
        else if (t < 520) { if (!p.hop2) { p.hop2 = 1; land(p) } const k = (t - 350) / 170; y = 4 * k * (1 - k) * 0.12 } else { p.hop = p.hop2 = 0; p.sv -= 1 }
      }
      if (p.swap && now >= p.swap) { p.swap = 0; p.mesh.geometry = shapes[p.k]; p.sv += 4.5 } // promotion pops up
      if (p.stone && now >= p.stone) { p.stone = 0; p.mesh.material = stone; p.sv -= 2.2 }
      p.sv += ((flat - p.sq) * FEEL.spring - p.sv * FEEL.damp) * dt; p.sq = Math.max(-0.42, Math.min(0.3, p.sq + p.sv * dt))
      p.lv += ((p.want - p.lift) * 380 - p.lv * 22) * dt; p.lift += p.lv * dt
      // lean into the direction of travel, and swing back after stopping
      const cap = v => Math.max(-0.3, Math.min(0.3, v)), vx = cap((x - ox) / dt * 0.03), vz = cap((z - oz) / dt * 0.03), soft = Math.min(1, dt * 14)
      p.tx += (vx - p.tx) * soft; p.tz += (vz - p.tz) * soft
      p.x0 = x; p.z0 = z; p.y0 = y
      let grow = 1
      if (p.gone) { const t = (now - p.gone) / 170; grow = t < 0 ? 1 : Math.max(0.001, 1 - t * t); active = true }
      if (p.born) { const t = (now - p.born) / 340, u = t - 1; if (t >= 1) p.born = 0; else grow = t < 0 ? 0.001 : Math.max(0.001, 1 + 2.7 * u * u * u + 1.7 * u * u); active = true }
      let shake = 0
      if (p.shake) { const t = (now - p.shake) / 520; if (t < 0) active = true; else if (t >= 1) p.shake = 0; else { shake = Math.sin(t * 34) * 0.055 * (1 - t); active = true } }
      const moving = active || p.stone || p.swap || Math.abs(p.sq) + Math.abs(p.sv) * 0.05 + Math.abs(p.lift - p.want) + Math.abs(p.lv) * 0.05 + Math.abs(p.tx) + Math.abs(p.tz) > 0.0015
      if (!moving) { if (p.awake) { p.awake = false; p.sq = p.sv = p.lv = p.tx = p.tz = 0; p.lift = p.want } else continue } else p.awake = busy = true
      const side = grow / Math.sqrt(1 + p.sq), tilt = Math.hypot(p.tx, p.tz); p.grow = grow
      p.mesh.position.set(x + shake * Math.cos(p.face), y + Math.max(0, p.lift) + wideOf(p.mesh.geometry) * Math.sin(tilt) - sunk(x, z), z - shake * Math.sin(p.face))
      p.mesh.scale.set(side, (1 + p.sq) * grow, side)
      if (p.ring) { p.ring.position.set(x, 0.01, z); p.ring.scale.setScalar(Math.max(0.5, 1 - y * 0.5)) }
      face.setFromAxisAngle(UP, p.face)
      if (tilt > 0.0001) { axis.set(p.tz / tilt, 0, -p.tx / tilt); p.mesh.quaternion.copy(lean.setFromAxisAngle(axis, tilt)).multiply(face) } else p.mesh.quaternion.copy(face)
      dirty = true
    }
    for (let i = fading.length; i--;) { // a taken piece: white, red, white, knocked back, then it crumbles into chips
      const f = fading[i], t = (now - f.t) / 1000
      busy = true
      if (t < 0) { if (f.late) { const l = f.late, k = Math.min(1, (now - l.t) / Math.max(1, f.t - l.t)), e = k * (2 - k); f.mesh.position.set(l.x + (f.x - l.x) * e, l.y * (1 - e) - sunk(f.x, f.z), l.z + (f.z - l.z) * e) } continue } // taken in mid-air (a premove): it still reaches its square first
      if (!f.fx) {
        on.sound('take', f.k); const s = f.how && hitWith(f.how, f.x, f.z, 1, now, f.by); if (f.gift) hand(f.gift, f.x, f.z, now + (f.how === 'hole' ? 1500 : 160))
        if (s?.attach) { const own = new T.Mesh(f.mesh.geometry, new T.MeshBasicMaterial({ color: f.color.clone().convertLinearToSRGB().multiplyScalar(1.4).convertSRGBToLinear() })); own.rotation.y = facing(f.s); s.attach(own, f.dx, f.dz); f.mesh.removeFromParent(); fading.splice(i, 1); dirty = true; continue } // turned afresh: read back from a full half turn, y alone would say 0. Brighter: the kits light a piece dimmer than our board does
        f.fx = { cut: { value: 0 }, flash: { value: 1 }, glow: { value: new T.Color('#fff') } }
        f.mesh.material = candy(f.color, f.fx); f.mesh.castShadow = false
        f.chips = new T.InstancedMesh(chip, new T.MeshStandardMaterial(f.how === 'ice' ? { color: '#bfe9ff', roughness: 0.08, emissive: '#2b86c8', emissiveIntensity: 0.5 } : f.how === 'fire' ? { color: '#2a1512', roughness: 0.9, emissive: '#ff5a10', emissiveIntensity: 1.1 } : { color: f.color, roughness: 0.4 }), 64)
        f.chips.castShadow = true; f.chips.frustumCulled = false; scene.add(f.chips); f.chips.visible = f.how !== 'hole' // the hole swallows all of it
        const tall = { p: 0.9, r: 1, n: 1.1, b: 1.2, q: 1.35, k: 1.45 }[f.k], r = Math.random
        f.bits = Array.from({ length: 64 }, () => { const u = r() * 6.28, h = r(), w = (0.3 - h * 0.14) * Math.sqrt(r()); return { x: Math.cos(u) * w, y: 0.06 + h * tall, z: Math.sin(u) * w, vx: Math.cos(u) * (0.4 + r()) + f.dx * (1 + r() * 2), vy: 0.8 + r() * 2.6, vz: Math.sin(u) * (0.4 + r()) + f.dz * (1 + r() * 2), s: 0.5 + r() * 0.9, spin: 4 + r() * 10, wait: 0.13 + (1 - h) * 0.1 + r() * 0.12, ax: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() } })
        if (f.how === 'blast') f.bits.forEach(b => { b.vx *= 2.6; b.vz *= 2.6; b.vy *= 1.7; b.s *= 1.3 }); if (f.how === 'ice') f.bits.forEach(b => { b.wait += 0.38; b.s *= 1.25 }); if (f.how === 'fire') f.bits.forEach(b => { b.wait = 0.2 + (b.wait - 0.13) * 2.6; b.vx *= 0.4; b.vz *= 0.4; b.s *= 0.7 })
      }
      if (t > (f.how === 'hole' ? 1.5 : f.how === 'ice' ? 1.45 : 1.05)) { f.mesh.removeFromParent(); scene.remove(f.chips); f.mesh.material.dispose(); f.chips.material.dispose(); f.chips.dispose(); fading.splice(i, 1); dirty = true; continue }
      if (f.how === 'hole') { // pulled in: rises, spins ever faster, is stretched and swallowed
        const k = Math.min(1, Math.max(0, (t - 0.22) / 0.85)), e = k * k * k, thin = Math.max(0.001, 1 - e)
        f.mesh.position.set(f.x + Math.cos(k * 9) * 0.16 * k * (1 - k) * 4, 0.34 * Math.sin(Math.min(1, t / 0.45) * Math.PI / 2) * (1 - e) - 0.5 * e, f.z + Math.sin(k * 9) * 0.16 * k * (1 - k) * 4)
        f.mesh.scale.set(thin * (1 - 0.35 * k), thin * (1 + 0.5 * k * (1 - k) * 4), thin * (1 - 0.35 * k)); f.mesh.quaternion.setFromAxisAngle(UP, facing(f.s) + e * 16); f.mesh.visible = k < 1
        f.fx.glow.value.set(t < 0.06 ? '#ffffff' : '#7a35ff'); f.fx.flash.value = t < 0.06 ? 0.9 : 0.15 + 0.6 * k; continue
      }
      const back = (f.how ? 0.12 : 0.55) * (1 - (1 - Math.min(1, t / 0.22)) ** 3) // fast shove, soft stop
      f.mesh.position.set(f.x + f.dx * back, -sunk(f.x, f.z), f.z + f.dz * back)
      f.mesh.quaternion.setFromAxisAngle(axis.set(f.dz, 0, -f.dx), back * 0.5).multiply(face.setFromAxisAngle(UP, facing(f.s)))
      f.fx.flash.value = t < 0.15 ? 0.92 : Math.max(0, 0.92 - (t - 0.15) / 0.12)
      f.fx.glow.value.set(t < 0.05 ? '#ffffff' : t < 0.105 ? '#ff2530' : '#ffffff')
      f.fx.cut.value = Math.max(0, (t - 0.13) / 0.3)
      if (f.how === 'ice') { f.fx.glow.value.set(t < 0.05 ? '#ffffff' : '#9fdcff'); f.fx.flash.value = t < 0.05 ? 0.9 : 0.72; f.fx.cut.value = Math.max(0, (t - 0.52) / 0.12) } // frozen solid, then it shatters
      if (f.how === 'fire') { f.fx.glow.value.set(t < 0.05 ? '#ffffff' : t < 0.4 ? '#ff7a12' : '#1a0c08'); f.fx.flash.value = t < 0.05 ? 0.9 : 0.75; f.fx.cut.value = Math.max(0, (t - 0.3) / 0.65) }
      if (f.how === 'blast') f.fx.cut.value = t < 0.06 ? 0 : 1
      if (f.how === 'bolt') { f.fx.glow.value.set(Math.floor(t * 24) % 2 ? '#ffffff' : '#5c9cff'); f.fx.flash.value = t < 0.35 ? 0.9 : 0.3 }
      f.mesh.visible = f.fx.cut.value < 1
      f.bits.forEach((c, n) => {
        const u = Math.max(0, t - c.wait), y = c.y + c.vy * u - 6.5 * u * u, size = t < c.wait ? 0 : c.s * Math.max(0, 1 - (u / 0.75) ** 3)
        at.compose(spot.set(f.x + f.dx * back + c.x + c.vx * u, Math.max(0.03, y), f.z + f.dz * back + c.z + c.vz * u), lean.setFromAxisAngle(c.ax, c.spin * u), big.setScalar(Math.max(size, 0.0001)))
        f.chips.setMatrixAt(n, at)
      })
      f.chips.instanceMatrix.needsUpdate = true
    }
    for (const m of marks.children) if (m.userData.t) { // dots pop out one after another, slightly too big, then settle
      const t = (now - m.userData.t) / 240, u = Math.min(1, Math.max(0, t)) - 1
      m.scale.setScalar(Math.max(0.001, 1 + 2.7 * u * u * u + 1.7 * u * u)); busy = true
      if (t >= 1) m.userData.t = 0
    }
    return busy
  }

  // ---------- marks on the tiles ----------
  let checked = -1
  function mark({ from = -1, moves = [], hits = [], last = null, check = -1, game }) {
    marks.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); marks.clear()
    const now = performance.now()
    outline.removeFromParent(); inside.removeFromParent()
    for (const p of pieces.values()) if (p.cell === from) { outline.geometry = inside.geometry = p.mesh.geometry; p.mesh.add(inside, outline) }
    for (const p of pieces.values()) if (p !== grabbed) p.want = p.cell === from ? FEEL.lift : 0
    if (check !== checked && check >= 0 && !calm) for (const p of pieces.values()) if (p.cell === check) p.shake = now + 330
    checked = check
    const add = (geo, color, opacity, i, y, wait = -1) => {
      const m = new T.Mesh(geo.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }))
      m.position.y = y
      if (i >= 0) { m.position.x = board.cells[i].mid[0]; m.position.z = board.cells[i].mid[1] }
      if (wait >= 0 && !calm) { m.userData.t = now + wait; m.scale.setScalar(0.001) }
      marks.add(m)
    }
    const tile = (i, color, o) => add(new T.ShapeGeometry(pane(board.cells[i], 1 / G ** 7, 1 / G ** 6)), color, o, -1, 0.006)
    if (classic()) brush([...(last ? [[last.from, colors[last.s], 0.3], [last.to, colors[last.s], 0.5]] : []), ...(from >= 0 ? [[from, colors[game.at[from].s], 0.65]] : [])])
    if (last) { tile(last.from, colors[last.s], 0.2); tile(last.to, colors[last.s], 0.38) }
    if (check >= 0) add(new T.RingGeometry(0.4, 0.47, 48), '#e0242b', 0.95, check, 0.012 + overLawn(check))
    if (from >= 0) {
      const c = colors[game.at[from].s]
      tile(from, c, 0.55)
      const o = board.cells[from].mid, far = i => Math.hypot(board.cells[i].mid[0] - o[0], board.cells[i].mid[1] - o[1]) * 22
      for (const i of moves) hits.includes(i) || game.at[i] ? add(new T.RingGeometry(0.38, 0.46, 48), c, 0.95, i, 0.012 + overLawn(i), far(i)) : add(new T.CircleGeometry(0.145, 32), c, 0.85, i, 0.012 + overLawn(i), far(i))
    }
    dirty = true
  }

  // ---------- sight lines
  const danger = new T.Group(), looking = new T.Group(), arrows = new T.Group(), signsUp = new T.Group()
  scene.add(danger, looking, arrows, signsUp); signsUp.add(paper, ...rain)
  const wipe = group => { group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose() }); group.clear(); dirty = true }
  function tint(list, game) { // list: { s, path }. Colours the squares a piece can reach; a ring where it can take
    wipe(looking)
    const flat = (geo, color, opacity, y) => { const m = new T.Mesh(geo.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })); m.position.y = y; m.raycast = () => {}; looking.add(m); return m }
    for (const s of new Set(list.map(l => l.s))) {
      const mine = list.filter(l => l.s === s), start = new Set(mine.map(l => l.path[0]))
      for (const i of new Set(mine.flatMap(l => l.path))) {
        flat(new T.ShapeGeometry(pane(board.cells[i], 1 / G ** 7, 1 / G ** 6)), colors[s], start.has(i) ? 0.6 : 0.3, 0.008 + overLawn(i))
        if (game.at[i] && !start.has(i)) { const m = board.cells[i].mid; flat(new T.RingGeometry(0.4, 0.47, 48), colors[s], 0.95, 0.013).position.set(m[0], 0.013 + overLawn(i), m[1]) }
      }
    }
  }
  // ---------- move marks: a solid !!, !, ? or ?? pops up over the piece that moved
  const MARK = { '!!': '#1baca6', '!': '#3f86d8', '?': '#f59032', '??': '#ee3b2b' }, cheers = []
  // the outlines of ! and ? in DM Sans ExtraBold, .764 tall, given .146 of thickness and the usual edge
  const GLYPH = {"!":[[[-0.0818,0.7635],[0.0808,0.7635],[0.0651,0.2687],[0.0641,0.2524],[-0.0645,0.2542]],[[-0.0045,0.172],[0.0135,0.1715],[0.0288,0.1688],[0.046,0.1624],[0.0605,0.1533],[0.0722,0.1422],[0.0825,0.1278],[0.0888,0.1133],[0.0924,0.0953],[0.0922,0.079],[0.0887,0.0619],[0.0816,0.0456],[0.0707,0.0303],[0.0577,0.0182],[0.0433,0.0092],[0.0261,0.003],[0.0045,0.0001],[-0.0091,0.0004],[-0.0289,0.0038],[-0.0452,0.0101],[-0.0606,0.0201],[-0.0735,0.033],[-0.0827,0.0465],[-0.0889,0.061],[-0.0924,0.0799],[-0.0923,0.0953],[-0.0888,0.1133],[-0.0825,0.1278],[-0.0723,0.1419],[-0.0615,0.1524],[-0.0443,0.163],[-0.028,0.1689]]],"?":[[[-0.0245,0.7631],[0.0013,0.764],[0.0369,0.7625],[0.0706,0.7573],[0.1008,0.7492],[0.1292,0.7377],[0.1549,0.7234],[0.1771,0.7067],[0.1977,0.6859],[0.2157,0.661],[0.228,0.637],[0.2351,0.6175],[0.2421,0.5882],[0.2457,0.5562],[0.2457,0.5225],[0.2421,0.4914],[0.2343,0.4604],[0.2219,0.4319],[0.2049,0.4062],[0.1934,0.3929],[0.1771,0.3776],[0.1532,0.3607],[0.1247,0.3465],[0.0839,0.333],[0.0466,0.3261],[0.0004,0.3228],[-0.0063,0.2446],[-0.0075,0.244],[-0.1342,0.2446],[-0.1401,0.4044],[-0.1398,0.4208],[-0.0679,0.421],[-0.0324,0.4236],[0.0022,0.4289],[0.0306,0.4369],[0.0528,0.4468],[0.0703,0.4595],[0.0789,0.4684],[0.086,0.4781],[0.0958,0.4994],[0.1002,0.5207],[0.1011,0.5483],[0.0967,0.5749],[0.0885,0.5944],[0.0814,0.6051],[0.0743,0.6131],[0.0582,0.6259],[0.0404,0.6348],[0.0138,0.6409],[-0.0129,0.641],[-0.0315,0.6383],[-0.0519,0.6311],[-0.0715,0.6186],[-0.0869,0.6024],[-0.0975,0.5838],[-0.1037,0.5625],[-0.1061,0.5403],[-0.2455,0.5403],[-0.246,0.5412],[-0.2458,0.5589],[-0.2431,0.5847],[-0.2396,0.6015],[-0.2315,0.6273],[-0.2245,0.6433],[-0.2119,0.6655],[-0.2031,0.6779],[-0.1842,0.6988],[-0.1585,0.7198],[-0.1381,0.7323],[-0.1185,0.742],[-0.1025,0.7481],[-0.0741,0.7563],[-0.0493,0.7607]],[[-0.0754,0.1691],[-0.051,0.1678],[-0.0342,0.1632],[-0.0182,0.1552],[-0.0058,0.1454],[0.0059,0.1318],[0.0138,0.1176],[0.0185,0.1025],[0.0202,0.0875],[0.0194,0.0724],[0.0158,0.0573],[0.0096,0.0439],[-0.0013,0.0293],[-0.0138,0.0179],[-0.028,0.0091],[-0.0422,0.0037],[-0.0644,0.0002],[-0.0795,0.0004],[-0.099,0.0037],[-0.115,0.0098],[-0.1301,0.0198],[-0.1419,0.0315],[-0.1515,0.0457],[-0.1571,0.059],[-0.1606,0.0759],[-0.1605,0.0937],[-0.1568,0.1114],[-0.1508,0.1256],[-0.1382,0.1425],[-0.123,0.1553],[-0.1114,0.1614],[-0.0954,0.1666]]]}
  const signs = Object.fromEntries(Object.entries(GLYPH).map(([c, loops]) => [c, loops.map(l => { const e = 1 / G ** 7; return smooth(new T.ExtrudeGeometry(new T.Shape(l.map(p => new T.Vector2(...p))), { depth: 1 / G ** 4 - 2 * e, bevelEnabled: true, bevelSize: e, bevelOffset: -e, bevelThickness: e, bevelSegments: 6 }).translate(0, 0, e - 1 / G ** 4 / 2), 50) })]))
  const glaze = {} // the marks are solid glossy shapes in the colour of the move, nothing around them
  for (const k in MARK) glaze[k] = new T.MeshPhysicalMaterial({ color: MARK[k], roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07, emissive: MARK[k], emissiveIntensity: 0.25 })
  function cheer(cell, kind) {
    const p = [...pieces.values()].find(p => p.cell === cell); if (!p) return
    const g = new T.Group(); g.rotation.order = 'YXZ'
    const signsOf = [...kind].map((c, i) => { const one = new T.Group(); one.position.set((i - (kind.length - 1) / 2) * (c === '!' ? 0.236 : 0.472), -0.382, 0); for (const geo of signs[c]) one.add(new T.Mesh(geo, glaze[kind])); one.scale.setScalar(0.001); g.add(one); return one })
    g.traverse(o => o.raycast = () => {}); signsUp.add(g)
    cheers.push({ g, p, kind, signs: signsOf, t: performance.now() }); if (!calm) p.sv -= kind === '??' ? 0 : 1.6; dirty = true // the piece dips a little as it lets the mark go
    return true
  }
  function cheering(now) { // each sign grows out of the head from its foot, one just after the other. Good: a light unwinding turn. ?: tilts its head. ??: drops and lands heavily
    for (const c of [...cheers]) {
      const t = (now - c.t) / 1000, out = Math.max(0, (t - 2.2) / 0.28), heavy = c.kind === '??', at = c.p.mesh.position
      if (out > 1 || !c.p.mesh.parent) { c.g.removeFromParent(); cheers.splice(cheers.indexOf(c), 1); dirty = true; continue }
      const leave = 1 + 0.42 * out - 1.42 * out * out // swells a touch, then slips back into the piece
      c.g.position.set(at.x, at.y + TALL[c.p.k] + 0.472 + (calm ? 0 : Math.sin(Math.max(0, t - 0.6) * 2.4) * 0.021 * (1 - out)) - 0.382 * out * out, at.z)
      { // on the far row, stay clear of the bar at the top: lower, and in front of the piece
        const v = c.g.position.clone().project(cam), over = pad.top + rect.height * 0.021 - (1 - v.y) / 2 * rect.height
        if (over > 0) { const px = 2 * view.d * Math.tan(cam.fov * Math.PI / 360) / rect.height / Math.cos(view.tilt), low = Math.min(over * px, 1); c.g.position.y -= low; c.g.position.x += Math.sin(view.turn) * low * 0.618; c.g.position.z += Math.cos(view.turn) * low * 0.618 }
      }
      c.g.rotation.set(-view.tilt * 0.618, view.turn, 0)
      c.signs.forEach((o, i) => {
        const u = t - 0.06 - i * 0.09; if (u <= 0) return o.scale.setScalar(0.001)
        if (calm) return o.scale.setScalar(leave || 0.001)
        if (heavy) {
          const f = Math.min(1, u / 0.2), hit = u - 0.2, squash = hit > 0 ? 0.3 * Math.exp(-9 * hit) * Math.cos(21 * hit) : -0.14 * f, big = Math.min(1, u / 0.09)
          o.position.y = -0.382 + 0.618 * (1 - f * f); o.scale.set(big * (1 + squash * 0.6), big * (1 - squash), big * (1 + squash * 0.6)); if (hit > 0 && !c['hit' + i]) { c['hit' + i] = true; c.p.sv -= 1.3 } // the piece feels it
          o.rotation.z = hit > 0 ? (i ? -1 : 1) * 0.09 * (1 - Math.exp(-7 * hit)) : 0
        } else {
          const grow = 1 - Math.exp(-9 * u) * Math.cos(12.5 * u), stretch = 0.24 * Math.exp(-8 * u) * Math.cos(12.5 * u + 0.5), rest = (1 - Math.min(1, u / 0.55)) ** 3
          o.position.y = -0.382 - 0.236 * rest; o.scale.set(grow * (1 - stretch * 0.5), grow * (1 + stretch), grow * (1 - stretch * 0.5))
          if (c.kind === '?') o.rotation.z = -0.11 + 0.3 * Math.exp(-4.2 * u) * Math.cos(8 * u); else o.rotation.y = -1.3 * rest
        }
        o.scale.multiplyScalar(Math.max(0.001, leave))
      })
      if (c.kind[0] === '!') glaze[c.kind].emissiveIntensity = 0.25 + 0.5 * Math.exp(-((t - 0.42) ** 2) / 0.012) // a short gleam once it stands
      dirty = true
    }
  }
  function ideas(list, game) { // shared 2v2: { from, to, color }. A see-through copy of the piece stands where that player would put it
    arrows.traverse(o => o.material?.dispose()); arrows.clear(); dirty = true // the shapes are shared with the real pieces
    for (const { from, to, color } of list) {
      const p = game.at[from], [x, z] = board.cells[to].mid, up = game.at[to] ? 0.5 : 0.02 // over a piece it would take
      const solid = new T.MeshBasicMaterial({ colorWrite: false }), look = new T.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.6, roughness: 0.3, clearcoat: 1, emissive: color, emissiveIntensity: 0.25, depthFunc: T.LessEqualDepth })
      for (const [mat, order] of [[solid, 3], [look, 4]]) { const m = new T.Mesh(shapes[p.k], mat); m.position.set(x, up, z); m.rotation.y = facing(p.s); m.renderOrder = order; m.raycast = () => {}; arrows.add(m) } // depth first, so only the front of the ghost shows
      for (const [i, o] of [[from, 0.22], [to, 0.16]]) { const m = new T.Mesh(new T.ShapeGeometry(pane(board.cells[i], 1 / G ** 7, 1 / G ** 6)).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, toneMapped: false })); m.position.y = 0.009; m.raycast = () => {}; arrows.add(m) }
    }
  }
  const TALL = { p: 1.1, r: 1.2, n: 1.42, b: 1.54, q: 1.68, k: 1.98 }
  function warn(list, game) { // a small "!" over each of your pieces in danger, in the attacker's colour
    wipe(danger)
    for (const { s, path } of list) {
      const i = path.at(-1), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128
      x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill()
      x.fillStyle = colors[s]; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill()
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(56, 28, 16, 44, 8); x.arc(64, 90, 9, 0, 7); x.fill()
      const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace
      const m = new T.Sprite(new T.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false }))
      m.scale.setScalar(0.5); m.renderOrder = 9; m.userData.cell = i; m.raycast = () => {}
      m.position.set(board.cells[i].mid[0], TALL[game.at[i].k], board.cells[i].mid[1]); danger.add(m)
    }
  }

  // ---------- camera and pointer ----------
  const view = { turn: 0, tilt: 0.96, to: 0, d: 20, x: 0, y: 0, fov: 32 }, sway = { x: 0, y: 0, tx: 0, ty: 0 }
  let close = null
  const SWAY = { turn: 0.035, tilt: 0.02 } // most the view may drift, in radians
  let rect = { width: 1, height: 1, left: 0, top: 0 }, pad = { top: 0, bottom: 0 }
  function place(turn, tilt, d) {
    cam.position.set(Math.sin(turn) * Math.cos(tilt) * d, Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
  }
  function fit() { sky.value.w = 1 / gl.domElement.height; // closest distance at which the whole board and its back rows fit the free part of the screen, then centre it there
    if (!board) return
    cam.fov = view.fov = close ? 13 : 32
    if (close) { // the piece viewer: a fixed close-up instead of the whole board
      cam.clearViewOffset(); cam.aspect = rect.width / rect.height; cam.updateProjectionMatrix(); view.tilt = close.tilt; view.turn = view.to = 0
      const t = Math.tan(cam.fov * Math.PI / 360); view.d = Math.max(close.wide / t / cam.aspect, close.high / t); view.x = (close.x || 0) / (2 * view.d * t) * rect.height; view.y = -(close.up * Math.cos(view.tilt) - (close.z || 0) * Math.sin(view.tilt)) / (2 * view.d * t) * rect.height; return aim()
    }
    if (mode === 'hall') return fitHall()
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - pad.bottom, 120), v = new T.Vector3()
    const pts = [...board.cells.flatMap(c => c.pts.map(p => [p[0] * 1.055, -0.25, p[1] * 1.055])), ...board.home.flat().map(i => [board.cells[i].mid[0], 1.7, board.cells[i].mid[1]])]
    cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix()
    const box = d => { place(view.to, view.tilt, d); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of pts) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y) } return [a, b, c, e] }
    let near = 9, far = 110
    for (let i = 0; i < 18; i++) { const d = (near + far) / 2, [a, b, c, e] = box(d); if (b - a <= w - 26 && e - c <= free * 0.94) far = d; else near = d }
    const [a, b, c, e] = box(far); view.d = far; view.x = (a + b) / 2 - w / 2; view.y = (c + e) / 2 - pad.top - free / 2
    aim()
  }
  function fitHall() { // near enough to fill the screen, far enough for everyone, their names and the panel
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - pad.bottom, 120), v = new T.Vector3(), own = crowd[0]?.x !== undefined, xs = board.cells.map(c => c.mid[0]), cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, wide = w > h ? 2.1 : 1.1
    const pts = [[cx - wide, 0, 0], [cx + wide, 0, 0], ...board.cells.flatMap((c, i) => { const [x, z] = c.mid, side = own ? 1.1 : 0.62; return [[x - side, 0, z], [x + side, 0, z], [x, 0, z + 0.75], [x, TALL[crowd[i]?.k || 'k'] + (own ? 0.2 : 0.45), z]] })]
    view.tilt = 0.42; cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix()
    const box = d => { place(0, view.tilt, d); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of pts) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y) } return [a, b, c, e] }
    let lo = 4, hi = 60
    for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, [a, b, c, e] = box(d); if (b - a <= w - 34 && e - c <= free * 0.9) hi = d; else lo = d }
    const [a, b, c, e] = box(hi); view.want = hi; if (!view.d || calm || !pools.size || Math.abs(view.d - hi) > 30) view.d = hi
    view.x = (a + b) / 2 - w / 2; view.y = (c + e) / 2 - pad.top - free / 2; aim()
  }
  const half = fov => Math.tan(fov * Math.PI / 360), mix = (a, b, k) => a + (b - a) * k
  const goalPose = () => ({ turn: view.turn, tilt: view.tilt, d: view.d, x: view.x, y: view.y, fov: view.fov })
  const between = (a, b, k) => { const t = mix(half(a.fov), half(b.fov), k); return { turn: mix(a.turn, b.turn, k), tilt: mix(a.tilt, b.tilt, k), d: Math.exp(mix(Math.log(a.d * half(a.fov)), Math.log(b.d * half(b.fov)), k)) / t, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), fov: Math.atan(t) * 360 / Math.PI } }
  let seen = null // where the camera really is, also while it travels
  function aim() {
    const v = seen = trip ? between(trip.from, trip.goal || goalPose(), trip.k) : goalPose(); cam.fov = v.fov
    place(v.turn + sway.x * SWAY.turn, v.tilt + sway.y * SWAY.tilt, v.d)
    cam.setViewOffset(rect.width, rect.height, v.x, v.y, rect.width, rect.height); cam.updateMatrixWorld(); dirty = true
  }
  // ---------- from one screen to the next ----------
  // Nothing fades: the camera flies to your pawn, everything around it folds away, and the next place unfolds from that same pawn while the camera pulls back
  let trip = null, turning = false
  const WIDE = 15, NEAR = 0.8 // squares: the whole board open, only the one you stand on
  const focus = by => { const list = [...pieces.values()]; if (mode === 'hall') return pieces.get(by.me()) || list[0]
    const s = by.army(), h = board.cells[board.home[s]?.[4]]?.mid || [0, 0], far = p => Math.hypot(p.x - h[0], p.z - h[1]) + (p.k === 'p' ? 0 : 20); return list.filter(p => p.s === s).sort((a, b) => far(a) - far(b))[0] || list[0] }
  function meet(p) { // the one view both places share: this piece in the middle, always equally big
    const turn = view.to, tilt = 0.42, D = 10.5, t = half(32), h = rect.height, X = p.x * Math.cos(turn) - p.z * Math.sin(turn), Z = p.x * Math.sin(turn) + p.z * Math.cos(turn), y = 0.5
    return { turn, tilt, fov: 32, d: D + Z * Math.cos(tilt) + y * Math.sin(tilt), x: X / (D * t) * h / 2, y: -(y * Math.cos(tilt) - Z * Math.sin(tilt)) / (D * t) * h / 2 }
  }
  const unfold = (k, p) => opening.value.set(p?.x || 0, p?.z || 0, k >= 1 ? 99 : NEAR + (WIDE - NEAR) * k, mode !== 'hall' && MODES[mode].board !== 'tri' ? 1 : 0)
  function travel(swap, by) { // swap: builds the next screen. by: { hall: the next one is the menu, me, army }
    if (turning) return swap()
    arriveNow(); if (calm || document.hidden || !board || !pieces.size) return swap()
    const now = performance.now(), hall = mode === 'hall' || by.hall, f = hall ? focus(by) : null, from = seen || goalPose()
    trip = { t: now, ms: hall ? 340 : 230, k: 0, swap, by, hall, f, from, goal: f ? meet(f) : from, bg: scene.background.clone() }
    for (const p of pieces.values()) if (p !== f) { p.gone = now + (f ? Math.max(0, 5 - Math.hypot(p.x - f.x, p.z - f.z)) * 24 : Math.random() * 60); p.awake = true }
    const T = trip; setTimeout(() => { if (trip === T && !T.landed) turnOver() }, T.ms + 260); dirty = true // even if this window is not being drawn
  }
  function reskin(swap) { // another surface on the same board: the pieces hop, the squares turn over beneath them
    if (turning || trip || calm || document.hidden) return swap()
    const now = performance.now(); trip = { t: now, ms: 190, k: 0, skin: true, swap, from: goalPose() }; const T = trip; setTimeout(() => { if (trip === T && !T.landed) turnOver() }, 450)
    for (const p of pieces.values()) if (!p.move) p.move = { x: p.x, y: 0, z: p.z, t: now + Math.hypot(p.x, p.z) * 14, ms: 460, up: 0.62, mute: true }
    dirty = true
  }
  function turnOver() {
    const T = trip, was = board; trip = null; turning = true
    try { T.swap() } finally { turning = false }
    const now = performance.now(); if (T.skin) { trip = { ...T, landed: true, t: now, ms: 330 }; return }
    const f = T.hall ? focus(T.by) : null, open = mode !== 'hall' && (T.hall || board !== was)
    trip = { ...T, landed: true, t: now, ms: T.hall ? 900 : 780, k: 0, f, from: f ? meet(f) : T.goal, goal: null, open, bgTo: scene.background.clone() }
    for (const p of pieces.values()) { p.gone = 0; if (p === f || mode === 'hall') continue; p.born = now + 70 + (f ? Math.hypot(p.x - f.x, p.z - f.z) * 46 : 60); p.awake = true }
    if (mode === 'hall' && f) { f.move = null; f.y0 = 0; f.awake = true; f.sv += 0.01; const l = pools.get(f.s); if (l) l.k = 0.6 } // you are there already, the others drop in
    if (open) unfold(0, f); aim()
  }
  function arriveNow() { if (!trip) return; if (!trip.landed) turnOver(); if (trip) { if (trip.bgTo) scene.background.copy(trip.bgTo); trip = null } opening.value.z = 99; aim() }
  function journey(now) {
    const T = trip, t = Math.min(1, (now - T.t) / T.ms); dirty = true
    if (!T.landed) { T.k = t * t * (3 - 2 * t); if (T.skin) unfold(1 - T.k * 0.9999 - 0.0001 - 0.1 * T.k); else if (T.hall && mode !== 'hall') unfold(0.9999 * (1 - T.k), T.f); if (!T.skin) aim(); if (t >= 1) turnOver(); return }
    if (T.skin) { unfold(t >= 1 ? 1 : 0.9 * t * (2 - t)); if (t >= 1) { trip = null; opening.value.z = 99 } return }
    T.k = t < 1 ? 1 - (1 - t) ** 3.4 : 1; if (T.open) unfold(Math.min(1, t * 1.25), T.f); scene.background.lerpColors(T.bg, T.bgTo, Math.min(1, t * 1.6)); if (t >= 1) { opening.value.z = 99; trip = null } aim()
  }
  // a picture of our own pawn for the buttons, lit like the ones on the board
  const pawnShots = new Map()
  function pawnPic(color) {
    if (pawnShots.has(color)) return pawnShots.get(color)
    const w = 144, h = 174, k = gl.getPixelRatio(), room = new T.Scene(), eye = new T.PerspectiveCamera(16, w / h, 0.1, 30), lamp = sun.clone(), m = new T.Mesh(shapes.p, candy(color)); lamp.castShadow = false; lamp.position.set(-5, 9, 7); room.add(lamp, m); room.environment = scene.environment; room.environmentIntensity = scene.environmentIntensity
    eye.position.set(0, 2.05, 3.6); eye.lookAt(0, 0.47, 0); const flat = document.createElement('canvas'), g = flat.getContext('2d', { willReadFrequently: true }); flat.width = w; flat.height = h
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setScissorTest(true); gl.setViewport(0, 0, w / k, h / k); gl.setScissor(0, 0, w / k, h / k)
    const [a, b] = ['#000000', '#ffffff'].map(c => { room.background = new T.Color(c); gl.render(room, eye); g.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h); return g.getImageData(0, 0, w, h) }) // once on black, once on white: the difference is how see-through each point is
    gl.setScissorTest(false); gl.setViewport(0, 0, gl.domElement.width / k, gl.domElement.height / k); gl.shadowMap.needsUpdate = due; dirty = true; m.material.dispose()
    for (let i = 0; i < a.data.length; i += 4) { const see = Math.max(0, 1 - (b.data[i + 1] - a.data[i + 1]) / 255); for (let c = 0; c < 3; c++) a.data[i + c] = see ? Math.min(255, a.data[i + c] / see) : 0; a.data[i + 3] = 255 * see }
    g.putImageData(a, 0, 0); const url = flat.toDataURL('image/png'); if (pawnShots.size > 24) pawnShots.clear(); pawnShots.set(color, url); return url
  }
  let quality = 'high'
  function use(S) { Object.assign(shapes, S); for (const p of pieces.values()) p.mesh.geometry = shapes[p.k]; dirty = true }
  function setQuality(q) { // low: no reflection, no bounce light, no cast shadows, less confetti
    quality = q; mirror.on.value = q === 'high' ? 1 : 0
    const n = q !== 'high' ? 1024 : phone ? 2048 : 4096
    sun.castShadow = q === 'high'; paint(); dirty = true // High and Low differ in effects only, never in sharpness
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null }
    resize()
  }
  // smooth edges in two steps: 4x smoothing on every picture, and once nothing moves, the same view is drawn again and again,
  // each time shifted by a part of a pixel, and averaged. Only while still, so nothing leaves a ghost behind it.
  const sheet = new T.Scene(), flatCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
  const blend = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, uniforms: { tex: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tex; uniform float k; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(tex, at).rgb, k); }' })
  sheet.add(new T.Mesh(new T.PlaneGeometry(2, 2), blend)); sheet.children[0].frustumCulled = false
  let shot = null, sumUp = null, calmFor = 0
  function wash(tex, k, to) { blend.uniforms.tex.value = tex; blend.uniforms.k.value = k; const auto = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(to); gl.render(sheet, flatCam); gl.setRenderTarget(null); gl.autoClear = auto }
  // the finish, on High only: a soft glow around the brightest spots, slightly richer colours and contrast. Very light on purpose
  const quad = (frag, uniforms) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tex: { value: null }, ...uniforms }, vertexShader: blend.vertexShader, fragmentShader: 'uniform sampler2D tex; varying vec2 at; ' + frag })
  const bright = quad('uniform vec2 px; uniform float from; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += texture2D(tex, at + (vec2(float(i), float(j)) - 1.5) * 2.0 * px).rgb; c /= 16.0; gl_FragColor = vec4(c * smoothstep(from, 1.0, max(c.r, max(c.g, c.b))), 1.0); }', { px: { value: new T.Vector2() }, from: { value: 0.9 } })
  const soften = quad('uniform vec2 px; void main() { vec3 c = vec3(0.0); float all = 0.0; for (int i = -8; i <= 8; i++) { float k = exp(-float(i * i) / 24.0); c += texture2D(tex, at + px * float(i)).rgb * k; all += k; } gl_FragColor = vec4(c / all, 1.0); }', { px: { value: new T.Vector2() } })
  const finishing = quad('uniform sampler2D halo; uniform float glow; uniform sampler2D flow; uniform float blur, dusk1, wide1; void main() { vec3 c = texture2D(tex, at).rgb; if (blur > 0.0) { vec2 v = texture2D(flow, at).rg * blur; v *= min(1.0, 0.03 / max(length(v), 1e-5)); if (dot(v, v) > 1e-8) { c = vec3(0.0); for (int i = 0; i < 9; i++) c += texture2D(tex, at + v * (float(i) / 8.0 - 0.5)).rgb; c /= 9.0; } } c += texture2D(halo, at).rgb * glow * (1.0 - c); float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = clamp(mix(vec3(grey), c, 1.07), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.1); { vec2 v1 = (at - 0.5) * vec2(min(wide1, 1.7), 1.0); float far1 = smoothstep(0.3, 1.05, length(v1)), top1 = smoothstep(0.25, 1.0, at.y); c *= (1.0 - mix(0.03, 0.1, dusk1) * far1 * far1) * (1.0 - mix(0.026, 0.11, dusk1) * top1 * top1); } c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0); }', { halo: { value: null }, glow: { value: 0 }, flow: { value: null }, blur: { value: 0 }, dusk1: { value: 0 }, wide1: { value: 1 } })
  const flow = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }), racers = new T.Scene(), SHUTTER = 0.6 // how much of a 60th of a second the shutter stays open
  const racer = new T.ShaderMaterial({ toneMapped: false, uniforms: { was: { value: new T.Matrix4() } }, vertexShader: 'uniform mat4 was; varying vec4 a; varying vec4 b; void main() { vec4 here = modelMatrix * vec4(position, 1.0), there = was * vec4(position, 1.0); vec3 n = mat3(modelMatrix) * normal; a = projectionMatrix * viewMatrix * here; b = projectionMatrix * viewMatrix * there; gl_Position = dot(n, here.xyz - there.xyz) < 0.0 ? b : a; }', fragmentShader: 'varying vec4 a; varying vec4 b; void main() { gl_FragColor = vec4((a.xy / a.w - b.xy / b.w) * 0.5, 0.0, 1.0); }' })
  let drawn = 0
  function race() { // true if a piece moved since the last picture
    const now = performance.now(), dt = Math.min(Math.max(now - drawn, 4), 50); drawn = now; let any = false; racers.clear()
    for (const p of pieces.values()) { const m = p.mesh, was = m.userData.was, e = m.matrixWorld.elements; if (!was) { m.userData.was = m.matrixWorld.clone(); continue }
      const far = Math.hypot(e[12] - was.elements[12], e[13] - was.elements[13], e[14] - was.elements[14]), ghost = new T.Mesh(m.geometry, racer), from = far > 1.6 ? m.matrixWorld.clone() : was.clone(); if (far > 0.004 && far <= 1.6) any = true
      ghost.matrixAutoUpdate = ghost.matrixWorldAutoUpdate = ghost.frustumCulled = false; ghost.matrixWorld.copy(m.matrixWorld); ghost.onBeforeRender = () => { racer.uniforms.was.value = from; racer.uniformsNeedUpdate = true }; if (m.visible) racers.add(ghost); was.copy(m.matrixWorld) }
    if (!any || calm) return 0
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 4), b = Math.ceil(h / 4); if (flow.width !== a || flow.height !== b) flow.setSize(a, b)
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(flow); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(racers, cam); gl.setRenderTarget(null); gl.shadowMap.needsUpdate = due; return SHUTTER * 1000 / 60 / dt
  }
  const halos = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }))
  function pass(m, tex, to) { const q = sheet.children[0]; q.material = m; m.uniforms.tex.value = tex; gl.setRenderTarget(to); gl.render(sheet, flatCam); gl.setRenderTarget(null); q.material = blend }
  function polish(tex, blur = 0) { // tex: the finished picture; the result goes to the screen
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 8), b = Math.ceil(h / 8), due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false
    if (halos[0].width !== a || halos[0].height !== b) halos.forEach(t => t.setSize(a, b))
    const u = finishing.uniforms; const party1 = underfoot.value[0] || underfoot.value[1]; u.glow.value = mode === 'hall' ? 0 : (0.22 + 0.08 * dusk) * (party1 ? 0.4 : 1); u.halo.value = halos[0].texture; u.flow.value = flow.texture; u.blur.value = blur; u.dusk1.value = dusk; u.wide1.value = w / h
    if (u.glow.value) { bright.uniforms.px.value.set(1 / w, 1 / h); bright.uniforms.from.value = 0.92 - (party1 ? 0.1 : 0.42) * dusk ** 3; pass(bright, tex, halos[0]); soften.uniforms.px.value.set(1 / a, 0); pass(soften, halos[0].texture, halos[1]); soften.uniforms.px.value.set(0, 1 / b); pass(soften, halos[1].texture, halos[0]) }
    const auto = gl.autoClear; gl.autoClear = false; pass(finishing, tex, null); gl.autoClear = auto; gl.shadowMap.needsUpdate = due // not cleared: the effects drawn next still need to know what is in front
  }
  function frames() { const { x: w, y: h } = mirror.area.value; if (shot && shot.image.width === w && shot.image.height === h) return; shot?.dispose(); sumUp?.dispose(); shot = new T.FramebufferTexture(w, h); shot.minFilter = shot.magFilter = T.LinearFilter; sumUp = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false }) }
  function draw() { gl.render(scene, cam); if (quality === 'high') { frames(); gl.copyFramebufferToTexture(shot); polish(shot, race()) } lateShow() }
  function refine() {
    frames()
    const n = ++calmFor, r = gl.getPixelRatio()
    cam.setViewOffset(rect.width, rect.height, view.x + (halton(n, 2) - 0.5) / r, view.y + (halton(n, 3) - 0.5) / r, rect.width, rect.height)
    gl.render(scene, cam); gl.copyFramebufferToTexture(shot); wash(shot, 1 / n, sumUp); quality === 'high' ? polish(sumUp.texture) : wash(sumUp.texture, 1, null)
    cam.setViewOffset(rect.width, rect.height, view.x, view.y, rect.width, rect.height)
  }
  let ease = 1, slow = 0, count = 0 // a computer that cannot keep up gets a picture with fewer dots, step by step
  function keepUp(gap) { if (gap > 90 || trip) { slow = count = 0; return } slow += gap; if (++count < 45) return; const mean = slow / count; slow = count = 0; if (mean > 19.5 && ease > 0.3 && document.hasFocus()) { ease *= 0.75; resize(); dirty = true } }
  function resize() {
    rect = canvas.parentElement.getBoundingClientRect()
    // drawn at double size and shrunk by the browser, on top of 4x smoothing: clean edges on any screen
    const area = rect.width * rect.height, most = (phone ? 3.8e6 : 8.4e6) * ease // on a big window a little less than double: 8 million dots is a 4K picture
    const want = phone ? devicePixelRatio : Math.max(2, Math.min(devicePixelRatio, 3))
    gl.setPixelRatio(Math.min(want, Math.sqrt(most / area)))
    gl.setSize(rect.width, rect.height, false)
    gl.getDrawingBufferSize(mirror.area.value); glass.setSize(Math.ceil(mirror.area.value.x / 2), Math.ceil(mirror.area.value.y / 2)); fit()
  }
  new ResizeObserver(() => { resize(); if (mode === 'hall') settle(true) }).observe(canvas.parentElement)
  function setSeat(s, instant) {
    seat = Math.max(s, 0)
    const full = Math.PI * 2, goal = -angle(seat)
    view.to = view.turn + ((goal - view.turn) % full + full * 1.5) % full - full / 2
    if (mode === 'hall') return
    view.tilt = rect.width < rect.height ? 1.16 : 0.96
    if (instant) view.turn = view.to
    fit()
  }
  const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3()
  const point = e => { ray.setFromCamera(new T.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2), cam); return ray.ray.intersectPlane(ground, hit) }
  const cellAt = p => !p ? -1 : board.cells.findIndex(c => {
    let sign = 0
    return c.pts.every((a, i) => { const b = c.pts[(i + 1) % 4], s = Math.sign((b[0] - a[0]) * (p.z - a[1]) - (b[1] - a[1]) * (p.x - a[0])); if (!s) return true; if (!sign) sign = s; return s === sign })
  })
  function pick(e) { // a piece under the finger wins over the tile behind it
    const p = point(e), tile = cellAt(p)
    const list = [...pieces.values()], first = ray.intersectObjects(list.map(p => p.mesh), false)[0]
    const top = first && list.find(p => p.mesh === first.object); let floor = !top
    if (top && tile >= 0) { // a tall piece leans over this square: meant is whichever is nearer to the pointer, the square or the body of the piece
      const v = new T.Vector3(), off = (x, y, z) => { v.set(x, y, z).project(cam); return Math.hypot((v.x + 1) / 2 * rect.width - e.clientX + rect.left, (1 - v.y) / 2 * rect.height - e.clientY + rect.top) }, [x, z] = board.cells[tile].mid
      floor = off(x, 0, z) < off(top.x0, TALL[top.k] * 0.4, top.z0)
    }
    return { tile, piece: top ? top.cell : -1, floor }
  }
  const down = new Map()
  let start = null
  canvas.addEventListener('pointerdown', e => {
    if (!board) return
    canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, e)
    if (down.size > 1) { start = null; letGo(); return }
    const at = pick(e)
    start = { x: e.clientX, y: e.clientY, at, held: on.grab(at.piece, at.tile), moved: false }
  })
  function letGo() {
    if (!grabbed) return
    const p = grabbed; grabbed = null
    jump(p, p.x, p.z, performance.now(), true); dirty = true
  }
  canvas.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId)) { if (board && e.pointerType === 'mouse') { const a = pick(e); canvas.style.cursor = on.hot(a.piece, a.tile) ? 'pointer' : 'default'; on.look(a.piece, false, a.tile); if (!calm) { sway.tx = (e.clientX - rect.left) / rect.width * 2 - 1; sway.ty = (e.clientY - rect.top) / rect.height * 2 - 1 } } return }
    down.set(e.pointerId, e)
    if (!start) return
    const dx = e.clientX - start.x, dy = e.clientY - start.y
    if (!start.moved && Math.hypot(dx, dy) < 7) return
    start.moved = true
    if (start.held) {
      grabbed ||= [...pieces.values()].find(p => p.cell === start.held.cell)
      const p = point(e)
      if (p && grabbed) { grabbed.move = null; grabbed.gx = p.x; grabbed.gz = p.z }
      return
    }
  })
  function up(e) {
    if (!down.delete(e.pointerId)) return
    const s = start; start = null
    if (!s) return
    if (!s.moved || (!s.held && e.type === 'pointerup' && cellAt(point(e)) === s.at.tile)) return e.type === 'pointerup' && on.tap(s.at.piece, s.at.tile, s.at.floor)
    if (s.held) { const c = e.type === 'pointerup' ? cellAt(point(e)) : -1, p = grabbed; if (p) p.dropped = true; if (!on.drop(c)) { if (p) p.dropped = false; letGo() } else grabbed = null }
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', () => { sway.tx = sway.ty = 0 })

  let lastFrame = 0
  function frame(now) {
    requestAnimationFrame(frame)
    if (!board) return
    if (fade) blendIn(now)
    let stale = dirty // shadows are only redrawn when something that casts one has moved
    const dx = sway.tx - sway.x, dy = sway.ty - sway.y
    if (Math.abs(dx) + Math.abs(dy) > 0.004 && !grabbed) { sway.x += dx * 0.06; sway.y += dy * 0.06; aim() }
    const gap = view.to - view.turn
    if (Math.abs(gap) > 0.0005) { view.turn += gap * 0.12; aim() } else if (gap) { view.turn = view.to; aim() }
    const dt = (now - lastFrame) / 1000; lastFrame = now; if (alive) keepUp(dt * 1000)
    if (trip) { journey(now); stale = true }

    if (animate(now)) dirty = stale = true
    if (mode === 'hall' && glide()) stale = true
    if (cheers.length) cheering(now)
    if (ended && now - endAt < 14500) finale(now)
    if (struck.length) playing(now)
    if (gift && handing(now, Math.min(0.05, dt))) dirty = stale = true
    const dreamy = quality === 'high' && !calm && mats.some(m => m.userData.rain); if (dreamy) dream.value = now / 1000 % 3600
    if (alive || dreamy) { const s = now / 1000 % 3600; clockwork.value = s; if (wet) wade(); if (dancing) { pulse(now); shine(); talk(now) } if (towns[0] || towns[1]) hover(); if (rios[0] || rios[1] || sakuras[0] || sakuras[1]) breeze(); smoulder(now); if (!dirty && now - lived > (phone ? 32 : 2)) { lived = now; calmFor = 16; draw(); return } }
    if (!dirty) { if (calmFor < 16 && !close) { refine() } return }
    dirty = false; calmFor = 0; if (stale) { gl.shadowMap.needsUpdate = true; shade() }; if (quality === 'high') reflect(); draw(); on.frame()
  }
  requestAnimationFrame(frame)

  return {
    closeUp(o) { close = o; fit() }, use,
    spin(a) { for (const p of pieces.values()) p.mesh.rotation.y = p.face = facing(p.s) + a; dirty = true },
    build, hall, speak, setDark, setBoards, warm, previs, prime, travel, reskin, pawnPic, wrap, hitWith, recolor, finish, setGame, setOwn, mark, setQuality,
    danger: warn, look: tint, ideas, cheer, setSeat,
    setPad(top, bottom) { if (pad.top !== top || pad.bottom !== bottom) { pad = { top, bottom }; fit() } },
    hop(s) { for (const p of pieces.values()) if ((p.k === 'k' || mode === 'hall') && p.s === s && !p.move && !calm) { p.hop = performance.now(); p.hop2 = 0 } },
    above(s) { // screen position over a king, or over that player's edge if the king is gone
      const k = [...pieces.values()].find(p => p.s === s && (p.k === 'k' || mode === 'hall')), m = board.cells[board.home[s]?.[4]]?.mid || [0, 0]
      const v = k ? k.mesh.position.clone().setY((mode === 'hall' ? Math.min(k.mesh.position.y, 0.5) : k.mesh.position.y) + (mode === 'hall' ? TALL[k.k] - 0.13 : 2)) : new T.Vector3(m[0], 0.5, m[1])
      v.project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    top(id) { // screen position just above a piece, clear of a "!" or move mark that is already there
      const p = pieces.get(id); if (!p) return null
      const up = TALL[p.k] + 0.12 + (cheers.some(c => c.p === p) ? 0.9 : danger.children.some(d => d.userData.cell === p.cell) ? 0.35 : 0)
      const v = p.mesh.position.clone(); v.y += up; v.project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    under(list) { // screen position on the floor in front of these players
      const at = list.map(s => pools.get(s)).filter(Boolean); if (!at.length) return null
      const v = new T.Vector3(at.reduce((n, p) => n + p.x, 0) / at.length, 0, Math.max(...at.map(p => p.z)) + 0.7).project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    screenOf(i) { const m = board.cells[i].mid, v = new T.Vector3(m[0], 0, m[1]).project(cam); return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height] },
    info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
  }
}
