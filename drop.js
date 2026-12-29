// A solid box that falls, tumbles, bounces and comes to rest on the floor: gravity, and a push at every corner that touches the ground
import * as T from './lib/three.module.min.js'
const STEP = 1 / 240, G = 13, BOUNCE = 0.34, GRIP = 0.5
export function falling(half, at, speed, spin) { // half sizes, start, speed, turning speed: all [x, y, z]
  const V = a => new T.Vector3(...a), pos = V(at), vel = V(speed), turn = V(spin), rot = new T.Quaternion(), [a, b, c] = half
  const inv = new T.Vector3(3 / (b * b + c * c), 3 / (a * a + c * c), 3 / (a * a + b * b)), corners = Array.from({ length: 8 }, (_, i) => new T.Vector3(i & 1 ? a : -a, i & 2 ? b : -b, i & 4 ? c : -c))
  const back = new T.Quaternion(), r = new T.Vector3(), v = new T.Vector3(), push = new T.Vector3(), dq = new T.Quaternion()
  const ease = w => w.applyQuaternion(back.copy(rot).invert()).multiply(inv).applyQuaternion(rot) // torque -> change in turning
  const give = n => { const k = ease(r.clone().cross(n)).cross(r).dot(n); return 1 / (1 + k) } // how heavy the box feels at that corner
  let left = 0, still = 0, hit = 0
  function step() {
    vel.y -= G * STEP; pos.addScaledVector(vel, STEP)
    dq.set(turn.x * STEP / 2, turn.y * STEP / 2, turn.z * STEP / 2, 0).multiply(rot); rot.set(rot.x + dq.x, rot.y + dq.y, rot.z + dq.z, rot.w + dq.w).normalize()
    let deep = 0
    for (const p of corners) {
      r.copy(p).applyQuaternion(rot); const y = pos.y + r.y; if (y >= 0) continue
      deep = Math.max(deep, -y); v.copy(turn).cross(r).add(vel); if (v.y >= 0) continue
      const up = new T.Vector3(0, 1, 0), j = -(v.y < -0.5 ? 1 + BOUNCE : 1) * v.y * give(up); hit = Math.max(hit, -v.y)
      const slip = Math.hypot(v.x, v.z); push.copy(up).multiplyScalar(j)
      if (slip > 1e-4) { const side = new T.Vector3(-v.x / slip, 0, -v.z / slip); push.addScaledVector(side, Math.min(GRIP * j, slip * give(side))) }
      vel.add(push); turn.add(ease(r.clone().cross(push)))
    }
    pos.y += deep * 0.4
    const flat = Math.abs(v.set(0, 1, 0).applyQuaternion(rot).y) > 0.999
    if (deep) { turn.multiplyScalar(0.985); still = flat && vel.length() + turn.length() * a < 0.35 ? still + STEP : 0 }
  }
  return { pos, rot, tick(dt) { hit = 0; left += Math.min(dt, 0.1); while (left >= STEP && still < 0.12) { left -= STEP; step() } return { hit, rest: still >= 0.12, up: v.set(0, 1, 0).applyQuaternion(rot).y } } }
}
