// The 3D board: tiles, pieces, camera, picking. Knows nothing about rooms or rules beyond the board layout.
import { sandbox, N as SANDN } from './sand.js'
import * as T from './lib/three.module.min.js'
import { createLight } from './water.js'
import { flare, FLARE, strike, isKit } from './vfx.js'
import { carve } from './freeze.js'
import { falling } from './drop.js'
import { BOARDS } from './stuff.js'
import { boardFor, MODES, HEXAGON } from './rules.js'
import { RAINBOW, GLOOM, RIFT, METALS } from './colors.js'
import { createSMAA } from './smaa.js'
import { createUpscaler } from './upscale.js'
import { createTag } from './tag.js'
import { createDuck } from './duck.js'
import { surfaces, SPECTRUM, DREAMY, NOISE, DANCE, BEND, G } from './surface.js'
import { createScenery, canyonRim, pause } from './scenery.js'
import { TAPE, columns, idle, write } from './ticker.js'

const THEMES = { // the board, the page behind it, and the lobby floor (tile, tile2: its two squares)
  light: { light: '#e6e9ef', dark: '#a3adbc', lane: '#bdc5d1', lane2: '#cad1db', frame: '#66728a', shade: '#706c72', bounce: '#e8edf5', stone: '#8d939e', back: '#dfe3ea', page: '#ffffff', tile: '#ffffff', tile2: '#b4bfd0', gain: [1.075, 1.095, 1.12], sun: 2.1, sky: 0.72 },
  dark: { light: '#747e92', dark: '#485164', lane: '#586175', lane2: '#616b80', frame: '#2c3341', shade: '#2c2a2e', bounce: '#8f9ab0', stone: '#666d7b', back: '#171b24', page: '#12151c', tile: '#1c212c', tile2: '#303850', gain: [1, 1, 1], sun: 1.75, sky: 0.6 },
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
  for (const name of ['position', 'normal', ...['slab', 'span'].filter(k => parts.every(g => g.attributes[k]))]) {
    const all = new Float32Array(parts.reduce((s, g) => s + g.attributes[name].array.length, 0))
    let at = 0
    for (const g of parts) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length }
    out.setAttribute(name, new T.BufferAttribute(all, parts[0].attributes[name].itemSize))
  }
  return out
}
export { smooth, loopShape, candy }
const pieceMirror = { cube: { value: null }, lo: { value: new T.Vector3(-6, -0.2, -6) }, hi: { value: new T.Vector3(6, 6, 6) }, at: { value: new T.Vector3(0, 1, 0) }, k: { value: 0 } } // what the pieces mirror besides the room: the board and each other, seen from above the middle of the board
const dream = { value: 0 } // the clock of the rainbow pieces
let relief = null // the pieces are simple shapes; this picture holds the fine direction of their surface, and in alpha how shaded each spot is
export async function loadShapes(file) { // made by bake.mjs: every piece is one closed skin. Older sets (versions/) have no picture and are finer instead
  const r = await fetch(new URL(file, import.meta.url)); if (!r.ok) throw Error(file + ' ' + r.status)
  const buf = await r.arrayBuffer(), S = {}, simple = /(^|\/)pieces(-lite)?\.bin$/.test(file); let at = 0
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
async function loadRelief(set) {
  const r = await fetch(new URL(`./pieces${set}.webp`, import.meta.url)); if (!r.ok) throw Error(`pieces${set}.webp ` + r.status)
  const t = new T.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t
}
const skinned = m => { m.normalMap = relief; m.normalMapType = T.ObjectSpaceNormalMap; return m }
export const phone = matchMedia('(pointer: coarse)').matches
const WALL = location.search.includes('wallpaper') // the museum as a live background: no supersampling, SMAA instead of TAA (a third of the cost: measured 4 ms against 13 ms a frame at 1440p), and it keeps adjusting when its window is not the one you are in
const SET = phone || location.search.includes('lite') ? '-lite' : '' // phones get the light pieces, about a quarter of the triangles, made by LITE=1 node bake.mjs. ?lite on any page shows them on a desktop too
let SHAPES; [SHAPES, relief] = await Promise.all([loadShapes(`./pieces${SET}.bin`), loadRelief(SET)])
const few = (g, down = 4, round = 6) => { const W = 73, n = g.attributes.position.count, H = n / W; if (H % 1) return g; const rows = []; for (let i = 0; i < H - 1; i += down) rows.push(i); rows.push(H - 1); const idx = []; for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < W - 1; j += round) { const a = rows[r] * W + j, c = rows[r + 1] * W + j; idx.push(a, a + round, c + round, a, c + round, c) } const out = new T.BufferGeometry(); for (const k in g.attributes) out.setAttribute(k, g.attributes[k]); out.setIndex(idx); return out } // a pawn with only some of its rings and steps (bake.mjs spins it in 72)
const bounces = { value: [new T.Color(LOOK.bounce), new T.Color(LOOK.bounce)] }, feels = { value: [0, 0] }, tints = { value: Array.from({ length: 4 }, () => new T.Color(1, 1, 1)) } // tints: the colour each square throws up: far light, far dark, near light, near dark. light from the board, for the far and the near half. feels: how strongly its colour shows on the pieces
const underfoot = { value: [0, 0] }, party = { value: null } // the dance floor lights the pieces: one picture of eight by eight dots with the colour of every square right now, which each piece reads where it stands
const upside = { value: 0 } // above 0 while the reflection is drawn: how far up it reaches
export const fine = { value: 1 }, grain = { value: new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) }; grain.value.needsUpdate = true // one small picture shared by the pieces and the plain boards: red and green a very fine unevenness, blue where the gloss is a little duller
fetch(new URL('./scans/grain.webp', import.meta.url)).then(r => r.blob()).then(createImageBitmap).then(b => { const t = new T.Texture(b); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; grain.value = t; fine.ready?.() }).catch(() => {})
function grounded(m) { // pieces know how high they are: light bounces up from the board, and reflections fade with height. centroid: measured inside the triangle, or a sliver of an edge gives a height far below zero and one blinding pixel
  m.customProgramCacheKey = () => 'grounded'
  m.onBeforeCompile = p => {
    p.uniforms.upside = upside; p.uniforms.underfoot = underfoot; p.uniforms.party = party; p.uniforms.bounces = bounces; p.uniforms.feels = feels; p.uniforms.tints = tints; p.uniforms.fine = fine; p.uniforms.grain = grain
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\ncentroid varying float vHigh; varying float vSide, vPale; varying vec3 vSpot; varying vec2 vStand;').replace('#include <project_vertex>', '#include <project_vertex>\n  vSpot = position;\n  vec4 put = modelMatrix * vec4(transformed, 1.0); vHigh = abs(put.y); vStand = put.xz; vSide = smoothstep(-0.4, 0.4, put.z); vec2 foot = modelMatrix[3].xz * 3.14159265; vPale = smoothstep(-0.35, 0.35, sin(foot.x) * sin(foot.y));')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying float vHigh; varying float vSide, vPale; varying vec3 vSpot; varying vec2 vStand; uniform float underfoot[2]; uniform sampler2D party; uniform float upside; uniform vec3 bounces[2], tints[4]; uniform float feels[2];')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>', '#ifdef USE_NORMALMAP_OBJECTSPACE\n  vec4 fine = texture2D(normalMap, vNormalMapUv); vec3 bend = (fine.xyz * 255.0 - 128.0) / 127.0;\n  normal = normalize(normal + normalMatrix * (bend * abs(bend) * 2.0)); diffuseColor.rgb *= fine.a;\n#endif')
      .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n  clearcoatNormal = normal;\n#endif')
      .replace('#include <opaque_fragment>', `
  vec3 out9 = inverseTransformDirection(normal, viewMatrix), disco1 = vec3(0.0); float down = 0.5 - 0.5 * out9.y, lamp9 = mix(underfoot[0], underfoot[1], vSide), feel = mix(feels[0], feels[1], vSide), fall = exp(-vHigh * mix(1.9, 0.85, feel));
  vec3 from = mix(mix(tints[1], tints[0], vPale), mix(tints[3], tints[2], vPale), vSide), bounce = mix(mix(bounces[0], bounces[1], vSide), from, step(0.001, feel) * 0.7); // the colour of the square right under the piece
  if (lamp9 > 0.001) { disco1 = texture2D(party, (vStand + out9.xz * 0.9) / 8.0 + 0.5).rgb; bounce = disco1 * 1.3; } // each side of a piece takes the light of the squares it faces
  outgoingLight *= mix(vec3(1.0), bounce * 1.1, feel * 0.85 * fall * (0.4 + 0.6 * down)); // the foot of a piece takes on the colour of the board
  outgoingLight += (1.0 - metalnessFactor) * mix(diffuseColor.rgb, vec3(1.0), feel * 0.6) * bounce * down * mix(down, 1.0, feel * 0.5) * fall * (0.75 + feel * 0.95);
  { float box = 1.0 - smoothstep(0.0, 0.85, vHigh); box *= box; outgoingLight = mix(outgoingLight, outgoingLight * bounce * 1.25 + bounce * 0.16, feel * 0.62 * box); } // a soft box of that light around the foot, fading out upwards
  outgoingLight += lamp9 * disco1 * (diffuseColor.rgb * 0.75 + 0.13) * exp(-vHigh * 0.75) * (0.3 + 0.7 * down);
  outgoingLight *= 1.0 - 0.6 * exp(-vHigh * 34.0) * (1.0 - smoothstep(-0.4, 0.5, out9.y)); // no light gets into the crease where it stands on the board.
  #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (upside > 0.5) { float k = clamp(1.0 - vHigh / (0.9 * upside), 0.0, 1.0); gl_FragColor *= k * k; if (upside > 1.5) gl_FragColor.rgb *= mix(0.3, 1.0, smoothstep(0.0, 0.16, vHigh)); } // in the menu the mirror image starts dark, where the pawn keeps the light away')
  }
  return m
}
const METAL = { room: 0.64, strip: 0.55, main: 2.6, wide: 0.4, line: 0.9, floor: 0.74, below: 0.36, rough: 0.27, blur: 4.6 }, n9 = v => v.toFixed(3) // the pieces of metal. room, strip, floor: how bright it is around them, along the horizon and below. main, wide, line, below: the window, the thin light, and both again in the board. blur: how soft they mirror the board
function metallic(p, piece) { // metal mirrors the room, and the board and the pieces around it where they stand. piece: a whole piece, after a photo of real ones: mostly dark and gray, with a few soft lights
  Object.assign(p.uniforms, { pieceCube: pieceMirror.cube, pieceLo: pieceMirror.lo, pieceHi: pieceMirror.hi, pieceAt: pieceMirror.at, pieceK: pieceMirror.k })
  p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPieceAt;').replace('#include <project_vertex>', '#include <project_vertex>\n  vPieceAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPieceAt; uniform samplerCube pieceCube; uniform vec3 pieceLo, pieceHi, pieceAt; uniform float pieceK;').replace('#include <lights_fragment_end>', `{ vec3 Nw = inverseTransformDirection(normal, viewMatrix), Rw = reflect(-normalize(cameraPosition - vPieceAt), Nw), t1 = (pieceHi - vPieceAt) / Rw, t2 = (pieceLo - vPieceAt) / Rw, far1 = max(t1, t2);
    ${piece ? `vec2 eye9 = normalize(cameraPosition.xz - vPieceAt.xz), to9 = normalize(Rw.xz + 1e-5); float turn9 = atan(eye9.x * to9.y - eye9.y * to9.x, dot(eye9, to9)), tall9 = smoothstep(-0.05, 0.4, Rw.y) * smoothstep(1.05, 0.6, Rw.y); vec3 lamps9 = vec3((turn9 - 1.0) / ${n9(METAL.wide)}, (turn9 + 0.55) / 0.16, (turn9 + 1.9) / 0.34); lamps9 = exp(-lamps9 * lamps9); float light9 = ${n9(METAL.main)} * lamps9.x + ${n9(METAL.line)} * (lamps9.y + 0.6 * lamps9.z);
    radiance = mix(vec3(dot(radiance, vec3(0.2126, 0.7152, 0.0722))), radiance, 0.25) * ${n9(METAL.room)} * (1.0 - ${n9(METAL.strip)} * smoothstep(-0.4, 0.0, Rw.y) * smoothstep(0.8, 0.1, Rw.y)); radiance += tall9 * light9; // a dim room with a window on the left and a thin light in front` : `radiance *= 1.0 - 0.6 * smoothstep(-0.25, 0.0, Rw.y) * smoothstep(0.42, 0.16, Rw.y); // a dark strip along the horizon: gold needs something dark to mirror`}
    vec3 hit9 = vPieceAt + Rw * min(min(far1.x, far1.y), far1.z); vec4 seen1 = textureCubeLodEXT(pieceCube, hit9 - pieceAt, ${piece ? n9(METAL.blur) : '2.0'});
    ${piece ? `if (Rw.y < 0.0) seen1.rgb *= ${n9(METAL.floor)} * mix(0.34, 1.3, smoothstep(0.2, 1.1, length(hit9.xz - vPieceAt.xz + vSpot.xz))); seen1.rgb = mix(vec3(dot(seen1.rgb, vec3(0.2126, 0.7152, 0.0722))), seen1.rgb, 0.34); // dark where it stands, and not too much of the colour around it, or gold turns green in the pool` : ''}
    radiance = mix(radiance, seen1.rgb, seen1.a * pieceK * ${piece ? '0.96' : '0.85'});${piece ? ` radiance += ${n9(METAL.below)} * light9 * smoothstep(0.1, -0.3, Rw.y) * smoothstep(-1.02, -0.75, Rw.y); /* the board mirrors the window too: seen from above that is all the light a side gets */` : ''} }
#include <lights_fragment_end>`)
}
function candy(color, fx, bare) { // bare: a shape without the baked picture // fx: a taken piece, which flashes and then crumbles away in small cubes // glossy coat, plus a soft glow of its own colour along the edges
  const rain = DREAMY.includes(color), metal = METALS[color], m = grounded(new T.MeshPhysicalMaterial(metal ? { color: metal, vertexColors: true, metalness: 1, roughness: METAL.rough, envMapIntensity: 1.9 } : { color: rain ? '#ffffff' : color, vertexColors: true, roughness: rain ? 0.16 : 0.3, clearcoat: 1, clearcoatRoughness: rain ? 0.03 : 0.07 })), base = m.onBeforeCompile
  if (!bare) skinned(m)
  m.customProgramCacheKey = () => 'candy'
  if (fx) m.customProgramCacheKey = () => 'crumble'
  if (rain || metal) m.userData.look = color
  if (metal) m.customProgramCacheKey = () => 'metal' + (fx ? 'crumble' : '')
  if (rain) { m.userData.rain = color; m.customProgramCacheKey = () => 'rain' + color + (fx ? 'crumble' : '') }
  m.onBeforeCompile = p => {
    base(p)
    if (rain) { // not paint: you look through a clear skin into light that drifts inside. Worked out from the place in space, so nothing pinches at the top, and each piece shows another part of the same sky
      p.uniforms.dream = dream; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye, vSky;').replace('#include <project_vertex>', '#include <project_vertex>\n  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position; vSky = modelMatrix[3].xyz * vec3(0.37, 0.2, 0.53);')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vEye, vSky; uniform float dream; uniform mat4 modelMatrix; vec3 dreamlight;
${SPECTRUM[color]}
float spark(vec3 p) { vec3 c = floor(p), f = fract(p) - 0.5; vec3 h = fract(sin(vec3(dot(c, vec3(12.99, 78.23, 37.72)), dot(c, vec3(39.35, 11.14, 83.16)), dot(c, vec3(73.16, 52.24, 9.15)))) * 43758.55); return step(0.72, h.x) * smoothstep(0.16, 0.0, length(f - (h - 0.5) * 0.6)) * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(dream * (1.0 + 2.0 * h.y) + h.z * 40.0), 3.0)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb = ${{ [RAINBOW]: 'vec3(0.07, 0.05, 0.13)', [GLOOM]: 'vec3(0.02, 0.018, 0.022)', [RIFT]: 'vec3(0.015, 0.006, 0.04)' }[color]};`)
        .replace('#include <opaque_fragment>', `  { vec3 N1 = normalize(inverseTransformDirection(normal, viewMatrix) * mat3(modelMatrix)), V1 = normalize(vEye), ray = refract(-V1, N1, 0.68); float t1 = dream * 0.3, facing = saturate(dot(N1, V1)); vec3 deep1 = vec3(0.0), soft1 = vec3(0.0);
    for (int i = 0; i < 6; i++) { float d1 = 0.03 + 0.085 * float(i); vec3 s = (vSpot + ray * d1) * 1.75 + vSky; s += 0.42 * sin(s.yzx * 2.1 + t1 * vec3(1.0, 1.3, 0.8)); s += 0.2 * sin(s.zxy * 4.3 - t1 * vec3(1.7, 1.1, 1.4)); float f1 = dot(sin(s * 2.0), cos(s.zxy * 1.6)), veil = pow(0.5 + 0.5 * sin(f1 * 4.4 + t1), 4.0); vec3 hue1 = spectrum(f1 * 0.3 + s.y * 0.24 + t1 * 0.35 + 0.05 * float(i)); deep1 += hue1 * veil * (1.0 - 0.11 * float(i)); soft1 += hue1; }
    vec3 film = spectrum(facing * 1.5 + 0.35 * vSpot.y + 0.3 * vSpot.x + t1 * 0.5); float rim1 = pow(1.0 - facing, 2.2); soft1 /= 6.0;
    vec3 star1 = vec3(spark((vSpot + ray * 0.12) * 9.0 + vSky * 7.0) + 0.8 * spark((vSpot + ray * 0.3) * 13.0 + vSky * 5.0));
    dreamlight = soft1 * soft1 * 0.42 + deep1 * 0.4 + film * rim1 * 1.25 + vec3(0.85, 0.9, 1.0) * rim1 * rim1 * 0.6 + star1 * 1.7${{ [GLOOM]: ' + vec3(0.85, 0.05, 0.02) * rim1 * (0.55 + 0.35 * sin(dream * 1.1 + vSky.x * 4.0))', [RIFT]: ' + mix(vec3(0.4, 0.07, 1.0), vec3(0.05, 0.2, 1.0), 0.5 + 0.5 * sin(dream * 0.7 + vSpot.y * 3.0 + vSky.x)) * rim1 * 0.9' }[color] || ''}; outgoingLight += dreamlight; }
#include <opaque_fragment>`) }
    if (fx) {
      Object.assign(p.uniforms, fx)
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position;')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float cut, flash; uniform vec3 glow;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 cube = floor(vAt * 13.0 + 0.5);\n  if (fract(sin(dot(cube, vec3(12.99, 78.23, 37.72))) * 43758.55) * 0.7 + (1.0 - vAt.y / 1.5) * 0.3 < cut) discard;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, glow, flash);')
    }
    if (metal) return metallic(p, true)
    Object.assign(p.uniforms, { pieceCube: pieceMirror.cube, pieceLo: pieceMirror.lo, pieceHi: pieceMirror.hi, pieceAt: pieceMirror.at, pieceK: pieceMirror.k })
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPieceAt;').replace('#include <project_vertex>', '#include <project_vertex>\n  vPieceAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPieceAt; uniform samplerCube pieceCube; uniform vec3 pieceLo, pieceHi, pieceAt; uniform float pieceK;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (pieceK > 0.0) { // the board and the other pieces, from a small picture taken above the middle; the ray is cut where it leaves the room so a piece near the edge sees the right part
    vec3 Nw = inverseTransformDirection(normal, viewMatrix), Vw = normalize(cameraPosition - vPieceAt), Rw = reflect(-Vw, Nw);
    vec3 t1 = (pieceHi - vPieceAt) / Rw, t2 = (pieceLo - vPieceAt) / Rw, far1 = max(t1, t2);
    vec3 dir = vPieceAt + Rw * min(min(far1.x, far1.y), far1.z) - pieceAt;
    vec4 seen1 = textureCubeLodEXT(pieceCube, dir, roughnessFactor * 6.0);
    reflectedLight.indirectSpecular += seen1.rgb * seen1.a * pieceK * (0.05 + 0.45 * pow(1.0 - saturate(dot(Nw, Vw)), 3.0)) * (1.0 - roughnessFactor);
  }`)
    p.fragmentShader = p.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6) * 0.22;')
  }
  return m
}

export function createScene(canvas, on) { // on: { tap(cell or -1), grab(cell) -> bool, drop(cell), frame(), sound(name, piece) }
  const gl = new T.WebGLRenderer({ canvas, antialias: on.smooth !== false, stencil: true }); gl.debug.checkShaderErrors = !!globalThis.SHADERCHECK // asking for errors makes the page wait for the graphics card: only in tests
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
  const SUN = new T.Vector3(-8, 19, 7); sun.position.copy(SUN); scene.add(sun)

  const mouse = what => { canvas.style.cursor = `var(--mouse-${what})` } // drawn in style.css
  const shapes = SHAPES, world = new T.Group(), marks = new T.Group(), pieces = new Map()
  let coach = null // Gumpherd, while he is on the board. He moves like every piece, but no rule of the game knows him
  const everyone = () => coach ? [...pieces.values(), coach] : [...pieces.values()]
  scene.add(world, marks)
  let tag = null // the price of a board you do not have, see tag.js
  let duck = null // the rubber duck on the Water board, see duck.js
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
  const primed = [] // asked for before the first picture was there: that one goes first
  function prime(kind) {
    if (!open) return void primed.push(kind)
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
      .then(() => rehearse(() => plainly(() => { gl.setRenderTarget(small); gl.render(room, cam); gl.setRenderTarget(null) })))
      .then(async () => { // drawn once out of sight, one part at a time: all together was a small freeze
        const parts = []; room.traverse(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { parts.push([o, o.layers.mask]); o.layers.mask = 0 } })
        for (const [o, mask] of parts) { await pause(); o.layers.mask = mask; plainly(() => { gl.setRenderTarget(small); gl.render(room, cam); gl.setRenderTarget(null) }); o.layers.mask = 0 }
        for (const [o, mask] of parts) o.layers.mask = mask; small.dispose(); dirty = true }).catch(() => {})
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
  // only a surface that faces up mirrors the pieces: the side wall of a board is not a floor
  if (on > 0.5 && inverseTransformDirection(normal, viewMatrix).y > 0.5) {
  vec4 seen = vec4(0.0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + 0.5) * 0.0008; seen += texture2D(shot, gl_FragCoord.xy / area + vec2(cos(a) * area.y / area.x, sin(a)) * r); } // the picture is drawn at half the size and filtered smoothly, so twelve soft taps make a clean blur on phones too
  seen /= 12.0;
  float strength = 0.34 + 0.3 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
  outgoingLight = outgoingLight * (1.0 - seen.a * strength) + seen.rgb * strength;
  }
  #include <opaque_fragment>`)
    }
    return m
  }
  const hold = () => { for (const p of gl.info.programs) if (!p.held && p.type !== 'ShaderMaterial') { p.held = true; p.usedTimes++ }
    if (!trip) for (const p of gl.info.programs) if (!p.known && p.isReady()) { p.known = true; p.getUniforms(); p.getAttributes(); break } } // the first question to a new program takes a moment: one per picture, before it is needed. a program lives as long as the page: otherwise it goes when the last piece or board using it does, and the next match has to build the same one again
  const breath = () => new Promise(k => (window.requestIdleCallback || (f => setTimeout(f, 30)))(k, { timeout: 400 }))
  async function built() { // until the graphics card has every program ready, and each has been asked its first questions: those take a moment too
    while (gl.info.programs.some(p => !p.isReady())) await pause(); hold(); let t = performance.now()
    for (const p of gl.info.programs) if (!p.known) { p.known = true; p.getUniforms(); p.getAttributes(); if (performance.now() - t > 8) { await pause(); t = performance.now() } }
  }
  const shadeMats = new Map(), shadeOf = m => { const side = m.shadowSide ?? [T.BackSide, T.FrontSide, T.DoubleSide][m.side], cut = m.alphaTest > 0, key = [side, !!m.map, cut].join(); if (!shadeMats.has(key)) shadeMats.set(key, new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side, map: m.map, alphaTest: m.alphaTest })); return shadeMats.get(key) }
  function shades(s, c, lit) { // everything that throws a shadow is drawn a second time, seen from the sun, with another program
    const list = []; s.traverseVisible(o => { if (o.isMesh && o.castShadow && !Array.isArray(o.material)) list.push([o, o.material]) }); if (!list.length) return []
    const to = gl.getRenderTarget(); gl.setRenderTarget(glass); for (const [o, m] of list) o.material = o.customDepthMaterial || shadeOf(m); s.traverse = f => list.forEach(([o]) => f(o))
    try { return gl.compile(s, c, lit) } finally { delete s.traverse; for (const [o, m] of list) o.material = m; gl.setRenderTarget(to) }
  }
  async function rehearse(act) { // goes through a drawing once without drawing anything, so every program it needs is built beside the page. Asked for at the moment itself, each of them stops everything for a tenth of a second or more
    const real = gl.render, still1 = T.Object3D.prototype.onBeforeRender
    gl.render = (s, c) => { s.updateMatrixWorld(); if (!c.parent) c.updateMatrixWorld(); s.traverse = s.traverseVisible; try { gl.compile(s, c) } finally { delete s.traverse } if (s === scene) shades(s, c); const own1 = []; s.traverseVisible(o => { if (o.onBeforeRender !== still1) own1.push(o) }); for (const o of own1) o.onBeforeRender(gl, s, c, o.geometry, o.material, null) } // the effects draw their own glow in there
    try { act() } finally { gl.render = real } await built()
  }
  let open = false, waking = false // open: the first picture is ready. Until then the page is there without the board
  async function wake() {
    if (opt.edges === 'best' && !phone) { smaa ||= createSMAA(gl); while (!smaa.ready()) await pause() }
    const one1 = new T.Mesh(shapes.p, candy('#ffffff')); one1.castShadow = one1.receiveShadow = true; army.add(one1); const stage = canvas.parentElement; stage.style.opacity = 0
    const runner = new T.Scene(); runner.add(new T.Mesh(shapes.p, racer)); await rehearse(() => { portraitOf('#ffffff'); reflect(); mirrorPieces(); draw(); refine(); pass(bright, null, halos[0]); pass(soften, null, halos[0]); gl.setRenderTarget(flow); gl.render(runner, cam); gl.setRenderTarget(null) }); one1.removeFromParent(); one1.material.dispose(); calmFor = 0; if (taa) taa.frame = 0
    open = dirty = true; on.awake(); stage.style.opacity = ''; const ice = async g => { while (!carve(g)) await breath() }; await ice(shapes.p); primed.forEach(prime); for (const g of Object.values(shapes)) await ice(g) // the ice effect breaks every piece along its own cracks
  }
  const roomCube = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), roomCam = new T.CubeCamera(0.1, 60, roomCube); roomCam.position.copy(pieceMirror.at.value); roomCam.updateMatrixWorld(true); pieceMirror.cube.value = roomCube.texture
  let faceAt = 0, faceDue = 5 // one side of the picture is redrawn per frame, so there is never a frame with all of them at once; faceDue: sides still to redraw after a piece moved
  function mirrorPieces() { // a small all-round picture of the board and the pieces from above the middle, for the glossy pieces to mirror
    if (opt.pieces !== 'on') { pieceMirror.k.value = 0; return }
    const back = scene.background, tone = gl.toneMapping, was = mirror.on.value, due = gl.shadowMap.needsUpdate, alpha = gl.getClearAlpha(), tint = gl.getClearColor(new T.Color()), hide = []
    scene.traverse(o => { if (o.userData?.extra === 'lawn' && o.visible) { o.visible = false; hide.push(o) } })
    scene.background = null; gl.toneMapping = T.NoToneMapping; mirror.on.value = 0; gl.shadowMap.needsUpdate = false; gl.setClearColor(0x000000, 0)
    try { gl.setRenderTarget(roomCube, faceAt); gl.render(scene, roomCam.children[faceAt]); faceAt = (faceAt + 1) % 6; if (faceAt === 2) faceAt = 3 /* the side that looks straight up only sees sky */ } finally { scene.background = back; gl.toneMapping = tone; mirror.on.value = was; gl.shadowMap.needsUpdate = due; gl.setClearColor(tint, alpha); gl.setRenderTarget(null); for (const o of hide) o.visible = true }
    pieceMirror.k.value = 1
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
    for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - mid, Math.floor(i / n) - mid) / mid, wide = r >= 1 ? 0 : 0.42 * Math.exp(-r * r * 3.2) * (1 - r * r) ** 2, tight = r >= 1 ? 0 : 0.5 * Math.exp(-((Math.max(0, r - 0.39) / 0.07) ** 1.5)); d.set([255, 255, 255, 255 * (1 - (1 - wide) * (1 - tight))], i * 4) }
    const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
  })()
  // it multiplies: wood gets darker wood, sand darker sand. A colour laid over it would glow on a dark board
  const spots = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: footing, transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }), 80)
  spots.frustumCulled = false; spots.renderOrder = -1; scene.add(spots)
  const auras = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { dream }, vertexShader: 'attribute float kind; uniform float dream; varying float vK; varying vec2 vA; varying vec3 vC; void main() { vA = uv * 2.0 - 1.0; vK = 1.0; vec4 c = instanceMatrix[3]; float w1 = dream * 0.1 + dot(c.xz, vec2(0.13, 0.21)) + 0.12 * dot(position.xz, vec2(1.0)); vC = 0.55 + 0.45 * cos(6.28318 * (dream * 0.1 + dot(c.xz, vec2(0.13, 0.21)) + 0.12 * dot(position.xz, vec2(1.0, 1.0)) + vec3(0.0, 0.67, 0.33))); if (kind > 1.5) { vC = mix(vec3(0.42, 0.08, 1.0), vec3(0.06, 0.2, 1.0), 0.5 + 0.5 * cos(6.28318 * w1)); vC = mix(vC, vec3(1.0, 0.32, 0.08), smoothstep(0.86, 1.0, 0.5 + 0.5 * cos(6.28318 * (w1 * 0.7 + 0.45)))); vK = 1.35; } else if (kind > 0.5) { vC = vec3(0.95, 0.07, 0.03); vK = 0.75 + 0.25 * sin(dream * 1.1 + dot(c.xz, vec2(1.7, 2.9))); } gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vK; varying vec2 vA; varying vec3 vC; void main() { float r = min(dot(vA, vA), 1.0); gl_FragColor = vec4(vC, 0.21 * vK * exp(-r * 3.0) * (1.0 - r)); }' }), 80); auras.geometry.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(80), 1)); auras.frustumCulled = false; auras.renderOrder = -0.5; auras.count = 0; scene.add(auras) // the light of the rainbow pieces on the board
  const put = new T.Matrix4(), where = new T.Vector3(), wide = new T.Vector3(), still = new T.Quaternion()
  const wideOf = g => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.max.x } // how wide a piece stands
  const FOOT = { p: 1.56, n: 1.93, b: 1.93, r: 1.93, q: 1.93, k: 1.93 } // five times the widest part of the foot, so the dark line starts right at its edge and not under it
  // the same for the small boards: darkest where they touch the floor, gone after as far as they are thick
  const under1 = (() => { const n = 128, d = new Uint8Array(n * n * 4), WIDE = 2.05, R = 0.7
    for (let i = 0; i < n * n; i++) { const x = Math.abs((i % n + 0.5) / n * 2 - 1) * WIDE - 1.39 + R, y = Math.abs((Math.floor(i / n) + 0.5) / n * 2 - 1) * WIDE - 1.39 + R, far = Math.max(0, Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - R); d.set([255, 255, 255, 255 * 0.55 * Math.exp(-((far / 0.15) ** 0.9)) * Math.max(0, 1 - far / 0.62)], i * 4) }
    const t = new T.DataTexture(d, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; const m = spots.material.clone(); m.map = t; const o = new T.InstancedMesh(new T.PlaneGeometry(2 * WIDE, 2 * WIDE).rotateX(-Math.PI / 2), m, 2); o.count = 0; o.frustumCulled = false; o.renderOrder = 0.3; scene.add(o); return o })()
  let cast = []
  function casterMoved() { // did the light or anything that throws a shadow change since the shadows were last drawn?
    const now = [sun.castShadow, sun.shadow.map?.texture.id, ...sun.position.toArray()]
    scene.updateMatrixWorld(); scene.traverseVisible(o => { if (o.isMesh && o.castShadow) now.push(o.id, o.geometry.id, o.geometry.attributes.position.version, o.count, o.instanceMatrix?.version, ...o.matrixWorld.elements) })
    const moved = now.length !== cast.length || now.some((v, i) => v !== cast[i]); cast = now; return moved
  }
  const floorAt = (x, z) => mode === 'hall' ? 1 : Math.max(0, Math.min(1, (0.97 - Math.min(...board.cells.map(c => Math.max(Math.abs(c.mid[0] - x), Math.abs(c.mid[1] - z))))) / 0.35)) // 1 over the board, 0 past its edge: there is nothing to throw a shadow on
  function shade() {
    let n = 0; spots.renderOrder = mode === 'hall' ? 0.4 : -1 // the floor of the menu is drawn late, because it fades out
    under1.count = 0; if (sink) { camps.forEach((c, i) => under1.setMatrixAt(i, put.makeTranslation(c.x, 0.004 - sink, c.z))); under1.count = camps.length; under1.material.opacity = sink / THICK; under1.instanceMatrix.needsUpdate = true }
    for (const p of everyone()) {
      const up = Math.max(0, p.mesh.position.y), size = bulk() * FOOT[p.k] * Math.max(0, 1 - up * 0.9) * (p.grow ?? 1) * (p === grabbed || p.gone ? floorAt(p.mesh.position.x, p.mesh.position.z) : 1)
      if (size < 0.02) continue
      put.compose(where.set(p.mesh.position.x, 0.003, p.mesh.position.z), still, wide.set(size, 1, size))
      spots.setMatrixAt(n++, put)
    }
    { let k = 0; for (const p of pieces.values()) { const kind = DREAMY.indexOf(p.mesh.material.userData.rain); if (kind < 0) continue; const s = 1.9 * Math.max(0, 1 - 0.6 * Math.max(0, p.mesh.position.y)) * (p.grow ?? 1); if (s < 0.02) continue; put.compose(where.set(p.mesh.position.x, 0.005, p.mesh.position.z), still, wide.set(s, 1, s)); auras.geometry.attributes.kind.array[k] = kind; auras.setMatrixAt(k++, put) } auras.count = k; auras.renderOrder = mode === 'hall' ? 0.5 : -0.5; auras.geometry.attributes.kind.needsUpdate = true; auras.instanceMatrix.needsUpdate = true }
    spots.material.opacity = 1 - 0.6 * sheer; spots.count = n; spots.instanceMatrix.needsUpdate = true;
  }
  const polygon = (pts, inset, r) => {
    const c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length)
    return loopShape(pts.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), k = 1 - inset / d; return [c[0] + (p[0] - c[0]) * k, -(c[1] + (p[1] - c[1]) * k), p[2]] }), r)
  }
  const pane = (c, inset, r) => polygon(c.pts.map((p, e) => c.outer?.[e] ? [...p, Math.max(BEND - inset, r)] : p), inset, r)
  function build(m, list) {
    tileNotes([]) // square names belong to the board that goes
    duck?.reset(); tag?.hide()
    const layout = boardFor(m), rebuilt = layout !== board
    mode = m; board = layout; colors = list; pools.clear(); scene.background.set(LOOK.back)
    { const e = Math.max(...layout.cells.flatMap(c => c.pts.flat().map(Math.abs))) + 1; pieceMirror.lo.value.set(-e, -0.2, -e); pieceMirror.hi.value.set(e, 6, e) }
    strikeCamps(); pitched = false; crowns.forEach(k => k.mesh.removeFromParent()); crowns.length = 0; aside = lesson = null; goal.visible = false
    mats.forEach(x => x.dispose())
    mats = list.map(c => candy(c)) // not map(candy): the index would arrive as fx
    for (const p of everyone()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
    coach = null; own = -1; close = null; unhand(); if (choice) { choice.mat?.dispose(); choice = null }
    pieces.clear(); prepare(); if (!rebuilt) return paint()
    stash(); for (const o of world.children) if (!o.userData.kept) o.geometry?.dispose(); world.clear()
    world.add(...bodyOf(m)); paint()
  }
  // One frame around one flat field, no steps or lines between them. All sizes come from the square (1):
  // width and corner radius 1/G^2, so the curve is concentric with the square corner of the field; thickness 1/G^3.
  const W = 1 / G ** 2, D = 1 / G ** 3, soft1 = 1 / G ** 6, low = -D - soft1 - 0.02
  const slabShape = ring => smooth(new T.ExtrudeGeometry(loopShape(ring.map((p, i, l) => { const a = l.at(i - 1), b = l[(i + 1) % l.length]; return [...p, (p[0] - a[0]) * (b[1] - p[1]) > (p[1] - a[1]) * (b[0] - p[0]) ? BEND + W - soft1 : BEND + soft1] }), W), { depth: D, bevelEnabled: true, bevelSize: soft1, bevelThickness: soft1, bevelSegments: 10 })).rotateX(-Math.PI / 2).translate(0, -0.003 - D - soft1, 0)
  // Old Town's kerb is real stone: one block after another with rounded, worn and here and there broken edges, no two at quite the same height, on a sunken bed that shows in the joints
  const rest = work => { let s; do s = work.next(); while (!s.done); return s.value } // all of it at once
  function* kerbStones(half, S) { // a breath after every stone. // S: half the width of the field
    let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, c = S - BEND, d0 = -0.004, d1 = W + 0.16, E = 0.036, sides = [[[1, 0], [0, 1]], [[0, 1], [-1, 0]], [[-1, 0], [0, -1]], [[0, -1], [1, 0]]], out = []
    const joints = sides.map(([n, u]) => Array.from({ length: 2 * S - 1 }, (_, i) => i + 1 - S).map(k => { const mid = k === 0 && u[1] !== 0, at = k + (mid ? 0 : (rnd() - 0.5) * 0.16), lean = mid ? 0 : (rnd() - 0.5) * 0.03, open = 0.008 + 0.006 * rnd(); return [at - lean, at + lean, open] })) // where each joint crosses the inner and the outer edge, and how wide it is
    let id = 0
    const block = (pts, centre, angle, span) => { // pts: the outline going round, each [x, z, how round the corner is (0: none, under 0: broken off)]
      pts = pts.filter(([x, z, r]) => r || !pts.some(k => k[2] < 0 && Math.hypot(k[0] - x, k[1] - z) < -k[2] * 1.6)) /* no edge point inside a broken corner: the outline would cross itself and throw a spike */
      const made = []; for (let i = 0; i < pts.length; i++) { const [x, z, r] = pts[i]; if (!r) { made.push([x, z]); continue } const toward = k => { let j = i; do j = (j + k + pts.length) % pts.length; while (Math.hypot(pts[j][0] - x, pts[j][1] - z) < 0.02); const l = Math.hypot(pts[j][0] - x, pts[j][1] - z); return [(pts[j][0] - x) / l, (pts[j][1] - z) / l] }, a = toward(-1), b = toward(1), R = Math.abs(r), P = (ka, kb) => [x + a[0] * ka + b[0] * kb, z + a[1] * ka + b[1] * kb]
        if (r > 0) for (let s = 0; s <= 5; s++) { const t = s / 5; made.push(P(R * (1 - t) ** 2, R * t ** 2)) } // worn round
        else { const ka = R * (0.8 + 0.6 * rnd()), kb = R * (0.8 + 0.6 * rnd()); made.push(P(ka, 0), P(ka * 0.62, kb * 0.14), P(ka * 0.3, kb * 0.36), P(ka * 0.2, kb * 0.66), P(0, kb)) } } // a piece has broken off
      const top = 1.6 * (0.01 + 0.026 * rnd()), /* a kerb, 60% higher than before */ tip = (rnd() - 0.5) * 0.024, roll = (rnd() - 0.5) * 0.03, /* settled a little crooked */ shape = new T.Shape(made.map(p => new T.Vector2(p[0], -p[1])))
      let g = smooth(new T.ExtrudeGeometry(shape, { depth: top - low - 2 * E, steps: 5, bevelEnabled: true, bevelSize: E, bevelOffset: -E, bevelThickness: E, bevelSegments: 4 })).rotateX(-Math.PI / 2).translate(0, low + E, 0), n = g.attributes.position.count, tall9 = g.attributes.position, ca = Math.cos(angle), sa = Math.sin(angle); for (let i = 0; i < n; i++) if (tall9.getY(i) > -0.1) { const x = tall9.getX(i) - centre[0], z = tall9.getZ(i) - centre[1]; tall9.setY(i, tall9.getY(i) + (x * ca + z * sa) * tip / Math.max(span, 0.4) + (z * ca - x * sa) * roll) }
      const me = ++id, who = new Float32Array(n * 4), far = new Float32Array(n).fill(span)
      for (let i = 0; i < n; i++) who.set([me, centre[0], centre[1], angle], i * 4)
      { const p = g.attributes.position, m = g.attributes.normal, H = top - low - 2 * E, R = 0.085, from = low + E // the lower edge is worn round: the steps of the side are gathered near the foot and drawn in along a quarter circle
        for (let i = 0; i < n; i++) { let y = p.getY(i); const x = p.getX(i), z = p.getZ(i), lift = y - from; if (lift > 0 && lift < H - 0.02) y = from + H * Math.pow(Math.min(lift / H, 1), 1.7); const h = Math.max(y - low, 0), flat = Math.hypot(m.getX(i), m.getZ(i)); if (h < R && flat > 0.25) { const pull = R - Math.sqrt(Math.max(R * R - (R - h) ** 2, 0)); p.setXYZ(i, x - m.getX(i) / flat * pull, y, z - m.getZ(i) / flat * pull) } else p.setY(i, y) }
        g = smooth(g, 50) }
      g.setAttribute('slab', new T.BufferAttribute(who, 4)); g.setAttribute('span', new T.BufferAttribute(far, 1)); out.push(g)
    }
    const corner = () => (rnd() < 0.34 ? -(0.08 + 0.07 * rnd()) : 0.036 + 0.02 * rnd()) // one outer corner in three is broken
    const rough = (a, b, push) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(l / 0.13); return Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1), e = rnd() < 0.12 ? 0.012 + 0.012 * rnd() : 0.005 * rnd(); return [a[0] + (b[0] - a[0]) * t + push[0] * e, a[1] + (b[1] - a[1]) * t + push[1] * e, 0] }) } // no edge runs like a ruler: push points into the block
    const neg = v => [-v[0], -v[1]]
    for (const [s, [n, u]] of sides.entries()) {
      const P = (t, d, r = 0) => [n[0] * (S + d) + u[0] * t, n[1] * (S + d) + u[1] * t, r]
      for (let k = 0; k < 2 * S - 2; k++) { // the straight blocks
        const [a0, a1, ga] = joints[s][k], [b0, b1, gb] = joints[s][k + 1], mt = (a0 + a1 + b0 + b1) / 4, centre = P(mt, (d0 + d1) / 2)
        if ((centre[1] < 0 ? 0 : 1) !== half) continue
        const p1 = P(a0 + ga, d0, 0.034), p2 = P(b0 - gb, d0, 0.034), p3 = P(b1 - gb, d1, corner()), p4 = P(a1 + ga, d1, corner())
        block([p1, p2, ...rough(p2, p3, neg(u)), p3, ...rough(p3, p4, neg(n)), p4, ...rough(p4, p1, u)], centre, Math.atan2(u[1], u[0]), (b0 + b1 - a0 - a1) / 4 - (ga + gb) / 2); yield
      }
      const [n2, u2] = sides[(s + 1) % 4], C = [(n[0] + n2[0]) * c, (n[1] + n2[1]) * c] // the stone that goes round the corner
      const A = (w, d) => { const t = w / (Math.PI / 2), l = 1 - t; return [0, 1].map(i => l * l * (n[i] * (S + d) + u[i] * c) + 2 * t * l * (n[i] + u[i]) * (S + d) + t * t * (u[i] * (S + d) + n[i] * c)).concat(0) } /* the same curve every corner of this game has */
      const Q = (t, d, r = 0) => [n2[0] * (S + d) + u2[0] * t, n2[1] * (S + d) + u2[1] * t, r]
      const [a0, a1, ga] = joints[s].at(-1), [b0, b1, gb] = joints[(s + 1) % 4][0], centre = A(Math.PI / 4, (d0 + d1) / 2)
      if ((centre[1] < 0 ? 0 : 1) !== half) continue
      const p1 = P(a0 + ga, d0, 0.034), p4 = P(a1 + ga, d1, corner()), p2 = Q(b0 - gb, d0, 0.034), p3 = Q(b1 - gb, d1, corner()), arc = d => Array.from({ length: 13 }, (_, i) => A(i / 12 * Math.PI / 2, d))
      block([p1, ...arc(d0), p2, ...rough(p2, p3, neg(u2)), p3, ...arc(d1).reverse(), p4, ...rough(p4, p1, u)], centre, Math.atan2(u[1] * 0.707 - n[1] * 0.707, u[0] * 0.707 - n[0] * 0.707), c - (a0 + a1) / 2 + (BEND + d1) * 0.6); yield
    }
    return out
  }
  const railKind = b => pooled(b) ? 'curb' : { 15: 'flush', 17: 'kerb', 18: 'snug', 26: 'canyon' }[b.skin] || 'open'
  function railShape(kind, half, S, stones) { // half of the frame around a field that is 2 S squares wide
    const curb = kind === 'curb', close1 = kind === 'snug' || kind === 'flush' || kind === 'kerb', s = curb ? 0.034 : kind === 'kerb' ? 0.012 : 0.021, wide = curb || kind === 'flush' ? 0.004 : kind === 'kerb' ? 0.1 : 0.16, gap = kind === 'open' ? 0.034 : curb ? -0.01 : kind === 'kerb' ? -0.004 : -0.03, O = S + W + wide - s, I = S + gap + s, R = BEND + W + wide - s, r = BEND + gap + s, z = s + (curb ? 0 : 0.0015), mid0 = close1 ? -0.05 : z, up = curb ? 0.09 : kind === 'kerb' ? -0.014 : close1 ? 0.052 : 0.1, e = half ? -1 : 1
    let g = kind === 'canyon' ? canyonRim(half, low, phone ? 0.1 : 0.05, S) : smooth(new T.ExtrudeGeometry(loopShape([[-O, e * mid0, 0], [-O, e * O, R], [O, e * O, R], [O, e * mid0, 0], [I, e * mid0, 0], [I, e * I, r], [-I, e * I, r], [-I, e * mid0, 0]], 0), { depth: up - low - 2 * s, bevelEnabled: true, bevelSize: s, bevelThickness: s, bevelSegments: 8 })).rotateX(-Math.PI / 2).translate(0, low + s, 0)
    if (close1) { const ends = [-1, 1].map(k => { const a = k * (I - s), b = k * (O + s), l = [[Math.min(a, b), low, s], [Math.max(a, b), low, s], [Math.max(a, b), up, s], [Math.min(a, b), up, s]], c = new T.ShapeGeometry(loopShape(l, 0)); return half ? c.rotateY(Math.PI).scale(-1, 1, 1).translate(0, 0, 0.0004) : c.translate(0, 0, -0.0004) }); if (half) ends.forEach(c => { const i = c.index.array; for (let n = 0; n < i.length; n += 3) [i[n], i[n + 1]] = [i[n + 1], i[n]] }); g = merge([g, ...ends].map(x => x.index ? x.toNonIndexed() : x)) } // the sawn end where the other player's half begins
    if (kind === 'kerb') { const bed = g.index ? g.toNonIndexed() : g, n = bed.attributes.position.count; // the bed reaches the foot of the blocks, set well back, so no daylight shows under a joint
      bed.setAttribute('slab', new T.BufferAttribute(new Float32Array(n * 4), 4)); bed.setAttribute('span', new T.BufferAttribute(new Float32Array(n), 1)); g = merge([bed, ...stones || rest(kerbStones(half, S))]) }
    return g
  }
  // the board itself is built once for every shape of board and kept: building it takes a tenth of a second, which was a stall at every start. It comes in small steps, so the menu can have it ready without a hitch
  const bodies = new Map()
  function bodyOf(m, step) { // step: only one part of it, true when there is nothing left to build
    const b = boardFor(m); if (!bodies.has(b)) { const made = []; bodies.set(b, { made, work: bodyWork(m, b, made) }) }
    const { made, work } = bodies.get(b); if (step) return work.next().done
    while (!work.next().done); return made
  }
  function* bodyWork(m, board, made) {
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
      yield
      const g = merge(board.cells.filter(c => c.dark === dark && (split.length < 2 || (c.mid[1] > 0 ? 1 : 0) === half)).map(c => new T.ShapeGeometry(pane(c, 0, 0))).concat(notches.filter(n => n.dark === dark).map(n => new T.ShapeGeometry(n.shape))))
      const fresh = new T.MeshStandardMaterial({ color: dark ? LOOK.dark : LOOK.light, roughness: 0.5 }), [mat, skin] = split.length > 1 ? dressed(fresh, dark ? 1 : 0) : [mirrored(fresh)], mesh = new T.Mesh(g.rotateX(-Math.PI / 2), mat)
      mesh.userData.half = half; mesh.userData.skin = skin
      mesh.userData.look = dark ? 'dark' : 'light'; mesh.receiveShadow = true; made.push(mesh)
    }
    if (MODES[m].board === 'tri' && !HEXAGON) { // the middle: nobody stands here, its lanes show which column leads into which
      const far = 8 / Math.sqrt(3), corner = i => { const t = Math.PI / 2 + i * Math.PI * 2 / 3; return [far * Math.cos(t), far * Math.sin(t), t] }, lay = (g, look, y) => { const o = new T.Mesh(g.rotateX(-Math.PI / 2).translate(0, y, 0), mirrored(new T.MeshStandardMaterial({ color: LOOK[look], roughness: 0.5 }))); o.userData.look = look; o.receiveShadow = true; made.push(o) }
      lay(new T.ShapeGeometry(new T.Shape([0, 1, 2].map(i => new T.Vector2(...corner(i).slice(0, 2))))), 'lane', -0.0015)
      for (let i = 0; i < 3; i++) for (let r = 0; r < 4; r++) { const [x, y, t] = corner(i), w = r === 3 ? 0 : 1 / G ** 8 / 2, from = t + Math.PI - Math.PI / 6
        lay(new T.RingGeometry(r, r + 1 - w, 48, 1, from, Math.PI / 3).translate(x, y, 0), r % 2 ? 'lane' : 'lane2', 0)
        lay(new T.RingGeometry(r + 1 - 1 / G ** 8, r + 1, 48, 1, from, Math.PI / 3).translate(x, y, 0), 'light', 0.001) }
    }
    const rim = e => { const a = 4 + e, b = 7 + e, h = 4 + 4 / Math.sqrt(3) + e, k = 8 + e / 0.866, turn = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]; return MODES[m].board === 'square' ? [[-a, -a], [a, -a], [a, a], [-a, a]] : MODES[m].board === 'cross'
      ? [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]
      : HEXAGON ? Array.from({ length: 6 }, (_, i) => turn(k, 0, i * Math.PI / 3))
      : [0, 1, 2].flatMap(i => [[-a, -h], [a, -h], [a, -a / Math.sqrt(3)]].map(p => turn(...p, i * Math.PI * 2 / 3))) }
    yield
    const slab = new T.Mesh(slabShape(rim(W - soft1)), mirrored(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 })))
    slab.userData.look = 'frame'; slab.receiveShadow = slab.castShadow = true
    if (split.length > 1) { const other = slab.clone(); [slab, other].forEach((o, half) => { const [mat, skin] = dressed(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 }), 2); o.material = mat; o.userData = { look: 'frame', half, skin }; mat.userData.own.cutAt.value = half ? 1 : -1 }); made.push(other) }
    if (split.length > 1) for (const kind of ['open', 'curb', 'snug', 'flush', 'kerb', 'canyon']) for (const half of split) { yield // a breath between the parts. kerb: a street, hardly higher than the stones and tight against them; open: a joint around the field; curb: the low lip of a pool; snug: sand runs right up to it, no joint; flush: the same for grass, no wider than any other frame
      const g = railShape(kind, half, 4, kind === 'kerb' ? yield* kerbStones(half, 4) : null)
      const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), 2), o = new T.Mesh(g, mat); if (kind !== 'open' && kind !== 'curb' && kind !== 'canyon') mat.userData.own.cutAt.value = half ? 1 : -1; o.userData = { look: 'rail', half, skin, kind }; o.receiveShadow = o.castShadow = true; o.visible = false; made.push(o)
    }
    made.push(slab); for (const o of made) o.userData.kept = true // the board floats: there is no table under it, so no shadow may ever fall outside it
  }

  // ---------- a small piece of every board, for the picker: two by two squares in a frame, with the very same surfaces ----------
  const SIMPLE = [] // boards whose surface needs its small version on two by two squares
  let mini = null; const shown = new Map()
  function previs(id, back) { // a picture, or null while its surface is still loading
    const key = id + back + night; if (shown.has(key)) return shown.get(key)
    const now = dusk; dusk = +night; lookAt(dusk); try { return portrait(id, back, key) } finally { dusk = now; lookAt(dusk) }
  }
  function makeMini() {
      const W = 0.3, D = 1 / G ** 3, soft = 0.05, R = 0.24, room = new T.Scene(), cam = new T.PerspectiveCamera(16.6, 1, 0.1, 40), lamp = sun.clone(); lamp.castShadow = false; lamp.position.set(-8, 15, 9); room.add(lamp); cam.up.set(0, 0, -1); cam.position.set(0, 8.92, 0); cam.lookAt(0, 0, 0)
      const parts = [0, 1].map(dark => [merge([[-1, -1], [0, 0], [-1, 0], [0, -1]].filter(([x, z]) => ((x + z) % 2 !== 0 ? 1 : 0) === dark).map(([x, z]) => new T.ShapeGeometry(loopShape([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(p => [...p, Math.abs(p[0]) + Math.abs(p[1]) === 2 ? R : 0]), 0)))), dark ? 'dark' : 'light', dark])
      const a = 1 + W - soft, flat = loopShape([[-a, -a], [a, -a], [a, a], [-a, a]], R + W - soft); parts.push([smooth(new T.ExtrudeGeometry(flat, { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 6 })).translate(0, 0, -0.003 - D - soft), 'frame', 2])
      for (const [g, look, deep] of parts) { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(g.rotateX(-Math.PI / 2), mat); mat.userData.own.room.value.set(1, R, 0, 1); o.userData = { look, skin, mini: true }; room.add(o) }
      room.environment = scene.environment; room.environmentRotation.set(1.15, 0, 0); mini = { room, cam, lamp, parts: room.children.filter(o => o.isMesh), half: 8.92 * Math.tan(8.3 * Math.PI / 180), soft, rim: flat.getPoints().map((p, i, all) => { const q = all.at(i - 1), r = all[(i + 1) % all.length], l = Math.hypot(r.x - q.x, r.y - q.y); return [p.x, p.y, (r.y - q.y) / l, (q.x - r.x) / l] }) } // half: how much board the picture shows. rim: where the flat top ends and which way is out, soft: how wide the bevel around it is
  }
  function portrait(id, back, key) {
    if (!mini) makeMini()
    const b = BOARDS[id], ready = mini.parts.map(o => put_on(o, b)).every(Boolean); if (!ready) return null
    const n = Math.min(264, gl.domElement.width, gl.domElement.height), k = gl.getPixelRatio(), hold = [mirror.on.value, clockwork.value, heat.value.z], c = document.createElement('canvas'); c.width = c.height = n
    mini.room.background = new T.Color(back); mini.room.environmentIntensity = LOOK.sky * 0.62; mini.lamp.intensity = sun.intensity * 2; mirror.on.value = 0; clockwork.value = 3; heat.value.z = 0; const team = teams.value.map(c => c.clone()); teams.value[0].set('#2f9fe8'); teams.value[1].set('#e04fd0'); page.value.set(LOOK.back)
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setViewport(0, 0, n / k, n / k); gl.setScissor(0, 0, n / k, n / k); gl.setScissorTest(true); gl.render(mini.room, mini.cam); gl.setScissorTest(false); const x2 = c.getContext('2d'), shot9 = [gl.domElement, 0, gl.domElement.height - n, n, n, 0, 0, n, n]; x2.drawImage(...shot9)
    { const u = n / (2 * mini.half), rim = t => { const p = new Path2D(), k = u * 8.92 / (8.923 + t); mini.rim.forEach(([x, y, a, b]) => p.lineTo(n / 2 + (x + a * t) * k, n / 2 + (y + b * t) * k)); p.closePath(); return p }, bevel = rim(mini.soft); x2.save(); x2.clip(bevel); x2.filter = 'contrast(1.12) saturate(1.22)'; x2.drawImage(...shot9); x2.filter = 'none' // fuller colours, and one clean light across the corner, as on a polished tile
      const s9 = x2.createLinearGradient(0, 0, n * 0.62, n * 0.62); s9.addColorStop(0, 'rgb(255 255 255 / .34)'); s9.addColorStop(0.55, 'rgb(255 255 255 / .07)'); s9.addColorStop(1, 'rgb(255 255 255 / 0)'); x2.globalCompositeOperation = 'soft-light'; x2.fillStyle = s9; x2.fillRect(0, 0, n, n)
      x2.globalCompositeOperation = 'source-over'; const r9 = x2.createLinearGradient(0, 0, n, n); r9.addColorStop(0, 'rgb(255 255 255 / .55)'); r9.addColorStop(0.45, 'rgb(255 255 255 / 0)'); r9.addColorStop(1, 'rgb(0 0 0 / .2)'); x2.fillStyle = r9; bevel.addPath(rim(0)); x2.fill(bevel, 'evenodd'); x2.restore() } // the light lies on the bevel, exactly as wide as it is
    gl.setViewport(0, 0, gl.domElement.width / k, gl.domElement.height / k); gl.shadowMap.needsUpdate = due; [mirror.on.value, clockwork.value, heat.value.z] = hold; teams.value.forEach((c, i) => c.copy(team[i])); dirty = true // the real picture is drawn again before anyone sees this one
    const url = c.toDataURL('image/webp', 0.92); shown.set(key, url); return url
  }

  // ---------- the hall: everyone's piece on one endless chess board, which fades away around them ----------
  let crowd = []
  const pools = new Map(), light = { pool: { value: Array.from({ length: 4 }, () => new T.Vector3()) }, tile: { value: new T.Color(LOOK.tile) }, tile2: { value: new T.Color(LOOK.tile2) }, gain: { value: new T.Vector3(...LOOK.gain) }, level: { value: 1 } } // pools: how far the board shows around each piece. level: how much the floor mirrors
  // teams in the menu: each pair stands on a small board of its own, the one its leader plays on. The boards come up out of the floor: their top is where the pieces stand, so it is the floor that goes down by as much as they are thick
  let camps = [], pitched = false, sink = 0, floor1 = null; const THICK = 1 / G ** 3 + 0.1, bulk = () => 1 + 0.2 * sink / THICK // a pawn on a small board is a little bigger
  function pitch(ids) { // ids: the board of each team, none without teams
    pitched = ids.length > 0
    ids.forEach((id, i) => { const c = camps[i] ||= { id: '', box: null, x: 0, z: 0 }; if (c.id === id) return; c.id = id
      small(id).then(box => { if (camps[i] !== c || c.id !== id) return throwAway(box); if (c.box) throwAway(c.box); c.box = box; if (taa) taa.frame = 0; /* or the old board shines through for one picture */ box.visible = sink > 0.004; box.position.set(c.x, 0, c.z); world.add(box); paint() }) })
  }
  function treads() { // grass lies down and water foams where a pawn stands, and only for as long as it stands there
    let busy = false; const lit = goal.visible ? [[goal.position.x, goal.position.z, goal.material], [goal.position.x + left1.position.x, goal.position.z + left1.position.z, left1.material]] : []; for (const l of lit) l[2].visible = true
    for (const c of camps) { if (!c.box) continue; const map = c.box.userData.stood, now = map.image.data, first = !map.userData.level, level = map.userData.level ||= [0, 0, 0, 0], paint = map.userData.paint
      for (let i = 0; i < 4; i++) { const x = i % 2, z = i >> 1, at2 = (z * 56 + x * 7) * 4
        if (paint) { const l = lit.find(l => Math.hypot(l[0] - c.x - x + 0.5, l[1] - z + 0.5) < 0.1), d = paint.image.data, k = l ? (l[2] === goal.material ? 170 : 110) : 0; if (l) { l[2].visible = false; const { r, g, b } = l[2].color; d.set([r * 255, g * 255, b * 255], at2) } if (d[at2 + 3] !== k) { const v = d[at2 + 3] + (k - d[at2 + 3]) * per(0.16); d[at2 + 3] = Math.abs(v - k) < 3 ? k : Math.round(v); paint.needsUpdate = busy = true } } // here the blades take the colour, as on the real lawn
        const down = [...pieces.values()].some(p => p.mesh.position.y < 0.12 && Math.hypot(p.mesh.position.x - c.x - x + 0.5, p.mesh.position.z - z + 0.5) < 0.4) ? 1 : 0
        level[i] = first ? down : level[i] + (down - level[i]) * per(down ? 0.08 : 0.17); const v = Math.round(level[i] * 255), at = (3 + z) * 8 + 3 + x; if (v === now[at]) continue
        now[at] = now[z * 56 + x * 7] = v; map.needsUpdate = busy = true } } // the second one is for the grass: it comes from the corners of the real lawn
    return busy
  }
  // the leader of a team wears a small gold crown. It rises while its pawn moves or another one becomes the leader, and drops onto the head that stands still
  const crowns = []; let crownShape = null, rest1 = 0 // rest1: how high on a pawn's head the crown comes to rest
  function crownMesh() {
    if (!crownShape) { const N = 120, R = 0.145, wall = 0.02, pos = [], at = i => { const a = i / N * Math.PI * 2, h = 0.06 + 0.1 * (1 - Math.abs(2 * (i * 5 / N % 1) - 1)), out = R * (1 + h * 1.1); return [[R, 0], [out, h], [out - wall, h], [R - wall, 0]].map(([r, y]) => [r * Math.cos(a), y, r * Math.sin(a)]) }
      for (let i = 0; i < N; i++) { const a = at(i), b = at(i + 1); for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; pos.push(...a[j], ...a[k], ...b[k], ...a[j], ...b[k], ...b[j]) } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const band = new T.TorusGeometry(R - wall / 2, 0.021, 14, 72).rotateX(Math.PI / 2).translate(0, 0.012, 0)
      const m = new T.MeshStandardMaterial({ color: '#ffd777', metalness: 1, roughness: 0.16, envMapIntensity: 1.9 }); m.customProgramCacheKey = () => 'gold'
      m.onBeforeCompile = p => metallic(p)
      crownShape = [smooth(g, 30), band, m] }
    { const p = shapes.p.attributes.position; rest1 = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > 0.128) rest1 = Math.max(rest1, p.getY(i)) }
    const o = new T.Group(); for (const g of crownShape.slice(0, 2)) { const m = new T.Mesh(g, crownShape[2]); m.castShadow = true; o.add(m) } o.rotation.set(0.05, 0.3, -0.17); return o
  }
  function coronate(team, p) { const k = crowns[team] ||= { mesh: crownMesh(), p, x: p.x, z: p.z, up: calm ? 0 : 4, v: 0, t: performance.now() }; if (k.p !== p) { k.p = p; k.away = performance.now() } army.add(k.mesh) }
  function crownStep() {
    let busy = false; const now = performance.now()
    for (const k of crowns) { const m = k.p.mesh, dt = Math.min(0.05, (now - k.t) / 1000), held = k.p === grabbed, high = !held && (k.p.move || now - k.away < 210); k.t = now; if (high || k.up || held || Math.hypot(m.position.x - k.x, m.position.z - k.z) > 0.001) busy = true
      k.x += (m.position.x - k.x) * (held ? 1 : per(0.3)); k.z += (m.position.z - k.z) * (held ? 1 : per(0.3))
      if (high) { k.v = 0; if (k.up < 0.5) k.up += (0.5 - k.up) * per(0.24) } else if (k.up) { k.v -= 13 * dt; k.up += k.v * dt; if (k.up <= 0) { k.up = 0; k.v = k.v < -1.2 ? -k.v * 0.3 : 0; if (k.v) k.up = 0.001 } }
      k.mesh.position.set(k.x, Math.min(m.position.y, high ? 0.3 : 9) + rest1 * m.scale.y + k.up, k.z); k.mesh.scale.setScalar(bulk()) }
    return busy
  }
  // in the menu of a team game you drag your pawn onto somebody to change places. Whoever is meant lifts a little towards your square, and goes there when you let go
  let aside = null, lesson = null
  function nudge(cell) { const g = grabbed, q = cell < 0 ? null : [...pieces.values()].find(p => p.cell === cell); if (q === aside) return; const now = performance.now()
    if (aside) { const [x, z] = board.cells[aside.cell].mid; aside.x = x; aside.z = z; jump(aside, x, z, now, true); aside.want = 0; aside.move.mute = true } aside = q; goal.visible = !!q; if (q) { const [x, z] = board.cells[q.cell].mid; goal.material.color.set(colors[g.s]); goal.position.set(x, 0.006, z); const [a, b] = board.cells[g.cell].mid; left1.material.color.set(colors[q.s]); left1.position.set(a - x, 0, b - z) }
    if (q) { const [x, z] = board.cells[q.cell].mid, [a, b] = board.cells[g.cell].mid, d = 0.24 / Math.hypot(a - x, b - z); q.x = x + (a - x) * d; q.z = z + (b - z) * d; jump(q, q.x, q.z, now, true); q.want = FEEL.lift; q.move.mute = true } }
  const goal = new T.Mesh(new T.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })); goal.renderOrder = 0.35; goal.visible = false; const left1 = new T.Mesh(goal.geometry, goal.material.clone()); left1.material.opacity = 0.3; left1.renderOrder = 0.35; goal.add(left1); scene.add(goal) // left1: the square you leave, in the colour of whoever will stand there
  function swapAt(e) { const v = new T.Vector3(), px = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height] }; let best = -1, least = 1
    board.cells.forEach(({ mid: [x, z] }, i) => { if (i === grabbed.cell) return; const wide = Math.abs(px(x + 0.5, 0, z)[0] - px(x - 0.5, 0, z)[0]) * 0.6; for (const y of [0, 0.45, 0.85]) { const [a, b] = px(x, y, z), d = Math.hypot(a - e.clientX + rect.left, b - e.clientY + rect.top) / wide; if (d < least) { least = d; best = i } } }); return best }
  function trade(p, q) { const now = performance.now(), [x, z] = board.cells[q.cell].mid, [a, b] = board.cells[p.cell].mid; grabbed = aside = null; goal.visible = false; p.want = q.want = 0; p.x = x; p.z = z; q.x = a; q.z = b; jump(p, x, z, now, true); jump(q, a, b, now); dirty = true }
  function teach(s, cell, follow) { const p = [...pieces.values()].find(p => p.s === s); if (p && !calm && !grabbed) lesson = { p, cell, follow, t: performance.now() } } // shows the drag once. follow(x, y, how clearly): where the hand is
  function unteach() { if (!lesson) return; const l = lesson; lesson = null; l.follow(); if (grabbed === l.p) { nudge(-1); letGo() } }
  function lessonStep() { const l = lesson; if (!l) return false; const t = (performance.now() - l.t) / 1000, soft = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k) }; if (t > 3) { unteach(); return true }
    const k = 0.8 * (soft((t - 0.6) / 0.8) - soft((t - 2) / 0.7)), [x, z] = board.cells[l.p.cell].mid, [a, b] = board.cells[l.cell].mid; if (t > 0.45) { grabbed = l.p; l.p.move = null; l.p.gx = x + (a - x) * k; l.p.gz = z + (b - z) * k; nudge(k > 0.5 ? l.cell : -1) }
    const v = l.p.mesh.position.clone(); v.y += 0.5; v.project(cam); l.follow((v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height, soft(t / 0.35) * soft((3 - t) / 0.3)); return true }
  function strikeCamps() { for (const c of camps) if (c.box) throwAway(c.box); camps = []; sink = 0 }
  function hall(people, list, seed = 0, boards = []) { // people: { id, s, k, x, z, team, crown, named }: a square of their own, or one is worked out. With a team x and z count from the middle of its board, x towards the other team
    if (mode !== 'hall') {
      stash(); for (const o of world.children) if (!o.userData.kept) o.geometry?.dispose(); world.clear(); mode = 'hall'; close = null; pools.clear()
      for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
      unhand(); struck.forEach(s => s.end()); struck = []; alive = false; splash.visible = false
      bounces.value.forEach(b => b.set(LOOK.bounce).multiplyScalar(quality === 'high' ? 1 : 0)); feels.value.fill(0); pieces.clear(); own = -1; ended = false; camps = []; sink = 0; light.level.value = 1; crowns.length = 0; aside = lesson = null; goal.visible = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0)
      mats.forEach(x => x.dispose()); mats = list.map(c => candy(c)); colors = list; prepare(); crowd = []
      const floor = new T.Mesh(new T.CircleGeometry(24, 64).rotateX(-Math.PI / 2), endless(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, transparent: true })))
      floor.receiveShadow = true; world.add(floor); floor1 = floor; scene.background.set(LOOK.page); board = { cells: [], home: [], pawns: [] }; view.turn = view.to = 0
    } else if (colors.join() !== list.join()) recolor(list)
    crowd = people.map(p => ({ seed, ...p })); pitch(boards); settle(false)
  }
  function settle(instant) { // works out where everyone stands; pieces that have to make room hop over
    const slim = rect.width < rect.height * 0.8, camp = pitched ? [[-0.17 - BROAD, 0], [0.17 + BROAD, 0]] : [], spots = [], now = performance.now(); let at = 0, z = 9
    crowd.forEach((p, i) => { // whole squares, scattered a little to the front and back, the same for everyone in the room
      let row = crowd.length < 2 ? 0 : (p.seed * 7 + p.s * 5 + (p.seed >> 3) * p.s) % 3 - 1; if (row === z) row = row === 1 ? -1 : row + 1
      z = row; spots.push(p.team !== undefined ? [camp[p.team][0] + p.x * (p.team ? -1 : 1), camp[p.team][1] + p.z] : p.x !== undefined ? [p.x, p.z] : [at, row]); at += slim ? 1 : 2
    })
    board.cells = spots.map(([x, z]) => ({ mid: [x, z], pts: [[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x + 0.5, z + 0.5], [x - 0.5, z + 0.5]] }))
    camps.forEach((c, i) => { [c.x, c.z] = camp[i]; c.box?.position.set(c.x, 0, c.z) })
    const known = new Set(pieces.keys())
    crowd.forEach((c, i) => {
      const p = pieces.get(c.id), [x, z] = spots[i]; if (!p) return
      p.cell = i; p.s = c.s; if (Math.hypot(p.x - x, p.z - z) < 0.01) return
      p.x = x; p.z = z; if (instant || calm) { p.x0 = x; p.z0 = z; p.move = null; p.awake = true; p.sv += 0.01 } else jump(p, x, z, now)
    })
    setGame({ at: crowd.map(p => ({ id: p.id, s: p.s, k: p.k || 'k' })), alive: crowd.map(() => true).concat(true, true, true, true), last: null }, instant)
    crowd.forEach((c, i) => {
      const p = pieces.get(c.id); p.crown = !!c.crown; if (c.crown) coronate(c.team, p); if (!known.has(c.id) && !calm && !instant) { p.y0 = 5; p.mesh.position.y = 5; p.move = { x: p.x, y: 5, z: p.z, t: now + i * 90, ms: 420, up: 0 } } // drops in
      if (!pools.has(c.id)) pools.set(c.id, { x: p.x, z: p.z, k: instant || calm ? 1 : 0 })
    })
    if (!crowd.some(c => c.crown)) { crowns.forEach(k => k.mesh.removeFromParent()); crowns.length = 0 }
    for (const s of pools.keys()) if (!pieces.has(s)) pools.delete(s)
    fit(); glide()
  }
  function slideStep() { // one step of the camera on its way to the framing a panel left room for, in every kind of scene
    if (!panelGlide) return false
    const k = per(0.14); for (const a of ['d', 'x', 'y']) view[a] += (panelGlide[a] - view[a]) * k
    if (Math.abs(panelGlide.d - view.d) + Math.abs(panelGlide.x - view.x) / 100 + Math.abs(panelGlide.y - view.y) / 100 < 0.01) { Object.assign(view, panelGlide); panelGlide = null }
    aim(); return true
  }
  function glide() { // the lit part of the floor follows the pieces, and so does the camera
    let busy = false, i = 0
    for (const [s, l] of pools) {
      const p = pieces.get(s), dx = p.x - l.x, dz = p.z - l.z, dk = 1 - l.k
      if (Math.abs(dx) + Math.abs(dz) + dk < 0.004) { l.x = p.x; l.z = p.z; l.k = 1 } else { l.x += dx * per(0.12); l.z += dz * per(0.12); l.k += dk * per(0.07); busy = true }
      light.pool.value[i++]?.set(l.x, l.z, l.k * (trip && !trip.landed ? s === trip.f?.id ? 1 - 0.4 * trip.k : 1 - trip.k : 1))
    }
    for (; i < 4; i++) light.pool.value[i].set(0, 0, 0)
    { const deep = pitched && camps.every(c => c.box) ? THICK : 0; if (sink !== deep) { sink += (deep - sink) * per(0.11); if (Math.abs(deep - sink) < 0.002) sink = deep; floor1.position.y = -sink; light.level.value = Math.max(0, 1 - sink * 21); for (const c of camps) if (c.box) c.box.visible = sink > 0.004; for (const p of pieces.values()) p.awake = true; gl.shadowMap.needsUpdate = busy = true; if (!sink) strikeCamps() } }
    if (lessonStep() | crownStep() | slideStep() | treads()) busy = true
    if (Math.abs(view.want - view.d) > 0.01) { view.d += (view.want - view.d) * per(0.12); aim(); busy = true }
    if (busy) dirty = true
    return busy
  }
  function endless(m) {
    mirrored(m); const base = m.onBeforeCompile; m.customProgramCacheKey = () => 'endless'
    m.onBeforeCompile = p => {
      base(p); Object.assign(p.uniforms, light)
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWhere;').replace('#include <project_vertex>', '#include <project_vertex>\n  vWhere = transformed.xz;')
      p.fragmentShader = p.fragmentShader.replace('0.34 + 0.3 *', '0.5 + 0.3 *').replace('#include <common>', '#include <common>\nvarying vec2 vWhere; uniform vec3 pool[4], tile, tile2, gain; uniform float level;').replace('outgoingLight = outgoingLight * (1.0 - seen.a', 'strength *= level; outgoingLight = outgoingLight * (1.0 - seen.a')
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
  let wet = false // water shows foam around the pieces
  let night = false, dusk = 0, fade = null, halves = ['slate', 'slate']
  const near = s => board?.home?.[s] && board.cells[board.home[s][0]].mid[1] > 0 ? 1 : 0 // which half is theirs: 1 = towards the first player
  const classic = () => mode && mode !== 'hall' && MODES[mode].board === 'square'
  const pooled = b => b?.skin === 3 || b?.skin === 14 || b?.skin === 25 // boards you look down into through water
  const teams = { value: [new T.Color('#2f9fe8'), new T.Color('#b06cf0')] }, page = { value: new T.Color() }, sky = { value: new T.Vector4() } // sky: the daylight at the top of the screen, and one over its height in pixels. teams: the light under the Neon board, far and near player. page: the floor under a glass one
  const zenith = [new T.Color('#fbfdff'), new T.Color('#2c374b')], up1 = new T.Color()
  function paint() { // puts the right colours on everything that is not a piece
    lookAt(dusk); tag?.dim(dusk); const high = quality === 'high', sides = classic() ? [halves[near(0) ? 1 : 0], halves[near(0) ? 0 : 1]].map(b => BOARDS[b]) : [null, null] // far, near
    sides.forEach((b, i) => { bounces.value[i].set(b?.feel ? b.bounce : LOOK.bounce).multiplyScalar(high ? 1 : 0); feels.value[i] = high && b ? b.feel * (b.skin === 3 ? 1 + 0.618 * dusk : 1) : 0; if (b) ['light', 'dark'].forEach((k, j) => { const c = tints.value[i * 2 + j].set(b.skin === 7 ? b.bounce : b.skin === 12 && colors.length > 1 ? colors[(near(0) === 1 ? 0 : 1) ^ i ? 0 : 1] : b[k]); c.multiplyScalar((b.skin === 3 ? 1 : 1 - 0.5 * dusk) / Math.max(0.3, c.r, c.g, c.b)) }) })
    underfoot.value = sides.map(b => high && b?.skin === 16 ? 0.5 + 0.12 * dusk : 0); shine()
    const same = sides[0] && sides[0] === sides[1], moves = b => pooled(b) || b?.skin === 7 || b?.skin === 9 || b?.skin > 14 && b.skin !== 24; alive = opt.moving === 'on' && !calm && (mode === 'hall' ? camps.map(c => BOARDS[c.id]) : sides).some(moves); sheer = high ? sides.filter(b => b?.skin === 10).length / 2 : 0; wet = sides.some(b => pooled(b) || b?.skin === 15 || b?.skin > 17 && b.skin !== 24); dancing = sides.some(b => b?.skin === 16 || b?.skin === 20 || pooled(b)); splash.visible = sides.some(pooled) && alive; { const was = pools3.join(); pools3 = sides.map(pooled); if (was !== pools3.join()) for (const p of pieces.values()) p.awake = true }
    page.value.set(LOOK.back); up1.copy(zenith[0]).lerp(zenith[1], dusk); sky.value.set(up1.r, up1.g, up1.b, 1 / gl.domElement.height)
    if (classic() && colors.length > 1) teams.value.forEach((c, i) => c.set(colors[near(0) === i ? 0 : 1]))
    else if (mode === 'hall' && pitched) teams.value.forEach((c, i) => { const p = crowd.find(p => p.team === 1 - i); if (p) c.set(colors[p.s]) })
    sun.intensity = LOOK.sun; scene.environmentIntensity = LOOK.sky
    spots.material.color.set(LOOK.shade); under1.material.color.set(LOOK.shade); stone.color.set(LOOK.stone); light.tile.value.set(LOOK.tile); light.tile2.value.set(LOOK.tile2); light.gain.value.set(...LOOK.gain); scene.background.set(mode === 'hall' ? LOOK.page : LOOK.back)
    turfUse.night1.value = dusk; turfUse.thick.value = { thick: 1, normal: phone ? 1 : 1.18, thin: 1.4 }[opt.grass]; duck?.sides(sides.map(b => b?.skin === 3)); lawns = sides.map(b => b?.skin === 15); towns = sides.map(b => b?.skin === 17); rios = sides.map(b => b?.skin === 18); sakuras = sides.map(b => b?.skin === 19); swamps = sides.map(b => b?.skin === 25); canyons = sides.map(b => b?.skin === 26); flame.uniforms.dusk1.value = dusk; halo.opacity = 0.16 + 0.5 * dusk; const green = [...sides, ...camps.map(c => BOARDS[c.id])].find(b => b?.skin === 15); if (green) { turfUse.ground.value = photo(green.real[0][0]) || null; turfUse.grain1.value = green.real[0][2] }; if (green) ['light', 'dark'].forEach((k, i) => turfUse.pal.value[i].set(green[k]).multiplyScalar(1 - 0.5 * dusk))
    if (classic()) sides.forEach((b, half) => { for (const o of props(b?.skin, half)) if (o.parent !== world) world.add(o) })
    for (const o of world.children) { const u = o.userData; if (u.extra === 'lawn') { o.visible = lawns[u.half]; o.geometry.instanceCount = Math.round(o.geometry.userData.all * GRASS[opt.grass]) } else if (u.extra === 'town') o.visible = towns[u.half]; else if (u.extra === 'rio') o.visible = rios[u.half]; else if (u.extra === 'temple') o.visible = sakuras[u.half]; else if (u.extra === 'swamp') o.visible = swamps[u.half]; else if (u.extra === 'canyon') o.visible = canyons[u.half]; else if (u.extra === 'petals') o.visible = sakuras[u.half] && alive; else if (u.extra === 'rain') o.visible = towns[u.half] && alive }
    for (const o of world.children) if (o.userData.look) {
      const b = sides[o.userData.half]; if (o.userData.skin) o.material.userData.own.room.value.set(4, BEND, b && !same ? o.userData.half ? 1 : -1 : 0, 0)
      put_on(o, b)
    }
    for (const c of camps) c.box?.children.forEach(o => { if (o.userData.look) put_on(o, BOARDS[c.id]); else if (o.userData.extra === 'lawn') o.geometry.instanceCount = Math.round(o.geometry.userData.all * GRASS[opt.grass]) })
    shade(); dirty = true
  }
  function put_on(o, b) { // gives a light, dark or frame part the surface of a board
    const l = o.userData.look === 'frame' && o.userData.mini && b?.rail ? 'rail' : o.userData.look, m = o.material, plain = !b || b === BOARDS.slate; m.color.set((plain ? LOOK[l] : b[l]) || '#888888'); if (!plain) m.color.multiplyScalar(1 - 0.5 * dusk)
    if (l === 'rail') { o.visible = !!b?.rail && (o.userData.mini || o.userData.kind === railKind(b)); if (!b?.rail) return true }
    if (l === 'frame' && o.userData.half !== undefined) o.visible = b?.skin !== 26 // the canyon rim stands on its own
    if (o.userData.skin) {
      const r = b?.real?.[['light', 'dark', 'frame', 'rail'].indexOf(l)], t = r && photo(r[0]), own = m.userData.own, was = o.userData.skin.value; o.userData.skin.value = r ? t ? b.skin === 4 || b.skin === 6 || b.skin === 7 || b.skin === 9 || b.skin === 13 || b.skin > 15 || ((pooled(b) || b.skin > 14) && l !== 'frame' && l !== 'rail') ? b.skin : 11 : 0 : b && (l !== 'frame' || b.skin === 10 || b.skin === 12 || b.skin === 13 || b.skin > 21) ? b.skin : 0
      if (was !== o.userData.skin.value) m.needsUpdate = true
      if (b.skin === 20) own.waves.value = ticker()
      if (b.skin === 9) { own.web.value = photo('heat') || null; own.waves.value = photo('torch') || null }
      if (b.skin === 17) { own.waves.value = photo('stonemap') || null; own.web.value = photo('moss') || null }
      if (b.skin === 19 && l === 'frame') { wallmap.value = t; if (r) wallsize.value = r[2] }
      if (b.skin === 19 && l !== 'frame') own.waves.value = photo('walnut')
      if (pooled(b)) { own.web.value = nets(); own.waves.value = photo(b.skin === 3 ? 'splash' : 'waves') }
      if (b.skin === 25 && (l === 'frame' || l === 'rail')) own.web.value = photo('moss') || null // the bank: moss on peat
      if (b.skin === 27) { own.web.value = photo('scenes') || null; own.waves.value = photo('waves') || null } // the engraving, and the waves in the shell
      if (b.skin === 26) { own.web.value = photo('redsand') || null; own.waves.value = photo('sand') || null }
      if (t) { own.inlay.value.set(b.inlay || 0); own.vary.value = b.vary || 1; own.scan.value = t; own.real.value.set(r[1], r[2], r[3], r[4]) }
      if (b) ['light', 'dark'].forEach((k, i) => { own.pal.value[i].set(b[k]).multiplyScalar(1 - 0.5 * dusk) })
    }
    if (l === 'frame') { m.metalness = b?.metal || 0; m.roughness = b?.metal > 0.2 ? 0.32 : 0.5 }
    return !(b?.real || []).some(r => r && !scans[r[0]]) && (b?.skin !== 19 || !!scans.walnut) && (b?.skin !== 17 || !!scans.stonemap) && (b?.skin !== 26 || !!scans.redsand && !!scans.sand) && (b?.skin !== 27 || !!scans.waves && !!scans.scenes) && (b?.skin !== 9 || !!scans.heat && !!scans.torch) && (!pooled(b) || !!net && !!scans[b.skin === 3 ? 'splash' : 'waves'])
  }
  const setDark = (on, atOnce) => { night = on; if (!board || calm || atOnce) { dusk = +on; fade = null; paint() } else fade = { from: dusk, t: performance.now() }; dirty = true }
  function blendIn(now) { const k = Math.min(1, Math.max(0, now - fade.t) / 610); dusk = fade.from + (+night - fade.from) * (0.5 - 0.5 * Math.cos(Math.PI * k)); if (k === 1) fade = null; paint() } // in step with the page around it
  // A surface is made ready out of sight: its pictures are loaded and its program is compiled while the game runs on. Only then does the board change
  const readied = new Map(), ready = new Set()
  const warm = id => {
    if (!BOARDS[id]) return Promise.resolve(); if (readied.has(id)) return readied.get(id)
    const job = (async () => {
      const b = BOARDS[id], names = (b.real || []).filter(Boolean).map(r => r[0]); if (pooled(b)) names.push(b.skin === 3 ? 'splash' : 'waves'); if (b.skin === 19) names.push('walnut'); if (b.skin === 17) names.push('stonemap', 'moss'); if (b.skin === 26) names.push('redsand', 'sand'); if (b.skin === 27) names.push('waves', 'scenes'); if (b.skin === 9) names.push('heat', 'torch'); names.forEach(photo); if (pooled(b)) nets(); await Promise.all(names.map(n => loads[n]).concat(pooled(b) ? loads.net : []))
      const g = new T.Group(); ['light', 'dark', 'frame'].forEach((look, deep) => { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(new T.PlaneGeometry(1, 1), mat); o.receiveShadow = true; o.userData = { look, skin }; put_on(o, b); g.add(o) })
      for (const n of names) if (scans[n]) { gl.initTexture(scans[n]); await new Promise(k => setTimeout(k)) }
      if (b.skin === 19) { while (!shape('wall')) await pause(); while (!shape('tree')) await pause() }
      for (const half of [0, 1]) { await pause(); for (const o of props(b.skin, half)) if (half) { const c = o.clone(); c.visible = true; g.add(c) } }
      await (opt.pieces === 'on' ? both(g) : gl.compileAsync(g, cam, scene)); ready.add(id); return g // kept, so the program is kept. Both: the pieces mirror the board, and that is a program of its own
    })().catch(() => { ready.add(id) })
    readied.set(id, job); return job
  }
  let want = ''
  const setBoards = (b, swap = f => f()) => { const now = b.join(); if (now === want) return; want = now; const go = () => { if (want === now && halves.join() !== now) swap(() => { halves = b; paint() }) }; if (b.every(i => ready.has(i))) go(); else Promise.all(b.map(warm)).then(go) }
  // the surface of the special boards: 3 water, 4 cut crystal, 6 ice, 7 basalt with glowing cracks, 9 a satellite, 10 glass table, 12 neon, 13 jade, 11 a photographed surface
  const scans = {}, loads = {}
  const photo = name => { // loaded when a board first needs it
    if (scans[name] === undefined) { scans[name] = null; loads[name] = fetch(new URL('./scans/' + name + '.webp', import.meta.url)).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: name === 'stonemap' ? 'none' : 'default' })).then(b => { const t = new T.Texture(b); t.colorSpace = name === 'stonemap' ? T.NoColorSpace : T.SRGBColorSpace; // stonemap holds numbers, not colours
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; scans[name] = t; paint() }).catch(() => {}) }
    return scans[name]
  }
  let tape = null; const ticker = () => { if (!tape) { const d = new Uint8Array(TAPE * 14); write(d, 0, idle); tape = new T.DataTexture(d, TAPE, 14, T.RedFormat); tape.needsUpdate = true } return tape }
  const tape1 = { value: new T.Vector3(idle.length, 1, 0) }, tape2 = { value: new T.Vector3(0, 0, 0) }; let line1 = null // tape1: length of both texts, how far the line has moved. tape2: how far the line has opened from the middle, and closed again; where its first letter stands
  const speak = (text, weight = 1) => { if (!halves.includes('helmets') || !alive) return; const now = performance.now(); if (line1 && weight < line1.weight && now - line1.t < line1.life * 1000) return
    const c = columns(text), long = Math.min(TAPE, c.length + 40); write(ticker().image.data, 1, c); tape.needsUpdate = true; line1 = { t: now, weight, life: Math.min(8.5, Math.max(4.5, 1.6 + c.length / 26)) }; tape1.value.set(idle.length, long, 0); tape2.value.set(0, 0, Math.round(c.length / 2)) }
  const talk = now => { if (!line1) return; const t = (now - line1.t) / 1000; tape1.value.z = Math.floor(Math.max(0, t - 1.6) * 13); tape2.value.x = t * 800; tape2.value.y = Math.max(0, t - line1.life) * 800; if (tape2.value.y > 1100) { line1 = null; tape2.value.set(0, 0, 0) } }
  let net = null, light1 = null // the light on the floor of a pool and the foam on top, see water.js
  function nets() {
    if (net === null) { net = false; loads.net = fetch(new URL('./scans/foam.webp', import.meta.url)).then(r => r.blob()).then(createImageBitmap).then(b => { const t = new T.Texture(b); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; light1 = createLight(gl, t, phone); return light1.ready }).then(() => { light1.tick(clockwork.value, opt.water); net = light1.texture; paint() }).catch(() => {}) }
    return net || null
  }
  const clockwork = { value: 0 }, heat = { value: new T.Vector3() } // heat: where a flare is about to come out, and how strongly it glows
  // where the pieces stand, for the foam around them: one number for each square
  const feet = new Uint8Array(64), feetMap = new T.DataTexture(feet, 8, 8, T.RedFormat), stood = new Float32Array(64)
  const sand = sandbox(), sandHalf = new Uint16Array(SANDN * SANDN), printMap = new T.DataTexture(sandHalf, SANDN, SANDN, T.RedFormat, T.HalfFloatType); printMap.magFilter = printMap.minFilter = T.LinearFilter; let standing = new Map(), sandAt = 0, aged = 0
  const WEIGHT = { p: 0.6, n: 0.75, b: 0.75, r: 0.9, q: 0.9, k: 1 }, soles = {} // how many cm a piece sinks in: it is small and light, so only a shallow bed the size of its own foot
  const sole = k => soles[k] ??= (() => { const p = shapes[k]?.attributes.position; let r = 0; if (p) for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.05) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return r || 0.3 })()
  function printing() { // pieces press into the sand; what they leave behind stays for a while
    const now = clockwork.value, dt = Math.min(0.05, Math.max(0, now - sandAt)); sandAt = now; const here = new Map(); for (const p of everyone()) if (p.mesh.position.y < 0.06) { const { x, z } = p.mesh.position; if (rios[z > 0 ? 1 : 0]) here.set(Math.round(x * 20) + ',' + Math.round(z * 20), [x, z, p.k]) }
    if (standing.size > 2 && here.size && ![...here.keys()].some(k => standing.has(k))) sand.clear() // another game
    for (const [k, [x, z]] of standing) if (!here.has(k)) sand.lift(x, z, 0.4); for (const [k, [x, z, t]] of here) if (!standing.has(k)) sand.press(x, z, sole(t) * 0.98, WEIGHT[t] || 0.75); standing = here
    let box = sand.step(dt || 0.016); aged += dt; if (aged > 1) { if (sand.old(aged)) box = [0, 0, SANDN - 1, SANDN - 1]; aged = 0 }
    if (box) { for (let j = box[1]; j <= box[3]; j++) for (let i = box[0]; i <= box[2]; i++) sandHalf[j * SANDN + i] = T.DataUtils.toHalfFloat(sand.h[j * SANDN + i]); printMap.needsUpdate = true } }
  let lawns = [false, false], towns = [false, false], rios = [false, false], sakuras = [false, false], swamps = [false, false], canyons = [false, false]
  const { lawnTile, turfUse, painted, paintMap, props, patch, shape, stash, halo, flame, wallmap, wallsize, breeze, hover } = createScenery({ phone, clockwork, feetMap, opening, soft, grain })
  const overLawn = i => lawns[board.cells[i].mid[1] > 0 ? 1 : 0] ? 0.12 : 0 // marks lie on the tips of the grass, not under it
  function brush(list) { painted.fill(0); const c = new T.Color(); for (const [i, color, k] of list) { const [x, z] = board.cells[i].mid, n = ((Math.floor(z) + 4) * 8 + Math.floor(x) + 4) * 4; if (n < 0 || n > 252) continue; c.set(color); painted.set([c.r * 255, c.g * 255, c.b * 255, Math.max(painted[n + 3], k * 255)], n) } paintMap.needsUpdate = true } // the blades of a marked square take its colour
  let sheer = 0, pools3 = [false, false] // which half, far and near, is a pool
  const sunk = (x, z) => (pools3[0] || pools3[1]) && Math.max(Math.abs(x), Math.abs(z)) < 4 ? 0.034 * (() => { const k = Math.min(1, Math.max(0, (z + 0.3) / 0.6)); return pools3[0] * (1 - k) + pools3[1] * k })() * (swamps[z > 0 ? 1 : 0] ? Math.min(1, Math.max(0, 0.5 - 1.5 * Math.sin(x * Math.PI) * Math.sin(z * Math.PI))) : 1) : 0 // on the swamp only the dark squares are water
  function wade() {
    const here = new Set(); for (const p of everyone()) if (p.mesh.position.y < 0.12) here.add(p.cell)
    let moved = false; for (let i = 0; i < 64; i++) { stood[i] += ((here.has(i) ? 1 : 0) - stood[i]) * per(0.1); const v = Math.round(stood[i] * 255); if (v !== feet[i]) { feet[i] = v; moved = true } }
    if (moved) feetMap.needsUpdate = true
  }
  // the Disco floor: where the last three pieces came down, and how many seconds ago
  const beats = [0, 1, 2].map(() => new T.Vector3(0, 0, -1)), landed = { value: beats.map(() => new T.Color()) }, struckAt = [0, 0, 0]; const soaked = [0, 0, 0]; let dancing = false, turnBeat = 0
  const beat = (x, z, color) => { if (!dancing || !alive) return; landed.value[turnBeat].copy(color); soaked[turnBeat] = +pools3[z > 0 ? 1 : 0]; beats[turnBeat].set(x, z, 0); struckAt[turnBeat] = performance.now(); turnBeat = (turnBeat + 1) % 3 }
  const partyShot = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }), partyRoom = new T.Scene(); party.value = partyShot.texture
  { const o = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, uniforms: { tick: clockwork, beats: { value: beats }, landed }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform float tick; uniform vec3 beats[3], landed[3];\n${NOISE}void main() { vec2 square = floor(gl_FragCoord.xy) - 4.0, tile = square + 0.5; float hit = 0.0; vec3 wave = vec3(0.0); ${DANCE}
    gl_FragColor = vec4(mix(GLOW(HUE(tile)), wave * 1.3, hit * 0.85) * mix(1.0, 0.16, mod(square.x + square.y, 2.0)), 1.0); }` })); o.frustumCulled = false; partyRoom.add(o) }
  const shine = () => { if (!underfoot.value[0] && !underfoot.value[1]) return; gl.setRenderTarget(partyShot); gl.render(partyRoom, cam); gl.setRenderTarget(null) }
  const pulse = now => beats.forEach((b, i) => { if (b.z >= 0) { b.z = Math.max(0, (now - struckAt[i]) / 1000); if (b.z > 4) b.z = -1 } })
  const splash = (() => { // drops thrown up in a ring; the graphics card moves them
    const N = 32, g = new T.InstancedBufferGeometry(), ball = new T.IcosahedronGeometry(1, 1), plot = new Float32Array(N * 3 * 4); g.setAttribute('position', ball.getAttribute('position')); for (let i = 0; i < N * 3; i++) plot.set([i % 3, (i / 3 | 0) / N * 6.283 + Math.random() * 0.25, Math.random(), Math.random()], i * 4)
    g.setAttribute('plot', new T.InstancedBufferAttribute(plot, 4)); g.instanceCount = N * 3
    const o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, uniforms: { beats: { value: beats }, soaked: { value: soaked }, page }, vertexShader: `attribute vec4 plot; uniform vec3 beats[3]; uniform float soaked[3]; varying float vLight, vAlpha; void main() { int i = int(plot.x + 0.5); vec3 b = beats[i]; float t = b.z, up = 1.15 + 1.25 * plot.z, out1 = 0.35 + 0.5 * plot.w, high = up * t - 4.6 * t * t, on = step(0.0, t) * step(0.0, high + 0.02) * soaked[i]; vec2 dir = vec2(cos(plot.y), sin(plot.y));
      vec3 at = vec3(b.x, 0.0, b.y) + vec3(dir.x, 0.0, dir.y) * (0.3 + out1 * t) + vec3(0.0, high, 0.0), p = position * (0.011 + 0.017 * plot.w * plot.w) * on; p.y *= 1.0 + 0.5 * abs(up - 9.2 * t); vLight = 0.5 + 0.5 * position.y; vAlpha = 0.9 * on; gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0); }`,
      fragmentShader: 'uniform vec3 page; varying float vLight, vAlpha; void main() { gl_FragColor = vec4(mix(vec3(0.42, 0.74, 0.95), vec3(0.96, 1.0, 1.0), vLight) * mix(0.8, 1.0, smoothstep(0.02, 0.7, page.r)), vAlpha); }' })); o.frustumCulled = false; o.visible = false; o.raycast = () => {}; scene.add(o); return o })()
  const dressed = surfaces(mirrored, { fine, grain, tick: clockwork, teams, page, sky, heat, party, tape1, tape2, beats: { value: beats }, landed, feet: { value: feetMap }, prints: { value: printMap } })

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
  // ---------- a pawn reaches the far end: it rises and bursts, the board goes soft, four pieces pop out of it, and the one you pick flies down to the square ----------
  const RISE = { fly: 300, wait: 40, up: 420, high: 1.35, soft: 280, pop: 380, gap: 55, drop: 320, gone: 170 }
  let choice = null
  function choose(id, to, done) { // done(kind), or done(null) when you want to do something else with your move
    const p = pieces.get(id); if (!p || choice) return
    const [x, z] = board.cells[to].mid, taken = [...pieces.values()].find(o => o !== p && o.cell === to)
    if (p === grabbed) grabbed = null
    p.move = null; p.want = 0; p.up = { t: performance.now(), x: p.x0, y: p.y0, z: p.z0, tx: x, tz: z, high: taken ? TALL[taken.k] + 0.05 : 0 }
    choice = { p, x, z, done, t0: 0, end: 0, pick: -1, over: -1, items: [], mat: null }; mouse('default'); dirty = true
  }
  function openChoice(now) {
    const c = choice, { room, eye } = pawnRoom([]), wide = 3.75, tall = 2 * Math.tan(10 * Math.PI / 180)
    c.room = room; c.eye = eye; c.mat = candy(colors[c.p.s]); eye.fov = 20; eye.far = 200
    c.frame = () => { eye.aspect = rect.width / rect.height; const d = Math.max(1 / (tall * 0.3), wide / (tall * eye.aspect * 0.92)); eye.position.set(0, 0.62 + d * 0.3, d * 0.954); eye.lookAt(0, 0.62, 0); eye.updateProjectionMatrix(); eye.updateMatrixWorld() }
    c.frame(); c.born = onto(c, c.p.x0, c.p.y0 + 0.4, c.p.z0)
    c.items = ['q', 'r', 'b', 'n'].map((k, i) => { const m = new T.Mesh(shapes[k], c.mat); m.scale.setScalar(0.001); room.add(m); return { k, m, x: (i - 1.5) * 0.95, h: 0, spin: 0 } }); c.t0 = now
  }
  const onto = (c, x, y, z) => { // where a spot on the board is, seen from the four pieces
    const v = spot.set(x, y, z).project(cam), dir = new T.Vector3(v.x, v.y, 0.5).unproject(c.eye).sub(c.eye.position).normalize(), n = c.eye.getWorldDirection(new T.Vector3()), far1 = n.dot(new T.Vector3(0, 0.62, 0).sub(c.eye.position)) / n.dot(dir); return dir.multiplyScalar(far1).add(c.eye.position)
  }
  function aimed(e) { // which of the four is under the pointer: the whole column counts, not only the piece
    const c = choice; if (!c?.t0) return -1; let best = -1, near = 1e9
    c.items.forEach((o, i) => { const v = new T.Vector3(o.x, 0, 0).project(c.eye), w = new T.Vector3(o.x + 0.475, 0, 0).project(c.eye), top = new T.Vector3(o.x, 1.75, 0).project(c.eye), X = (e.clientX - rect.left) / rect.width * 2 - 1, Y = 1 - (e.clientY - rect.top) / rect.height * 2, d = Math.abs(X - v.x); if (d < w.x - v.x && Y > v.y - 0.12 && Y < top.y && d < near) { near = d; best = i } }); return best
  }
  function chosen(i) { // a number: that piece. Nothing: back to where it was
    const c = choice, now = performance.now(); if (!c || c.end) return
    if (i >= 0) { if (!c.t0 || now - c.t0 < 200) return; c.end = now; c.pick = i; c.p.up.picked = true; on.rise?.(0); c.done(c.items[i].k) } else { unchoose(); c.done(null) }
  }
  function unchoose() { // the pawn stands on its old square again
    const c = choice; if (!c || c.end) return; const now = performance.now(), p = c.p
    if (c.t0) { c.end = now; home(p, now) } else { choice = null; p.up = null; p.spin = 0; jump(p, p.x, p.z, now, true) } dirty = true
  }
  const home = (p, now) => { p.up = null; p.spin = 0; p.x0 = p.x; p.z0 = p.z; p.y0 = 0; p.born = now; p.awake = true }
  function rising(p, now) { // the way up. Returns where the pawn is, and how big
    const u = p.up, t = now - u.t, a = Math.min(1, t / RISE.fly), b = Math.min(1, Math.max(0, (t - RISE.fly - RISE.wait) / RISE.up)), e = b * b
    if (a === 1 && !u.down) { u.down = true; if (!u.high) { on.sound('land', 'p'); land(p) } }
    if (b === 1 && !u.out) { u.out = true; puff(colors[p.s], u.tx, u.high + RISE.high + 0.4, u.tz, 34); on.pop?.(1); p.x0 = u.tx; p.z0 = u.tz; p.y0 = u.high + RISE.high; if (choice?.p === p) openChoice(now) }
    p.spin = u.out ? 0 : e * 9
    return [mix(u.x, u.tx, a), mix(u.y, u.high, a) + 4 * a * (1 - a) * 0.42 + RISE.high * e, mix(u.z, u.tz, a), u.out ? 0.001 : 1 + 0.3 * e]
  }
  function choosing(now) { // moves the four pieces; true while there is something to see
    const c = choice; if (!c.t0) return
    const dt = Math.min(0.05, (now - (c.was || now)) / 1000); c.was = now; c.frame()
    const goal = c.pick >= 0 ? onto(c, c.x, 0, c.z) : null
    c.items.forEach((o, i) => {
      const u = Math.min(1, Math.max(0, (now - c.t0 - i * RISE.gap) / RISE.pop)), v = u - 1, e = calm ? 1 : 1 + 2.7 * v * v * v + 1.7 * v * v, on1 = !c.end && c.over === i
      if (u > 0 && !o.rung) { o.rung = true; on.rise?.(i, 0.45) }
      o.h += ((on1 || c.pick === i ? 1 : 0) - o.h) * (1 - Math.exp(-dt * 14)); if (on1) o.spin += dt * 2.4; else o.spin += (Math.round(o.spin / 6.28318) * 6.28318 - o.spin) * (1 - Math.exp(-dt * 7))
      let s = u > 0 ? Math.max(0.001, e) * (1 + 0.16 * o.h) : 0.001; o.m.position.set(mix(c.born.x, o.x, e), mix(c.born.y, 0, e), mix(c.born.z, 0, e))
      if (c.end) { const t = now - c.end
        if (i !== c.pick) { const g = Math.min(1, t / RISE.gone); s *= Math.max(0.001, 1 - g * g) }
        else { const g = Math.min(1, t / RISE.drop), f = g * g, foot = goal, head = onto(c, c.x, 1, c.z), size = head.distanceTo(foot) / 0.93; o.m.position.lerp(foot, f); o.m.position.y += 0.35 * 4 * g * (1 - g) * (1 - g); s = mix(s, size, f); if (g === 1) s = 0.001 } }
      o.m.scale.setScalar(s); o.m.rotation.y = 0.42 + o.spin
    })
    if (c.end && now - c.end > RISE.drop + 20) { c.mat.dispose(); choice = null }
    dirty = true
  }
  const haze = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }))
  function chooseShot(now) { // the board out of focus, the four pieces sharp in front of it
    const c = choice, k = Math.min(1, (now - c.t0) / RISE.soft) * (c.end ? Math.max(0, 1 - (now - c.end) / RISE.drop) : 1), due = gl.shadowMap.needsUpdate, auto = gl.autoClear
    gl.render(scene, cam); frames(); gl.copyFramebufferToTexture(shot); gl.shadowMap.needsUpdate = false
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 4), b = Math.ceil(h / 4), wide1 = k * h / 1000, u = soften.uniforms.px.value; if (haze[0].width !== a || haze[0].height !== b) haze.forEach(t => t.setSize(a, b))
    let from = shot; for (const r of [0.8, 1.9]) { u.set(r * wide1 / a, 0); pass(soften, from, haze[1]); u.set(0, r * wide1 / b); pass(soften, haze[1].texture, haze[0]); from = haze[0].texture }
    wash(shot, 1, sumUp); wash(haze[0].texture, Math.min(1, k * 4), sumUp)
    finished() ? polish(sumUp.texture) : wash(sumUp.texture, 1, null)
    gl.autoClear = false; gl.clearDepth(); gl.render(c.room, c.eye); gl.autoClear = auto; gl.shadowMap.needsUpdate = due
  }
  let struck = [] // effects playing now
  function hitWith(kind, x, z, big, at = performance.now(), by) { const s = strike(kind, x, z, big, by); s.at = at; s.group.visible = false; (isKit(kind) ? late : strikes).add(s.group); struck.push(s); dirty = true; return s }
  function playing(now) { for (const s of [...struck]) { const t = (now - s.at) / 1000; if (t < 0) continue; s.group.visible = true; if (!s.tick(t)) { s.end(); struck = struck.filter(x => x !== s) } dirty = true } }
  const crossed = (game, x, z) => { const l = game.last; if (!l || game.at[l.to]?.k === 'n') return false; const [a, b] = board.cells[l.from].mid, [c, d] = board.cells[l.to].mid, k = Math.min(1, Math.max(0, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - (c - a) * k, z - b - (d - b) * k) < 0.6 } // does the last move pass here?
  function stand(p, x, z, game) { // the coach goes to the free square nearest to there
    const taken = new Set([...pieces.values()].map(q => q.cell)), to = board.cells.map((c, i) => [Math.hypot(c.mid[0] - x, c.mid[1] - z), i]).filter(([, i]) => !taken.has(i) && !(game && crossed(game, ...board.cells[i].mid))).sort((a, b) => a[0] - b[0])[0]; if (!to) return guest(null)
    p.cell = to[1]; [p.x, p.z] = board.cells[p.cell].mid; jump(p, p.x, p.z, performance.now(), !game); if (game) p.move.t -= FEEL.crouch; dirty = true // no time to crouch: the piece is already coming
  }
  function setGame(game, instant, effect, gift) { // effect: what the player who just moved plays when taking; gift: { id, open } falls out of the taken piece
    const now = performance.now(), seen = new Set()
    instant ||= calm
    if (!game.over && ended === true) { ended = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0); unhand(); for (const p of pieces.values()) { p.burst = p.swell = p.joy = 0; p.awake = true } }
    let hitAt = now, mover = null
    last = game.last
    game.at.forEach((q, i) => {
      if (!q) return
      seen.add(q.id)
      const [x, z] = board.cells[i].mid
      let p = pieces.get(q.id)
      if (!p) {
        p = { id: q.id, mesh: new T.Mesh(shapes[q.k], mats[q.s]), k: q.k, s: q.s, cell: i, x, z, x0: x, y0: 0, z0: z, sq: 0, sv: 0, lift: 0, lv: 0, want: 0, tx: 0, tz: 0, face: facing(q.s) }
        p.mesh.castShadow = p.mesh.receiveShadow = true; p.mesh.position.set(x, 0, z); p.mesh.rotation.y = p.face
        pieces.set(q.id, p); army.add(p.mesh); if (!instant && mode !== 'hall') p.born = now
      }
      const off = Math.hypot(p.x0 - x, p.z0 - z)
      const picked = p.up?.picked; if (picked && p.cell === i) home(p, now) // the move did not count
      if (p.cell !== i) {
        p.cell = i; p.x = x; p.z = z
        if (p.up) { p.up = null; p.spin = 0; p.x0 = x; p.z0 = z; p.y0 = 0; p.awake = true; if (picked) { p.hide = now + RISE.drop; if (game.last?.to === i) { hitAt = p.hide - 45; mover = null } } } else if (instant) { p.x0 = x; p.z0 = z; p.y0 = 0; p.move = null; p.warp = 0; p.awake = true } else if (game.last?.bent === 'blink' && game.last.to === i) { p.warp = now + 120; hitAt = now + 420; hitWith('hole', p.x0, p.z0, 0, now) } else { const end = jump(p, x, z, now, p === grabbed || p.dropped); if (game.last?.to === i) { hitAt = end - 45; mover = p } }
        p.dropped = false; p.want = 0
      } else if (!p.move && !p.warp && !p.up && p !== grabbed && off > 0.01) jump(p, x, z, now, true) // put back after a refused drop
      if (p.k !== q.k) { p.k = q.k; if (instant) { p.swap = 0; p.mesh.geometry = shapes[p.k] } else p.swap = p.hide || (p.move ? p.move.t + p.move.ms : now) }
      if (p.burst) {} else if (game.alive[q.s]) { p.mesh.material = mats[q.s]; p.stone = 0 } else if (p.mesh.material !== stone && !p.stone) {
        const k = game.at.findIndex(r => r?.k === 'k' && r.s === q.s), c = board.cells[k >= 0 ? k : board.home[q.s][4]].mid
        p.stone = instant ? 1 : hitAt + 160 + Math.hypot(c[0] - x, c[1] - z) * FEEL.wave
      }
    })
    if (coach && !coach.gone && coach !== grabbed && (game.at[coach.cell] || crossed(game, coach.x, coach.z))) stand(coach, coach.x, coach.z, game)
    for (const [id, p] of pieces) if (!seen.has(id)) {
      pieces.delete(id); p.ring?.removeFromParent()
      const l = game.last && [board.cells[game.last.from].mid, board.cells[game.last.to].mid], d = l ? Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) || 1 : 1
      if (mover?.move) mover.move.mute = true // the capture makes the sound
      if (instant || !l) p.mesh.removeFromParent()
      else fading.push({ mesh: p.mesh, t: hitAt, x: p.x, z: p.z, late: p.move && { t: now, x: p.x0, y: p.y0, z: p.z0 }, dx: (l[1][0] - l[0][0]) / d, dz: (l[1][1] - l[0][1]) / d, k: p.k, s: p.s, color: p.mesh.material.userData.look || p.mesh.material.color, by: colors[game.at[game.last?.to]?.s], how: effect, gift })
    }
    dirty = true
  }
  function recolor(list) { // same board, new colours
    colors = list; list.forEach((c, i) => { const look = DREAMY.includes(c) || METALS[c] ? c : undefined; if (mats[i].userData.look !== look) { const old = mats[i], now = mats[i] = candy(c); for (const p of pieces.values()) if (p.mesh.material === old) p.mesh.material = now; old.dispose() } else if (!look) mats[i].color.set(c) }); if (classic()) paint(); if (own >= 0) ringMat.color.set(colors[own]); dirty = true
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
  const rain = [new T.Mesh(layer(new T.PlaneGeometry(1, 1), MANY), ink(true)), new T.Mesh(layer(few(SHAPES.p), MINIS), ink(true, true))]
  for (const o of [paper, ...rain]) { o.frustumCulled = false; o.raycast = () => {}; Object.defineProperty(o, 'visible', { get: () => o.geometry.instanceCount > 0, set() {} }) }
  let ended = false, endAt = 0, last = null
  const hot = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  async function prepare() { if (prepared === quality) return; prepared = quality; while (!open) await pause(); while (!bodyOf('duel', true)) await pause(); await warm('slate') // the board of a match comes first. Then it builds the drawing programs of everything that can turn up in a match ahead of time, so nothing stalls when it first shows
    const g = new T.Group(), fx = { cut: { value: 0 }, flash: { value: 0 }, glow: { value: new T.Color('#fff') } }
    const dot = new T.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 2, height: 2 })), word = o => new T.Sprite(new T.SpriteMaterial({ map: dot, depthTest: false, depthWrite: false, toneMapped: false, ...o })); dot.colorSpace = T.SRGBColorSpace
    g.add(new T.Mesh(inside.geometry, inside.material), new T.Mesh(outline.geometry, line), word({ transparent: true }), word(), new T.Mesh(SHAPES.p, hot), new T.Mesh(SHAPES.p, candy(colors[0], fx)), new T.InstancedMesh(chip, new T.MeshStandardMaterial({ roughness: 0.4 }), 1), new T.Mesh(chip, new T.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false })), crownMesh(), goal.clone(), makeCoach(), new T.Mesh(signs['!'][0], glaze['!']), tag.ready().clone())
    g.add(new T.Mesh(SHAPES.p, stone), new T.Mesh(paperShape, paper.material), ...rain.map(r => new T.Mesh(r.geometry, r.material)), ...[...DREAMY, Object.keys(METALS)[0]].map(c => new T.Mesh(SHAPES.p, candy(c)))) // the end of a match, and the special colours
    g.traverse(o => { o.visible = true; if (o.isMesh) o.castShadow = o.receiveShadow = true }); for (const o of [...g.children]) { const few1 = new T.Group(); few1.add(o); await both(few1); await breath() }
    const { room, eye } = pawnRoom(DREAMY.map(c => new T.Mesh(SHAPES.p, candy(c))))
    await rehearse(() => gl.render(room, eye))
  }
  let prepared = ''
  const any = (a, b) => a + Math.random() * (b - a)
  function bit(o, shape = paperShape) { // o: x y z, vx vy vz, t (ms), life, drag, g, a (size), sway, color
    const i = shape.instanceCount; if (i >= (shape.most || MANY)) return
    const A = shape.attributes, u = new T.Vector3(any(-1, 1), any(-1, 1), any(-1, 1)).setLength(o.a), c = tone.set(o.color)
    A.from.setXYZ(i, o.x, o.y, o.z); A.push.setXYZW(i, o.vx, o.vy, o.vz, o.drag); A.when.setXYZW(i, (o.t - endAt) / 1000, o.life, o.g, o.sway || 0); A.turn.setXYZW(i, u.x, u.y, u.z, any(3, 12)); A.ink.setXYZ(i, c.r, c.g, c.b)
    shape.instanceCount = i + 1
  }
  function cannons(inks, lead, share = 1) {
    const rich = quality === 'high'
    // two cannons beside the lower corners, then a long fall from above. Everything starts outside the picture. Near ones are big and quick, far ones small and slow
    const t = Math.tan(cam.fov * Math.PI / 360), midX = 2 * view.x / rect.width, midY = -2 * view.y / rect.height
    for (const [k, most] of [[0, (rich ? 760 : 260) * share], [1, (rich ? 80 : 30) * share]]) for (let i = 0; i < most; i++) {
      const d = 5 + 15 * Math.random() ** 0.8, h = d * t, w = h * cam.aspect, X = midX * w, Y = midY * h, shot = i % 2, side = i % 4 < 2 ? 1 : -1, slow = Math.sqrt(h), a = k ? any(0.26, 0.42) : any(0.09, 0.17), out = a * 1.5, volley = i % 3
      const color = inks[Math.floor(Math.random() * inks.length)]
      bit(shot ? { x: X + side * (w * any(1.04, 1.2) + out), y: Y - h * any(0.35, 1.05), z: -d, vx: -side * w * any(0.7, 3), vy: h * any(2.6, 5.6), vz: 0, t: endAt + lead + volley * 520 + any(0, 200), life: 9, drag: 1.7, g: slow * 2.6, a, sway: 1, color }
        : { x: X + w * any(-1.15, 1.15), y: Y + h * any(1.08, 1.4) + out, z: -d, vx: any(-0.4, 0.4), vy: -slow * any(0.3, 0.9), vz: 0, t: endAt + lead + 600 + any(0, 5200), life: 10, drag: 1.7, g: slow * any(1.7, 2.8), a, sway: 2, color }, rain[k].geometry)
    }
  }
  const written = () => { for (const g of [paperShape, ...rain.map(r => r.geometry)]) for (const k in slots) g.attributes[k].needsUpdate = true }
  function shower(color, x, z) { // a prize: paper in one colour only, first out of the spot where she popped
    if (calm) return; ended = true; endAt = performance.now(); paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0)
    const inks = color === RAINBOW ? ['#ff5a5f', '#ffcf24', '#12b168', '#10a9eb', '#8a4fe0', '#ff7ab8'] : [color]
    for (let i = 0; i < 55; i++) { const u = any(0, 6.28), w = any(0.6, 3.6); bit({ x, y: 1.7, z, vx: Math.cos(u) * w, vy: any(0.6, 5), vz: Math.sin(u) * w, t: endAt + 170, life: any(0.8, 1.7), drag: 1.3, g: 10, a: any(0.05, 0.13), color: inks[i % inks.length] }) }
    cannons(inks, 550, 0.236); written()
  }
  function puff(color, x, y, z, n) { // a small burst of paper in one colour. The big finale is never touched by it
    if (calm || ended === true) return; const now = performance.now(), inks = color === RAINBOW ? ['#ff5a5f', '#ffcf24', '#12b168', '#10a9eb', '#8a4fe0', '#ff7ab8'] : [color]
    if (!ended || now - endAt > 2600) { paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0); endAt = now } ended = 'puff'
    for (let i = 0; i < n; i++) { const u = any(0, 6.28), w = any(0.5, 2.6); bit({ x, y, z, vx: Math.cos(u) * w, vy: any(0.4, 3.6), vz: Math.sin(u) * w, t: now, life: any(0.5, 1.1), drag: 1.3, g: 10, a: any(0.05, 0.12), color: inks[i % inks.length] }) } written()
  }
  function finish(winners, instant, plain) { // armies that won. plain: no confetti, the computer beat you
    if (ended === true) return; if (ended) { paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0) }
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
      cannons([...winners.map(s => colors[s]), ...winners.map(s => colors[s]), '#ffffff', '#ffcf24', '#ff7ab8', '#10a9eb'], 1300)
    }
    written()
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
  const throwAway = b => { b.removeFromParent(); b.userData.stood?.userData.paint?.dispose(); b.userData.stood?.dispose(); b.children.forEach(m => { if (m.userData.look) m.material.dispose(); else if (m.userData.extra === 'lawn') { m.geometry.dispose(); m.material.dispose() } }) } // plants and walls keep theirs: the real boards use them too
  const both = async g => { for (const to of [null, glass]) { gl.setRenderTarget(to); let job; try { job = gl.compileAsync(g, cam, scene) } catch {} finally { gl.setRenderTarget(null) } await job; hold() } shades(g, cam, scene); await built() } // on the screen, and in the reflection: two different programs
  // a board of two by two squares, standing in the scene: squares, frame, stones and plants come from the same builders as the real board, so it can never look like another one
  const plots = new Map(), plot = kind => { if (!plots.has(kind)) { const a = 1 + W - soft1; plots.set(kind, kind === 'frame' ? slabShape([[-a, -a], [a, -a], [a, a], [-a, a]]) : kind === 'light' || kind === 'dark'
    ? merge([[-1, -1], [0, 0], [-1, 0], [0, -1]].filter(([x, z]) => (x + z) % 2 === 0 === (kind === 'dark')) /* the near left square is dark, as on every board */.map(([x, z]) => new T.ShapeGeometry(loopShape([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(p => [...p, Math.abs(p[0]) + Math.abs(p[1]) === 2 ? BEND : 0]), 0)))).rotateX(-Math.PI / 2)
    : merge([0, 1].map(half => railShape(kind, half, 1)))) } return plots.get(kind) }
  const BROAD = 1.45 // from the middle to the outside of the frame
  async function small(id, up = 0) { // up: how far its top is above the middle of it, for one that flies and so mirrors nothing
    await warm(id); const b = BOARDS[id], box = new T.Group(), stood = new T.DataTexture(new Uint8Array(64), 8, 8, T.RedFormat); stood.needsUpdate = true; box.userData.stood = stood
    for (const kind of ['light', 'dark', ...(b.skin === 26 ? [] : ['frame']), ...(b.rail ? [railKind(b)] : [])]) { const look = kind === 'light' || kind === 'dark' || kind === 'frame' ? kind : 'rail', [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), { light: 0, dark: 1 }[look] ?? 2), base = mat.onBeforeCompile, m = new T.Mesh(plot(kind), mat); mat.onBeforeCompile = p => { base(p); if (p.uniforms.feet) p.uniforms.feet = { value: stood }; if (up || look === 'frame' || look === 'rail') p.uniforms.on = { value: 0 } } // only the squares mirror who stands on them
      mat.userData.own.room.value.set(1, BEND, 0, SIMPLE.includes(b.skin) ? 1 : 0); m.userData = { look, skin, kind }; m.castShadow = m.receiveShadow = true; put_on(m, b); box.add(m) }
    for (const o of patch(b.skin, stood)) box.add(o); for (const o of box.children) o.position.y += up
    await both(box); return box
  }
  async function wrap(id) { const box = await small(id, 1 / G ** 3 / 2 + 0.05); box.scale.setScalar(1.3 / BROAD); if (wrapped) throwAway(wrapped); wrapped = box } // made before the scene starts, so nothing has to wait when she bursts
  function hand(g, x, z, at) {
    gift = { ...g, at, told: false }; if (!g.id || !wrapped) return // an effect has nothing to drop
    gift.box = wrapped; wrapped = null; gift.box.visible = false; scene.add(gift.box); gift.body = (planned || planGift(x, z))(); planned = null
  }
  let planned = null
  function planGift(x, z) { // tries the throw out in advance: it has to land face up in front of the pawn, never on it
    const up = 1 / G ** 3 / 2 + 0.05, tx = x * 0.4, tz = Math.min(2.5, z + 2.5); let best = null
    for (const go of [0.7, 0.85]) for (let spin = 4; spin <= 8; spin += 0.5) { const make = () => falling([1.3, up, 1.3], [x, 1.7, z], [(tx - x) * go, 5.6, (tz - z) * go], [spin, 0.6, 0.2]), b = make(); let r = null; for (let i = 0; i < 90 && !r?.rest; i++) r = b.tick(1 / 30)
      const off = Math.hypot(b.pos.x - tx, b.pos.z - tz) + (r.up > 0.99 && r.rest ? 0 : 99); if (!best || off < best.off) best = { off, make, x: b.pos.x, z: b.pos.z } }
    planned = best.make; planned.off = best.off; planned.gap = best.z - z; return planned
  }
  function unhand() { if (gift?.box) throwAway(gift.box); gift = null }
  function handing(now, dt) {
    const g = gift, t = (now - g.at) / 1000; if (t < 0) return; if (!g.told && t > (g.body ? 1.1 : 0.9)) { g.told = true; g.open() }
    if (!g.body || g.rest) return
    const { hit, rest } = g.body.tick(dt), grow = Math.min(1, t / 0.26); if (hit > 1) on.sound('land', hit > 3 ? 'k' : 'p')
    g.box.visible = true; g.box.position.copy(g.body.pos); g.box.quaternion.copy(g.body.rot); g.box.scale.setScalar(Math.max(0.01, 1 + 2.7 * (grow - 1) ** 3 + 1.7 * (grow - 1) ** 2)); g.rest = rest; return true // its shadow moves with it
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
    if (coach?.gone && now > coach.gone + 170) { coach.mesh.removeFromParent(); coach = null; dirty = true }
    for (const p of everyone()) {
      let flat = 0, x = p.x0, y = 0, z = p.z0, ox = p.x0, oz = p.z0, active = false
      let rise = 1
      if (p.up) { active = true; [x, y, z, rise] = rising(p, now) } else if (p.move) {
        const m = p.move, t = (now - m.t) / m.ms
        active = true
        if (t < 0) { flat = -0.2; y = m.y } // wind-up
        else if (t < 1) {
          const k = t * t * (3 - 2 * t) * 0.5 + t * 0.5 // leaves and arrives with speed, a little slower at both ends
          x = m.x + (p.x - m.x) * k; z = m.z + (p.z - m.z) * k
          y = m.y * (1 - t) + 4 * t * (1 - t) * m.up
          flat = m.up ? 0.13 * Math.abs(1 - 2 * t) : 0 // stretched while fast, round at the top
        } else { x = p.x; z = p.z; if (!p.move.mute) on.sound('land', p.k); p.move = null; land(p); beat(x, z, p.mesh.material.color) }
      } else if (p.warp) { active = true; if (now >= p.warp + 620) { x = p.x; z = p.z; ox = x; oz = z; p.warp = 0; p.born = now; on.sound('land', p.k); beat(x, z, p.mesh.material.color) } // gone here, there a moment later
      } else if (p === grabbed) { active = true; x = p.gx; z = p.gz; x = p.x0 + (x - p.x0) * Math.min(1, dt * 28); z = p.z0 + (z - p.z0) * Math.min(1, dt * 28); y = p.y0 + ((aside ? 0.6 : mode === 'hall' ? 0.3 : 0.42) - p.y0) * Math.min(1, dt * 16) }
      if (p.hop) { // the king bounces when its player talks: one big hop, one small
        const t = now - p.hop
        active = true
        if (t < 80) flat = -0.18
        else if (t < 350) { const k = (t - 80) / 270; y = 4 * k * (1 - k) * 0.42; flat = 0.1 * Math.abs(1 - 2 * k) }
        else if (t < 520) { if (!p.hop2) { p.hop2 = 1; land(p) } const k = (t - 350) / 170; y = 4 * k * (1 - k) * 0.12 } else { p.hop = p.hop2 = 0; p.sv -= 1 }
      }
      if (p.swap && now >= p.swap) { p.swap = 0; p.mesh.geometry = shapes[p.k]; p.sv += 4.5; if (!calm && mode !== 'hall') on.sound('land', p.k) } // a promotion: the new piece is there, with one soft bounce and one thud
      if (p.stone && now >= p.stone) { p.stone = 0; p.mesh.material = stone; p.sv -= 2.2 }
      p.sv += ((flat - p.sq) * FEEL.spring - p.sv * FEEL.damp) * dt; p.sq = Math.max(-0.42, Math.min(0.3, p.sq + p.sv * dt))
      p.lv += ((p.want - p.lift) * 380 - p.lv * 22) * dt; p.lift += p.lv * dt
      // lean into the direction of travel, and swing back after stopping
      const cap = v => Math.max(-0.3, Math.min(0.3, v)), vx = cap((x - ox) / dt * 0.03), vz = cap((z - oz) / dt * 0.03), soft = Math.min(1, dt * 14)
      p.tx += (vx - p.tx) * soft; p.tz += (vz - p.tz) * soft
      p.x0 = x; p.z0 = z; p.y0 = y
      let grow = rise; if (p.hide) { active = true; if (now < p.hide) grow = 0.001; else p.hide = 0 }
      if (p.warp) { const t = Math.max(0, now - p.warp) / 260; grow = Math.max(0.001, 1 - t * t) }
      if (p.gone) { const t = (now - p.gone) / 170; grow = t < 0 ? 1 : Math.max(0.001, 1 - t * t); active = true }
      if (p.born) { const t = (now - p.born) / 340, u = t - 1; if (t >= 1) p.born = 0; else grow = t < 0 ? 0.001 : Math.max(0.001, 1 + 2.7 * u * u * u + 1.7 * u * u); active = true }
      let shake = 0
      if (p.shake) { const t = (now - p.shake) / 520; if (t < 0) active = true; else if (t >= 1) p.shake = 0; else { shake = Math.sin(t * 34) * 0.055 * (1 - t); active = true } }
      const moving = active || p.stone || p.swap || Math.abs(p.sq) + Math.abs(p.sv) * 0.05 + Math.abs(p.lift - p.want) + Math.abs(p.lv) * 0.05 + Math.abs(p.tx) + Math.abs(p.tz) > 0.0015
      if (!moving) { if (p.awake) { p.awake = false; p.sq = p.sv = p.lv = p.tx = p.tz = 0; p.lift = p.want } else continue } else p.awake = busy = true
      const side = grow / Math.sqrt(1 + p.sq), tilt = Math.hypot(p.tx, p.tz); p.grow = grow
      p.mesh.position.set(x + shake * Math.cos(p.face), y + Math.max(0, p.lift) + wideOf(p.mesh.geometry) * Math.sin(tilt) - sunk(x, z), z - shake * Math.sin(p.face))
      p.mesh.scale.set(side, (1 + p.sq) * grow, side).multiplyScalar(mode === 'hall' ? bulk() : 1)
      if (p === coach) { const a = Math.cos(p.face), b = Math.sin(p.face), f = p.mesh.children[0]; f.position.set((b * p.tz - a * p.tx) * 0.16, f.userData.y + 0.3 * Math.max(0, -p.sq), -(a * p.tz + b * p.tx) * 0.16) } // he keeps still, his orange does not: it lags behind and hops when he lands
      if (p.ring) { p.ring.position.set(x, 0.01, z); p.ring.scale.setScalar(Math.max(0.5, 1 - y * 0.5)) }
      face.setFromAxisAngle(UP, p.face + (p.spin || 0))
      if (tilt > 0.0001) { axis.set(p.tz / tilt, 0, -p.tx / tilt); p.mesh.quaternion.copy(lean.setFromAxisAngle(axis, tilt)).multiply(face) } else p.mesh.quaternion.copy(face)
      dirty = true
    }
    for (let i = fading.length; i--;) { // a taken piece: white, red, white, knocked back, then it crumbles into chips
      const f = fading[i], t = (now - f.t) / 1000
      busy = true
      if (f.how === 'turn' && t >= 0) { // a prize: she pops up, spins, and is the board
        if (!f.popped) { f.popped = true; on.pop?.(1); hand(f.gift, f.x, f.z, now + 170); shower(f.by, f.x, f.z) }
        const k = Math.min(1, t / 0.21), e = k * (2 - k), s = t < 0.13 ? 1 + 0.3 * Math.sin(t / 0.13 * Math.PI / 2) : 1.3 * Math.max(0, 1 - ((t - 0.13) / 0.08) ** 2)
        f.mesh.position.set(f.x, (1.7 - 0.73 * s) * e, f.z); f.mesh.scale.setScalar(Math.max(0.001, s)); f.mesh.quaternion.setFromAxisAngle(UP, facing(f.s) + e * 4)
        if (t > 0.21) { f.mesh.removeFromParent(); fading.splice(i, 1) } dirty = true; continue
      }
      if (t < 0) { if (f.late) { const l = f.late, k = Math.min(1, (now - l.t) / Math.max(1, f.t - l.t)), e = k * (2 - k); f.mesh.position.set(l.x + (f.x - l.x) * e, l.y * (1 - e) - sunk(f.x, f.z), l.z + (f.z - l.z) * e) } continue } // taken in mid-air (a premove): it still reaches its square first
      if (!f.fx) {
        on.sound('take', f.k); const s = f.how && hitWith(f.how, f.x, f.z, 1, now, f.by); if (f.gift) { hand(f.gift, f.x, f.z, now + (f.how === 'hole' ? 1500 : 160)); shower(f.by, f.x, f.z) }
        if (s?.attach) { const own = new T.Mesh(f.mesh.geometry, new T.MeshBasicMaterial({ color: f.color.clone().convertLinearToSRGB().multiplyScalar(1.4).convertSRGBToLinear() })); own.rotation.y = facing(f.s); s.attach(own, f.dx, f.dz); f.mesh.removeFromParent(); fading.splice(i, 1); dirty = true; continue } // turned afresh: read back from a full half turn, y alone would say 0. Brighter: the kits light a piece dimmer than our board does
        f.fx = { cut: { value: 0 }, flash: { value: 1 }, glow: { value: new T.Color('#fff') } }
        f.mesh.material = candy(f.color, f.fx); f.mesh.castShadow = false
        f.chips = new T.InstancedMesh(chip, new T.MeshStandardMaterial({ color: f.color, roughness: 0.4 }), 64)
        f.chips.castShadow = true; f.chips.frustumCulled = false; scene.add(f.chips); f.chips.visible = !f.how // only a plain capture breaks into cubes: the hole swallows them and the beam burns the piece itself
        const tall = { p: 0.9, r: 1, n: 1.1, b: 1.2, q: 1.35, k: 1.45 }[f.k], r = Math.random
        f.bits = Array.from({ length: 64 }, () => { const u = r() * 6.28, h = r(), w = (0.3 - h * 0.14) * Math.sqrt(r()); return { x: Math.cos(u) * w, y: 0.06 + h * tall, z: Math.sin(u) * w, vx: Math.cos(u) * (0.4 + r()) + f.dx * (1 + r() * 2), vy: 0.8 + r() * 2.6, vz: Math.sin(u) * (0.4 + r()) + f.dz * (1 + r() * 2), s: 0.5 + r() * 0.9, spin: 4 + r() * 10, wait: 0.13 + (1 - h) * 0.1 + r() * 0.12, ax: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() } })
      }
      if (t > (f.how === 'hole' ? 1.5 : 1.05)) { f.mesh.removeFromParent(); scene.remove(f.chips); f.mesh.material.dispose(); f.chips.material.dispose(); f.chips.dispose(); fading.splice(i, 1); dirty = true; continue }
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
      m.position.y = y; if (wait >= 0) for (const [k, ink, o] of [[1, '#ffffff', 1], [2, '#0d1017', 0.62]]) { const h = geo.parameters, w = 0.034 * k, edge = new T.Mesh(new T.RingGeometry(Math.max(0, (h.innerRadius ?? h.radius) - (h.innerRadius ? w : 0.004)), (h.outerRadius ?? h.radius) + w, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: ink, transparent: true, opacity: o, depthWrite: false })); edge.position.y = -0.0012 * k; edge.renderOrder = -k; m.add(edge) }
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
  let rect = { width: 1, height: 1, left: 0, top: 0 }, pad = { top: 0, bottom: 0, right: 0, sheet: 0 }
  function place(turn, tilt, d) {
    cam.position.set(Math.sin(turn) * Math.cos(tilt) * d, Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
  }
  let panelGlide = null // where the camera is gliding to after the settings panel opened or closed
  function fit() { panelGlide = null; sky.value.w = 1 / gl.domElement.height; // closest distance at which the whole board and its back rows fit the free part of the screen, then centre it there
    if (!board) return
    cam.fov = view.fov = close ? 13 : 32
    if (close) { // the piece viewer: a fixed close-up instead of the whole board
      cam.clearViewOffset(); cam.aspect = rect.width / rect.height; cam.updateProjectionMatrix(); view.tilt = close.tilt; view.turn = view.to = 0
      const t = Math.tan(cam.fov * Math.PI / 360); view.d = Math.max(close.wide / t / (cam.aspect * (rect.width - pad.right) / rect.width), close.high / t); view.x = (close.x || 0) / (2 * view.d * t) * rect.height + pad.right / 2; // a panel on the right takes its share of the room
      view.y = -(close.up * Math.cos(view.tilt) - (close.z || 0) * Math.sin(view.tilt)) / (2 * view.d * t) * rect.height; return aim()
    }
    if (mode === 'hall') return fitHall()
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - Math.max(pad.bottom, pad.sheet), 120), v = new T.Vector3()
    const pts = [...board.cells.flatMap(c => c.pts.map(p => [p[0] * 1.055, -0.25, p[1] * 1.055])), ...board.home.flat().map(i => [board.cells[i].mid[0], 1.7, board.cells[i].mid[1]])]
    cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix()
    const box = d => { place(view.to, view.tilt, d); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of pts) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y) } return [a, b, c, e] }
    let near = 9, far = 110
    for (let i = 0; i < 18; i++) { const d = (near + far) / 2, [a, b, c, e] = box(d); if (b - a <= w - pad.right - 26 && e - c <= free * 0.94) far = d; else near = d }
    const [a, b, c, e] = box(far); view.d = far; view.x = (a + b) / 2 - (w - pad.right) / 2; view.y = (c + e) / 2 - pad.top - free / 2
    aim()
  }
  function fitHall() { // near enough to fill the screen, far enough for everyone, their names and the panel
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - Math.max(pad.bottom, pad.sheet), 120), v = new T.Vector3(), xs = board.cells.map(c => c.mid[0]), cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, wide = w > h ? 2.1 : 1.1
    const pts = [[cx - wide, 0, 0], [cx + wide, 0, 0], ...board.cells.flatMap((c, i) => { const [x, z] = c.mid, side = 0.62; return [[x - side, 0, z], [x + side, 0, z], [x, 0, z + 0.75], [x, TALL[crowd[i]?.k || 'k'] + 0.45 + (crowd[i]?.named ? 0.3 : 0), z]] })]
    const slim = w < h * 0.8, tag = slim ? 40 : 50, room = pitched ? Math.min(w - pad.right - 34, slim ? w - 26 : w * 0.8) : w - pad.right - 34, tall = pitched ? free - 44 : free * 0.9
    if (pitched) { pts.length = 0; for (const c of camps) pts.push([c.x - 1.39, -THICK, c.z + 1.39], [c.x + 1.39, -THICK, c.z + 1.39], [c.x - 1.39, 0, c.z - 1.39], [c.x + 1.39, 0, c.z - 1.39]); board.cells.forEach((c, i) => pts.push([c.mid[0], 1.2 * (TALL.p - 0.13 + (crowd[i].crown ? 0.17 : 0)), c.mid[1], tag])) }
    view.tilt = 0.42; cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix()
    const box = d => { place(0, view.tilt, d); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of pts) { v.set(p[0], p[1], p[2]).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h - (p[3] || 0); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y) } return [a, b, c, e] }
    let lo = 4, hi = 60
    for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, [a, b, c, e] = box(d); if (b - a <= room && e - c <= tall) hi = d; else lo = d }
    const [a, b, c, e] = box(hi); view.want = hi; if (!view.d || calm || !pools.size || Math.abs(view.d - hi) > 30) view.d = hi
    view.x = (a + b) / 2 - (w - pad.right) / 2; view.y = (c + e) / 2 - pad.top - (pitched ? tall + (slim ? 48 : 0) : free) / 2; aim()
  }
  const half = fov => Math.tan(fov * Math.PI / 360), mix = (a, b, k) => a + (b - a) * k
  const goalPose = () => ({ turn: view.turn, tilt: view.tilt, d: view.d, x: view.x, y: view.y, fov: view.fov })
  const between = (a, b, k) => { const t = mix(half(a.fov), half(b.fov), k); return { turn: mix(a.turn, b.turn, k), tilt: mix(a.tilt, b.tilt, k), d: Math.exp(mix(Math.log(a.d * half(a.fov)), Math.log(b.d * half(b.fov)), k)) / t, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), fov: Math.atan(t) * 360 / Math.PI } }
  let seen = null // where the camera really is, also while it travels
  // for the debug panel only: a camera you can turn by hand, a wire picture, and pieces painted by the way their surface points
  const tools = { wire: false, normals: false, loose: null }, wired = new Set(), compass = new T.MeshNormalMaterial(); let spent = { calls: 0, triangles: 0 }, toolT = 0, turning1 = null; compass.color = new T.Color(1, 1, 1); gl.info.autoReset = false
  function inspect() { // props and pieces can be new since the last look
    if (tools.wire) for (const s of [scene, late]) s.traverse(o => { for (const m of [o.material].flat()) if (m && !m.wireframe) { m.wireframe = true; wired.add(m) } }); else { wired.forEach(m => m.wireframe = false); wired.clear() }
    for (const p of pieces.values()) { const m = p.mesh; if (tools.normals) { if (m.material !== compass) { m.userData.mat = m.material; m.material = compass } } else if (m.material === compass) m.material = m.userData.mat }
    dirty = true
  }
  canvas.addEventListener('contextmenu', e => { if (tools.loose) e.preventDefault() })
  canvas.addEventListener('wheel', e => { if (!tools.loose) return; e.preventDefault(); tools.loose.zoom = Math.min(3, Math.max(0.12, tools.loose.zoom * Math.exp(e.deltaY * 0.001))); aim() }, { passive: false })
  function slide() { // the room for the screen changed: the camera glides to the new framing instead of jumping
    const was = { d: view.d, x: view.x, y: view.y }; fit()
    if (!was.d || mode === 'hall' || trip) return
    panelGlide = { d: view.d, x: view.x, y: view.y }; Object.assign(view, was); aim()
  }
  function aim() {
    const v = seen = trip ? between(trip.from, trip.goal || goalPose(), trip.k) : goalPose(); cam.fov = v.fov
    const l = tools.loose; place(v.turn + sway.x * SWAY.turn + (l ? l.turn : 0), l ? Math.min(1.55, Math.max(0.02, v.tilt + l.tilt)) : v.tilt + sway.y * SWAY.tilt, l ? v.d * l.zoom : v.d)
    cam.setViewOffset(rect.width, rect.height, v.x, v.y, rect.width, rect.height); cam.updateMatrixWorld(); dirty = true
  }
  // ---------- from one screen to the next ----------
  // Nothing fades: the camera flies to your pawn, everything around it folds away, and the next place unfolds from that same pawn while the camera pulls back
  let trip = null, turning = false
  const WIDE = 15, NEAR = 0.8 // squares: the whole board open, only the one you stand on
  const focus = by => { const list = [...pieces.values()]; if (mode === 'hall') return list.find(p => p.s === by.me()) || list[0]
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
    for (const p of everyone()) if (p !== f) { p.gone = now + (f ? Math.max(0, 5 - Math.hypot(p.x - f.x, p.z - f.z)) * 24 : Math.random() * 60); p.awake = true }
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
    if (mode === 'hall' && f) { f.move = null; f.y0 = 0; f.awake = true; f.sv += 0.01; const l = pools.get(f.id); if (l) l.k = 0.6 } // you are there already, the others drop in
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
  function pawnRoom(things) {
    const room = new T.Scene(), eye = new T.PerspectiveCamera(16, 144 / 174, 0.1, 30), lamp = sun.clone(); lamp.castShadow = false; lamp.position.set(-5, 9, 7); room.add(lamp, ...things); room.environment = scene.environment; room.environmentIntensity = scene.environmentIntensity
    eye.position.set(0, 2.05, 3.6); eye.lookAt(0, 0.47, 0); return { room, eye }
  }
  const pawnPic = color => !open ? '' : pawnShots.get(color) || portraitOf(color) // '' until the first picture is ready, then on.awake() asks again
  function portraitOf(color) {
    const w = 144, h = 174, k = gl.getPixelRatio(), m = new T.Mesh(shapes.p, candy(color)), { room, eye } = pawnRoom([m]); const flat = document.createElement('canvas'), g = flat.getContext('2d', { willReadFrequently: true }); flat.width = w; flat.height = h
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setScissorTest(true); gl.setViewport(0, 0, w / k, h / k); gl.setScissor(0, 0, w / k, h / k)
    const [a, b] = ['#000000', '#ffffff'].map(c => { room.background = new T.Color(c); gl.render(room, eye); g.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h); return g.getImageData(0, 0, w, h) }) // once on black, once on white: the difference is how see-through each point is
    gl.setScissorTest(false); gl.setViewport(0, 0, gl.domElement.width / k, gl.domElement.height / k); gl.shadowMap.needsUpdate = due; dirty = true; m.material.dispose()
    for (let i = 0; i < a.data.length; i += 4) { const see = Math.max(0, 1 - (b.data[i + 1] - a.data[i + 1]) / 255); for (let c = 0; c < 3; c++) a.data[i + c] = see ? Math.min(255, a.data[i + c] / see) : 0; a.data[i + 3] = 255 * see }
    if (!open) return; g.putImageData(a, 0, 0); const url = flat.toDataURL('image/png'); if (pawnShots.size > 24) pawnShots.clear(); pawnShots.set(color, url); return url
  }
  let quality = 'high' // the choice for everything at once. opt: what the player set one by one on top of it
  const PRESET = { high: { water: 'live', shadows: 'fine', mirror: 'on', moving: 'on', saver: 'off', grass: phone ? 'normal' : 'thick', glow: 'on', motion: 'on', lens: 'on', edges: phone || WALL ? 'simple' : 'best', pieces: phone ? 'off' : 'on', res: 0 }, low: { water: 'simple', shadows: 'off', mirror: 'off', moving: 'off', saver: 'off', grass: 'thin', glow: 'off', motion: 'off', lens: 'off', edges: phone ? 'simple' : 'fine', pieces: 'off', res: 0 } } // res: percent of the real dots of the screen, 0 is as much as suits the window
  const finished = () => opt.glow === 'on' || opt.motion === 'on' || opt.edges !== 'off' // does the picture get its finish
  const opt = { ...PRESET.high }, GRASS = { thick: 1, normal: 0.65, thin: 0.45 }
  function use(S) { Object.assign(shapes, S); for (const p of pieces.values()) p.mesh.geometry = shapes[p.k]; dirty = true }
  let asked = 0
  // when even the smallest picture is too slow, the dearest extras go one by one, and come back one by one when there is time to spare. One that came back and slowed it again stays off
  const LADDER = WALL ? [['pieces', 'off'], ['glow', 'off'], ['shadows', 'simple']] : [['pieces', 'off'], ['lens', 'off'], ['glow', 'off'], ['shadows', 'simple']] // the wallpaper keeps its depth of field to the end
  let shed = 0, blocked = LADDER.length, lastOwn = {}, lastBack = -1
  function setQuality(q, own = {}) { shed = 0; blocked = LADDER.length; lastBack = -1; applyQuality(q, own) }
  function applyQuality(q, own) { // the first time everything on show is made ready for it out of sight, then it changes at once
    lastOwn = own; const next = { ...PRESET[q], ...own, ...Object.fromEntries(LADDER.slice(0, shed)) }, turn1 = ++asked, casts = next.shadows !== 'off', settle1 = () => { if (asked === turn1) settleQuality(q, next) }; if (!prepared || casts === sun.castShadow) return settle1()
    const was = sun.castShadow; sun.castShadow = casts; let job; try { job = gl.compileAsync(scene, cam) } finally { sun.castShadow = was }
    dirty = true; job.then(settle1, settle1)
  }
  function settleQuality(q, next) {
    quality = q; Object.assign(opt, next); mirror.on.value = opt.mirror === 'off' ? 0 : 1; light1?.tick(clockwork.value, opt.water)
    const n = opt.shadows !== 'fine' ? 1024 : phone ? 2048 : 4096
    sun.castShadow = opt.shadows !== 'off'; paint(); dirty = true
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null }
    resize()
  }
  // smooth edges in two steps: 4x smoothing on every picture, and once nothing moves, the same view is drawn again and again,
  // each time shifted by a part of a pixel, and averaged. Only while still, so nothing leaves a ghost behind it.
  const sheet = new T.Scene(), flatCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
  const blend = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, transparent: true, uniforms: { tex: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tex; uniform float k; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(tex, at).rgb, k); }' })
  sheet.add(new T.Mesh(new T.PlaneGeometry(2, 2), blend)); sheet.children[0].frustumCulled = false
  let shot = null, sumUp = null, calmFor = 0; const extras = () => opt.edges === 'simple' || opt.edges === 'off' ? 0 : opt.saver === 'on' ? 3 : phone ? 5 : 16 // every one is a whole picture more: on a phone that is mostly heat
  function wash(tex, k, to) { blend.uniforms.tex.value = tex; blend.uniforms.k.value = k; const auto = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(to); gl.render(sheet, flatCam); gl.setRenderTarget(null); gl.autoClear = auto }
  // the finish, on High only: a soft glow around the brightest spots, slightly richer colours and contrast. Very light on purpose
  const quad = (frag, uniforms) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tex: { value: null }, ...uniforms }, vertexShader: blend.vertexShader, fragmentShader: 'uniform sampler2D tex; varying vec2 at; ' + frag })
  const bright = quad('uniform vec2 px; uniform float from; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += texture2D(tex, at + (vec2(float(i), float(j)) - 1.5) * 2.0 * px).rgb; c /= 16.0; gl_FragColor = vec4(c * smoothstep(from, 1.0, max(c.r, max(c.g, c.b))), 1.0); }', { px: { value: new T.Vector2() }, from: { value: 0.9 } })
  const soften = quad('uniform vec2 px; void main() { vec3 c = vec3(0.0); float all = 0.0; for (int i = -8; i <= 8; i++) { float k = exp(-float(i * i) / 24.0); c += texture2D(tex, at + px * float(i)).rgb * k; all += k; } gl_FragColor = vec4(c / all, 1.0); }', { px: { value: new T.Vector2() } })
  const finishing = quad('uniform sampler2D halo, depthMap; uniform float glow; uniform sampler2D flow; uniform float blur, dusk1, wide1; void main() { vec3 c = texture2D(tex, at).rgb; if (blur > 0.0) { vec2 v = texture2D(flow, at).rg * blur; v *= min(1.0, 0.03 / max(length(v), 1e-5)); if (dot(v, v) > 1e-8) { c = vec3(0.0); for (int i = 0; i < 9; i++) c += texture2D(tex, at + v * (float(i) / 8.0 - 0.5)).rgb; c /= 9.0; } } c += texture2D(halo, at).rgb * glow * (1.0 - c); float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = clamp(mix(vec3(grey), c, 1.07), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.1); { vec2 v1 = (at - 0.5) * vec2(min(wide1, 1.7), 1.0); float far1 = smoothstep(0.3, 1.05, length(v1)), top1 = smoothstep(0.25, 1.0, at.y); c *= (1.0 - mix(0.03, 0.1, dusk1) * far1 * far1) * (1.0 - mix(0.026, 0.11, dusk1) * top1 * top1); } c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0);\n#ifdef USE_DEPTH\n gl_FragDepthEXT = texture2D(depthMap, at).x;\n#endif\n }', { halo: { value: null }, depthMap: { value: null }, glow: { value: 0 }, flow: { value: null }, blur: { value: 0 }, dusk1: { value: 0 }, wide1: { value: 1 } })
  const flow = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }), racers = new T.Scene(), SHUTTER = 0.6 // how much of a 60th of a second the shutter stays open
  const racer = new T.ShaderMaterial({ toneMapped: false, uniforms: { was: { value: new T.Matrix4() } }, vertexShader: 'uniform mat4 was; varying vec4 a; varying vec4 b; void main() { vec4 here = modelMatrix * vec4(position, 1.0), there = was * vec4(position, 1.0); vec3 n = mat3(modelMatrix) * normal; a = projectionMatrix * viewMatrix * here; b = projectionMatrix * viewMatrix * there; gl_Position = dot(n, here.xyz - there.xyz) < 0.0 ? b : a; }', fragmentShader: 'varying vec4 a; varying vec4 b; void main() { gl_FragColor = vec4((a.xy / a.w - b.xy / b.w) * 0.5, 0.0, 1.0); }' })
  let drawn = 0
  function race() { // true if a piece moved since the last picture
    const now = performance.now(), dt = Math.min(Math.max(now - drawn, 4), 50); drawn = now; let any = false; racers.clear()
    for (const p of everyone()) { const m = p.mesh, was = m.userData.was, e = m.matrixWorld.elements; if (!was) { m.userData.was = m.matrixWorld.clone(); continue }
      const far = Math.hypot(e[12] - was.elements[12], e[13] - was.elements[13], e[14] - was.elements[14]), ghost = new T.Mesh(m.geometry, racer), from = far > 1.6 ? m.matrixWorld.clone() : was.clone(); if (far > 0.004 && far <= 1.6) any = true
      ghost.matrixAutoUpdate = ghost.matrixWorldAutoUpdate = ghost.frustumCulled = false; ghost.matrixWorld.copy(m.matrixWorld); ghost.onBeforeRender = () => { racer.uniforms.was.value = from; racer.uniformsNeedUpdate = true }; if (m.visible) racers.add(ghost); was.copy(m.matrixWorld) }
    if (!any || calm) return 0
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 4), b = Math.ceil(h / 4); if (flow.width !== a || flow.height !== b) flow.setSize(a, b)
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(flow); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(racers, cam); gl.setRenderTarget(null); gl.shadowMap.needsUpdate = due; return SHUTTER * 1000 / 60 / dt
  }
  const halos = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }))
  // ---------- temporal smoothing (TAA), as in the Super Toro game ----------
  // Each picture is drawn shifted by a fraction of a dot, into a buffer that also keeps the depth. It is then blended with the last picture, moved to where every dot was a moment ago (from the depth and the camera) and held inside the colours around it, so nothing smears. The buffer is marked like a screen, so every surface gets the same tone and colour step it would on the canvas, before transparent layers blend
  const resolve = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: blend.vertexShader,
    uniforms: { tex: { value: null }, past: { value: null }, depthMap: { value: null }, prev: { value: new T.Matrix4() }, pixel: { value: new T.Vector2() }, fresh: { value: 1 }, still: { value: 1 } },
    fragmentShader: `uniform sampler2D tex, past, depthMap; uniform mat4 prev; uniform vec2 pixel; uniform float fresh, still; varying vec2 at;
  vec3 sharp(vec2 uv) { // the last picture read with a Catmull-Rom filter: a plain smooth read softens it a little more every frame
    vec2 res = 1.0 / pixel, pos = uv * res, mid = floor(pos - 0.5) + 0.5, f = pos - mid, f2 = f * f, f3 = f2 * f;
    vec2 w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1.0, w2 = -1.5 * f3 + 2.0 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2, w12 = w1 + w2;
    vec2 t12 = (mid + w2 / w12) / res, t0 = (mid - 1.0) / res, t3 = (mid + 2.0) / res;
    vec3 c = texture2D(past, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(past, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y) + texture2D(past, t12).rgb * (w12.x * w12.y) + texture2D(past, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + texture2D(past, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
    return max(c / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
  }
  void main() {
    vec3 c = texture2D(tex, at).rgb, lo = c, hi = c;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec3 s = texture2D(tex, at + vec2(float(i), float(j)) * pixel).rgb; lo = min(lo, s); hi = max(hi, s); }
    vec4 h = prev * vec4(at * 2.0 - 1.0, texture2D(depthMap, at).x * 2.0 - 1.0, 1.0);
    vec2 uv = 0.5 + 0.5 * h.xy / max(0.001, h.w);
    vec3 raw = sharp(uv), old = clamp(raw, lo, hi);
    float weight = fresh < 0.5 && h.w > 0.0 && all(lessThan(abs(uv - 0.5), vec2(0.5))) ? 0.9 : 0.0;
    weight *= (1.0 - smoothstep(0.045, 0.29, length(old - raw))) * still; // what was here before is dropped only where none of the colours around it fit: something moved away
    gl_FragColor = vec4(mix(c, old, weight), 1.0);
  }` })
  const taaPlain = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()] // this picture's camera, the last one's, and the way from one to the other. All without the small shift: with it the blend would follow the shift, and the whole picture shakes
  let taa = null, drewTaa = false, deepOn = false
  function temporal() { // one picture drawn the TAA way; gives back its texture
    const { x: w, y: h } = mirror.area.value
    if (!taa || taa.w !== w || taa.h !== h) {
      if (taa) { taa.target.dispose(); taa.target.depthTexture.dispose(); taa.history.forEach(r => r.dispose()) }
      const depth = new T.DepthTexture(w, h, T.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, T.DepthStencilFormat)
      taa = { w, h, frame: 0, target: new T.WebGLRenderTarget(w, h, { samples: 4, type: T.HalfFloatType, stencilBuffer: true, resolveStencilBuffer: false, depthTexture: depth }), history: [0, 1].map(() => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false })) }
      taa.target.texture.colorSpace = T.SRGBColorSpace; taa.target.isXRRenderTarget = true // resolveStencilBuffer off: nothing reads it afterwards, and on Windows that copy alone took 20 ms a picture. Three gives a screen's tone mapping and colour encoding only to the canvas and to this kind of target
      resolve.uniforms.depthMap.value = finishing.uniforms.depthMap.value = depth; resolve.uniforms.pixel.value.set(1 / w, 1 / h)
    }
    const e = cam.projectionMatrix.elements, ox = e[8], oy = e[9], n = taa.frame % 8 + 1
    const [flat, was, move] = taaPlain; flat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (!taa.frame) was.copy(flat)
    resolve.uniforms.prev.value.copy(move.copy(flat).invert().premultiply(was)); let px = 0; for (const [x, y] of [[0, 0], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const v = new T.Vector4(x, y, 0.995, 1).applyMatrix4(move); px = Math.max(px, Math.hypot((v.x / v.w - x) * w / 2, (v.y / v.w - y) * h / 2)) }
    was.copy(flat) // px: how far the picture moved since the last one, in dots. Fast: no shift and no blending, so nothing shakes; slow or still: the full effect
    const calm = 1 - Math.min(1, Math.max(0, (px - 0.15) / 1.05)), still = 1 - Math.min(1, Math.max(0, (px - 0.8) / 2.2)); resolve.uniforms.still.value = still * still * (3 - 2 * still)
    e[8] += 2 * calm * (halton(n, 2) - 0.5) / w; e[9] += 2 * calm * (halton(n, 3) - 0.5) / h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    gl.setRenderTarget(taa.target); gl.render(scene, cam); gl.setRenderTarget(null)
    e[8] = ox; e[9] = oy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    const to = taa.history[taa.frame % 2]; resolve.uniforms.past.value = taa.history[1 - taa.frame % 2].texture; resolve.uniforms.fresh.value = taa.frame ? 0 : 1
    pass(resolve, taa.target.texture, to); taa.frame++; return to.texture
  }
  function deepen(on) { if (on === deepOn) return; deepOn = on; finishing.defines = on ? { USE_DEPTH: '' } : {}; finishing.depthTest = finishing.depthWrite = on; finishing.depthFunc = T.AlwaysDepth; finishing.needsUpdate = true } // the finished picture also puts back the depth of the scene, for what is drawn over it

  function pass(m, tex, to) { const q = sheet.children[0]; q.material = m; m.uniforms.tex.value = tex; gl.setRenderTarget(to); gl.render(sheet, flatCam); gl.setRenderTarget(null); q.material = blend }
  function polish(tex, blur = 0, deep = false) { // tex: the finished picture; the result goes to the screen
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 8), b = Math.ceil(h / 8), due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false
    if (halos[0].width !== a || halos[0].height !== b) halos.forEach(t => t.setSize(a, b))
    const u = finishing.uniforms; const party1 = underfoot.value[0] || underfoot.value[1]; u.glow.value = mode === 'hall' || opt.glow !== 'on' ? 0 : (0.22 + 0.08 * dusk) * (party1 ? 0.4 : 1); u.halo.value = halos[0].texture; u.flow.value = flow.texture; u.blur.value = blur; u.dusk1.value = dusk; u.wide1.value = w / h
    if (u.glow.value) { bright.uniforms.px.value.set(1 / w, 1 / h); bright.uniforms.from.value = 0.92 - (party1 ? 0.1 : 0.42) * dusk ** 3; pass(bright, tex, halos[0]); soften.uniforms.px.value.set(1 / a, 0); pass(soften, halos[0].texture, halos[1]); soften.uniforms.px.value.set(0, 1 / b); pass(soften, halos[1].texture, halos[0]) }
    const auto = gl.autoClear; gl.autoClear = false; deepen(deep); pass(finishing, tex, null); gl.autoClear = auto; gl.shadowMap.needsUpdate = due // not cleared: the effects drawn next still need to know what is in front
  }
  function frames() { const { x: w, y: h } = mirror.area.value; if (shot && shot.image.width === w && shot.image.height === h) return; shot?.dispose(); sumUp?.dispose(); shot = new T.FramebufferTexture(w, h); shot.minFilter = shot.magFilter = T.LinearFilter; sumUp = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false }) }
  // the lens of the film camera. Two layers, as in film work: what is nearer than the sharp distance is smeared out as its own see-through layer, over a background that is gathered without it. So a blurred edge has no outline left
  let reel = null, eased = 1
  const far = new T.ShaderMaterial({ vertexShader: 'varying float vD; void main() { vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelViewMatrix * p; vD = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vD; void main() { gl_FragColor = vec4(vD, 0.0, 0.0, 1.0); }', side: T.DoubleSide }), depths = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), melted = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false })
  const LENS = 'uniform sampler2D deep; uniform vec2 px; uniform float focus1, open1; float size1(float d) { return min(abs(d - focus1) / max(d, 0.1) * open1, 1.0); } float close1(float d) { return d < focus1 ? smoothstep(0.05, 0.13, size1(d)) : 0.0; } ' // size1: how wide a point smears, 1 is the most. close1: does it belong to the front layer
  const bokeh = quad(LENS + `void main() {
    float d0 = texture2D(deep, at).r, s0 = size1(d0), k0 = close1(d0), turn = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 c0 = texture2D(tex, at).rgb, front = vec3(0.0), back = c0 * c0 * (0.02 * (1.0 - k0) + 1e-4); float nf = 0.0, nb = 0.02 * (1.0 - k0) + 1e-4;
    for (int i = 0; i < 128; i++) { // denser in the middle, each sample weighs as much as the ring it stands for
      float r = (float(i) + 0.5) / 128.0, a = float(i) * 2.39996 + turn, ring = 2.0 * r / 128.0; vec2 q = at + vec2(cos(a), sin(a)) * r * px;
      float d = texture2D(deep, q).r, s = size1(d), k = close1(d); vec3 c = texture2D(tex, q).rgb; c *= c;
      float w = ring * smoothstep(r - 0.04, r + 0.04, s) / max(s * s, 0.0016) * k; front += c * w; nf += w;
      float sb = d > d0 ? min(s, mix(s0 * 2.0, 1.0, k0)) : s; w = ring * ((1.0 - k) * smoothstep(r - 0.04, r + 0.04, sb) / max(sb * sb, 0.0016) + smoothstep(0.1, 0.35, d - d0) * 0.004 * k0 / (r * r * r * r + 0.00002)); back += c * w; nb += w;
    }
    float over = clamp(nf, 0.0, 1.0); gl_FragColor = vec4(sqrt(mix(back / nb, front / max(nf, 1e-5), over)), over);
  }`, { deep: { value: null }, px: { value: new T.Vector2() }, focus1: { value: 5 }, open1: { value: 1 } })
  const melt = quad(LENS + `uniform sampler2D soft1; void main() { // the sharp picture stays where it is sharp; the outline between the two comes from the full picture
    float s0 = size1(texture2D(deep, at).r), n = 0.0; vec4 sum = vec4(0.0);
    for (int i = 0; i < 9; i++) { vec2 q = at + (vec2(float(i % 3), float(i / 3)) - 1.0) * px; float w = exp(-9.0 * abs(size1(texture2D(deep, q).r) - s0)); sum += texture2D(soft1, q) * w; n += w; }
    sum /= n; gl_FragColor = vec4(mix(texture2D(tex, at).rgb, sum.rgb, max(smoothstep(0.02, 0.09, s0), smoothstep(0.0, 0.1, sum.a))), 1.0);
  }`, { soft1: { value: null }, deep: { value: null }, px: { value: new T.Vector2() }, focus1: bokeh.uniforms.focus1, open1: bokeh.uniforms.open1 })
  function lens(f) { // the sharp picture in, the one through the lens out
    const { x: w, y: h } = mirror.area.value, a = Math.ceil(w / 2), b = Math.ceil(h / 2), MOST = 0.03; if (melted.width !== a || melted.height !== b) { melted.setSize(a, b); depths.setSize(w, h) }
    const hid = [marks, splash, danger, looking, arrows, signsUp, spots, auras, strikes].filter(o => o.visible), back = scene.background, due = gl.shadowMap.needsUpdate; hid.forEach(o => o.visible = false); scene.background = null; scene.overrideMaterial = far; gl.shadowMap.needsUpdate = false
    gl.setRenderTarget(depths); gl.setClearColor(new T.Color(90, 0, 0), 1); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); gl.setClearColor(0x000000, 0); scene.overrideMaterial = null; scene.background = back; hid.forEach(o => o.visible = true)
    const u = bokeh.uniforms; u.deep.value = depths.texture; u.px.value.set(MOST * h / w, MOST); u.focus1.value = f.focus; u.open1.value = 0.11 * f.lens / (2 * f.focus * Math.tan(f.fov * Math.PI / 360)) / MOST
    pass(bokeh, shot, melted); melt.uniforms.soft1.value = melted.texture; melt.uniforms.deep.value = depths.texture; melt.uniforms.px.value.set(1 / a, 1 / b); pass(melt, shot, sumUp); gl.shadowMap.needsUpdate = due; return sumUp.texture
  }
  function shoot(now) { const f = reel(now); if (!f) return; reel.now = f; cam.aspect = rect.width / rect.height; f.fov = Math.atan(half(f.fov) * Math.min(f.all ? 2.6 : 1.4, Math.max(1, 1.5 / cam.aspect))) * 360 / Math.PI; cam.fov = f.fov; const off = f.aside && cam.aspect > 1 ? -f.aside * rect.width : 0; cam.setViewOffset(rect.width, rect.height, off, 0, rect.width, rect.height); cam.updateProjectionMatrix(); cam.position.set(...f.p); cam.lookAt(...f.at); cam.updateMatrixWorld(); dirty = true }
  const solid = new T.MeshBasicMaterial({ color: '#000000', polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })
  function skeleton() { // the wire picture: everything solid black first, its lines on top, so the far side does not shine through
    const thin = [spots, auras, marks, danger, looking, arrows, signsUp, strikes, splash].filter(o => o.visible), auto = gl.autoClear, back = scene.background; thin.forEach(o => o.visible = false)
    scene.overrideMaterial = solid; gl.render(scene, cam); scene.overrideMaterial = null; scene.background = null; gl.autoClear = false; gl.render(scene, cam); gl.autoClear = auto; scene.background = back; thin.forEach(o => o.visible = true)
  }
  // TAA + SMAA (best): the picture built over time, then SMAA on top for the edges that are still stepped
  function draw() { drawnAll++; drewTaa = false; if (choice?.t0) return chooseShot(performance.now()); if (tools.wire) return skeleton(); if (reel?.now?.lens && opt.lens === 'on') { gl.render(scene, cam); frames(); gl.copyFramebufferToTexture(shot); const seen = lens(reel.now); finished() ? polish(seen) : wash(seen, 1, null); return lateShow() } if (finished() && (opt.edges === 'fine' || opt.edges === 'best') && !phone) { drewTaa = true; polish(opt.edges === 'best' ? smoothed(temporal()) : temporal(), opt.motion === 'on' ? race() : 0, true); return lateShow() } gl.render(scene, cam); if (finished()) { frames(); gl.copyFramebufferToTexture(shot); polish(smoothed(shot), opt.motion === 'on' ? race() : 0) } lateShow() }
  let smaa = null // SMAA: finds the stair-steps on edges in the finished picture and softens just those
  function smoothed(tex) { if (opt.edges === 'off') return tex; smaa ||= createSMAA(gl); const { x: w, y: h } = mirror.area.value; return smaa.ready() ? smaa.run(tex, w, h) : tex }
  function refine() {
    frames()
    const n = ++calmFor, r = gl.getPixelRatio(), known = taa && drewTaa ? 8 : 0; if (n === 1 && known) wash(taa.history[1 - taa.frame % 2].texture, 1, sumUp) // it goes on from the picture built while things moved, or the view would jump when they stop
    cam.setViewOffset(rect.width, rect.height, view.x + (halton(n, 2) - 0.5) / r, view.y + (halton(n, 3) - 0.5) / r, rect.width, rect.height)
    gl.render(scene, cam); gl.copyFramebufferToTexture(shot); wash(shot, 1 / (n + known), sumUp); finished() ? polish(known && opt.edges === 'best' ? smoothed(sumUp.texture) : sumUp.texture) : wash(sumUp.texture, 1, null)
    cam.setViewOffset(rect.width, rect.height, view.x, view.y, rect.width, rect.height)
  }
  // a computer that cannot keep up gets a smaller picture, made big again by the upscaler (upscale.js): the further over the time it has, the bigger the step. When frames get cheap again the picture grows back. If the smallest picture is no faster, the dots were not the reason and all of them come back
  const FORCE = (+new URLSearchParams(location.search).get('scale') || 0) / 100 // ?scale=50: always draw at half size and make it big again
  let upscaler, ease = FORCE || 1, lowest = 0.3, slow = 0, count = 0, bad = 0, good = 0, spare = 0, first = 0
  function keepUp(gap) { if (gap > 90 || trip) { slow = count = 0; return } slow += gap; if (++count < (phone ? 30 : 45)) return; const mean = slow / count; slow = count = 0
    const budget = Math.max(phone ? 21 : 19.5, 1200 / paceOf(reel ? 'museum' : 'game', phone ? 60 : Infinity))
    if (FORCE || !(document.hasFocus() || WALL) || first < 0) { bad = good = spare = 0; return }
    if (mean <= budget) { bad = 0; if (ease < 1 && mean < budget * 0.62) { if (++good >= 3) { good = 0; ease = Math.min(1, ease * 1.1); resize(); dirty = true } } else good = 0
      if (ease === 1 && shed > 0 && shed <= blocked && mean < budget * 0.5) { if (++spare >= 6) { spare = 0; lastBack = --shed; applyQuality(quality, lastOwn) } } else spare = 0; return }
    good = spare = 0
    if (ease === 1) { if (++bad < (phone ? 2 : 3)) return; first = mean } // one slow second is only loading
    if (ease > lowest) ease = Math.max(lowest, ease * Math.max(0.6, Math.min(0.92, Math.sqrt(budget * 0.9 / mean))))
    else { const next = { ...PRESET[quality], ...lastOwn }; while (shed < LADDER.length && next[LADDER[shed][0]] === LADDER[shed][1]) shed++
      if (shed < LADDER.length) { if (shed === lastBack) blocked = shed - 1; shed++; applyQuality(quality, lastOwn); return } else if (mean > first * 0.9) { ease = 1; first = -1 } else return }
    resize(); dirty = true
  }
  const topRes = () => Math.max(100, Math.min(200, Math.floor(Math.sqrt((phone ? 3.2e6 : 16e6) / (rect.width * rect.height)) / devicePixelRatio * 10) * 10)) // the most this window can take
  function resize() {
    rect = canvas.parentElement.getBoundingClientRect()
    // drawn at double size and shrunk by the browser, on top of 4x smoothing: clean edges on any screen
    const area = rect.width * rect.height, most = phone ? quality === 'high' ? 1.9e6 : 1.35e6 : 8.4e6 // on a big window a little less than double: 8 million dots is a 4K picture
    const want = phone ? Math.min(devicePixelRatio, 2) : WALL ? Math.min(devicePixelRatio * 1.1, 2.2) : Math.max(2, Math.min(devicePixelRatio, 3))
    const full = opt.res ? devicePixelRatio * Math.min(opt.res, topRes()) / 100 : Math.min(want, Math.sqrt(most / area)), screen = Math.min(full, devicePixelRatio)
    lowest = Math.min(1, 0.5 * screen / full) // never drawn at less than half of what the screen has, each way
    ease = FORCE || Math.max(ease, lowest)
    const drawn = full * ease
    if (drawn < screen * 0.98 && upscaler === undefined) upscaler = location.search.includes('nofsr') ? null : createUpscaler(canvas) // null when this browser cannot (or ?nofsr, to compare): then the page stretches the small picture
    gl.setPixelRatio(drawn)
    if (upscaler) { const small = drawn < screen * 0.98; upscaler.set(small); if (small) upscaler.size(rect.width * screen, rect.height * screen) }
    gl.setSize(rect.width, rect.height, false)
    gl.getDrawingBufferSize(mirror.area.value); glass.setSize(Math.ceil(mirror.area.value.x / 2), Math.ceil(mirror.area.value.y / 2)); fit()
  }
  new ResizeObserver(() => { resize(); if (mode === 'hall') settle(true) }).observe(canvas.parentElement)
  function setSeat(s, instant) {
    seat = Math.max(s, 0)
    const full = Math.PI * 2, goal = -angle(seat)
    view.to = view.turn + ((goal - view.turn) % full + full * 1.5) % full - full / 2
    sun.position.copy(SUN).applyAxisAngle(UP, goal) // the sun stands behind you on every seat: in front of you it would mirror in the board as a white glare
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
    const him = coach && !coach.gone && ray.intersectObject(coach.mesh, true)[0]; if (him && !(first?.distance < him.distance)) return { tile: coach.cell, piece: -1, floor: true, who: -1, guest: !on.hot(-1, coach.cell) } // on a square you may move to you mean the square
    const top = first && list.find(p => p.mesh === first.object); let floor = !top
    if (top && tile >= 0) { // a tall piece leans over this square: meant is whichever is nearer to the pointer, the square or the body of the piece
      const v = new T.Vector3(), off = (x, y, z) => { v.set(x, y, z).project(cam); return Math.hypot((v.x + 1) / 2 * rect.width - e.clientX + rect.left, (1 - v.y) / 2 * rect.height - e.clientY + rect.top) }, [x, z] = board.cells[tile].mid
      floor = off(x, 0, z) < off(top.x0, TALL[top.k] * 0.4, top.z0)
    }
    return { tile, piece: top ? top.cell : -1, floor, who: mode === 'hall' && top ? top.s : -1, ground: mode === 'hall' && !top && !!p && list.some(o => Math.hypot(p.x - o.x, p.z - o.z) < 7) } // in the menu: whose piece, or the floor as far as you can see it
  }
  const down = new Map()
  let start = null
  canvas.addEventListener('pointerdown', e => {
    if (!board) return
    if (choice) { if (e.button) return; const i = aimed(e); if (i >= 0) chosen(i); else if (choice.t0 && performance.now() - choice.t0 > 200) chosen(); return }
    unteach(); canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, e)
    if (tools.loose) { const a = pick(e); if (e.button || (a.piece < 0 && a.tile < 0)) { start = null; letGo(); turning1 = e; return } }
    if (down.size > 1) { start = null; letGo(); return }
    const at = pick(e)
    start = { x: e.clientX, y: e.clientY, at, held: at.guest ? { cell: -1 } : on.grab(at.piece, at.tile), moved: false }; if (start.held && e.pointerType === 'mouse') mouse('grabbing')
    if (at.guest) { on.hover({ piece: -1, tile: -1 }, e); coach.want = FEEL.lift; coach.awake = dirty = true; on.sound('lift', 'p') }
    if (mode === 'hall' && start.held) { const p = [...pieces.values()].find(p => p.cell === start.held.cell); p.want = FEEL.lift; p.awake = true; start.p = p; start.off = [p.x - hit.x, p.z - hit.z]; /* it stays in the hand where you took it */ dirty = true }
  })
  function letGo() {
    if (!grabbed) return
    const p = grabbed; grabbed = null; if (p === coach) p.want = 0
    jump(p, p.x, p.z, performance.now(), true); dirty = true
  }
  canvas.addEventListener('pointermove', e => {
    if (choice && !down.has(e.pointerId)) { if (e.pointerType === 'mouse') { choice.over = aimed(e); mouse(choice.over >= 0 && !choice.end ? 'pointer' : 'default') } return }
    if (!down.has(e.pointerId)) { if (board && e.pointerType === 'mouse') { const a = pick(e), h = a.guest ? 'grab' : on.hot(a.piece, a.tile, a); mouse(h === true ? 'pointer' : h || 'default'); on.look(a.piece, false, a.tile); on.hover(a, e) } return }
    down.set(e.pointerId, e)
    if (turning1) { const l = tools.loose; if (l) { l.turn -= (e.clientX - turning1.clientX) * 0.006; l.tilt = Math.min(1.55 - view.tilt, Math.max(0.02 - view.tilt, l.tilt + (e.clientY - turning1.clientY) * 0.006)); aim() } turning1 = e; return }
    if (!start) return
    const dx = e.clientX - start.x, dy = e.clientY - start.y
    if (!start.moved && Math.hypot(dx, dy) < 7) return
    start.moved = true
    if (start.held) {
      grabbed ||= start.at.guest ? coach : [...pieces.values()].find(p => p.cell === start.held.cell)
      const p = point(e)
      if (p && grabbed) { grabbed.move = null; grabbed.gx = p.x; grabbed.gz = p.z; if (mode === 'hall') { grabbed.gx += start.off[0]; grabbed.gz += start.off[1]; nudge(swapAt(e)) } }
      return
    }
  })
  function up(e) {
    if (!down.delete(e.pointerId)) return
    turning1 = null; const s = start; start = null
    if (!s) return
    if (s.held) mouse(e.pointerType === 'mouse' ? 'grab' : 'default')
    if (s.at.guest) { const p = coach; if (!p || p.gone) return void (grabbed = null); p.want = 0; p.awake = dirty = true; if (!s.moved) return e.type === 'pointerup' && on.guestTap(); grabbed = null; if (Math.max(Math.abs(p.gx), Math.abs(p.gz)) > EDGE) { sendOff(p); on.guestAway() } else stand(p, p.gx, p.gz); return }
    if (mode === 'hall' && s.held) { s.p.want = 0; s.p.awake = dirty = true; if (s.moved && grabbed) { const p = grabbed, q = e.type === 'pointerup' ? aside : null; if (q && on.drop(q.cell)) trade(p, q); else { nudge(-1); letGo() } return } }
    if (mode === 'hall') { if (!s.moved && e.type === 'pointerup' && ritualHit(e)) return stepOn(); return !s.moved && e.type === 'pointerup' && on.tap(s.at.piece, s.at.tile, s.at.floor, s.at) }
    if (!s.moved || (!s.held && e.type === 'pointerup' && cellAt(point(e)) === s.at.tile)) return e.type === 'pointerup' && on.tap(s.at.piece, s.at.tile, s.at.floor)
    if (s.held) { const c = e.type === 'pointerup' ? cellAt(point(e)) : -1, p = grabbed, near1 = [...pieces.values()].filter(o => o !== p), on1 = ray.intersectObjects(near1.map(o => o.mesh), false)[0]; if (p) p.dropped = true; if (!on.drop(c, on1 ? near1.find(o => o.mesh === on1.object).cell : -1)) { if (p) p.dropped = false; letGo() } else grabbed = null }
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  // the view leans with the mouse wherever it is in the window, also over the buttons, and rests only when it has left the window
  if (!calm) { addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !rect) return; const to = v => Math.max(-1, Math.min(1, v * 2 - 1)); sway.tx = to((e.clientX - rect.left) / rect.width); sway.ty = to((e.clientY - rect.top) / rect.height) }, { capture: true, passive: true }); document.documentElement.addEventListener('pointerleave', () => { sway.tx = sway.ty = 0 }) }

  // the pace: how many pictures a second the player wants, one number for the game and one for the museum. Only whole steps of the screen's own speed run evenly, so it picks the fastest of those that is not above it
  const wish = { game: phone ? 95 : 80, museum: phone ? 32 : WALL ? 75 : 80 }, gaps = []; let hz = 60, lastRaf = 0, frozen = false, drawnAll = 0
  const paces = () => { const l = []; for (let n = 1; hz / n >= 28; n++) if (!l.length || l.at(-1) / (hz / n) > 1.29) l.push(hz / n); return l }
  let sliding = false // a piece is on its way: only then may a phone draw faster than 60
  const paceOf = (what, most = phone && !sliding && (!alive || Math.abs(view.to - view.turn) > 0.0005) ? 60 : Infinity) => paces().find(v => v <= Math.min(wish[what], opt.saver === 'on' ? 30 : most) * 1.04) || paces().at(-1) // a board that moves by itself already draws only about 30: capping its ticks would halve that
  function clockScreen(now) { // how fast this screen is, from the time between its ticks
    const g = now - lastRaf; lastRaf = now; if (g < 2 || g > 45) return; gaps.push(g); if (gaps.length < 90) return; const mid = gaps.sort((a, b) => a - b)[30]; gaps.length = 0
    const got = 1000 / mid, near = [60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 280, 300, 360].reduce((a, b) => Math.abs(b - got) < Math.abs(a - got) ? b : a), v = Math.abs(near - got) < near * 0.04 ? near : Math.round(got); if (v >= hz || ++clockScreen.less > 3) { hz = v; clockScreen.less = 0 } // a slow moment is not a slower screen
  }
  clockScreen.less = 0; let per = k => k
  let lastFrame = 0, drew = false // drew: the frame before this one made a new picture
  function frame(now) {
    requestAnimationFrame(frame)
    const was = gl.info.render.frame, done = gauge?.start(); step(now)
    if (upscaler?.on && gl.info.render.frame !== was) upscaler.run() // a new picture: make it big now, before the browser takes it
    done?.()
  }
  // how busy this game keeps the processor and the graphics card. Measured only while the debug panel is open
  let gauge = null
  function createGauge() {
    const x = gl.getContext(), T1 = x.getExtension('EXT_disjoint_timer_query_webgl2'), cpu = [], card = [], open = [], sum = (l, now) => { while (l.length && now - l[0][0] > 1000) l.shift(); return l.reduce((s, v) => s + v[1], 0) }
    return {
      start() {
        const t = performance.now(), q = T1 && open.length < 8 ? x.createQuery() : null; if (q) x.beginQuery(T1.TIME_ELAPSED_EXT, q)
        return () => {
          if (q) { x.endQuery(T1.TIME_ELAPSED_EXT); open.push(q) }
          while (open.length && x.getQueryParameter(open[0], x.QUERY_RESULT_AVAILABLE)) { const o = open.shift(); card.push([performance.now(), x.getQueryParameter(o, x.QUERY_RESULT) / 1e6]); x.deleteQuery(o) } // the card answers a few pictures later
          cpu.push([performance.now(), performance.now() - t])
        }
      },
      read() { const now = performance.now(); return { cpu: sum(cpu, now) / 10, busy: T1 ? sum(card, now) / 10 : null } }, // percent of the last second
    }
  }
  tag = createTag(T, world, () => { dirty = true })
  duck = createDuck(T, scene, clockwork, everyone, () => { dirty = true }, both)
  // Gumpherd, the coach: a white pawn with an orange on his head and a blade of grass on the orange. He drops onto the board, and you can drag him off it
  let gumpherd = null // built once and early, so he is ready long before he comes
  function makeCoach() {
    shapes.p.computeBoundingBox(); const r = 0.15, ball = new T.SphereGeometry(r, 40, 28), P = ball.attributes.position, pos = [], nor = [], col = [], idx = [...ball.index.array], c = new T.Color(), skin = new T.Color('#f58a14'), navel = new T.Color('#7f8f2c'), foot = new T.Color('#1d5a3a'), tip = new T.Color('#9ad03c')
    for (let i = 0; i < P.count; i++) { const a = Math.acos(Math.max(-1, Math.min(1, P.getY(i) / r))), dip = Math.exp(-((a / 0.3) ** 2)); pos.push(P.getX(i), P.getY(i) * 0.92 - 0.022 * dip, P.getZ(i)); nor.push(0, 0, 0); c.lerpColors(skin, navel, Math.exp(-((a / 0.17) ** 2))); col.push(c.r, c.g, c.b) } // pressed in around the stem, as an orange is
    const rows = 9, rise = 0.24, reach = 0.15, wide = 0.042, turn = 4.14
    for (const back of [0, 1]) { const at = pos.length / 3 // the blade: dark at the foot, bright at the point like the lawn. Two thin sides, each with its own light
      for (let i = 0; i <= rows; i++) { const u = i / rows, w = wide * Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.82)) ** 0.8 * (1 - u * 0.9), x = reach * u ** 1.6; c.lerpColors(foot, tip, u ** 0.8); for (const s of [-1, 1]) { const z = s * w; pos.push(x * Math.cos(turn) + z * Math.sin(turn), r * 0.92 - 0.03 + rise * (u - 0.3 * u * u), z * Math.cos(turn) - x * Math.sin(turn)); nor.push(0, 0, 0); col.push(c.r, c.g, c.b) } }
      for (let i = 0; i < rows; i++) { const a = at + i * 2, t = [a, a + 1, a + 2, a + 1, a + 3, a + 2]; idx.push(...(back ? t.reverse() : t)) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals()
    const body = new T.Mesh(shapes.p, candy('#e0ddd5')), peel = candy('#ffffff', null, true), fruit = new T.Mesh(g, peel); body.material.roughness = 0.06; body.material.ior = 2.33; peel.roughness = 0.34; peel.clearcoatRoughness = 0.16 // porcelain: a little darker than white, or its shine would be white on white
    fruit.position.y = fruit.userData.y = shapes.p.boundingBox.max.y + r * 0.62; for (const m of [body, fruit]) m.castShadow = m.receiveShadow = true; body.add(fruit); return body
  }
  let cost = 0, costOn = '', costBy = 1
  const tagSize = () => { const px = x => new T.Vector3(x, 0, 4 + W).project(cam).x * rect.width / 2; return Math.max(1, 89 / (px(1) - px(0))) } // never narrower than a finger
  function price(n) { // hangs the price on the front edge, as high and as far out as the frame of this board is there. n: 0 takes it away
    cost = n; costOn = halves.join(); if (!n) return tag.show(0)
    const edge = 4 + W, size = costBy = tagSize()
    ray.set(new T.Vector3(0.02, 3, edge - 0.19), new T.Vector3(0, -1, 0)); const rail = []; world.traverseVisible(o => { if (o.userData.look === 'frame' || o.userData.look === 'rail') rail.push(o) }); const top = ray.intersectObjects(rail, false)[0]
    const high = top ? top.point.y : 0; let out = edge; for (const x of [-0.42, 0.02, 0.42]) { ray.set(new T.Vector3(x, high - 0.06, edge + 2), new T.Vector3(0, 0, -1)); out = Math.max(out, ray.intersectObjects(rail, false)[0]?.point.z ?? 0) } // some frames are wider, and a canyon is not straight
    tag.show(n, new T.Vector3(0, high, out + 0.008), size, cam.position)
  }
  function priceAt() { const b = tag.corners().map(v => { v.project(cam); return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height] }), x = b.map(p => p[0]), y = b.map(p => p[1]); return { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) } }
  function guest(cell) { // a cell stands him there; null sends him away
    if (cell === null) { if (coach && !coach.gone) sendOff(coach); return }
    if (coach && !coach.gone) return; coach?.mesh.removeFromParent()
    const mesh = gumpherd ||= makeCoach(), [x, z] = board.cells[cell].mid, now = performance.now(), high = calm ? 0 : 3; delete mesh.userData.was
    coach = { id: 'coach', mesh, k: 'p', s: -1, cell, x, z, x0: x, y0: high, z0: z, sq: 0, sv: 0, lift: 0, lv: 0, want: 0, tx: 0, tz: 0, face: facing(seat), born: now, move: high ? { x, y: high, z, t: now, ms: 420, up: 0 } : null }; mesh.position.set(x, high, z); mesh.scale.setScalar(0.001); army.add(mesh); dirty = true
  }
  function sendOff(p) { // one hop, outwards when he is beside the board, and he is gone
    const now = performance.now(), d = Math.hypot(p.x0, p.z0), out = Math.max(Math.abs(p.x0), Math.abs(p.z0)) > EDGE ? 0.9 / d : 0; p.want = 0; p.x = p.x0 * (1 + out); p.z = p.z0 * (1 + out); p.move = { x: p.x0, y: p.y0, z: p.z0, t: now, ms: 360, up: 0.45, mute: true }; p.gone = now + 170; p.awake = dirty = true
  }
  const EDGE = 4.4 // from here on he is off the board
  function guestScreen() { if (!coach || coach.gone || coach === grabbed) return null; const v = new T.Vector3(coach.x0, coach.y0 + 1.42, coach.z0).project(cam); return [(v.x + 1) / 2 * rect.width + rect.left, (1 - v.y) / 2 * rect.height + rect.top] } // above his head, in page pixels
  // the lawn comes back to those who stayed away: one tile of grass beside your pawn on the title screen. Stepping on it opens the lawn board
  const turf1 = { g: null, slab: null, seat: -1, t0: 0, done: false }
  function ritual(seat) { // seat: whose pawn will step on it. null takes it away
    if (turf1.g) { scene.remove(turf1.g); turf1.g = null }
    turfUse.even1.value = 0 // the lawn board has its taller and shorter patches again
    if (seat === null || mode !== 'hall') return
    const p = [...pieces.values()].find(o => o.s === seat); if (!p) return
    const lawn = BOARDS.lawn, g = new T.Group(), tile = lawnTile(), hit = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ visible: false })) // the square is the lawn board's own: its grass, its colours
    turfUse.ground.value = photo(lawn.real[0][0]) || null; turfUse.grain1.value = lawn.real[0][2]; turfUse.pal.value.forEach(c => c.set(lawn.light).lerp(new T.Color(lawn.dark), 0.5)); turfUse.even1.value = 1; opening.value.z = 99 // both squares of the checker the same, so blades past the edge are not lighter than the rest
    tile.position.set(-0.5, 0, 0.5); const earth = new T.Mesh(new T.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: lawn.dark, map: photo(lawn.real[0][0]) || null, roughness: 0.95 })); earth.position.y = 0.003; earth.receiveShadow = true; g.add(earth, tile, hit); g.position.set(p.x + 1, 0, p.z); g.scale.y = 0.001; scene.add(g); Object.assign(turf1, { g, slab: hit, seat, t0: performance.now(), done: false }); dirty = true
  }
  const ritualHit = e => { if (!turf1.g || turf1.done) return false; point(e); return ray.intersectObject(turf1.slab, false).length > 0 }
  function ritualStep(now) { if (!turf1.g || turf1.done) return; const k = Math.min(1, (now - turf1.t0) / 1500); turf1.g.scale.y = 1 - (1 - k) ** 3; if (k < 1) dirty = true }
  function stepOn() { // your pawn walks onto the grass; on.ritualStep(ms) says when it has arrived
    const p = [...pieces.values()].find(o => o.s === turf1.seat); turf1.done = true; if (!p) return on.ritualStep?.(0)
    p.x = turf1.g.position.x; p.z = turf1.g.position.z; const end = jump(p, p.x, p.z, performance.now()); dirty = true; on.ritualStep?.(end - performance.now())
  }
  // the names of squares, written on the squares themselves: [{ cell, text }]. An empty list wipes them
  const notes = new T.Group(); scene.add(notes)
  function tileNotes(list) {
    notes.traverse(o => { o.material?.map?.dispose(); o.material?.dispose(); o.geometry?.dispose() }); notes.clear(); dirty = true
    for (const { cell, text } of list) {
      const c = document.createElement('canvas'); c.width = 160; c.height = 80; const x = c.getContext('2d'); x.fillStyle = 'rgba(255, 255, 255, .9)'; x.beginPath(); x.roundRect(18, 12, 124, 56, 28); x.fill(); x.font = '700 38px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1b2030'; x.fillText(text, 80, 42)
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; const m = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })), [x0, z0] = board.cells[cell].mid // upright, facing you, over everything, and at the near edge of the square so a piece on it does not cover it
      m.scale.set(0.8, 0.4, 1); m.position.set(x0, 0.2, z0 + 0.34 * Math.cos(angle(seat))); m.renderOrder = 12; m.raycast = () => {}; notes.add(m)
    }
  }
  function step(now) {
    if (!board) return
    clockScreen(now); const each = 1000 / paceOf(reel && !close ? 'museum' : 'game'); if (now - lastFrame < each - 500 / hz) return
    { const n = Math.min(50, now - lastFrame) * 0.18; per = k => 1 - (1 - k) ** n } // things that close in on their goal bit by bit take the same time at every pace
    if (!open) { lastFrame = now; if (board && shapes.p && !waking) { waking = true; wake() } return }
    hold(); if (fade) blendIn(now)
    if (gl.info.render.calls) { spent = { calls: gl.info.render.calls, triangles: gl.info.render.triangles + Math.round(gl.info.render.lines / 3) }; gl.info.reset() }
    if ((tools.wire || tools.normals) && now - toolT > 120) { toolT = now; inspect() }
    ritualStep(now); duck?.step(now); if (tag.on && (halves.join() !== costOn || Math.abs(tagSize() - costBy) > 0.1)) price(cost); if (tag.moving) tag.step(now)
    let stale = dirty // shadows are only redrawn when something that casts one has moved
    const dx = sway.tx - sway.x, dy = sway.ty - sway.y
    if (Math.abs(dx) + Math.abs(dy) > 0.002 && !grabbed) { const k = 1 - Math.exp(-Math.min(50, now - lastFrame) / 160); sway.x += dx * k; sway.y += dy * k; aim() }
    const gap = view.to - view.turn
    if (Math.abs(gap) > 0.0005) { view.turn += gap * per(0.12); aim() } else if (gap) { view.turn = view.to; aim() }
    const dt = (now - lastFrame) / 1000; lastFrame = now; if (alive || (phone && drew && !reel)) keepUp(dt * 1000)
    if (trip) { journey(now); stale = true }

    if (sliding = animate(now)) dirty = stale = true
    if (mode === 'hall' ? glide() : slideStep()) stale = true
    if (cheers.length) cheering(now)
    if (ended && now - endAt < 14500) finale(now)
    if (struck.length) playing(now)
    if (gift && handing(now, Math.min(0.05, dt))) dirty = stale = true
    if (reel) shoot(now)
    if (choice) choosing(now)
    const dreamy = mats.some(m => m.userData.rain); // the special colours always move: no setting, quality level or reduced motion stops them
    if (dreamy) dream.value = now / 1000 % 3600
    if (alive || dreamy) { const s = now / 1000 % 3600; clockwork.value = s; if (wet) wade(); if (pools3[0] || pools3[1]) light1?.tick(s, opt.water); if (rios[0] || rios[1]) printing(); if (dancing) { pulse(now); shine(); talk(now) } if (towns[0] || towns[1]) hover(); if (rios[0] || rios[1] || sakuras[0] || sakuras[1]) breeze(); if (!dirty && frozen) return; if (!dirty && (!phone || now - lived > 28)) { lived = now; calmFor = 16; draw(); return } }
    if (!dirty && faceDue > 0 && opt.pieces === 'on') { faceDue--; mirrorPieces(); dirty = true } // the rest of the picture for the pieces to mirror, once everything has stopped moving
    if (!dirty) { drew = false; if (calmFor < extras() && !close && !tools.wire) { refine() } return }
    dirty = false; calmFor = 0; drew = true; if (stale) { if (casterMoved()) { gl.shadowMap.needsUpdate = true; faceDue = 5 } shade() }; if (faceDue > 0 && opt.pieces === 'on') { faceDue--; mirrorPieces() } if (opt.mirror !== 'off') reflect(); draw(); on.frame()
  }
  requestAnimationFrame(frame)

  return {
    closeUp(o) { close = o; fit() }, use,
    film(f) { if (!!f !== !!reel) { if (f) eased = ease; else if (ease !== eased) { ease = eased; resize() } } reel = f; if (!f) fit(); dirty = true }, // f(now) -> { p, at, fov, and for a close-up lens and focus }: somebody else holds the camera
    spin(a) { for (const p of pieces.values()) p.mesh.rotation.y = p.face = facing(p.s) + a; dirty = true },
    build, hall, price, priceAt, priceSold: () => tag.sold(), speak, setDark, setBoards, warm, previs, prime, travel, reskin, pawnPic, wrap, planGift(i) { const [x, z] = board.cells[i].mid, p = planGift(x, z); return [p.off, p.gap] }, hitWith, recolor, finish, setGame, setOwn, mark, setQuality,
    choose, chosen, unchoose, get choosing() { return !!choice && !choice.end },
    teach, get held() { return mode === 'hall' && grabbed ? [grabbed.s, aside?.s] : [] }, danger: warn, look: tint, ideas, guest, guestScreen, tileNotes, ritual, cheer, setSeat,
    setPad(top, bottom) { if (pad.top !== top || pad.bottom !== bottom) { pad = { ...pad, top, bottom }; slide() } },
    setSide(right, sheet = 0) { if (pad.right !== right || pad.sheet !== sheet) { pad = { ...pad, right, sheet }; slide() } }, // room the settings panel takes: on the right, or at the bottom on a phone
    hop(s) { for (const p of pieces.values()) if ((p.k === 'k' || mode === 'hall') && p.s === s && !p.move && !calm) { p.hop = performance.now(); p.hop2 = 0 } },
    peak() { let y = Infinity; for (const p of pieces.values()) { const g = shapes[p.k]; if (!g.boundingBox) g.computeBoundingBox(); const v = new T.Vector3(p.x0, g.boundingBox.max.y, p.z0).project(cam); y = Math.min(y, (1 - v.y) / 2 * rect.height + rect.top) } return y }, // the top of the highest piece on the screen
    above(s) { // screen position over a king, or over that player's edge if the king is gone
      const k = [...pieces.values()].find(p => p.s === s && (p.k === 'k' || mode === 'hall')), m = board.cells[board.home[s]?.[4]]?.mid || [0, 0]
      const v = k ? k.mesh.position.clone().setY(mode === 'hall' ? (k === grabbed ? k.mesh.position.y : Math.min(k.mesh.position.y, 0.5)) + bulk() * (TALL[k.k] - 0.13 + (k.crown ? 0.17 : 0)) : k.mesh.position.y + 2) : new T.Vector3(m[0], 0.5, m[1])
      v.project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    glow(color) { // the light inside a special piece, blurred to four colours from left to right. The same sums as in candy()
      const p = [...pieces.values()].find(p => p.mesh.material.userData.rain === color && (p.k === 'k' || mode === 'hall')); if (!p) return null
      const { sin, cos, max, min, PI } = Math, w = (h, d) => 0.5 + 0.5 * cos(2 * PI * (h + d)), step = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), t1 = dream.value * 0.3, sky1 = [p.x * 0.37, 0, p.z * 0.53]
      const hue = color === RAINBOW ? h => [0, 0.67, 0.33].map(d => w(h, d)) : color === GLOOM ? h => mixed([0.05, 0.047, 0.06].map(v => v + 0.3 * w(h, 0) ** 3), [0.72, 0.012, 0.025], step(0.9, 1, w(h, 0.42))) : h => mixed(mixed(mixed([0.02, 0, 0.06], [0.42, 0.06, 0.95], w(h, 0) ** 1.6), [0.03, 0.12, 1], step(0.72, 1, w(h, 0.3))), [1, 0.2, 0.03], step(0.93, 1, w(h, 0.56)))
      return [-0.2, -0.07, 0.07, 0.2].map(x => { const sum = [0, 0, 0]; let n = 0
        for (const dx of [-0.07, 0, 0.07]) for (const y of [0.1, 0.25, 0.4, 0.55, 0.7, 0.82]) for (const d of [0.03, 0.2, 0.37]) { let s = [x + dx, y - d * 0.3, 0.2 - d].map((v, i) => v * 1.75 + sky1[i]); const [a, b, c] = s; s = [a + 0.42 * sin(b * 2.1 + t1), b + 0.42 * sin(c * 2.1 + t1 * 1.3), c + 0.42 * sin(a * 2.1 + t1 * 0.8)]; const [e, f, g] = s; s = [e + 0.2 * sin(g * 4.3 - t1 * 1.7), f + 0.2 * sin(e * 4.3 - t1 * 1.1), g + 0.2 * sin(f * 4.3 - t1 * 1.4)]
          const f1 = sin(s[0] * 2) * cos(s[2] * 1.6) + sin(s[1] * 2) * cos(s[0] * 1.6) + sin(s[2] * 2) * cos(s[1] * 1.6), k = 0.25 + (0.5 + 0.5 * sin(f1 * 4.4 + t1)) ** 4; hue(f1 * 0.3 + s[1] * 0.24 + t1 * 0.35 + d * 0.6).forEach((v, i) => sum[i] += v * k); n += k }
        const grey = (sum[0] + sum[1] + sum[2]) / 3, c = sum.map(v => max(0, grey + (v - grey) * (color === RIFT ? 1.15 : 1.7)) / n), soft1 = color === RAINBOW ? mixed(c, [1, 1, 1], 0.34) : c.map(v => v * (color === GLOOM ? 0.24 : 0.62)); return 'rgb(' + soft1.map(v => Math.round(255 * min(1, v) ** (1 / 2.2))).join(' ') + ')' })
    },
    top(id) { // screen position just above a piece, clear of a "!" or move mark that is already there
      const p = pieces.get(id); if (!p) return null
      const up = TALL[p.k] + 0.12 + (cheers.some(c => c.p === p) ? 0.9 : danger.children.some(d => d.userData.cell === p.cell) ? 0.35 : 0)
      const v = p.mesh.position.clone(); v.y += up; v.project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    under(list) { // screen position on the floor in front of these players, or of their board
      const at = [...pieces.values()].filter(p => list.includes(p.s)); if (!at.length) return null
      const px = (x, y, z) => { const v = new T.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height] }, c = camps.length && camps[crowd.find(p => list.includes(p.s))?.team]
      if (!c) return px(at.reduce((n, p) => n + p.x, 0) / at.length, 0, Math.max(...at.map(p => p.z)) + 0.7)
      const top = px(c.x, -0.05, c.z + 1.4), low1 = px(c.x, -THICK, c.z + 1.39), high = low1[1] - top[1]; return high > 42 ? [low1[0], (top[1] + low1[1]) / 2 - 23] : [low1[0], low1[1] + 8]
    },
    screenOf(i) { const m = board.cells[i].mid, v = new T.Vector3(m[0], 0, m[1]).project(cam); return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height] },
    tool(name, on) { if (name === 'loose') { tools.loose = on ? { turn: 0, tilt: 0, zoom: 1 } : null; aim() } else { tools[name] = on; inspect() } },
    options: () => ({ ...opt, res: Math.min(topRes(), opt.res || Math.round(gl.getPixelRatio() / devicePixelRatio * 10) * 10) }), topRes, smooth: gl.getContextAttributes().antialias,
    paces: () => paces().map(v => Math.round(v)).reverse(), pace: what => Math.round(paceOf(what)), setPace(what, v) { wish[what] = v }, freeze(on) { frozen = on; dirty = true }, // freeze: nothing moves by itself, while the settings lie over it
    gauge(on) { gauge = on ? gauge || createGauge() : null },
    info() { const x = gl.getContext(), e = x.getExtension('WEBGL_debug_renderer_info'); return { ...spent, ...gauge?.read(), drawn: drawnAll, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, programs: gl.info.programs.length, width: gl.domElement.width, height: gl.domElement.height, scale: ease, card: e ? String(x.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '' } },
  }
}
