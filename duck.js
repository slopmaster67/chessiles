// The rubber duck on the Water board: it floats where the waves push it, and a piece that bumps into it sends it spinning away.
// The waves are the ones you see: the same noise as the water surface in surface.js, worked out here again to find which way the water leans under the duck.
// The model is duck.glb (one mesh, vertex colours and a shadow map), read here directly.
const fract = x => x - Math.floor(x)
const h3 = (x, y, z) => { x = fract(x * 0.3183099 + 0.1) * 17; y = fract(y * 0.3183099 + 0.1) * 17; z = fract(z * 0.3183099 + 0.1) * 17; return fract(x * y * z * (x + y + z)) }
const mix = (a, b, t) => a + (b - a) * t
function n3(x, y, z) { // the same value noise as n3 in surface.js
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), s = t => t * t * (3 - 2 * t), fx = s(x - ix), fy = s(y - iy), fz = s(z - iz)
  const c = (a, b, d) => h3(ix + a, iy + b, iz + d)
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), fx), mix(c(0, 1, 0), c(1, 1, 0), fx), fy), mix(mix(c(0, 0, 1), c(1, 0, 1), fx), mix(c(0, 1, 1), c(1, 1, 1), fx), fy), fz)
}
// the water at a spot and a moment: how high it stands (0 to 1) and which way it slopes, as in the pool skin
function water(x, z, t) {
  const fx = t * 0.05, fz = t * 0.035, e = 0.05, w0 = n3(x * 1.5 + fx, z * 1.5 + fz, t * 0.28)
  return { h: w0, sx: (w0 - n3((x + e) * 1.5 + fx, z * 1.5 + fz, t * 0.28)) / e, sz: (w0 - n3(x * 1.5 + fx, (z + e) * 1.5 + fz, t * 0.28)) / e }
}

let loading = null
async function load(T) { // geometry and shadow map from duck.glb
  return loading ||= (async () => {
    const buf = await (await fetch(new URL('./duck.glb', import.meta.url))).arrayBuffer(), dv = new DataView(buf)
    let o = 12, json = null, bin = 0; while (o < buf.byteLength) { const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true); if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, len))); else if (type === 0x004e4942) bin = o + 8; o += 8 + len }
    const part = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView]; return { a, at: bin + (v.byteOffset || 0) } }
    const f32 = (i, n) => { const { a, at } = part(i); return new Float32Array(buf.slice(at, at + a.count * n * 4)) }, g = new T.BufferGeometry(), at = json.meshes[0].primitives[0].attributes
    g.setAttribute('position', new T.BufferAttribute(f32(at.POSITION, 3), 3)); g.setAttribute('normal', new T.BufferAttribute(f32(at.NORMAL, 3), 3)); g.setAttribute('uv', new T.BufferAttribute(f32(at.TEXCOORD_0, 2), 2)); g.setAttribute('color', new T.BufferAttribute(f32(at.COLOR_0, 3), 3))
    { const { a, at: p } = part(json.meshes[0].primitives[0].indices); g.setIndex(new T.BufferAttribute(new Uint16Array(buf.slice(p, p + a.count * 2)), 1)) }
    const v = json.bufferViews[json.images[0].bufferView], bitmap = await createImageBitmap(new Blob([buf.slice(bin + (v.byteOffset || 0), bin + (v.byteOffset || 0) + v.byteLength)], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    const ao = new T.Texture(bitmap); ao.flipY = false; ao.needsUpdate = true
    return { g, ao }
  })()
}

// T: three. scene: where it stands. clock: { value } seconds. pieces: () => Map of the pieces on the board (each has a mesh). dirty(): asks for a new picture
export function createDuck(T, scene, clock, pieces, dirty) {
  const SIZE = 0.46, R = 0.17, REACH = 3.7, state = { mesh: null, on: [false, false], key: '', x: 0, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, t: 0, seen: new Map() }
  async function make() {
    if (state.mesh) return; const { g, ao } = await load(T)
    const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07, aoMap: ao, side: T.DoubleSide }))
    m.scale.setScalar(SIZE); m.castShadow = true; m.raycast = () => {}; m.rotation.order = 'YXZ'; m.visible = false; scene.add(m); state.mesh = m; place()
  }
  const range = () => state.on[0] && state.on[1] ? [-REACH, REACH] : state.on[0] ? [-REACH, -0.3] : [0.3, REACH] // the water half it floats in
  function place() { // a new spot, anywhere in the middle of the water
    const m = state.mesh; if (!m) return; const any = state.on[0] || state.on[1]; m.visible = any; if (!any) return
    const side = state.on[0] && state.on[1] ? (Math.random() < 0.5 ? 0 : 1) : state.on[0] ? 0 : 1, mag = 0.7 + Math.random() * 1.1
    Object.assign(state, { x: (Math.random() * 2 - 1) * 3, z: side ? mag : -mag, vx: 0, vz: 0, yaw: Math.random() * 6.283, spin: 0 }); state.seen.clear(); dirty()
  }
  return {
    // which halves of the board are Water. The duck is placed when this changes
    sides(list) { const key = list.join(); if (key === state.key) return; state.key = key; state.on = list; if (list.some(Boolean)) make().then(place); else if (state.mesh) state.mesh.visible = false },
    reset() { place() },
    step(now) {
      const m = state.mesh; if (!m || !m.visible) return
      const dt = Math.min(0.05, state.t ? (now - state.t) / 1000 : 0.016); state.t = now; if (dt <= 0) return
      const t = clock.value, w = water(state.x, state.z, t), [z0, z1] = range()
      // the water leans: the duck is pushed downhill, and drifts with the current
      state.vx += (w.sx * 0.5 + 0.05) * dt; state.vz += (w.sz * 0.5 + 0.035) * dt
      // pieces: one that stands in the way pushes it off, and one that is moving hits it
      for (const p of pieces().values()) {
        const pm = p.mesh.position; if (pm.y > 0.3) continue
        const old = state.seen.get(p), pvx = old && dt ? (pm.x - old.x) / dt : 0, pvz = old && dt ? (pm.z - old.z) / dt : 0; state.seen.set(p, { x: pm.x, z: pm.z })
        const dx = state.x - pm.x, dz = state.z - pm.z, d = Math.hypot(dx, dz), need = R + 0.2; if (d >= need || d < 1e-4) continue
        const nx = dx / d, nz = dz / d, into = (state.vx - pvx) * nx + (state.vz - pvz) * nz
        state.x += nx * (need - d); state.z += nz * (need - d)
        if (into < 0) { state.vx -= 1.6 * into * nx; state.vz -= 1.6 * into * nz } // it bounces off
        state.vx += pvx * 0.5; state.vz += pvz * 0.5; state.spin += (nx * pvz - nz * pvx) * 1.4 + (Math.random() - 0.5) * 0.5 // and turns where it was struck
      }
      const drag = Math.exp(-1.1 * dt); state.vx *= drag; state.vz *= drag; state.spin *= Math.exp(-1.6 * dt)
      state.x += state.vx * dt; state.z += state.vz * dt; state.yaw += state.spin * dt
      const speed = Math.hypot(state.vx, state.vz); if (speed > 0.04) { const want = Math.atan2(state.vz, state.vx), d = Math.atan2(Math.sin(want - state.yaw), Math.cos(want - state.yaw)); state.yaw += d * Math.min(1, dt * 1.6) } // the beak turns the way it drifts
      if (state.x < -REACH) { state.x = -REACH; state.vx = Math.abs(state.vx) * 0.5 } else if (state.x > REACH) { state.x = REACH; state.vx = -Math.abs(state.vx) * 0.5 }
      if (state.z < z0) { state.z = z0; state.vz = Math.abs(state.vz) * 0.5 } else if (state.z > z1) { state.z = z1; state.vz = -Math.abs(state.vz) * 0.5 }
      // it rides the water: up and down with the swell, and leaning with the slope
      const c = Math.cos(state.yaw), s = Math.sin(state.yaw), lean = (w.sx * c + w.sz * s) * 0.09, roll = (-w.sx * s + w.sz * c) * 0.09
      m.position.set(state.x, -0.04 + (w.h - 0.5) * 0.06 + Math.sin(t * 2.3 + state.yaw) * 0.008, state.z); m.rotation.set(roll, -state.yaw, lean); dirty()
    }
  }
}
