// The 3D board: tiles, pieces, camera, picking. Knows nothing about rooms or rules beyond the board layout.
import * as T from './lib/three.module.min.js'
import { boardFor, MODES } from './rules.js'

const G = 1.618
const LOOK = { light: '#e6e9ef', dark: '#a3adbc', frame: '#66728a', shade: '#39415a', bounce: '#e8edf5', stone: '#8d939e', back: '#dfe3ea' }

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
const lathe = (pts, r = 0.03) => new T.LatheGeometry(rounded(pts, r, 7).map(p => new T.Vector2(Math.max(p[0], 0), p[1])), 64)
const ball = (r, y, x = 0, z = 0) => new T.SphereGeometry(r, 28, 18).translate(x, y, z)

// One family: plump foot, soft waist, thick collar. Heights step up so that king = pawn x 1.618.
const foot = (r, neck, top) => [[0, 0], [r, 0, 0.045], [r, 0.14, 0.07], [r * 0.82, 0.15, 0.02], [r * 0.8, 0.25, 0.07], [neck, top * 0.66, 0.3], [neck, top]]
const collar = (r, y, h = 0.045) => [[0, y - h], [r, y - h, h], [r, y + h, h], [0, y + h]]
const dark = g => { g.userData.dark = true; return g }
const box = (w, h, d, r = 0.02) => smooth(new T.ExtrudeGeometry(loopShape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r), { depth: d, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 4 })).translate(0, 0, -d / 2)
function piece(parts) { // merges, and shades the foot and the cut details a little darker
  const g = merge(parts), n = g.attributes.position.count, c = new Float32Array(n * 3)
  let at = 0
  for (const p of parts) {
    const count = p.index ? p.index.count : p.attributes.position.count
    for (let i = at; i < at + count; i++) {
      const t = Math.min(1, Math.max(0, g.attributes.position.getY(i) / 0.38))
      c.fill(p.userData.dark ? 0.12 : 0.62 + 0.38 * t * t * (3 - 2 * t), i * 3, i * 3 + 3)
    }
    at += count
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  return g
}
function pieceShapes() {
  const S = {}
  S.p = piece([lathe([...foot(0.3, 0.125, 0.52), [0, 0.52]]), lathe(collar(0.2, 0.5)), ball(0.215, 0.705)])
  const merlons = Array.from({ length: 5 }, (_, i) => {
    const a = i * Math.PI * 0.4, w = Math.PI * 0.4 * 0.31, m = new T.Shape()
    m.absarc(0, 0, 0.262, a - w, a + w, false); m.absarc(0, 0, 0.16, a + w, a - w, true)
    return smooth(new T.ExtrudeGeometry(m, { depth: 0.1, bevelEnabled: true, bevelSize: 0.024, bevelThickness: 0.024, bevelSegments: 6, curveSegments: 12 })).rotateX(-Math.PI / 2).translate(0, 0.9, 0)
  })
  S.r = piece([lathe([...foot(0.34, 0.2, 0.7), [0.288, 0.77, 0.05], [0.288, 0.91, 0.03], [0.14, 0.91, 0.01], [0.14, 0.86], [0, 0.86]]), ...merlons])
  S.b = piece([lathe([...foot(0.33, 0.12, 0.68), [0, 0.68]]), lathe(collar(0.215, 0.67)),
    lathe([[0, 0.69], [0.13, 0.7, 0.05], [0.25, 0.87, 0.12], [0.16, 1.06, 0.14], [0, 1.18]], 0.05), ball(0.07, 1.185)])
  S.q = piece([lathe([...foot(0.355, 0.135, 0.86), [0, 0.86]]), lathe(collar(0.235, 0.84)),
    lathe([[0, 0.86], [0.135, 0.87, 0.03], [0.165, 1.0, 0.12], [0.27, 1.19, 0.03], [0.22, 1.21, 0.02], [0.12, 1.26, 0.09], [0, 1.28]]), ball(0.08, 1.315),
    ...Array.from({ length: 8 }, (_, i) => ball(0.055, 1.205, Math.cos(i * Math.PI / 4) * 0.245, Math.sin(i * Math.PI / 4) * 0.245))])
  S.k = piece([lathe([...foot(0.37, 0.15, 0.94), [0, 0.94]]), lathe(collar(0.25, 0.92)),
    lathe([[0, 0.94], [0.15, 0.95, 0.03], [0.265, 1.21, 0.045], [0.235, 1.27, 0.04], [0, 1.33]]), box(0.05, 0.2, 0.05).translate(0, 1.42, 0), box(0.17, 0.05, 0.05).translate(0, 1.435, 0)])
  // knight: side view of a horse head (x forward, y up), thick with very round edges, plus mane and eyes
  const h = new T.Shape()
  h.moveTo(-0.15, 0.2)
  h.bezierCurveTo(-0.24, 0.46, -0.24, 0.8, -0.07, 0.95)
  h.bezierCurveTo(0.08, 1.0, 0.17, 0.9, 0.22, 0.8); h.lineTo(0.29, 0.69)
  h.bezierCurveTo(0.32, 0.62, 0.28, 0.56, 0.22, 0.57); h.quadraticCurveTo(0.09, 0.64, 0.04, 0.6)
  h.bezierCurveTo(0.06, 0.48, 0.16, 0.4, 0.16, 0.2); h.closePath()
  const head = smooth(new T.ExtrudeGeometry(h, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.085, bevelSegments: 12, curveSegments: 28 }), 50).translate(0, 0, -0.06)
  const ear = z => new T.ConeGeometry(0.055, 0.17, 20).rotateZ(0.12).translate(-0.05, 1.06, z)
  const mane = Array.from({ length: 5 }, (_, i) => { const a = i / 4; return ball(0.075, 0.42 + a * 0.52, -0.235 - Math.sin(a * Math.PI) * 0.055 + a * 0.1, 0) })
  S.n = piece([lathe([[0, 0], [0.34, 0, 0.045], [0.34, 0.14, 0.07], [0.28, 0.15, 0.02], [0.265, 0.26, 0.06], [0, 0.27]]),
    ...[head, ear(0.075), ear(-0.075), ...mane, dark(ball(0.032, 0.83, 0.09, 0.14)), dark(ball(0.032, 0.83, 0.09, -0.14))].map(g => g.rotateY(-Math.PI / 2))])
  return S
}
const upside = { value: 0 } // 1 while the reflection is drawn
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
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n  if (upside > 0.5) { float k = clamp(1.0 - vHigh / 0.62, 0.0, 1.0); gl_FragColor *= k * k; }')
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
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(); scene.background = new T.Color(LOOK.back)
  const cam = new T.PerspectiveCamera(32, 1, 1, 120)
  { // soft studio: a bright ceiling panel and two side panels, only for reflections and fill
    const room = new T.Scene(), box = (c, k, s, p) => { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(...p); room.add(m) }
    box('#c9d0dc', 0.62, [40, 40, 40], [0, 0, 0]); box('#ffffff', 5, [14, 0.2, 10], [0, 16, 0]); box('#ffffff', 2.4, [0.2, 9, 14], [-17, 5, 0]); box('#dfe8ff', 1.6, [14, 8, 0.2], [2, 4, -17])
    const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, 0.03).texture; pm.dispose()
    scene.environmentIntensity = 0.72
  }
  const sun = new T.DirectionalLight('#fff6ea', 2.1); sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 })
  sun.position.set(-8, 19, 7); scene.add(sun)

  const shapes = pieceShapes(), world = new T.Group(), marks = new T.Group(), pieces = new Map()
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
    const back = scene.background, others = [world, marks, danger, looking, spots, outline, inside]
    others.forEach(o => o.visible = false); scene.background = null; army.scale.y = -1; upside.value = 1; gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(glass); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null)
    others.forEach(o => o.visible = true); scene.background = back; army.scale.y = 1; upside.value = 0; gl.shadowMap.autoUpdate = true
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
    return loopShape(pts.map(p => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), k = 1 - inset / d; return [c[0] + (p[0] - c[0]) * k, -(c[1] + (p[1] - c[1]) * k)] }), r)
  }
  function build(m, list) {
    const layout = boardFor(m), rebuilt = layout !== board
    mode = m; board = layout; colors = list
    mats.forEach(x => x.dispose())
    mats = list.map(c => candy(c)) // not map(candy): the index would arrive as fx
    for (const p of pieces.values()) { p.mesh.removeFromParent(); p.ring?.removeFromParent() }
    own = -1
    pieces.clear()
    if (!rebuilt) return
    world.traverse(o => o.geometry?.dispose()); world.clear()
    for (const dark of [false, true]) {
      const g = merge(board.cells.filter(c => c.dark === dark).map(c => new T.ShapeGeometry(polygon(c.pts, 0, 0))))
      const mesh = new T.Mesh(g.rotateX(-Math.PI / 2), mirrored(new T.MeshStandardMaterial({ color: dark ? LOOK.dark : LOOK.light, roughness: 0.5 })))
      mesh.receiveShadow = true; world.add(mesh)
    }
    const rim = e => { const a = 4 + e, b = 7 + e, h = 8 + e / 0.866; return MODES[m].board === 'cross'
      ? [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]
      : Array.from({ length: 6 }, (_, i) => [h * Math.cos(i * Math.PI / 3), h * Math.sin(i * Math.PI / 3)]) }
    // One frame around one flat field, no steps or lines between them. All sizes come from the square (1):
    // width and corner radius 1/G^2, so the curve is concentric with the square corner of the field; thickness 1/G^3.
    const W = 1 / G ** 2, D = 1 / G ** 3, soft = 0.05
    const slab = new T.Mesh(smooth(new T.ExtrudeGeometry(loopShape(rim(W - soft), W), { depth: D, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 10 })).rotateX(-Math.PI / 2).translate(0, -0.003 - D - soft, 0), mirrored(new T.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.5 })))
    slab.receiveShadow = slab.castShadow = true
    const table = new T.Mesh(new T.CircleGeometry(60, 48).rotateX(-Math.PI / 2).translate(0, -0.35, 0), new T.ShadowMaterial({ opacity: 0.16 }))
    table.receiveShadow = true
    world.add(slab, table)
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
  const facing = s => MODES[mode].board === 'cross' ? Math.PI - s * Math.PI / 2 : Math.PI - s * Math.PI * 2 / 3
  const jump = (p, x, z, now, quick) => {
    const d = Math.hypot(p.x0 - x, p.z0 - z)
    p.move = { x: p.x0, y: p.y0, z: p.z0, t: now + (quick ? 0 : FEEL.crouch), ms: quick ? 130 : FEEL.speed[p.k] + d * FEEL.perTile, up: quick ? 0 : FEEL.height[p.k] * (p.k === 'n' ? 1 : Math.min(1, 0.6 + d * 0.1)) }
    return p.move.t + p.move.ms
  }
  function setGame(game, instant) {
    const now = performance.now(), seen = new Set()
    instant ||= calm
    let hitAt = now, mover = null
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
      if (game.alive[q.s]) { p.mesh.material = mats[q.s]; p.stone = 0 } else if (p.mesh.material !== stone && !p.stone) {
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
    const tile = (i, color, o) => add(new T.ShapeGeometry(polygon(board.cells[i].pts, 0.03, 0.06)), color, o, -1, 0.006)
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
  const danger = new T.Group(), looking = new T.Group()
  scene.add(danger, looking)
  function ribbon(path, w, arrow, lift, stops) { // flat line through the middle of each cell, ending short of the piece
    const pts = path.map(i => [...board.cells[i].mid]), n = pts.length
    const pull = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.min(0.45, d / l); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] }
    const tip = stops ? pull(pts[n - 1], pts[n - 2], 0.36) : pts[n - 1], out = []
    pts[0] = pull(pts[0], pts[1], 0.36)
    pts[n - 1] = arrow ? pull(tip, pts[n - 2], 0.2) : tip
    for (let i = 1; i < n; i++) {
      const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1])
      out.push(new T.PlaneGeometry(l, w).rotateX(-Math.PI / 2).rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, lift, (a[1] + b[1]) / 2))
      out.push(new T.CircleGeometry(w / 2, 16).rotateX(-Math.PI / 2).translate(b[0], lift, b[1]))
    }
    const e = pts[n - 1], turn = -Math.atan2(tip[1] - e[1], tip[0] - e[0])
    if (arrow) out.push(new T.CircleGeometry(w * 1.9, 3).rotateX(-Math.PI / 2).rotateY(turn).translate(e[0], lift, e[1]))
    else out.push(new T.CircleGeometry(w * 1.5, 20).rotateX(-Math.PI / 2).translate(e[0], lift, e[1]))
    return out
  }
  function lines(group, list, game, arrow) { // list: { s, path }. Colour of the piece's owner on a white edge, readable on any tile
    group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); group.clear()
    const w = arrow ? 0.055 : 0.05
    for (const s of new Set(list.map(l => l.s))) for (const [color, wide, lift] of arrow ? [[colors[s], w, 0.018]] : [['#ffffff', w + 0.05, 0.014], [colors[s], w, 0.018]]) {
      const mesh = new T.Mesh(merge(list.filter(l => l.s === s).flatMap(l => ribbon(l.path, wide, arrow, lift, !!game.at[l.path.at(-1)]))), new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide, transparent: arrow, opacity: arrow ? 0.62 : 1, depthWrite: !arrow, stencilWrite: arrow, stencilRef: 2, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp }))
      mesh.raycast = () => {}; group.add(mesh)
    }
    dirty = true
  }

  // ---------- camera and pointer ----------
  const view = { turn: 0, tilt: 0.92, far: 1, to: 0 }
  let rect = { width: 1, height: 1, left: 0, top: 0 }, pad = { top: 0, bottom: 0 }
  function aim() {
    const w = rect.width, h = rect.height, free = Math.max(h - pad.top - pad.bottom, 120)
    const half = Math.tan(cam.fov * Math.PI / 360), r = MODES[mode]?.board === 'tri' ? 8.4 : 8
    const need = Math.max(r * (0.62 + 0.38 * Math.sin(view.tilt)) * h / free, r * 1.02 * h / w) / half
    const d = (need + 2) * view.far
    cam.aspect = w / h
    cam.position.set(Math.sin(view.turn) * Math.cos(view.tilt) * d, Math.sin(view.tilt) * d, Math.cos(view.turn) * Math.cos(view.tilt) * d)
    cam.lookAt(0, 0, 0)
    cam.setViewOffset(w, h, 0, (pad.bottom - pad.top) / 2, w, h) // centre the board in the free part of the screen
    cam.updateMatrixWorld(); dirty = true
  }
  let quality = 'high'
  function setQuality(q) { // low: fewer pixels, no reflection, smaller shadow map
    quality = q; mirror.on.value = q === 'high' ? 1 : 0
    const n = q === 'high' ? 4096 : 1024
    if (sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null }
    resize()
  }
  function resize() {
    rect = canvas.parentElement.getBoundingClientRect()
    // drawn at double size and shrunk by the browser, on top of 4x smoothing: clean edges on any screen
    if (quality === 'low') gl.setPixelRatio(Math.min(devicePixelRatio, 1.25))
    else gl.setPixelRatio(Math.min(Math.max(2, Math.min(devicePixelRatio, 3)), Math.sqrt(15e6 / (rect.width * rect.height))))
    gl.setSize(rect.width, rect.height, false)
    gl.getDrawingBufferSize(mirror.area.value); glass.setSize(Math.ceil(mirror.area.value.x / 2), Math.ceil(mirror.area.value.y / 2)); aim()
  }
  new ResizeObserver(resize).observe(canvas.parentElement)
  function setSeat(s, instant) {
    seat = Math.max(s, 0)
    const full = Math.PI * 2, goal = -(MODES[mode].board === 'cross' ? seat * Math.PI / 2 : seat * full / 3)
    view.to = view.turn + ((goal - view.turn) % full + full * 1.5) % full - full / 2
    view.tilt = rect.width < rect.height ? 1.16 : 0.96; view.far = 1
    if (instant) view.turn = view.to
    aim()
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
  let start = null, pinch = 0
  canvas.addEventListener('pointerdown', e => {
    if (!board) return
    canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, e)
    if (down.size > 1) { start = null; letGo(); pinch = spread(); return }
    const at = pick(e)
    start = { x: e.clientX, y: e.clientY, turn: view.turn, tilt: view.tilt, at, held: on.grab(at.piece, at.tile), moved: false }
  })
  const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }
  const zoom = k => { view.far = Math.min(1.35, Math.max(0.45, view.far * k)); aim() }
  function letGo() {
    if (!grabbed) return
    const p = grabbed; grabbed = null
    jump(p, p.x, p.z, performance.now(), true); dirty = true
  }
  canvas.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId)) { if (board && e.pointerType === 'mouse') { const a = pick(e); canvas.style.cursor = on.hot(a.piece, a.tile) ? 'pointer' : 'grab'; on.look(a.piece) } return }
    down.set(e.pointerId, e)
    if (down.size === 2) { const s = spread(); if (pinch) zoom(pinch / s); pinch = s; return }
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
    view.turn = view.to = start.turn - dx * 0.006; view.tilt = Math.min(1.5, Math.max(0.42, start.tilt + dy * 0.005)); aim()
  })
  function up(e) {
    if (!down.delete(e.pointerId)) return
    pinch = 0
    const s = start; start = null
    if (!s) return
    if (!s.moved) return e.type === 'pointerup' && on.tap(s.at.piece, s.at.tile)
    if (s.held) { const c = e.type === 'pointerup' ? cellAt(point(e)) : -1, p = grabbed; if (p) p.dropped = true; if (!on.drop(c)) { if (p) p.dropped = false; letGo() } else grabbed = null }
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)) }, { passive: false })

  function frame(now) {
    requestAnimationFrame(frame)
    if (!board) return
    const gap = view.to - view.turn
    if (Math.abs(gap) > 0.0005) { view.turn += gap * 0.12; aim() } else if (gap) { view.turn = view.to; aim() }
    if (animate(now)) dirty = true
    if (!dirty) return
    dirty = false; shade(); if (quality === 'high') reflect(); gl.render(scene, cam); on.frame()
  }
  requestAnimationFrame(frame)

  return {
    build, setGame, setOwn, mark, setQuality,
    danger: (list, game) => lines(danger, list, game, true), look: (list, game) => lines(looking, list, game, false), setSeat,
    setPad(top, bottom) { if (pad.top !== top || pad.bottom !== bottom) { pad = { top, bottom }; aim() } },
    hop(s) { for (const p of pieces.values()) if (p.k === 'k' && p.s === s && !p.move && !calm) { p.hop = performance.now(); p.hop2 = 0 } },
    above(s) { // screen position over a king, or over that player's edge if the king is gone
      const k = [...pieces.values()].find(p => p.k === 'k' && p.s === s), m = board.cells[board.home[s][4]].mid
      const v = k ? k.mesh.position.clone().setY(k.mesh.position.y + G) : new T.Vector3(m[0], 0.5, m[1])
      v.project(cam); return [(v.x + 1) / 2 * rect.width, (1 - v.y) / 2 * rect.height]
    },
    screenOf(i) { const m = board.cells[i].mid, v = new T.Vector3(m[0], 0, m[1]).project(cam); return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height] },
    info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
  }
}
