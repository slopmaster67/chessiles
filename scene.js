// The 3D board: tiles, pieces, camera, picking. Knows nothing about rooms or rules beyond the board layout.
import * as T from './lib/three.module.min.js'
import { boardFor, MODES, HEXAGON } from './rules.js'

const G = 1.618
const LOOK = { light: '#e6e9ef', dark: '#a3adbc', lane: '#bdc5d1', lane2: '#cad1db', frame: '#66728a', shade: '#39415a', bounce: '#e8edf5', stone: '#8d939e', back: '#dfe3ea' }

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
export async function loadShapes(file) { // made by bake.mjs: every piece is one closed skin
  const r = await fetch(new URL(file, import.meta.url)); if (!r.ok) throw Error(file + ' ' + r.status)
  const buf = await r.arrayBuffer(), S = {}; let at = 0
  for (const k of 'pnbrqk') {
    const [n, m] = new Uint32Array(buf, at, 2), g = new T.BufferGeometry(); at += 8
    const pos = Float32Array.from(new Int16Array(buf, at, n * 3), v => v / 8192); at += (n * 3 + n % 2) * 2
    const nor = new Int8Array(buf, at, n * 4), normal = new Float32Array(n * 3), color = new Float32Array(n * 3); at += n * 4
    for (let i = 0; i < n; i++) { // a little darker at the foot and in the creases
      const t = Math.min(1, Math.max(0, pos[i * 3 + 1] / 0.38)), c = (0.62 + 0.38 * t * t * (3 - 2 * t)) * (0.8 + 0.2 * nor[i * 4 + 3] / 127)
      for (let a = 0; a < 3; a++) { normal[i * 3 + a] = nor[i * 4 + a] / 127; color[i * 3 + a] = c }
    }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3)); g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at, m).slice(), 1)); at += (m + m % 2) * 2; S[k] = g
  }
  return S
}
const LITE = await loadShapes('./pieces-lite.bin') // small, so the board shows at once; computers then get the fine set
export const phone = matchMedia('(pointer: coarse)').matches
const upside = { value: 0 } // above 0 while the reflection is drawn: how far up it reaches
function grounded(m) { // pieces know how high they are: light bounces up from the board, and reflections fade with height
  m.customProgramCacheKey = () => 'grounded'
  m.onBeforeCompile = p => {
    p.uniforms.upside = upside; p.uniforms.bounce = { value: new T.Color(LOOK.bounce) }
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <project_vertex>', '#include <project_vertex>\n  vHigh = abs((modelMatrix * vec4(transformed, 1.0)).y);')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh; uniform float upside; uniform vec3 bounce;')
      .replace('#include <opaque_fragment>', `
  float down = 0.5 - 0.5 * inverseTransformDirection(normal, viewMatrix).y;
  outgoingLight += diffuseColor.rgb * bounce * down * down * exp(-vHigh * 1.9) * 0.75;
  #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (upside > 0.5) { float k = clamp(1.0 - vHigh / (0.62 * upside), 0.0, 1.0); gl_FragColor *= k * k; }')
  }
  return m
}
function candy(color, fx) { // fx: a taken piece, which flashes and then crumbles away in small cubes // glossy coat, plus a soft glow of its own colour along the edges
  const m = grounded(new T.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07 })), base = m.onBeforeCompile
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

  const shapes = { ...LITE }, world = new T.Group(), marks = new T.Group(), pieces = new Map()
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
  const chip = new T.BoxGeometry(0.075, 0.075, 0.075)
  const stone = grounded(new T.MeshPhysicalMaterial({ color: LOOK.stone, roughness: 0.75, vertexColors: true }))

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
  float strength = 0.16 + 0.2 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
  outgoingLight = outgoingLight * (1.0 - seen.a * strength) + seen.rgb * strength;
  }
  #include <opaque_fragment>`)
    }
    return m
  }
  function reflect() {
    const back = scene.background, others = [world, marks, danger, looking, arrows, signsUp, spots, outline, inside]
    others.forEach(o => o.visible = false); scene.background = null; const low = mode === 'hall'; army.scale.y = -1; army.position.y = low ? -0.24 : 0; upside.value = low ? 2.6 : 1; // the hall mirrors at the floor, under the squares
    const due = gl.shadowMap.needsUpdate; gl.shadowMap.needsUpdate = false
    gl.setRenderTarget(glass); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null)
    others.forEach(o => o.visible = true); scene.background = back; army.scale.y = 1; army.position.y = 0; upside.value = 0; gl.shadowMap.needsUpdate = due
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
  const FOOT = { p: 1.5, n: 1.65, b: 1.62, r: 1.68, q: 1.74, k: 1.8 }
  function shade() {
    let n = 0
    for (const p of pieces.values()) {
      const up = Math.max(0, p.mesh.position.y), size = FOOT[p.k] * Math.max(0, 1 - up * 0.9)
      if (size < 0.02) continue
      put.compose(where.set(p.mesh.position.x, 0.003, p.mesh.position.z), still, wide.set(size, 1, size))
      spots.setMatrixAt(n, put); spots.setColorAt(n++, dim)
    }
    spots.count = n; spots.instanceMatrix.needsUpdate = true; if (spots.instanceColor) spots.instanceColor.needsUpdate = true
  }
  const polygon = (pts, inset, r) => {
    const c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length)
    return loopShape(pts.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), k = 1 - inset / d; return [c[0] + (p[0] - c[0]) * k, -(c[1] + (p[1] - c[1]) * k), p[2]] }), r)
  }
  const BEND = 1 / G ** 3 // outer corners of the field; the frame around it curves by this plus its own width, so both run parallel
  const pane = (c, inset, r) => polygon(c.pts.map((p, e) => c.outer?.[e] ? [...p, Math.max(BEND - inset, r)] : p), inset, r)
  function build(m, list) {
    const layout = boardFor(m), rebuilt = layout !== board
    mode = m; board = layout; colors = list; hallTiles.forEach(t => { t.removeFromParent(); t.material.dispose() }); hallTiles.clear(); scene.background.set(LOOK.back)
    mats.forEach(x => x.dispose())
    mats = list.map(c => candy(c)) // not map(candy): the index would arrive as fx
    for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
    own = -1
    pieces.clear(); prepare()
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
    for (const dark of [false, true]) {
      const g = merge(board.cells.filter(c => c.dark === dark).map(c => new T.ShapeGeometry(pane(c, 0, 0))).concat(notches.filter(n => n.dark === dark).map(n => new T.ShapeGeometry(n.shape))))
      const mesh = new T.Mesh(g.rotateX(-Math.PI / 2), mirrored(new T.MeshStandardMaterial({ color: dark ? LOOK.dark : LOOK.light, roughness: 0.5 })))
      mesh.receiveShadow = true; world.add(mesh)
    }
    if (MODES[m].board === 'tri' && !HEXAGON) { // the middle: nobody stands here, its lanes show which column leads into which
      const far = 8 / Math.sqrt(3), corner = i => { const t = Math.PI / 2 + i * Math.PI * 2 / 3; return [far * Math.cos(t), far * Math.sin(t), t] }, lay = (g, color, y) => { const o = new T.Mesh(g.rotateX(-Math.PI / 2).translate(0, y, 0), mirrored(new T.MeshStandardMaterial({ color, roughness: 0.5 }))); o.receiveShadow = true; world.add(o) }
      lay(new T.ShapeGeometry(new T.Shape([0, 1, 2].map(i => new T.Vector2(...corner(i).slice(0, 2))))), LOOK.lane, -0.0015)
      for (let i = 0; i < 3; i++) for (let r = 0; r < 4; r++) { const [x, y, t] = corner(i), w = r === 3 ? 0 : 1 / G ** 8 / 2, from = t + Math.PI - Math.PI / 6
        lay(new T.RingGeometry(r, r + 1 - w, 48, 1, from, Math.PI / 3).translate(x, y, 0), r % 2 ? LOOK.lane : LOOK.lane2, 0)
        lay(new T.RingGeometry(r + 1 - 1 / G ** 8, r + 1, 48, 1, from, Math.PI / 3).translate(x, y, 0), LOOK.light, 0.001) }
    }
    const rim = e => { const a = 4 + e, b = 7 + e, h = 4 + 4 / Math.sqrt(3) + e, k = 8 + e / 0.866, turn = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]; return MODES[m].board === 'square' ? [[-a, -a], [a, -a], [a, a], [-a, a]] : MODES[m].board === 'cross'
      ? [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]
      : HEXAGON ? Array.from({ length: 6 }, (_, i) => turn(k, 0, i * Math.PI / 3))
      : [0, 1, 2].flatMap(i => [[-a, -h], [a, -h], [a, -a / Math.sqrt(3)]].map(p => turn(...p, i * Math.PI * 2 / 3))) }
    // One frame around one flat field, no steps or lines between them. All sizes come from the square (1):
    // width and corner radius 1/G^2, so the curve is concentric with the square corner of the field; thickness 1/G^3.
    const W = 1 / G ** 2, D = 1 / G ** 3, soft = 1 / G ** 6
    const slab = new T.Mesh(smooth(new T.ExtrudeGeometry(loopShape(rim(W - soft).map((p, i, l) => { const a = l.at(i - 1), b = l[(i + 1) % l.length]; return [...p, (p[0] - a[0]) * (b[1] - p[1]) > (p[1] - a[1]) * (b[0] - p[0]) ? BEND + W - soft : BEND + soft] }), W), { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 10 })).rotateX(-Math.PI / 2).translate(0, -0.003 - D - soft, 0), mirrored(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 })))
    slab.receiveShadow = slab.castShadow = true
    const table = new T.Mesh(new T.CircleGeometry(60, 48).rotateX(-Math.PI / 2).translate(0, -0.35, 0), new T.ShadowMaterial({ opacity: 0.16 }))
    table.receiveShadow = true
    world.add(slab, table)
  }

  // ---------- the hall: everyone's piece on its own square, on a white floor that fades away ----------
  let hallTiles = new Map(), crowd = []
  const HALL = { gap: 1 + 1 / G, team: G, tilt: 0.3, square: 0.5 }
  function hall(people, list) { // people: { s, k, group, x, z }: a spot of their own, or one is worked out
    if (mode !== 'hall') {
      world.traverse(o => o.geometry?.dispose()); world.clear(); mode = 'hall'; close = null
      for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
      pieces.clear(); hallTiles = new Map(); own = -1; ended = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0)
      mats.forEach(x => x.dispose()); mats = list.map(c => candy(c)); colors = list; prepare(); crowd = []
      const floor = new T.Mesh(new T.CircleGeometry(30, 64).rotateX(-Math.PI / 2).translate(0, -0.12, 0), fadeAway(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, transparent: true })))
      floor.receiveShadow = true; world.add(floor); scene.background.set('#ffffff'); board = { cells: [], home: [], pawns: [] }; view.turn = view.to = 0
    } else if (colors.join() !== list.join()) recolor(list)
    crowd = people; settle(false)
  }
  function settle(instant) { // works out where everyone stands; pieces that have to make room hop over
    const slim = rect.width < rect.height * 0.8, gap = slim ? 1.2 : HALL.gap, spots = []; let at = 0
    crowd.forEach((p, i) => { if (i && p.group !== crowd[i - 1].group) at += (HALL.team - 1) * (slim ? 0.5 : 1); spots.push(p.x !== undefined ? [p.x, p.z] : [at, 0]); at += gap }) // side by side, teams a step apart
    if (crowd[0]?.x === undefined) { const m = (spots[0]?.[0] + spots.at(-1)?.[0]) / 2 || 0; spots.forEach(p => p[0] -= m) }
    const r = HALL.square; board.cells = spots.map(([x, z]) => ({ mid: [x, z], pts: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]] }))
    const known = new Set(pieces.keys()), now = performance.now()
    crowd.forEach((c, i) => {
      const p = pieces.get(c.s), [x, z] = spots[i]; if (!p) return
      p.cell = i; if (Math.hypot(p.x - x, p.z - z) < 0.01) return
      p.x = x; p.z = z; if (instant || calm) { p.x0 = x; p.z0 = z; p.move = null; p.awake = true; p.sv += 0.01 } else jump(p, x, z, now)
    })
    setGame({ at: crowd.map(p => ({ id: p.s, s: p.s, k: p.k || 'k' })), alive: crowd.map(() => true).concat(true, true, true, true), last: null }, instant)
    crowd.forEach((c, i) => {
      const p = pieces.get(c.s); if (!known.has(c.s) && !calm && !instant) { p.y0 = 5; p.mesh.position.y = 5; p.move = { x: p.x, y: 5, z: p.z, t: now + i * 90, ms: 420, up: 0 } } // drops in
      if (hallTiles.has(c.s)) return
      const t = new T.Mesh(tileShape, grounded(new T.MeshPhysicalMaterial({ color: i % 2 ? LOOK.dark : LOOK.light, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }))); t.castShadow = t.receiveShadow = true; t.position.set(p.x, 0, p.z); t.scale.setScalar(instant || calm ? 1 : 0.001); army.add(t); hallTiles.set(c.s, t)
    })
    for (const [s, t] of hallTiles) if (!pieces.has(s)) { t.removeFromParent(); t.material.dispose(); hallTiles.delete(s) }
    crowd.forEach((c, i) => hallTiles.get(c.s).material.color.set(i % 2 ? LOOK.dark : LOOK.light))
    fit()
  }
  function glide() { // squares slide along under their pieces
    let busy = false
    for (const [s, t] of hallTiles) {
      const p = pieces.get(s); if (!p) continue
      const dx = p.x - t.position.x, dz = p.z - t.position.z, ds = 1 - t.scale.x
      if (Math.abs(dx) + Math.abs(dz) + Math.abs(ds) < 0.002) { t.position.set(p.x, 0, p.z); t.scale.setScalar(1); continue }
      t.position.x += dx * 0.16; t.position.z += dz * 0.16; t.scale.setScalar(t.scale.x + ds * 0.2); busy = dirty = true
    }
    if (Math.abs(view.want - view.d) > 0.01) { view.d += (view.want - view.d) * 0.12; aim(); busy = true }
    return busy
  }
  const tileShape = (() => { const r = HALL.square, e = 1 / G ** 6; return smooth(new T.ExtrudeGeometry(loopShape([[-r + e, -r + e], [r - e, -r + e], [r - e, r - e], [-r + e, r - e]], 1 / G ** 4), { depth: 0.12 - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 8 })).rotateX(-Math.PI / 2).translate(0, -0.12 + e, 0) })()
  function fadeAway(m) { // the floor melts into the white page with distance
    mirrored(m); const base = m.onBeforeCompile; m.customProgramCacheKey = () => 'fade'
    m.onBeforeCompile = p => {
      base(p); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWhere;').replace('#include <project_vertex>', '#include <project_vertex>\n  vWhere = transformed.xz;')
      p.fragmentShader = p.fragmentShader.replace('0.16 + 0.2 *', '0.5 + 0.2 *').replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  gl_FragColor.rgb = min(gl_FragColor.rgb * vec3(1.075, 1.095, 1.12), vec3(1.0)); // the lamp is warm, the page is white').replace('#include <common>', '#include <common>\nvarying vec2 vWhere;').replace('#include <opaque_fragment>', '  diffuseColor.a *= 1.0 - smoothstep(2.6, 11.0, length(vWhere * vec2(0.62, 1.0)));\n  #include <opaque_fragment>')
    }
    return m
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
  function setGame(game, instant) {
    const now = performance.now(), seen = new Set()
    instant ||= calm
    if (!game.over && ended) { ended = false; paperShape.instanceCount = 0; rain.forEach(r => r.geometry.instanceCount = 0); for (const p of pieces.values()) { p.ghost = p.burst = 0; p.mesh.castShadow = true; p.want = 0; p.awake = true; } }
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
        if (instant) { p.x0 = x; p.z0 = z; p.y0 = 0; p.move = null } else { const end = jump(p, x, z, now, p === grabbed || p.dropped); if (game.last?.to === i) { hitAt = end - 45; mover = p } }
        p.dropped = false; p.want = 0
      } else if (!p.move && p !== grabbed && off > 0.01) jump(p, x, z, now, true) // put back after a refused drop
      if (p.k !== q.k) { p.k = q.k; p.swap = p.move ? p.move.t + p.move.ms : now }
      if (p.ghost) {} else if (game.alive[q.s]) { p.mesh.material = mats[q.s]; p.stone = 0 } else if (p.mesh.material !== stone && !p.stone) {
        const k = game.at.findIndex(r => r?.k === 'k' && r.s === q.s), c = board.cells[k >= 0 ? k : board.home[q.s][4]].mid
        p.stone = instant ? 1 : hitAt + 160 + Math.hypot(c[0] - x, c[1] - z) * FEEL.wave
      }
    })
    for (const [id, p] of pieces) if (!seen.has(id)) {
      pieces.delete(id); p.ring?.removeFromParent()
      const l = game.last && [board.cells[game.last.from].mid, board.cells[game.last.to].mid], d = l ? Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) || 1 : 1
      if (mover?.move) mover.move.mute = true // the capture makes the sound
      if (instant || !l) p.mesh.removeFromParent()
      else fading.push({ mesh: p.mesh, t: hitAt, x: p.x0, z: p.z0, dx: (l[1][0] - l[0][0]) / d, dz: (l[1][1] - l[0][1]) / d, k: p.k, s: p.s, color: p.mesh.material.color })
    }
    dirty = true
  }
  function recolor(list) { // same board, new colours
    colors = list; list.forEach((c, i) => mats[i].color.set(c)); if (own >= 0) ringMat.color.set(colors[own]); dirty = true
  }
  // ---------- the end: confetti from the winning kings, the losers burst and stay as ghosts ----------
  // flat paper squares: written once, then the graphics card alone works out where each one is at any moment
  const MANY = 1300, MINIS = 90, tone = new T.Color(), clock = { value: 0 }, paperShape = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)), slots = { from: 3, push: 4, when: 4, turn: 4, ink: 3 }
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
      p.y -= 0.45 * length(turn.xyz) * size; n = normal;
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
  const paper = new T.Mesh(paperShape, ink())
  // two more layers right in front of the camera, so it falls over the whole screen: paper, and small solid pawns
  const layer = (geo, n) => { const g = new T.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal']) g.setAttribute(k, geo.attributes[k]); for (const k in slots) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(n * slots[k]), slots[k])); g.instanceCount = 0; g.most = n; return g }
  const rain = [new T.Mesh(layer(new T.PlaneGeometry(1, 1), MANY), ink(true)), new T.Mesh(layer(LITE.p, MINIS), ink(true, true))]
  for (const o of [paper, ...rain]) { o.frustumCulled = false; o.raycast = () => {} }
  let ended = false, endAt = 0, last = null
  let spirits = []
  function prepare() { // builds the drawing programs of captures and the finale ahead of time, so nothing stalls when they first show
    spirits.forEach(m => m.dispose())
    spirits = colors.map(c => grounded(new T.MeshPhysicalMaterial({ color: tone.set(c).clone().lerp(new T.Color('#fff'), 0.45), transparent: true, opacity: 0.36, roughness: 0.25, clearcoat: 1 })))
    const g = new T.Group(), fx = { cut: { value: 0 }, flash: { value: 0 }, glow: { value: new T.Color('#fff') } }
    g.add(new T.Mesh(LITE.p, spirits[0]), new T.Mesh(LITE.p, candy(colors[0], fx)), new T.Mesh(LITE.p, stone), new T.InstancedMesh(chip, new T.MeshStandardMaterial({ roughness: 0.4 }), 1), new T.Mesh(paperShape, paper.material), ...rain.map(r => new T.Mesh(r.geometry, r.material)))
    g.add(new T.Mesh(signs['!'][0], glaze['!'])); gl.compile(g, cam, scene)
  }
  const any = (a, b) => a + Math.random() * (b - a)
  function bit(o, shape = paperShape) { // o: x y z, vx vy vz, t (ms), life, drag, g, a (size), sway, color
    const i = shape.instanceCount; if (i >= (shape.most || MANY)) return
    const A = shape.attributes, u = new T.Vector3(any(-1, 1), any(-1, 1), any(-1, 1)).setLength(o.a), c = tone.set(o.color)
    A.from.setXYZ(i, o.x, o.y, o.z); A.push.setXYZW(i, o.vx, o.vy, o.vz, o.drag); A.when.setXYZW(i, (o.t - endAt) / 1000, o.life, o.g, o.sway || 0); A.turn.setXYZW(i, u.x, u.y, u.z, any(3, 12)); A.ink.setXYZ(i, c.r, c.g, c.b)
    shape.instanceCount = i + 1
  }
  function haunt(p) {
    p.ghost = 1; p.burst = 0; p.stone = 0; p.want = 0.2; p.awake = true; p.phase = any(0, 6.28); p.mesh.castShadow = false
    p.mesh.material = spirits[p.s]
  }
  function finish(winners, instant, plain) { // armies that won. plain: no confetti, the computer beat you
    if (ended) return
    ended = true; endAt = performance.now()
    const from = pieces.size && last ? board.cells[last.to].mid : [0, 0]
    for (const p of pieces.values()) if (!winners.includes(p.s)) { if (instant || calm) haunt(p); else p.burst = endAt + 850 + Math.hypot(p.x - from[0], p.z - from[1]) * 70 }
    dirty = true
    if (instant || calm || plain) return
    const inks = [...winners.map(s => colors[s]), ...winners.map(s => colors[s]), '#ffffff', '#f2b01e', '#ff7ab8', '#10a9eb'], n = quality === 'high' ? 150 : 60
    const kings = [...pieces.values()].filter(p => p.k === 'k' && winners.includes(p.s))
    for (const k of kings) for (let v = 0; v < 3; v++) for (let i = 0; i < n / Math.sqrt(kings.length); i++) { // three shots, then it flutters down
      const u = any(0, 6.28), w = any(0.4, 4.6)
      bit({ x: k.x, y: 1.9, z: k.z, vx: Math.cos(u) * w - k.x * 0.35, vy: any(6, 12), vz: Math.sin(u) * w - k.z * 0.35, t: endAt + 1000 + v * 420 + any(0, 90), life: any(3.6, 5.6), drag: 1.5, g: 4.2, a: any(0.1, 0.17), sway: 1, color: inks[Math.floor(Math.random() * inks.length)] })
    }
    for (const p of pieces.values()) if (p.burst) for (let i = 0; i < (quality === 'high' ? 14 : 6); i++) { const u = any(0, 6.28), w = any(0.8, 3); bit({ x: p.x + Math.cos(u) * 0.2, y: any(0.1, TALL[p.k] * 0.8), z: p.z + Math.sin(u) * 0.2, vx: Math.cos(u) * w, vy: any(1.5, 5), vz: Math.sin(u) * w, t: p.burst, life: any(0.7, 1.2), drag: 0.6, g: 11, a: any(0.05, 0.11), color: colors[p.s] }) }
    // over the whole screen: two bursts from the lower corners, then a slow fall from the top. Near ones are big and quick, far ones small and slow
    const t = Math.tan(cam.fov * Math.PI / 360), rich = quality === 'high'
    for (const [k, most] of [[0, rich ? 520 : 200], [1, rich ? 64 : 26]]) for (let i = 0; i < most; i++) {
      const d = 5 + 15 * Math.random() ** 0.8, h = d * t, w = h * cam.aspect, corner = i % 5 < 2, side = i % 2 ? 1 : -1, slow = Math.sqrt(h), a = k ? any(0.26, 0.42) : any(0.09, 0.16)
      const color = inks[Math.floor(Math.random() * inks.length)]
      bit(corner ? { x: side * w * 1.08, y: -h * any(0.7, 1.1), z: -d, vx: -side * w * any(0.5, 2.6), vy: h * any(3.4, 6.4), vz: 0, t: endAt + 1000 + any(0, 260), life: 6, drag: 1.7, g: slow * 2.6, a, sway: 1, color }
        : { x: w * any(-1.15, 1.15), y: h * any(1.15, 1.5), z: -d, vx: any(-0.4, 0.4), vy: -slow * any(0.3, 0.9), vz: 0, t: endAt + 1500 + any(0, 4200), life: 9, drag: 1.7, g: slow * any(1.9, 3), a, sway: 2, color }, rain[k].geometry)
    }
    for (const g of [paperShape, ...rain.map(r => r.geometry)]) for (const k in slots) g.attributes[k].needsUpdate = true
  }
  function finale(now) {
    for (const p of pieces.values()) if (p.burst && now >= p.burst) {
      haunt(p); p.sv += 5
    }
    clock.value = (now - endAt) / 1000
    const float = Math.min(1, Math.max(0, 14 - (now - endAt) / 1000) / 3) // they bob for a while, then rest, so an open tab stays quiet
    if (float > 0) for (const p of pieces.values()) if (p.ghost && !p.awake) p.mesh.position.y = p.lift + Math.sin(now / 520 + p.phase) * 0.06 * float
    if (float > 0) shade()
    dirty = true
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
      p.mesh.position.set(x + shake * Math.cos(p.face), y + Math.max(0, p.lift), z - shake * Math.sin(p.face))
      p.mesh.scale.set(side, 1 + p.sq, side)
      if (p.ring) { p.ring.position.set(x, 0.01, z); p.ring.scale.setScalar(Math.max(0.5, 1 - y * 0.5)) }
      face.setFromAxisAngle(UP, p.face)
      if (tilt > 0.0001) { axis.set(p.tz / tilt, 0, -p.tx / tilt); p.mesh.quaternion.copy(lean.setFromAxisAngle(axis, tilt)).multiply(face) } else p.mesh.quaternion.copy(face)
      dirty = true
    }
    for (let i = fading.length; i--;) { // a taken piece: white, red, white, knocked back, then it crumbles into chips
      const f = fading[i], t = (now - f.t) / 1000
      busy = true
      if (t < 0) continue
      if (!f.fx) {
        on.sound('take', f.k)
        f.fx = { cut: { value: 0 }, flash: { value: 1 }, glow: { value: new T.Color('#fff') } }
        f.mesh.material = candy(f.color, f.fx); f.mesh.castShadow = false
        f.chips = new T.InstancedMesh(chip, new T.MeshStandardMaterial({ color: f.color, roughness: 0.4 }), 64)
        f.chips.castShadow = true; f.chips.frustumCulled = false; scene.add(f.chips)
        const tall = { p: 0.9, r: 1, n: 1.1, b: 1.2, q: 1.35, k: 1.45 }[f.k], r = Math.random
        f.bits = Array.from({ length: 64 }, () => { const u = r() * 6.28, h = r(), w = (0.3 - h * 0.14) * Math.sqrt(r()); return { x: Math.cos(u) * w, y: 0.06 + h * tall, z: Math.sin(u) * w, vx: Math.cos(u) * (0.4 + r()) + f.dx * (1 + r() * 2), vy: 0.8 + r() * 2.6, vz: Math.sin(u) * (0.4 + r()) + f.dz * (1 + r() * 2), s: 0.5 + r() * 0.9, spin: 4 + r() * 10, wait: 0.13 + (1 - h) * 0.1 + r() * 0.12, ax: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() } })
      }
      if (t > 1.05) { f.mesh.removeFromParent(); scene.remove(f.chips); f.mesh.material.dispose(); f.chips.material.dispose(); f.chips.dispose(); fading.splice(i, 1); dirty = true; continue }
      const back = 0.55 * (1 - (1 - Math.min(1, t / 0.22)) ** 3) // fast shove, soft stop
      f.mesh.position.set(f.x + f.dx * back, 0, f.z + f.dz * back)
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
    for (const p of pieces.values()) if (p !== grabbed) p.want = p.ghost ? 0.2 : p.cell === from ? FEEL.lift : 0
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
    ;[...kind].forEach((c, i) => { for (const geo of signs[c]) { const o = new T.Mesh(geo, glaze[kind]); o.position.set((i - (kind.length - 1) / 2) * (c === '!' ? 0.236 : 0.472), -0.382, 0); g.add(o) } })
    g.traverse(o => o.raycast = () => {}); g.scale.setScalar(0.001); signsUp.add(g)
    if (!calm) p.sv -= 2.6 // the piece ducks as the badge jumps out of it
    cheers.push({ g, p, t: performance.now(), bad: kind[0] === '?' }); dirty = true
  }
  function cheering(now) { // out of the head, past its size, one flip, settle, float, then a last little puff
    for (const c of [...cheers]) {
      const t = (now - c.t) / 1000, end = 2.36, u = Math.max(0, t - 0.09), out = Math.max(0, (t - end) / 0.21)
      if (out > 1 || !c.p.mesh.parent) { c.g.removeFromParent(); cheers.splice(cheers.indexOf(c), 1); dirty = true; continue }
      const at = c.p.mesh.position, spring = calm ? 1 : 1 - Math.exp(-7.5 * u) * Math.cos(16 * u), size = spring * (out ? 1 + 0.6 * out - 1.6 * out * out : 1)
      const pull = calm ? 0 : 0.34 * Math.exp(-7 * u) * Math.cos(16 * u + 0.6), flip = (1 - Math.min(1, u / 0.62)) ** 3
      c.g.position.set(at.x, at.y + TALL[c.p.k] - 0.146 + 0.618 * spring + (calm ? 0 : Math.sin(t * 3.2) * 0.034 * Math.min(1, t)), at.z)
      { // on the far row, stay clear of the bar at the top: lower, and in front of the piece
        const v = c.g.position.clone().project(cam), over = pad.top + rect.height * 0.021 - (1 - v.y) / 2 * rect.height
        if (over > 0) { const px = 2 * view.d * Math.tan(cam.fov * Math.PI / 360) / rect.height / Math.cos(view.tilt), low = Math.min(over * px, 1); c.g.position.y -= low; c.g.position.x += Math.sin(view.turn) * low * 0.618; c.g.position.z += Math.cos(view.turn) * low * 0.618 }
      }
      c.g.rotation.set(-view.tilt * 0.618, view.turn - (calm || c.bad ? 0 : flip * Math.PI * 2), calm || !c.bad ? 0 : Math.sin(u * 24) * 0.382 * Math.exp(-3.6 * u))
      const s = Math.max(0.001, size); c.g.scale.set(s / Math.sqrt(1 + pull), s * (1 + pull), s); dirty = true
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
  function fit() { // closest distance at which the whole board and its back rows fit the free part of the screen, then centre it there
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
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - pad.bottom, 120), high = Math.max(...crowd.map(p => TALL[p.k || 'k']), 1), v = new T.Vector3()
    const wide = Math.max(w > h ? 2.1 : 1.05, ...board.cells.map(c => Math.abs(c.mid[0]) + (crowd[0]?.x !== undefined ? 1.2 : 0.8))), own = crowd[0]?.x !== undefined, pts = [[-wide, 0, 0], [wide, 0, 0], [0, -0.1, 0.75], [0, high + (own ? 0.2 : 0.45), 0]]
    view.tilt = HALL.tilt; cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix()
    const box = d => { place(0, view.tilt, d); let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of pts) { v.set(...p).project(cam); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y) } return [a, b, c, e] }
    let lo = 4, hi = 60
    for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, [a, b, c, e] = box(d); if (b - a <= w - 34 && e - c <= free * 0.9) hi = d; else lo = d }
    const [a, b, c, e] = box(hi); view.want = hi; if (!view.d || calm || !hallTiles.size || Math.abs(view.d - hi) > 30) view.d = hi
    view.x = (a + b) / 2 - w / 2; view.y = (c + e) / 2 - pad.top - free / 2; aim()
  }
  function aim() {
    place(view.turn + sway.x * SWAY.turn, view.tilt + sway.y * SWAY.tilt, view.d)
    cam.setViewOffset(rect.width, rect.height, view.x, view.y, rect.width, rect.height); cam.updateMatrixWorld(); dirty = true
  }
  let quality = 'high', fine = null, slow = 1
  function use(S) { Object.assign(shapes, S); for (const p of pieces.values()) p.mesh.geometry = shapes[p.k]; dirty = true }
  let beat = 0, late = 0, count = 0
  function pace(now) { // if drawing cannot keep up, use fewer pixels instead of stuttering
    const gap = now - beat; beat = now
    if (gap > 120) { late = count = 0; return } // it was resting
    late += gap; if (++count < 24) return
    if (late / count > 23 && slow > 0.5) { slow *= 0.8; resize() }
    late = count = 0
  }
  function setQuality(q) { // low: fewer pixels, no reflection, smaller shadow map
    quality = q; mirror.on.value = q === 'high' ? 1 : 0
    const n = q !== 'high' ? 1024 : phone ? 2048 : 4096
    slow = 1; use(LITE); if (q === 'high' && !phone) (fine ||= loadShapes('./pieces.bin')).then(S => quality === 'high' && use(S), () => { fine = null })
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null }
    resize()
  }
  function resize() {
    rect = canvas.parentElement.getBoundingClientRect()
    // drawn at double size and shrunk by the browser, on top of 4x smoothing: clean edges on any screen
    const area = rect.width * rect.height, most = quality === 'low' ? 1.8e6 : phone ? 3.2e6 : 15e6
    const want = quality === 'low' ? Math.min(devicePixelRatio, 2) : phone ? devicePixelRatio : Math.max(2, Math.min(devicePixelRatio, 3))
    gl.setPixelRatio(Math.min(want, Math.sqrt(most / area)) * slow)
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
    return { tile, piece: first ? list.find(p => p.mesh === first.object).cell : -1 }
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
    if (!s.moved || (!s.held && e.type === 'pointerup' && cellAt(point(e)) === s.at.tile)) return e.type === 'pointerup' && on.tap(s.at.piece, s.at.tile)
    if (s.held) { const c = e.type === 'pointerup' ? cellAt(point(e)) : -1, p = grabbed; if (p) p.dropped = true; if (!on.drop(c)) { if (p) p.dropped = false; letGo() } else grabbed = null }
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', () => { sway.tx = sway.ty = 0 })

  function frame(now) {
    requestAnimationFrame(frame)
    if (!board) return
    let stale = dirty // shadows are only redrawn when something that casts one has moved
    const dx = sway.tx - sway.x, dy = sway.ty - sway.y
    if (Math.abs(dx) + Math.abs(dy) > 0.004 && !grabbed) { sway.x += dx * 0.06; sway.y += dy * 0.06; aim() }
    const gap = view.to - view.turn
    if (Math.abs(gap) > 0.0005) { view.turn += gap * 0.12; aim() } else if (gap) { view.turn = view.to; aim() }
    if (animate(now)) dirty = stale = true
    if (mode === 'hall' && glide()) stale = true
    if (cheers.length) cheering(now)
    if (ended && now - endAt < 14500) finale(now)
    if (!dirty) return
    dirty = false; pace(now); if (stale) { gl.shadowMap.needsUpdate = true; shade() }; if (quality === 'high') reflect(); gl.render(scene, cam); on.frame()
  }
  requestAnimationFrame(frame)

  return {
    closeUp(o) { close = o; fit() }, use,
    spin(a) { for (const p of pieces.values()) p.mesh.rotation.y = p.face = facing(p.s) + a; dirty = true },
    build, hall, recolor, finish, setGame, setOwn, mark, setQuality,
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
    under(list) { // screen position on the floor in front of these players' squares
      const at = list.map(s => hallTiles.get(s)?.position).filter(Boolean); if (!at.length) return null
      const v = new T.Vector3(at.reduce((n, p) => n + p.x, 0) / at.length, -0.1, at.reduce((n, p) => n + p.z, 0) / at.length + 0.7).project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    screenOf(i) { const m = board.cells[i].mid, v = new T.Vector3(m[0], 0, m[1]).project(cam); return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height] },
    info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
  }
}
