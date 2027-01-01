// Skin 26: the surface of the red rock board. Part of the fragment program built in ../surface.js
// where the shrubs stand on the half in front of you, the other half is the same turned around: across, along, which shrub (0 green, 1 sage), how large. Most grow in pockets of sand along the edge; the few between the squares stay small
export const SCRUB2 = [[-1.13, 0.42, 1, 1.35], [-1.14, 0.8, 0, 0.95], [0.02, 1.14, 1, 0.95]] // the same for a board of two by two squares
export const SCRUB = [[-4.13, 2, 1, 1.75], [-4.15, 2.46, 0, 1.15], [-4.1, 1.05, 0, 1], [4.13, 3, 0, 1.65], [4.14, 2.54, 1, 1.15], [4.1, 1.5, 1, 1.1], [-3.2, 4.12, 1, 1.25], [-2.8, 4.13, 0, 0.9], [-2, 1, 0, 0.7], [1, 2, 1, 0.68]]
// what only this board needs: the shape of the slabs, and the place of every slab in the scan
export const CANYON = `
const float DEEP26 = 0.085;
const vec3 SCRUB26[${SCRUB.length}] = vec3[${SCRUB.length}](${SCRUB.map(([x, z, , s]) => `vec3(${x.toFixed(3)}, ${z.toFixed(3)}, ${s.toFixed(3)})`).join(', ')});
vec2 cell26(vec2 p) {
  if (abs(room.z) > 0.5) p.y = room.z * max(p.y * room.z, 0.001); // another board begins at the middle: none of our slabs lie there
  return floor(clamp(p, 0.001 - room.x, room.x - 0.001));
}
// every slab is cut from its own piece of the scanned rock
vec2 from26(vec2 p, vec2 c) {
  float k = h3(vec3(c, 9.0));
  return (p - c - 0.5) * real.y * vec2(k > 0.5 ? 1.0 : -1.0, fract(k * 8.0) > 0.5 ? 1.0 : -1.0) + vec2(fract(k * 37.0), h3(vec3(c, 10.0)));
}
// height of the bare rock: 1 on top of a slab, 0 at the floor of the joints. The edges are worn round, and where the rock is low the weather has eaten further into them
float rock26(vec2 p, vec2 gx, vec2 gy) {
  vec2 c = cell26(p), b = abs(p - c - 0.5);
  vec2 at = from26(p, c);
  float s1 = textureGrad(scan, at, gx, gy).a, eaten = textureLod(scan, at, 4.5).a, r = min(abs(p.x), abs(p.y)) > room.x - 0.5 ? room.y : 0.12;
  b -= 0.488 - r;
  float in9 = r - length(max(b, 0.0)) - min(max(b.x, b.y), 0.0), t = clamp((in9 - 0.07 * (1.0 - eaten)) / 0.09, 0.0, 1.0);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t)) * (0.64 + 0.36 * mix(eaten, s1, t * t));
}
// Copacabana's sand, dyed red: its scan with its own height, a low sun on every ripple, single grains that glint. rise: its slope
vec3 sand26(vec2 p, vec2 gx, vec2 gy, out vec2 rise) {
  const float E = 0.0032;
  vec2 at = p * 0.21 + 0.13;
  gx *= 0.21;
  gy *= 0.21;
  vec4 look = textureGrad(waves, at, gx, gy);
  rise = vec2(textureGrad(waves, at + vec2(E, 0.0), gx, gy).a - textureGrad(waves, at - vec2(E, 0.0), gx, gy).a, textureGrad(waves, at + vec2(0.0, E), gx, gy).a - textureGrad(waves, at - vec2(0.0, E), gx, gy).a) / (2.0 * E) * 0.21 * 0.034;
  return vec3(0.36, 0.1, 0.048) * mix(vec3(1.0), look.rgb / max(textureLod(waves, vec2(0.5), 12.0).rgb, vec3(0.004)), 0.9) * (0.93 + 0.14 * h3(vec3(floor(p * 170.0), 8.0))) * (0.93 + 0.14 * look.a) * clamp(1.0 + 1.5 * dot(rise, vec2(0.62, 0.58)), 0.5, 1.45);
}
float glint26(vec2 p, vec3 V) {
  return step(0.985, h3(vec3(floor(p * 95.0), 12.0))) * pow(0.5 + 0.5 * sin(h3(vec3(floor(p * 170.0), 8.0)) * 90.0 + dot(V.xz, vec2(37.0, 53.0))), 12.0);
}
// does the next slab stand in the sun. high: how high the point lies, 1 is the top of a slab
float sun26(vec2 p, float high, vec2 toL, vec2 gx, vec2 gy) {
  float lit9 = 1.0;
  for (int i = 1; i < 6; i++) {
    float up = (1.0 - high) * float(i) / 5.0;
    lit9 = min(lit9, 1.0 - 3.5 * (rock26(p + toL * DEEP26 * up, gx, gy) - high - up));
  }
  return clamp(lit9, 0.0, 1.0);
}
// night: the same rock, a bit darker and colder. The shade turns blue, what the moon lights stays red
vec3 moon26(float light1, float day) {
  return mix(mix(vec3(0.3, 0.46, 0.9), vec3(0.47, 0.52, 0.72), light1), vec3(1.0), day);
}
`
export default `
// red desert sandstone: pale and deep red slabs with worn edges, red sand blown into the joints, and a rim that steps down in layers like a canyon. All scans with their own height
if (skin == 26 && deep > 1.5) {
  float day = smoothstep(0.02, 0.7, page.r), run = contour(q), whole = 8.0 * (room.x - room.y) + 6.28318 * room.y, s9 = (length(fwidth(q)) + fwidth(vTall)) * 0.5;
  vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix), sun1 = vec3(-0.37, 0.87, 0.32);
#if NUM_DIR_LIGHTS > 0
  sun1 = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
#endif
  // the top is broken across the layers of the rock, so none of its lines follows the edge (that would be wood). Only the wall shows them level, a whole number of times around the board
  const mat2 TURN = mat2(0.819, 0.574, -0.574, 0.819);
  const float DEEP = 0.1;
  float top9 = smoothstep(0.4, 0.8, up1.y), E = max(0.0015, s9 * real.y);
  vec2 gx = TURN * dFdx(q) * real.y, gy = TURN * dFdy(q) * real.y, side = vec2(run * floor(whole * real.y + 0.5) / whole, vTall * real.y);
  // real depth: near ledges cover what lies behind them, and throw their shadow into the cracks
  vec3 hit = dig(TURN * q * real.y + 0.37, TURN * (-V.xz / max(V.y, 0.35)) * real.y * DEEP * top9, gx, gy);
  vec2 at = hit.xy;
  float lit9 = mix(1.0, shaded1(at, hit.z, TURN * (sun1.xz / max(sun1.y, 0.3)) * real.y * DEEP, gx, gy), top9);
  vec4 flat1 = textureGrad(scan, at, gx, gy), look = mix(textureGrad(scan, side, vec2(s9 * real.y, 0.0), vec2(0.0, s9 * real.y)), flat1, top9);
  float cave = clamp(look.a - mix(textureLod(scan, side, 5.0).a, textureLod(scan, at, 5.0).a, top9), -0.3, 0.3), ground = sqrt(texture2D(web, q * 1.1).r), grit = mix(ground, sqrt(texture2D(web, q * 3.3).r), 0.5),
        streak = smoothstep(0.15, 0.85, sqrt(texture2D(web, at / real.y * vec2(1.1, 0.5)).g));
  vec3 tone = look.rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  tone = mix(vec3(dot(tone, vec3(0.3, 0.55, 0.15))), tone, 0.5);
  vec3 rock1 = diffuseColor.rgb / mix(0.5, 1.0, day) * tone * (0.75 + 0.4 * look.a) * (1.0 + 1.5 * cave) * mix(1.0, 0.8 + 0.4 * grit, top9) * mix(vec3(1.0), vec3(0.5, 0.42, 0.45), streak * 0.5) * mix(0.5, 1.0, lit9);
  vec2 lean = vec2(textureGrad(scan, at + vec2(E, 0.0), gx, gy).a - textureGrad(scan, at - vec2(E, 0.0), gx, gy).a, textureGrad(scan, at + vec2(0.0, E), gx, gy).a - textureGrad(scan, at - vec2(0.0, E), gx, gy).a) / (2.0 * E) * real.y * DEEP * TURN, ripple;
  lean /= sqrt(1.0 + 0.5 * dot(lean, lean));
  // on the inside the sand of the board lies against the rock, in pockets where a shrub grows
  float sandy = smoothstep(0.52, 0.68, vSpan + 0.35 * (grit - 0.5) + 0.3 * (0.5 - look.a) * step(0.02, vSpan));
  vec3 sand1 = sand26(q, dFdx(q), dFdy(q), ripple) * mix(0.75, 1.0, smoothstep(0.5, 0.9, vSpan));
  lit += sandy * day * glint26(q, V) * vec3(0.4, 0.26, 0.16);
  diffuseColor.rgb = mix(rock1, sand1, sandy) * moon26(lit9 * smoothstep(0.1, 0.8, dot(up1, sun1)), day);
  bump = -mix(lean * top9, ripple, sandy);
  // high, rubbed faces shine a little, and so does the dark skin; cracks are dull
  roughnessFactor = mix(clamp(0.92 - 0.42 * look.a * look.a - 0.16 * streak, 0.42, 1.0), 0.95, sandy);
}
else if (skin == 26) {
  float day = smoothstep(0.02, 0.7, page.r), small9 = step(0.5, room.w);
  vec2 gx = dFdx(q) * real.y, gy = dFdy(q) * real.y, dive = -V.xz / max(V.y, 0.3) * DEEP26, mate = q.y > 0.0 ? q : -q;
  // the sand: level in the joints, higher where the wind left it, and heaped around the foot of every shrub
  float drift = n3(vec3(q * 0.8, 21.0)) * 0.65 + n3(vec3(q * 2.1, 4.0)) * 0.35, level = 0.38 + 0.24 * smoothstep(0.4, 0.75, drift), root = 0.0, shade9 = 0.0;
  vec3 sun1 = vec3(-0.37, 0.87, 0.32);
#if NUM_DIR_LIGHTS > 0
  sun1 = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
#endif
  vec2 toL = sun1.xz / max(sun1.y, 0.3), fall = q.y > 0.0 ? toL : -toL;
  if (small9 < 0.5) for (int i = 0; i < ${SCRUB.length}; i++) {
    vec2 d = mate - SCRUB26[i].xy, d2 = d + fall * 0.1 * SCRUB26[i].z;
    float s2 = SCRUB26[i].z * SCRUB26[i].z;
    root = max(root, exp(-dot(d, d) / (0.022 * s2)));
    shade9 = max(shade9, exp(-dot(d2, d2) / (0.03 * s2)));
  }
  level = max(level, 0.97 * smoothstep(0.1, 0.75, root));
  // towards the rim the sand rises until it is level with the slabs, sooner in one place than in the next: the joint between the squares and the rim lies under it
  vec2 far9 = abs(q) - (room.x - room.y), wide9 = vec2(max(far9.x, 0.0), max(far9.y, 0.0));
  float in8 = room.y - length(wide9) - min(max(far9.x, far9.y), 0.0), reach = 0.07 + 0.11 * n3(vec3(q * 2.3, 33.0)), lip = clamp(1.0 - in8 / reach, 0.0, 1.0);
  vec2 out9 = sign(q) * (length(wide9) > 0.0 ? normalize(wide9) : far9.x > far9.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * 6.0 * lip * (1.0 - lip) * (1.0 - level) * DEEP26 / reach;
  level = mix(level, 1.0, lip * lip * (3.0 - 2.0 * lip));
  // walk down the line of sight until it meets rock or sand, then halve the last step until the edge is where it really is
  float steps = ceil(mix(24.0, 12.0, smoothstep(0.35, 0.95, V.y))), lo = 0.0, hi = 1.0;
  for (int i = 1; i <= 24; i++) {
    float k = float(i) / steps;
    if (k >= 1.0 || max(rock26(q + dive * k, gx, gy), level) >= 1.0 - k) {
      hi = min(k, 1.0);
      lo = float(i - 1) / steps;
      break;
    }
  }
  for (int j = 0; j < 4; j++) {
    float mid = 0.5 * (lo + hi);
    if (max(rock26(q + dive * mid, gx, gy), level) >= 1.0 - mid) hi = mid; else lo = mid;
  }
  float k9 = 0.5 * (lo + hi), high = 1.0 - k9;
  vec2 p = q + dive * k9, c = cell26(p), in2 = p - c - 0.5;
  // on the side of a slab the scan runs on downwards, or it would be drawn out into hairs
  vec2 at = from26(p + normalize(in2) * (1.0 - high) * DEEP26 * 2.0 * smoothstep(0.36, 0.46, max(abs(in2.x), abs(in2.y))), c);
  float stone = rock26(p, gx, gy), ground = sqrt(texture2D(web, p * 1.1).r), grit = mix(ground, sqrt(texture2D(web, p * 3.3).r), 0.5), covered = smoothstep(-0.07, 0.07, level + 0.06 * (grit - 0.5) - stone);
  // light or dark: the slab the eye landed on, not the square it entered by
  float pale = abs(mod(c.x + c.y - square.x - square.y, 2.0) - 1.0 + step(0.5, deep)), own1 = h3(vec3(c, 5.0));
  vec4 look = textureGrad(scan, at, gx, gy);
  vec3 tone = look.rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  tone = mix(vec3(dot(tone, vec3(0.3, 0.55, 0.15))), tone, 0.3);
  // the plates of the scan: what stands out is paler, what lies under an edge is darker
  float ledge1 = clamp(look.a - textureLod(scan, at, 5.0).a, -0.3, 0.3);
  float streak = sqrt(texture2D(web, p * vec2(0.19, 0.13) + 0.4).g);
  vec3 rock1 = mix(pal[1], pal[0], pale) / mix(0.5, 1.0, day) * pow(tone, vec3(0.66)) * (0.72 + 0.38 * look.a) * (1.0 + 1.3 * ledge1) * (0.93 + 0.14 * own1);
  // the dark skin that water leaves on red rock
  rock1 *= mix(vec3(1.0), mix(vec3(0.5, 0.42, 0.46), vec3(0.6, 0.48, 0.4), pale), streak * mix(0.75, 0.22, pale));
  vec2 ripple;
  vec3 sand1 = sand26(p, dFdx(q), dFdy(q), ripple) * mix(0.6, 1.0, smoothstep(0.0, 0.3, level - stone)); // darker where it touches a slab
  // slopes over at least a pixel, or their light crawls
  float E = max(0.007, 0.8 * length(fwidth(q)));
  vec2 slope = vec2(rock26(p + vec2(E, 0.0), gx, gy) - rock26(p - vec2(E, 0.0), gx, gy), rock26(p + vec2(0.0, E), gx, gy) - rock26(p - vec2(0.0, E), gx, gy)) / (2.0 * E) * DEEP26;
  slope *= 1.0 + 2.2 * smoothstep(0.4, 0.32, max(abs(in2.x), abs(in2.y))); // on top of a slab only the small ledges are left: they catch the low sun
  slope = mix(slope, ripple + out9, covered);
  slope /= sqrt(1.0 + 0.6 * dot(slope, slope));
  float lit9 = sun26(p, high, toL, gx, gy);
  float open1 = mix(0.5, 1.0, smoothstep(0.25, 0.95, high));
  lit += covered * lit9 * day * glint26(p, V) * vec3(0.4, 0.26, 0.16);
  open1 = mix(open1, 1.0, covered);
  diffuseColor.rgb = mix(rock1, sand1, covered) * mix(0.52, 1.0, lit9) * open1 * (1.0 - 0.45 * shade9) * (1.0 - 0.3 * root) * moon26(lit9 * open1, day);
  bump = -slope;
  // how dull the rock is was measured with the scan (blue); the dark skin has a faint shine
  roughnessFactor = mix(clamp(0.58 + 0.36 * texture2D(web, at).b - 0.08 * streak * (1.0 - pale), 0.5, 1.0), 0.95, covered);
}
`
