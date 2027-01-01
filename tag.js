// The price of a board you do not have: a paper tag on a string, hung over the middle of the front edge. It settles once when it is hung up, and drops when you buy the board.
const WIDE = 0.99, HIGH = 0.61, DROP = 0.1, IN = 0.19 // the card, the string above it, and where on the frame it is pinned

// T: three. world: where it hangs. dirty(): asks for a new picture
export function createTag(T, world, dirty) {
  let paper = null, print = null, dark = 0
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const root = new T.Group(), swing = new T.Group(), rest = new T.Group(), pin = new T.Group(), sheet = Object.assign(document.createElement('canvas'), { width: 832, height: 512 }), ink = sheet.getContext('2d'), face = new T.CanvasTexture(sheet)
  face.colorSpace = T.SRGBColorSpace; face.anisotropy = 8; root.add(pin, swing, rest); let made = false, lean = 0.6, turn = 0, speed = 0, was = 0, falling = 0, shown = ''
  const on = (to, geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; to.add(m); return m }
  function make() {
    made = true; const w = WIDE / 2, top = -DROP, low = top - HIGH, cut = 0.146, r = 0.04, hole = [0, top - 0.09], card = new T.Shape()
    card.moveTo(-w + r, low).lineTo(w - r, low).quadraticCurveTo(w, low, w, low + r).lineTo(w, top - cut).lineTo(w - cut, top).lineTo(-w + cut, top).lineTo(-w, top - cut).lineTo(-w, low + r).quadraticCurveTo(-w, low, -w + r, low)
    card.holes.push(new T.Path().absarc(...hole, 0.034, 0, Math.PI * 2, true))
    paper = new T.MeshStandardMaterial({ roughness: 0.86 }); print = new T.MeshStandardMaterial({ map: face, roughness: 0.86 }); dim(dark); const twine = new T.MeshStandardMaterial({ color: '#9c4a2f', roughness: 0.9 }), brass = new T.MeshStandardMaterial({ color: '#d9a441', metalness: 1, roughness: 0.28 })
    on(swing, new T.ExtrudeGeometry(card, { depth: 0.014, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, 0.02), paper)
    const front = new T.ShapeGeometry(card, 20), at = front.attributes.position, uv = front.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + w) / WIDE, (at.getY(i) - low) / HIGH)
    on(swing, front.translate(0, 0, 0.0402), print); on(swing, new T.TorusGeometry(0.042, 0.011, 12, 36).translate(...hole, 0.041), brass)
    const string = (to, ...p) => on(to, new T.TubeGeometry(new T.CatmullRomCurve3(p.map(q => new T.Vector3(...q))), 24, 0.0085, 8), twine)
    string(swing, [-0.018, 0, 0], [-0.03, -DROP * 0.6, 0.02], [-0.012, hole[1] + 0.03, 0.056], [0, hole[1], 0.03]); string(swing, [0.018, 0, 0], [0.026, -DROP * 0.6, 0.004], [0.01, hole[1] + 0.03, 0.006], [0, hole[1], 0.03])
    for (const s of [-1, 1]) string(pin, [s * 0.018, 0, 0], [s * 0.018, 0.016, -0.022], [s * 0.016, 0.014, -IN * 0.6], [s * 0.01, 0.012, -IN])
    on(pin, new T.SphereGeometry(0.052, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 0, -IN), brass)
  }
  function dim(k) { dark = k; if (!made) return; paper.color.set('#f6f1e6').multiplyScalar(1 - 0.5 * k); print.color.setScalar(1 - 0.5 * k) } // k: how much of night it is
  function write(price) { // the number, and the coin beside it
    const W = sheet.width, H = sheet.height; ink.fillStyle = '#f6f1e6'; ink.fillRect(0, 0, W, H); ink.textAlign = 'left'; ink.textBaseline = 'alphabetic'
    ink.fillStyle = '#1c2028'; ink.font = '700 233px "DM Sans"'; const wide = ink.measureText(price).width, r = 76, left = (W - wide - 34 - 2 * r) / 2; ink.fillText(price, left, H * 0.79)
    const x = left + wide + 34 + r, y = H * 0.79 - 83, k = r / 13; for (const [c, q] of [['#e39a12', 13], ['#ffc83d', 10]]) { ink.fillStyle = c; ink.beginPath(); ink.arc(x, y, q * k, 0, 7); ink.fill() }
    ink.fillStyle = '#a8650a'; ink.save(); ink.translate(x - r, y - r); ink.scale(k, k); ink.fill(new Path2D('M13 5.6a3 3 0 0 1 1.9 5.3l1.2 4.5h.5a1.9 1.9 0 0 1 1.5 3.1H7.9a1.9 1.9 0 0 1 1.5-3.1h.5l1.2-4.5A3 3 0 0 1 13 5.6z')); ink.restore(); face.needsUpdate = true
  }
  const hide = () => { root.removeFromParent(); shown = ''; falling = 0; dirty() }
  return {
    root, hide, dim, get on() { return !!shown && !falling }, get moving() { return !!root.parent && (falling || Math.abs(turn) + Math.abs(speed) > 0.002) },
    ready() { if (!made) { make(); write(0) } return root }, // for building its drawing programs ahead of time
    show(price, at, size, eye) { // at: where the string goes over the edge. eye: the camera, which its face is turned to. A price of 0 takes it away
      if (!price) { if (!falling && root.parent) hide(); return }
      if (!made) make(); if (falling) hide(); if (price !== shown) write(price)
      if (!root.parent) { world.add(root); turn = calm ? 0 : 0.13; speed = was = 0 }
      shown = price; const d = eye.clone().sub(at); lean = Math.max(0.35, Math.min(1.05, Math.atan2(d.y, d.z) - 0.3)); rest.rotation.x = -lean; pin.visible = true; pin.children.forEach((o, i) => { if (i < 2) o.scale.z = 1 / size; else o.position.z = IN - IN / size }); swing.position.set(0, 0, 0); root.position.copy(at); root.scale.setScalar(size); dirty()
    },
    sold() { if (shown && !falling) { falling = performance.now(); pin.visible = false; dirty() } }, // the string gives way
    step(now) {
      const dt = was ? Math.min(0.033, (now - was) / 1000) : 0.016; was = now
      speed += (-89 * turn - 6.5 * speed) * dt; turn += speed * dt; if (Math.abs(turn) + Math.abs(speed) <= 0.002) turn = speed = 0
      if (falling) { const t = (now - falling) / 1000; swing.position.y = -7 * t * t; swing.position.z = 0.8 * t; turn += dt * 0.9; if (t > 1.1) return hide() }
      swing.rotation.set(-lean - (falling ? (now - falling) / 700 : 0), 0, turn); dirty()
    },
    corners() { rest.updateWorldMatrix(true, false); return [[-1, -DROP], [1, -DROP], [-1, -DROP - HIGH], [1, -DROP - HIGH]].map(([s, y]) => rest.localToWorld(new T.Vector3(s * WIDE / 2, y, 0.04))) },
  }
}
