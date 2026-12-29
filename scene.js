// The 3D board: tiles, pieces, camera, picking. Knows nothing about rooms or rules beyond the board layout.
import * as T from './lib/three.module.min.js'
import { flare, FLARE, strike, isKit } from './vfx.js'
import { falling } from './drop.js'
import { BOARDS } from './stuff.js'
import { boardFor, MODES, HEXAGON } from './rules.js'

const G = 1.618
const THEMES = { // the board, the page behind it, and the lobby floor (tile, tile2: its two squares)
  light: { light: '#e6e9ef', dark: '#a3adbc', lane: '#bdc5d1', lane2: '#cad1db', frame: '#66728a', shade: '#39415a', bounce: '#e8edf5', stone: '#8d939e', back: '#dfe3ea', page: '#ffffff', tile: '#ffffff', tile2: '#b4bfd0', gain: [1.075, 1.095, 1.12], sun: 2.1, sky: 0.72 },
  dark: { light: '#747e92', dark: '#485164', lane: '#586175', lane2: '#616b80', frame: '#2c3341', shade: '#05070b', bounce: '#8f9ab0', stone: '#666d7b', back: '#171b24', page: '#12151c', tile: '#1f2531', tile2: '#39425a', gain: [1, 1, 1], sun: 1.75, sky: 0.6 },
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
const upside = { value: 0 } // above 0 while the reflection is drawn: how far up it reaches
function grounded(m) { // pieces know how high they are: light bounces up from the board, and reflections fade with height
  m.customProgramCacheKey = () => 'grounded'
  m.onBeforeCompile = p => {
    p.uniforms.upside = upside; p.uniforms.bounces = bounces; p.uniforms.feels = feels; p.uniforms.tints = tints
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vSide, vPale;').replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 put = modelMatrix * vec4(transformed, 1.0); vHigh = abs(put.y); vSide = smoothstep(-0.4, 0.4, put.z); vec2 foot = modelMatrix[3].xz * 3.14159265; vPale = smoothstep(-0.35, 0.35, sin(foot.x) * sin(foot.y));')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vSide, vPale; uniform float upside; uniform vec3 bounces[2], tints[4]; uniform float feels[2];')
      .replace('#include <normal_fragment_maps>', '#ifdef USE_NORMALMAP_OBJECTSPACE\n  vec4 fine = texture2D(normalMap, vNormalMapUv); vec3 bend = (fine.xyz * 255.0 - 128.0) / 127.0;\n  normal = normalize(normal + normalMatrix * (bend * abs(bend) * 2.0)); diffuseColor.rgb *= fine.a;\n#endif')
      .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n  clearcoatNormal = normal;\n#endif')
      .replace('#include <opaque_fragment>', `
  float down = 0.5 - 0.5 * inverseTransformDirection(normal, viewMatrix).y, feel = mix(feels[0], feels[1], vSide), fall = exp(-vHigh * mix(1.9, 0.85, feel));
  vec3 from = mix(mix(tints[1], tints[0], vPale), mix(tints[3], tints[2], vPale), vSide), bounce = mix(mix(bounces[0], bounces[1], vSide), from, step(0.001, feel) * 0.7); // the colour of the square right under the piece
  outgoingLight *= mix(vec3(1.0), bounce * 1.1, feel * 0.85 * fall * (0.4 + 0.6 * down)); // the foot of a piece takes on the colour of the board
  outgoingLight += mix(diffuseColor.rgb, vec3(1.0), feel * 0.6) * bounce * down * mix(down, 1.0, feel * 0.5) * fall * (0.75 + feel * 0.95);
  { float box = 1.0 - smoothstep(0.0, 0.85, vHigh); box *= box; outgoingLight = mix(outgoingLight, outgoingLight * bounce * 1.25 + bounce * 0.16, feel * 0.62 * box); } // a soft box of that light around the foot, fading out upwards
  #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (upside > 0.5) { float k = clamp(1.0 - vHigh / (0.9 * upside), 0.0, 1.0); gl_FragColor *= k * k; }')
  }
  return m
}
function candy(color, fx, bare) { // bare: a shape without the baked picture // fx: a taken piece, which flashes and then crumbles away in small cubes // glossy coat, plus a soft glow of its own colour along the edges
  const m = grounded(new T.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07 })), base = m.onBeforeCompile
  if (!bare) skinned(m)
  m.customProgramCacheKey = () => 'candy'
  if (fx) m.customProgramCacheKey = () => 'crumble'
  m.onBeforeCompile = p => {
    base(p)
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
  function mirrored(m) {
    m.onBeforeCompile = p => {
      Object.assign(p.uniforms, mirror)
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
    const back = scene.background, others = [backdrop, world, marks, danger, looking, arrows, signsUp, spots, outline, inside, strikes]
    others.forEach(o => o.visible = false); scene.background = null; army.scale.y = -1; upside.value = mode === 'hall' ? 1.6 : 1; const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false
    gl.setRenderTarget(glass); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null)
    others.forEach(o => o.visible = true); backdrop.visible = sheer > 0; scene.background = back; army.scale.y = 1; upside.value = 0; gl.shadowMap.needsUpdate = due
  }
  // contact shadow: one wide, soft spot under every piece
  const soft = (() => {
    const n = 64, d = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 31.5, k = r >= 1 ? 0 : Math.exp(-r * r * 3.2) * (1 - r * r) ** 2; d.set([255, 255, 255, 255 * k], i * 4) }
    const t = new T.DataTexture(d, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t
  })()
  const spots = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false }), 80)
  spots.frustumCulled = false; spots.renderOrder = -1; scene.add(spots)
  const dim = new T.Color(LOOK.shade), put = new T.Matrix4(), where = new T.Vector3(), wide = new T.Vector3(), still = new T.Quaternion()
  const wideOf = g => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox.max.x } // how wide a piece stands
  const FOOT = { p: 1.5, n: 1.65, b: 1.62, r: 1.68, q: 1.74, k: 1.8 }
  function shade() {
    let n = 0
    for (const p of pieces.values()) {
      const up = Math.max(0, p.mesh.position.y), size = FOOT[p.k] * Math.max(0, 1 - up * 0.9)
      if (size < 0.02) continue
      put.compose(where.set(p.mesh.position.x, 0.003, p.mesh.position.z), still, wide.set(size, 1, size))
      spots.setMatrixAt(n, put); spots.setColorAt(n++, dim)
    }
    spots.material.opacity = 0.42 * (1 - 0.6 * sheer); spots.count = n; spots.instanceMatrix.needsUpdate = true; if (spots.instanceColor) spots.instanceColor.needsUpdate = true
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
    world.traverse(o => o.geometry?.dispose()); world.clear()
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
    const table = new T.Mesh(new T.CircleGeometry(60, 48).rotateX(-Math.PI / 2).translate(0, -0.35, 0), new T.ShadowMaterial({ opacity: 0.16 }))
    table.receiveShadow = true
    world.add(slab, table); paint()
  }

  // ---------- a small piece of every board, for the picker: two by two squares in a frame, with the very same surfaces ----------
  let mini = null; const shown = new Map()
  function previs(id, back) { // a picture, or null while its surface is still loading
    const key = id + back + night; if (shown.has(key)) return shown.get(key)
    const now = dusk; dusk = +night; lookAt(dusk); try { return portrait(id, back, key) } finally { dusk = now; lookAt(dusk) }
  }
  function portrait(id, back, key) {
    if (!mini) {
      const W = 0.3, D = 1 / G ** 3, soft = 0.05, R = 0.24, room = new T.Scene(), cam = new T.PerspectiveCamera(20.5, 1, 0.1, 40), lamp = sun.clone(); lamp.castShadow = false; lamp.position.set(-8, 15, 9); room.add(lamp); cam.position.set(0, 6.1, 4.9); cam.lookAt(0, -0.14, 0.06)
      const parts = [0, 1].map(dark => [merge([[-1, -1], [0, 0], [-1, 0], [0, -1]].filter(([x, z]) => ((x + z) % 2 !== 0 ? 1 : 0) === dark).map(([x, z]) => new T.ShapeGeometry(loopShape([[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(p => [...p, Math.abs(p[0]) + Math.abs(p[1]) === 2 ? R : 0]), 0)))), dark ? 'dark' : 'light', dark])
      const a = 1 + W - soft; parts.push([smooth(new T.ExtrudeGeometry(loopShape([[-a, -a], [a, -a], [a, a], [-a, a]], R + W - soft), { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 6 })).translate(0, 0, -0.003 - D - soft), 'frame', 2])
      for (const [g, look, deep] of parts) { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(g.rotateX(-Math.PI / 2), mat); mat.userData.own.room.value.set(1, R, 0, 1); o.userData = { look, skin, mini: true }; room.add(o) }
      room.environment = scene.environment; mini = { room, cam, parts: room.children.filter(o => o.isMesh) }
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
      light.pool.value[i++]?.set(l.x, l.z, l.k)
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
  float near = 0.0; for (int i = 0; i < 4; i++) { vec2 d = vWhere - pool[i].xy; near += pool[i].z * exp(-dot(d, d) / 5.6); }
  near = 1.0 - exp(-near * 1.9);
  vec2 q = vWhere + 0.5, w = max(fwidth(q), 0.0001), c = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w; // squares with soft edges at any distance
  diffuseColor.rgb = mix(tile, tile2, (0.5 - 0.5 * c.x * c.y) * near); diffuseColor.a *= smoothstep(0.0, 0.34, near);`)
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
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { page, sky }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: `uniform vec3 page; uniform vec4 sky;
void main() { float grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5; gl_FragColor = vec4(mix(page * 0.82, sky.rgb, smoothstep(0.05, 1.0, gl_FragCoord.y * sky.w)) + grain / 200.0 * page.r, 1.0);
#include <colorspace_fragment>
}` })); backdrop.renderOrder = -1000; backdrop.frustumCulled = false; backdrop.raycast = () => {}; backdrop.visible = false; scene.add(backdrop)
  const zenith = [new T.Color('#fbfdff'), new T.Color('#2c374b')], up1 = new T.Color()
  function paint() { // puts the right colours on everything that is not a piece
    lookAt(dusk); const high = quality === 'high', sides = classic() ? [halves[near(0) ? 1 : 0], halves[near(0) ? 0 : 1]].map(b => BOARDS[b]) : [null, null] // far, near
    sides.forEach((b, i) => { bounces.value[i].set(b?.feel ? b.bounce : LOOK.bounce).multiplyScalar(high ? 1 : 0); feels.value[i] = high && b ? b.feel : 0; if (b) ['light', 'dark'].forEach((k, j) => { const c = tints.value[i * 2 + j].set(b.skin === 7 ? b.bounce : b.skin === 12 && colors.length > 1 ? colors[(near(0) === 1 ? 0 : 1) ^ i ? 0 : 1] : b[k]); c.multiplyScalar((1 - 0.5 * dusk) / Math.max(0.3, c.r, c.g, c.b)) }) })
    const same = sides[0] && sides[0] === sides[1], moves = b => pooled(b) || b?.skin === 7; alive = high && !calm && sides.some(moves); burning = high && !calm ? sides.map(b => b?.skin === 7) : [false, false]; sheer = high ? sides.filter(b => b?.skin === 10).length / 2 : 0; wet = sides.some(pooled); { const was = pools3.join(); pools3 = sides.map(pooled); if (was !== pools3.join()) for (const p of pieces.values()) p.awake = true }
    page.value.set(LOOK.back); up1.copy(zenith[0]).lerp(zenith[1], dusk); sky.value.set(up1.r, up1.g, up1.b, 1 / gl.domElement.height); backdrop.visible = sheer > 0
    if (classic() && colors.length > 1) teams.value.forEach((c, i) => c.set(colors[near(0) === i ? 0 : 1]))
    sun.intensity = LOOK.sun; scene.environmentIntensity = LOOK.sky
    dim.set(LOOK.shade); stone.color.set(LOOK.stone); light.tile.value.set(LOOK.tile); light.tile2.value.set(LOOK.tile2); light.gain.value.set(...LOOK.gain); scene.background.set(mode === 'hall' ? LOOK.page : LOOK.back)
    for (const o of world.children) if (o.userData.look) {
      const b = sides[o.userData.half]; if (o.userData.skin) o.material.userData.own.room.value.set(4, BEND, b && !same ? o.userData.half ? 1 : -1 : 0, 0)
      put_on(o, b)
    }
    shade(); dirty = true
  }
  function put_on(o, b) { // gives a light, dark or frame part the surface of a board
    const l = o.userData.look === 'frame' && o.userData.mini && b?.rail ? 'rail' : o.userData.look, m = o.material, plain = !b || b === BOARDS.slate; m.color.set((plain ? LOOK[l] : b[l]) || '#888888'); if (!plain) m.color.multiplyScalar(1 - 0.5 * dusk)
    if (l === 'rail') { o.visible = !!b?.rail && (o.userData.mini || o.userData.curb === (b.skin === 14)); if (!b?.rail) return true }
    if (o.userData.skin) {
      const r = b?.real?.[['light', 'dark', 'frame', 'rail'].indexOf(l)], t = r && photo(r[0]), own = m.userData.own, was = o.userData.skin.value; o.userData.skin.value = r ? t ? b.skin === 6 || b.skin === 7 || (pooled(b) && l !== 'frame' && l !== 'rail') ? b.skin : 11 : 0 : b && (l !== 'frame' || b.skin === 10 || b.skin === 12 || b.skin === 13) ? b.skin : 0
      if (was !== o.userData.skin.value) m.needsUpdate = true
      if (pooled(b)) { own.web.value = nets(); if (b.skin === 14) own.waves.value = photo('waves') }
      if (t) { own.inlay.value.set(b.inlay || 0); own.vary.value = b.vary || 1; own.scan.value = t; own.real.value.set(r[1], r[2], r[3], r[4]) }
      if (b) ['light', 'dark'].forEach((k, i) => { own.pal.value[i].set(b[k]).multiplyScalar(1 - 0.5 * dusk) })
    }
    if (l === 'frame') { m.metalness = b?.metal || 0; m.roughness = b?.metal > 0.2 ? 0.32 : 0.5 }
    return !(b?.real || []).some(r => r && !scans[r[0]]) && (!pooled(b) || !!net && (b.skin !== 14 || !!scans.waves))
  }
  const setDark = (on, atOnce) => { night = on; if (!board || calm || atOnce) { dusk = +on; fade = null; paint() } else fade = { from: dusk, t: performance.now() }; dirty = true }
  function blendIn(now) { const k = Math.min(1, Math.max(0, now - fade.t) / 610); dusk = fade.from + (+night - fade.from) * (0.5 - 0.5 * Math.cos(Math.PI * k)); if (k === 1) fade = null; paint() } // in step with the page around it
  // A surface is made ready out of sight: its pictures are loaded and its program is compiled while the game runs on. Only then does the board change
  const readied = new Map(), ready = new Set()
  const warm = id => {
    if (!BOARDS[id]) return Promise.resolve(); if (readied.has(id)) return readied.get(id)
    const job = (async () => {
      const b = BOARDS[id], names = (b.real || []).filter(Boolean).map(r => r[0]); if (b.skin === 14) names.push('waves'); names.forEach(photo); if (pooled(b)) nets(); await Promise.all(names.map(n => loads[n]).concat(pooled(b) ? loads.net : []))
      const g = new T.Group(); ['light', 'dark', 'frame'].forEach((look, deep) => { const [mat, skin] = dressed(new T.MeshStandardMaterial({ roughness: 0.5 }), deep), o = new T.Mesh(new T.PlaneGeometry(1, 1), mat); o.receiveShadow = true; o.userData = { look, skin }; put_on(o, b); g.add(o) })
      for (const n of names) if (scans[n]) { gl.initTexture(scans[n]); await new Promise(k => setTimeout(k)) }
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
  let net = null // light on the floor of a pool: 32 pictures of one net that changes shape, in a loop
  const nets = () => {
    if (net === null) { net = false; loads.net = fetch(new URL('./scans/caustics.webp', import.meta.url)).then(r => r.blob()).then(createImageBitmap).then(b => { const c = document.createElement('canvas'), n = 256, all = new Uint8Array(n * n * 33 * 4); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0)
      for (let i = 0; i < 33; i++) all.set(g.getImageData(i % 8 * n, (i >> 3) * n, n, n).data, i * n * n * 4) // 32 moments of the light, then one picture of foam
      const t = new T.DataArrayTexture(all, n, n, 33); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; net = t; paint() }).catch(() => {}) }
    return net || null
  }
  const clockwork = { value: 0 }, heat = { value: new T.Vector3() } // heat: where a flare is about to come out, and how strongly it glows
  let sheer = 0, pools3 = [false, false] // which half, far and near, is a pool
  const sunk = (x, z) => (pools3[0] || pools3[1]) && Math.max(Math.abs(x), Math.abs(z)) < 4 ? 0.034 * (() => { const k = Math.min(1, Math.max(0, (z + 0.3) / 0.6)); return pools3[0] * (1 - k) + pools3[1] * k })() : 0
  // where the pieces stand, for the foam around them: one number for each square
  const feet = new Uint8Array(64), feetMap = new T.DataTexture(feet, 8, 8, T.RedFormat), stood = new Float32Array(64)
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
      base(p); Object.assign(p.uniforms, own, { deep: { value: deep }, tick: clockwork, teams, page, sky, heat, feet: { value: feetMap }, lava: { value: skin.value === 7 ? cracked().map : null } })
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWhere; varying float vTall;').replace('#include <project_vertex>', '#include <project_vertex>\n  vWhere = transformed.xz; vTall = transformed.y;')
      // how a surface mirrors the pieces follows from how rough it is: polished = clear and strong, rough = blurred and faint. Metal mirrors most, in its own colour
      p.fragmentShader = p.fragmentShader.replace('* 0.0008;', '* (skin > 0 ? 0.0006 + 0.013 * roughnessFactor : 0.0008);')
        .replace('  outgoingLight = outgoingLight * (1.0 - seen.a * strength)', '  if (skin > 0) { float polish = 1.0 - min(roughnessFactor, 1.0), rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0); strength = mix(polish * polish * (0.46 + 0.5 * rim), polish * (0.8 + 0.2 * rim), shiny); if (skin == 6) strength = min(strength * 1.5, 0.8); seen.rgb *= mix(vec3(1.0), min(diffuseColor.rgb * 1.15, vec3(1.0)), shiny); }\n  outgoingLight = outgoingLight * (1.0 - seen.a * strength)')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vWhere.y * cutAt < 0.0) discard;') // each half of the frame belongs to one player
        .replace('#include <common>', `#include <common>
varying vec2 vWhere; varying float vTall; uniform sampler2D scan; uniform vec4 real; uniform vec3 inlay; uniform float vary, cutAt; const int skin = ${skin.value}; uniform float deep, tick; uniform vec3 pal[2], heat, teams[2], page; uniform vec4 room, sky; uniform sampler2D feet, lava, waves; uniform mediump sampler2DArray web; // room: half the width, corner, which side of the middle is a wall, 1 = a small sample
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec4 cells(vec2 c) { vec2 cell = floor(c), who = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = cell + vec2(x, y), at = o + vec2(h3(vec3(o, 1.0)), h3(vec3(o, 2.0))); float d = distance(c, at); if (d < a) { b = a; a = d; who = o; } else b = min(b, d); } return vec4(b - a, h3(vec3(who, 7.0)), h3(vec3(who, 4.0)) - 0.5, h3(vec3(who, 6.0)) - 0.5); } // distance to the crack, tone, lean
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
  vec2 q = vWhere; vec3 lit = vec3(0.0); vec2 bump = vec2(0.0); float shiny = 0.0;
  if (skin > 0) {
    vec2 square = floor(q); float one = h3(vec3(square, 3.0)), n = n3(vec3(q * 1.3, 1.0)) * 0.6 + n3(vec3(q * 3.1, 5.0)) * 0.4; vec3 V = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
    if (skin == 11 || skin == 7) { // a photographed surface, cut and laid like the real thing: every square is its own piece, the frame has mitred corners
      bool edge = deep > 1.5, poured = real.w < -2.5, slabs = real.w < -0.5 && !poured, tall = edge && abs(q.x) > abs(q.y); vec2 p = edge ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q, away = edge && slabs ? vec2(h3(vec3(floor(tall ? q.y : q.x), tall ? 1.0 : 2.0, sign(tall ? q.x : q.y))), 0.3) * 5.0 : edge ? vec2(tall ? 0.37 : 0.0, sign(tall ? q.x : q.y) * 0.21) : vec2(one, h3(vec3(square, 8.0))) * 7.0;
      vec2 spot = p * real.y + (poured ? vec2(0.0) : away); // poured concrete is one piece, not cut
      vec3 look = textureGrad(scan, spot, dFdx(p * real.y), dFdy(p * real.y)).rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)); if (real.w > 0.5) look = vec3(look.g); if (skin == 7) look = vec3(look.r); float cloud = 1.0; if (poured && real.w > -3.5) { cloud = clamp(textureLod(scan, p * 0.13 + 0.3, 5.0).g / max(textureLod(scan, vec2(0.5), 12.0).g, 0.01), 0.7, 1.3); cloud = pow(cloud, 4.5); look *= cloud; } // big soft clouds, as a trowel leaves them
      diffuseColor.rgb *= max(mix(vec3(1.0), look, real.x), vec3(0.03)); roughnessFactor = clamp(real.z + (1.0 - look.g) * 0.12, 0.05, 1.0); shiny = max(real.w, 0.0);
      if (poured) { roughnessFactor = clamp(real.z + 0.1 * (1.0 - cloud), 0.08, 0.6);
        #ifdef USE_ENVMAP
          float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))); lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.32) * vec3(1.0, 0.98, 0.95) * (0.09 + 0.55 * side * side) * clamp(0.3 + 0.75 * cloud, 0.3, 1.7); // a sealed floor: soft light of the room lies on it
        #endif
      }
      if (slabs) { vec2 box = abs(q) - (room.x - room.y); float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y, along = tall ? q.y : q.x, joint = min(abs(along - floor(along + 0.5)), 9.0); if (room.x - abs(along) < 0.5) joint = 9.0; joint = min(joint, abs(abs(q.x) - abs(q.y)) * 0.7);
        diffuseColor.rgb *= (1.0 - 0.3 * smoothstep(0.013, 0.005, joint)) * mix(1.0, 0.86, smoothstep(0.1, 0.04, out1 + (n3(vec3(q * 3.0, 3.0)) - 0.5) * 0.06)); shiny = 0.0; }
      else if (edge) { float mitre = abs(q.x) - abs(q.y); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.014, 0.004, abs(mitre));
        if (real.w < -0.1 && !poured) { // construction plywood: a plain face, its thin layers show on the side, screwed down
          float side = 1.0 - smoothstep(0.3, 0.65, abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y)), ply = (vTall + 0.4) / 0.052, odd = mod(floor(ply), 2.0), glue = min(fract(ply), 1.0 - fract(ply));
          diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.012, 0.004, abs(q.y)); diffuseColor.rgb *= mix(1.0, mix(1.06, 0.6, odd) * (1.0 - 0.4 * smoothstep(0.14, 0.02, glue)), side);
          float along = abs(p.x), over = (tall ? abs(q.x) : abs(q.y)) - 4.29 - (room.x - 4.0); vec2 head = vec2(abs(along - 3.236) < abs(along - 1.236) ? along - 3.236 : along - 1.236, over); float r = length(head), w = fwidth(r), a = 0.4 + 3.0 * h3(vec3(floor(p.x), sign(q))); vec2 slot = abs(mat2(cos(a), -sin(a), sin(a), cos(a)) * head); // four screws on every side
          float disc = (1.0 - smoothstep(0.05 - w, 0.05, r)) * (1.0 - side), cross1 = (1.0 - smoothstep(0.007, 0.007 + w, min(slot.x, slot.y))) * step(max(slot.x, slot.y), 0.03); diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.068, 0.05, r) * (1.0 - side);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.41) * dot(diffuseColor.rgb, vec3(1.6)) * (1.0 - 0.75 * cross1), disc); shiny = 0.7 * disc; roughnessFactor = mix(0.62, 0.34, disc); bump += sign(q) * vec2(1.0, -1.0) * sign(mitre) * smoothstep(0.022, 0.0, abs(mitre)) * 0.08; } }
      else { vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float gap = min(far.x, far.y); diffuseColor.rgb *= (1.0 + 0.1 * vary * (h3(vec3(square, 5.0)) - 0.5)) * (1.0 - (poured ? 0.3 * smoothstep(0.009, 0.003, gap) : 0.5 * smoothstep(0.016, 0.004, gap))); if (!poured) bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.02 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16;
        if (real.w < -4.5) { diffuseColor.rgb *= (1.0 - 0.5 * smoothstep(0.02, 0.007, gap)) * (0.97 + 0.06 * h3(vec3(square, 5.0))); vec2 gx = dFdx(p * real.y), gy = dFdy(p * real.y); const float E = 0.003; float h0 = textureGrad(scan, spot, gx, gy).g; vec2 rise = (vec2(textureGrad(scan, spot + vec2(E, 0.0), gx, gy).g, textureGrad(scan, spot + vec2(0.0, E), gx, gy).g) - h0) / E * real.y;
          bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.014 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.045, 0.004, far) * 0.21 - clamp(rise * 0.022, -0.1, 0.1); }
        if (inlay.r > 0.0) { float w = fwidth(gap), strip = 1.0 - smoothstep(0.018 - w * 0.5, 0.018 + w, gap); diffuseColor.rgb = mix(diffuseColor.rgb, inlay, strip); shiny = mix(shiny, 1.0, strip); roughnessFactor = mix(roughnessFactor, 0.3, strip); } }
      if (shiny > 0.0) { float sheen = q.x * 0.16 - q.y * 0.1; lit = diffuseColor.rgb * shiny * (0.3 + 0.3 * exp(-sheen * sheen * 5.0)); } // metal has nothing bright to mirror from above, so it gets a soft broad light across it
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
      vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001)); side = max(min(reach.x, reach.y), 0.0); bool onWall = side < low; float far = min(low, side), down = far * -ray.y / depth; vec2 at = q + ray.xz * far;
      vec2 tile = floor(at); float dark = mod(tile.x + tile.y, 2.0); vec2 in1 = fract(at), rest = min(in1, 1.0 - in1); float line = min(rest.x, rest.y);
      vec3 floor1 = pal[dark > 0.5 ? 1 : 0] * (0.96 + 0.08 * h3(vec3(tile, 5.0))) * (1.0 - 0.22 * smoothstep(0.03, 0.012, line)); if (onWall) floor1 = mix(pal[0], vec3(0.9), 0.45) * (1.0 - 0.35 * down);
      vec3 web1 = caustic((at + 0.06 * (vec2(w0, n3(vec3(at * 1.1, tick * 0.2))) - 0.5)) / 3.4, tick);
      floor1 = floor1 * mix(vec3(1.0), 0.8 + 0.2 * web1, onWall ? 0.5 : 1.0) + 0.05 * max(web1 - 1.0, 0.0) * dot(pal[0], vec3(0.45));
      vec2 lamp = at - vec2(0.26, -0.23) * down, stand = fract(lamp) - 0.5; float rimShade = max(smoothstep(0.34, 0.14, at.x + room.x), smoothstep(0.3, 0.12, room.x - at.y)), under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.42, 0.24, length(stand)); // the lamp shines in from one side
      floor1 *= 1.0 - (onWall ? 0.0 : 0.3 * max(rimShade, under));
      diffuseColor.rgb = mix(floor1, pal[1] * vec3(0.5, 0.82, 1.0), 0.3 * down + 0.1 * (1.0 - V.y)); diffuseColor.rgb *= 0.95 + 0.1 * smoothstep(0.35, 0.65, w0);
      vec2 box = abs(q) - (room.x - room.y); float edge = -(length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y); if (room.z != 0.0) edge = min(edge, abs(q.y));
      vec2 mid = fract(q) - 0.5; float foot = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(q + 4.0), 0.0, 7.0)), 0).r, shore = min(edge, length(mid) - 0.29 + (1.0 - foot) * 0.8);
      float rough1 = n3(vec3(q * 5.5 + flow * 3.0, tick * 0.45)) * 0.65 + n3(vec3(q * 11.0 - flow * 4.0, tick * 0.6)) * 0.35, breath = 0.5 + 0.5 * sin(tick * 1.1 + n * 5.0);
      float px = length(fwidth(q)) * 0.8, foam = 1.0 - smoothstep(-px, px, shore + (rough1 - 0.5) * 0.13 - 0.055 - 0.035 * breath), lace = (1.0 - smoothstep(-px, px, abs(shore - 0.15 - 0.06 * breath + (rough1 - 0.5) * 0.1) - 0.026)) * cut(0.42, n3(vec3(q * 3.0, tick * 0.3))) * 0.6;
      float white = max(foam, lace); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), white); roughnessFactor = mix(0.09, 0.7, max(foam, lace)); bump = slope * 0.045; }
    else if (skin == 14) { // a clear shallow river over a bed of single wet stones, dark ones and light ones
      vec4 run = current(q, room.w); float turn = fract(tick * 0.22), turn2 = fract(tick * 0.22 + 0.5), swap = abs(turn - 0.5) * 2.0; vec2 pull = run.xy * (turn - 0.5) * 0.9, pull2 = run.xy * (turn2 - 0.5) * 0.9;
      vec2 big = mix(wave((q - pull) * 0.17), wave((q - pull2) * 0.17 + 0.37), swap), fine = mix(wave((q - pull) * vec2(0.36, 0.41)), wave((q - pull2) * vec2(0.36, 0.41) + 0.61), swap); vec2 slope = big * 0.62 + fine * 0.38;
      vec3 N = normalize(vec3(slope.x * 0.5, 1.0, slope.y * 0.5)), ray = refract(-V, N, 0.752); float depth = 0.1, low = depth / max(-ray.y, 0.2); vec2 wall = vec2(ray.x > 0.0 ? room.x : -room.x, ray.z > 0.0 ? room.x : -room.x); if (room.z * ray.z < 0.0) wall.y = 0.0;
      vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001)); float side = max(min(reach.x, reach.y), 0.0); bool onWall = side < low; float far = min(low, side), down = far * -ray.y / depth;
      vec2 gx = dFdx(q * 0.25), gy = dFdy(q * 0.25), at = q + ray.xz * far, lean = ray.xz / max(-ray.y, 0.2) * 0.12; float h = 0.5; for (int i = 0; i < 4; i++) h = mix(h, textureGrad(scan, (at + lean * (0.5 - h)) * 0.25, gx, gy).a, 0.7); vec2 on1 = at + lean * (0.5 - h);
      vec4 st = textureGrad(scan, on1 * 0.25, gx, gy); const float E = 0.0025; vec2 rise = (vec2(textureGrad(scan, on1 * 0.25 + vec2(E, 0.0), gx, gy).a, textureGrad(scan, on1 * 0.25 + vec2(0.0, E), gx, gy).a) - st.a) / E * 0.25 * 0.16;
      float day = pal[0].g / 0.515; float pale = smoothstep(0.08, 0.45, st.g); vec3 wet = pow(st.rgb, vec3(1.12)) * mix(0.85, 0.64, pale), floor1 = wet * day * clamp(1.0 + dot(-rise, vec2(-0.75, 0.66)) * 0.75, 0.5, 1.45); if (onWall) floor1 = vec3(0.11, 0.115, 0.11) * day * (1.0 - 0.4 * down);
      vec2 on2 = on1 + slope * 0.05; vec3 light1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 2.05 - vec2(tick * 0.012, 0.0), tick), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 2.63 + vec2(0.37, tick * 0.01), tick + 2.3), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05)))); // two copies, turned and sized differently, take turns over the board: no repeat to be seen
      floor1 = floor1 * mix(vec3(1.0), 0.58 + 0.44 * light1, onWall ? 0.5 : 1.0) + 0.012 * max(light1 - 1.0, 0.0) * day;
      vec2 lamp = at - vec2(0.26, -0.23) * 0.38 * down, stand = fract(lamp) - 0.5; float rimShade = max(smoothstep(0.2, 0.05, at.x + room.x), smoothstep(0.18, 0.04, room.x - at.y)), under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.4, 0.22, length(stand)); floor1 *= 1.0 - (onWall ? 0.0 : 0.45 * max(rimShade, under));
      vec3 seen1 = floor1 * exp(-vec3(1.2, 0.34, 0.4) * far * 1.7); // water takes the red out of the light first, the longer the way the more
      float theta = saturate(dot(V, N)), sky = 0.02 + 0.98 * pow(1.0 - theta, 5.0); float face = dot(slope, vec2(-0.55, -0.835)); // small sharp glints where a ripple faces the light, and a faint sheen beside them
      diffuseColor.rgb = seen1 * (1.0 - sky); lit += vec3(0.8, 0.92, 1.0) * day * (sky * 0.6 + 0.05 * smoothstep(0.12, 0.44, face) + 0.16 * smoothstep(0.46, 0.6, face));
      vec2 sway = 0.16 * (vec2(n3(vec3(q * 2.3, tick * 0.12)), n3(vec3(q * 2.3 + 31.0, tick * 0.12))) - 0.5) + 0.05 * (vec2(n3(vec3(q * 7.0, tick * 0.2)), n3(vec3(q * 7.0 + 17.0, tick * 0.2))) - 0.5), fa = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull) / 1.2, fb = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull2) / 1.2 + 0.43; float lace = mix(froth(fa), froth(fb), swap);
      float edge = room.x - max(abs(q.x), abs(q.y)) + 0.012 * big.x, ebb = 0.5 + 0.5 * sin(tick * 0.5 + 6.0 * n3(vec3(q * 0.7, 9.0))), patch1 = smoothstep(0.3, 0.75, n3(vec3(q * 1.1 - vec2(tick * 0.05, 0.0), 2.0))), wide = room.w > 0.5 ? 1.0 : 0.0; // foam comes and goes in patches, never all around
      float m = max(run.z * (0.56 + 0.3 * patch1), (1.0 - wide) * (0.45 + 0.5 * patch1) * exp(-max(edge, 0.0) / (0.07 + 0.1 * ebb * patch1))), foam = 0.62 * lace * smoothstep(0.0, 0.9, 1.35 * m + 0.75 * lace - 0.85) * smoothstep(0.03, 0.4, m) + 0.1 * m;
      float rest1 = abs(run.w - 0.325 - 0.012 * fine.x), wpx = length(fwidth(q)); float line = (1.0 - wide) * max(smoothstep(0.012 + wpx, 0.0, abs(edge - 0.018)), 0.8 * smoothstep(0.01 + wpx, 0.0, rest1)); lit += vec3(0.86, 0.95, 1.0) * day * line * 0.2; // the water climbs a hair up whatever stands in it, and that edge catches the light
      diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - wide) * smoothstep(0.09, 0.0, edge); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.86) * day, foam); roughnessFactor = mix(0.04, 0.6, foam); bump = slope * 0.16 * (1.0 - foam); }
    else if (skin == 10) { // clear glass, not paint: you see the floor below through it, with the real shadows of the pieces lying down there and not on the glass. Half of the tiles are lightly etched
      vec3 tint = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66); float etched = deep < 0.5 ? 1.0 : 0.0, shade = 0.0, day = smoothstep(0.02, 0.7, page.r); float high = room.w > 0.5 ? 0.6 : gl_FragCoord.y * sky.w; vec3 back = mix(page * 0.82, sky.rgb, smoothstep(0.05, 1.0, high + 0.05));
#ifdef FLOORSHADE
      { float low = 0.55, wide = mix(0.035, 0.07, etched); vec2 at = q - V.xz / max(V.y, 0.35) * low + vec2(-0.42, 0.37) * low; // from the spot on the floor back up along the light, to where that light came through the glass
        for (int i = 0; i < 6; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + 0.5) / 6.0) * wide; shade += 1.0 - getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, directionalShadowMatrix[0] * vec4(at.x + cos(a) * r, 0.004, at.y + sin(a) * r, 1.0)); } shade /= 6.0; }
#endif
      vec3 through = back * (1.0 - 0.34 * shade) * mix(vec3(1.0), tint * vec3(0.98, 1.05, 1.03), 0.72) + tint * 0.02;
      if (deep > 1.5) { float up = smoothstep(0.0, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y); diffuseColor.rgb = vec3(0.0); lit = mix(mix(vec3(0.02, 0.17, 0.13), vec3(0.09, 0.42, 0.33), day), through, up); roughnessFactor = 0.06; } // looking into the sheet from the side you see the green of the glass
      else { vec2 in1 = fract(q), far = min(in1, 1.0 - in1); float grain = n3(vec3(q * 90.0, 1.0)) - 0.5, gap = min(far.x, far.y);
        vec2 low = fract(q + ray.xz / -ray.y * 0.13), l2 = min(low, 1.0 - low); float below = min(l2.x, l2.y); // the lower edge of the tile, seen through its thickness
        through *= mix(vec3(0.62, 0.85, 0.79), vec3(1.0), smoothstep(0.0, mix(0.03, 0.05, etched), below)); through *= 1.0 - 0.5 * smoothstep(0.016, 0.004, gap);
        diffuseColor.rgb = mix(vec3(0.5, 0.95, 0.84), vec3(0.9, 1.0, 0.98), day) * etched * mix(0.03, 0.12, day) * (1.0 + 0.15 * grain); roughnessFactor = mix(0.03, 0.2, etched);
        lit = through * (1.0 - 0.06 * etched) + sky.rgb * mix(0.05, 0.13, day) * (0.6 + 0.4 * etched) * smoothstep(0.35, 1.0, high); bump = etched * 0.012 * (vec2(grain, n3(vec3(q * 90.0 + 20.0, 1.0)) - 0.5)) + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16; } }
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
  function hitWith(kind, x, z, big, at = performance.now()) { const s = strike(kind, x, z, big); s.at = at; s.group.visible = false; (isKit(kind) ? late : strikes).add(s.group); struck.push(s); dirty = true; return s }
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
        pieces.set(q.id, p); army.add(p.mesh)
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
      else fading.push({ mesh: p.mesh, t: hitAt, x: p.x, z: p.z, late: p.move && { t: now, x: p.x0, y: p.y0, z: p.z0 }, dx: (l[1][0] - l[0][0]) / d, dz: (l[1][1] - l[0][1]) / d, k: p.k, s: p.s, color: p.mesh.material.color, how: effect, gift })
    }
    dirty = true
  }
  function recolor(list) { // same board, new colours
    colors = list; list.forEach((c, i) => mats[i].color.set(c)); if (classic()) paint(); if (own >= 0) ringMat.color.set(colors[own]); dirty = true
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
        } else { x = p.x; z = p.z; if (!p.move.mute) on.sound('land', p.k); p.move = null; land(p) }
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
      let shake = 0
      if (p.shake) { const t = (now - p.shake) / 520; if (t < 0) active = true; else if (t >= 1) p.shake = 0; else { shake = Math.sin(t * 34) * 0.055 * (1 - t); active = true } }
      const moving = active || p.stone || p.swap || Math.abs(p.sq) + Math.abs(p.sv) * 0.05 + Math.abs(p.lift - p.want) + Math.abs(p.lv) * 0.05 + Math.abs(p.tx) + Math.abs(p.tz) > 0.0015
      if (!moving) { if (p.awake) { p.awake = false; p.sq = p.sv = p.lv = p.tx = p.tz = 0; p.lift = p.want } else continue } else p.awake = busy = true
      const side = 1 / Math.sqrt(1 + p.sq), tilt = Math.hypot(p.tx, p.tz)
      p.mesh.position.set(x + shake * Math.cos(p.face), y + Math.max(0, p.lift) + wideOf(p.mesh.geometry) * Math.sin(tilt) - sunk(x, z), z - shake * Math.sin(p.face))
      p.mesh.scale.set(side, 1 + p.sq, side)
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
        on.sound('take', f.k); const s = f.how && hitWith(f.how, f.x, f.z, 1, now); if (f.gift) hand(f.gift, f.x, f.z, now + (f.how === 'hole' ? 1500 : 160))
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
    if (last) { tile(last.from, colors[last.s], 0.2); tile(last.to, colors[last.s], 0.38) }
    if (check >= 0) add(new T.RingGeometry(0.4, 0.47, 48), '#e0242b', 0.95, check, 0.012)
    if (from >= 0) {
      const c = colors[game.at[from].s]
      tile(from, c, 0.55)
      const o = board.cells[from].mid, far = i => Math.hypot(board.cells[i].mid[0] - o[0], board.cells[i].mid[1] - o[1]) * 22
      for (const i of moves) hits.includes(i) || game.at[i] ? add(new T.RingGeometry(0.38, 0.46, 48), c, 0.95, i, 0.012, far(i)) : add(new T.CircleGeometry(0.145, 32), c, 0.85, i, 0.012, far(i))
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
        flat(new T.ShapeGeometry(pane(board.cells[i], 1 / G ** 7, 1 / G ** 6)), colors[s], start.has(i) ? 0.6 : 0.3, 0.008)
        if (game.at[i] && !start.has(i)) { const m = board.cells[i].mid; flat(new T.RingGeometry(0.4, 0.47, 48), colors[s], 0.95, 0.013).position.set(m[0], 0.013, m[1]) }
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
  const view = { turn: 0, tilt: 0.96, to: 0, d: 20, x: 0, y: 0 }, sway = { x: 0, y: 0, tx: 0, ty: 0 }
  let close = null
  const SWAY = { turn: 0.035, tilt: 0.02 } // most the view may drift, in radians
  let rect = { width: 1, height: 1, left: 0, top: 0 }, pad = { top: 0, bottom: 0 }
  function place(turn, tilt, d) {
    cam.position.set(Math.sin(turn) * Math.cos(tilt) * d, Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
  }
  function fit() { sky.value.w = 1 / gl.domElement.height; // closest distance at which the whole board and its back rows fit the free part of the screen, then centre it there
    if (!board) return
    if (close) { // the piece viewer: a fixed close-up instead of the whole board
      cam.clearViewOffset(); cam.fov = 13; cam.aspect = rect.width / rect.height; cam.updateProjectionMatrix(); view.tilt = close.tilt; view.turn = view.to = 0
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
  function aim() {
    place(view.turn + sway.x * SWAY.turn, view.tilt + sway.y * SWAY.tilt, view.d)
    cam.setViewOffset(rect.width, rect.height, view.x, view.y, rect.width, rect.height); cam.updateMatrixWorld(); dirty = true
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
  const finishing = quad('uniform sampler2D halo; uniform float glow; uniform sampler2D flow; uniform float blur; void main() { vec3 c = texture2D(tex, at).rgb; if (blur > 0.0) { vec2 v = texture2D(flow, at).rg * blur; v *= min(1.0, 0.03 / max(length(v), 1e-5)); if (dot(v, v) > 1e-8) { c = vec3(0.0); for (int i = 0; i < 9; i++) c += texture2D(tex, at + v * (float(i) / 8.0 - 0.5)).rgb; c /= 9.0; } } c += texture2D(halo, at).rgb * glow * (1.0 - c); float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = clamp(mix(vec3(grey), c, 1.07), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.1); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; gl_FragColor = vec4(c, 1.0); }', { halo: { value: null }, glow: { value: 0 }, flow: { value: null }, blur: { value: 0 } })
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
    const u = finishing.uniforms; u.glow.value = mode === 'hall' ? 0 : 0.22 + 0.08 * dusk; u.halo.value = halos[0].texture; u.flow.value = flow.texture; u.blur.value = blur
    if (u.glow.value) { bright.uniforms.px.value.set(1 / w, 1 / h); bright.uniforms.from.value = 0.92 - 0.42 * dusk ** 3; pass(bright, tex, halos[0]); soften.uniforms.px.value.set(1 / a, 0); pass(soften, halos[0].texture, halos[1]); soften.uniforms.px.value.set(0, 1 / b); pass(soften, halos[1].texture, halos[0]) }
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
  function resize() {
    rect = canvas.parentElement.getBoundingClientRect()
    // drawn at double size and shrunk by the browser, on top of 4x smoothing: clean edges on any screen
    const area = rect.width * rect.height, most = phone ? 3.8e6 : 15e6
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
    if (!down.has(e.pointerId)) { if (board && e.pointerType === 'mouse') { const a = pick(e); canvas.style.cursor = on.hot(a.piece, a.tile) ? 'pointer' : 'default'; on.look(a.piece, false, a.tile); if (!calm && quality === 'high') { sway.tx = (e.clientX - rect.left) / rect.width * 2 - 1; sway.ty = (e.clientY - rect.top) / rect.height * 2 - 1 } } return }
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
    const dt = (now - lastFrame) / 1000; lastFrame = now
    if (animate(now)) dirty = stale = true
    if (mode === 'hall' && glide()) stale = true
    if (cheers.length) cheering(now)
    if (ended && now - endAt < 14500) finale(now)
    if (struck.length) playing(now)
    if (gift && handing(now, Math.min(0.05, dt))) dirty = stale = true
    if (alive) { const s = now / 1000 % 3600; clockwork.value = s; if (wet) wade(); smoulder(now); if (!dirty && now - lived > (phone ? 32 : 15)) { lived = now; calmFor = 16; draw(); return } }
    if (!dirty) { if (calmFor < 16 && !close) { refine() } return }
    dirty = false; calmFor = 0; if (stale) { gl.shadowMap.needsUpdate = true; shade() }; if (quality === 'high') reflect(); draw(); on.frame()
  }
  requestAnimationFrame(frame)

  return {
    closeUp(o) { close = o; fit() }, use,
    spin(a) { for (const p of pieces.values()) p.mesh.rotation.y = p.face = facing(p.s) + a; dirty = true },
    build, hall, setDark, setBoards, warm, previs, prime, wrap, hitWith, recolor, finish, setGame, setOwn, mark, setQuality,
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
