// Skin 14: the surface of the zen board. Part of the fragment program built in ../surface.js
export default `
// a clear shallow river over a bed of single wet stones, dark ones and light ones
if (skin == 14) {
  vec4 run = current(q, room.w);
  float turn = fract(tick * 0.22), turn2 = fract(tick * 0.22 + 0.5), swap = abs(turn - 0.5) * 2.0;
  vec2 pull = run.xy * (turn - 0.5) * 0.9, pull2 = run.xy * (turn2 - 0.5) * 0.9;
  vec2 big = mix(wave((q - pull) * 0.17), wave((q - pull2) * 0.17 + 0.37), swap),
       fine = mix(wave((q - pull) * vec2(0.36, 0.41)), wave((q - pull2) * vec2(0.36, 0.41) + 0.61), swap);
  vec2 slope = big * 0.62 + fine * 0.38;
  vec3 N = normalize(vec3(slope.x * 0.5, 1.0, slope.y * 0.5)), ray = refract(-V, N, 0.752);
  float depth = 0.1, low = depth / max(-ray.y, 0.2);
  vec2 wall = vec2(ray.x > 0.0 ? room.x : -room.x, ray.z > 0.0 ? room.x : -room.x);
  if (room.z * ray.z < 0.0) wall.y = 0.0;
  vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001));
  float side = max(min(reach.x, reach.y), 0.0);
  bool onWall = side < low;
  float far = min(low, side), down = far * -ray.y / depth;
  vec2 gx = dFdx(q * 0.25), gy = dFdy(q * 0.25), at = q + ray.xz * far, lean = ray.xz / max(-ray.y, 0.2) * 0.12;
  float h = 0.5;
  for (int i = 0; i < 4; i++) h = mix(h, textureGrad(scan, (at + lean * (0.5 - h)) * 0.25, gx, gy).a, 0.7);
  vec2 on1 = at + lean * (0.5 - h);
  // the farther away, the more of their contrast is kept
  vec4 st = textureGrad(scan, on1 * 0.25, gx, gy);
  const float E = 0.0025;
  vec2 rise = (vec2(textureGrad(scan, on1 * 0.25 + vec2(E, 0.0), gx, gy).a, textureGrad(scan, on1 * 0.25 + vec2(0.0, E), gx, gy).a) - st.a) / E * 0.25 * 0.16;
  float mip9 = clamp(log2(max(length(gx), length(gy)) * 1536.0), 0.0, 4.0);
  vec3 mean9 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  st.rgb = mean9 * pow(max(st.rgb / mean9, vec3(0.001)), vec3(1.0 + 0.14 * mip9));
  rise *= 1.0 + 0.4 * mip9;
  float day = pal[0].g / 0.515, night9 = 1.0 - smoothstep(0.55, 0.95, day);
  mirror9 = 1.0 - night9;
  float pale = smoothstep(0.08, 0.45, st.g);
  vec3 wet = pow(st.rgb, vec3(1.12)) * mix(vec3(0.74, 1.02, 0.97), vec3(1.04, 0.95, 0.8), pale),
       floor1 = wet * day * clamp(1.0 + dot(-rise, vec2(-0.75, 0.66)) * mix(0.75, 1.25, night9), mix(0.5, 0.32, night9), mix(1.45, 1.7, night9));
  {
    vec3 N9 = normalize(vec3(-rise.x * 1.5, 1.0, -rise.y * 1.5)), H9 = normalize(V + normalize(vec3(-0.75, 0.9, 0.66)));
    floor1 += night9 * vec3(0.72, 0.86, 1.0) * day * (0.13 * pow(saturate(dot(N9, H9)), 48.0) * (0.4 + 1.2 * st.g));
  }
  if (onWall) floor1 = vec3(0.11, 0.115, 0.11) * day * (1.0 - 0.4 * down);
  // two copies, turned and sized differently, take turns over the board: no repeat to be seen
  vec2 on2 = on1 + slope * 0.05;
  vec3 light1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 2.05 - vec2(tick * 0.012, 0.0)), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 2.63 + vec2(0.37, tick * 0.01)), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05))));
  floor1 = floor1 * mix(vec3(1.0), 0.58 + 0.56 * light1 * vec3(1.08, 1.0, 0.84), onWall ? 0.5 : 1.0) + 0.03 * max(light1 - 1.0, 0.0) * vec3(1.1, 1.0, 0.75) * day;
  vec2 lamp = at - vec2(0.26, -0.23) * 0.38 * down, stand = fract(lamp) - 0.5;
  float rimShade = max(smoothstep(0.2, 0.05, at.x + room.x), smoothstep(0.18, 0.04, room.x - at.y)),
        under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.4, 0.22, length(stand));
  floor1 *= 1.0 - (onWall ? 0.0 : 0.45 * max(rimShade, under));
  // water takes the red out of the light first, the longer the way the more
  vec3 seen1 = floor1 * exp(-vec3(1.2, 0.3, 0.46) * far * 1.7) + vec3(0.0, 0.015, 0.013) * day;
  // small sharp glints where a ripple faces the light, and a faint sheen beside them
  float theta = saturate(dot(V, N)), sky = 0.02 + 0.98 * pow(1.0 - theta, 5.0);
  float face = dot(slope, vec2(-0.55, -0.835));
  diffuseColor.rgb = seen1 * (1.0 - sky);
  lit += vec3(0.8, 0.92, 1.0) * day * (sky * 0.6 * mirror9 + 0.07 * smoothstep(0.12, 0.44, face) + 0.3 * smoothstep(0.42, 0.58, face));
  vec2 sway = 0.16 * (vec2(n3(vec3(q * 2.3, tick * 0.12)), n3(vec3(q * 2.3 + 31.0, tick * 0.12))) - 0.5) + 0.05 * (vec2(n3(vec3(q * 7.0, tick * 0.2)), n3(vec3(q * 7.0 + 17.0, tick * 0.2))) - 0.5),
       fa = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull) / 1.2,
       fb = mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull2) / 1.2 + 0.43;
  float lace = mix(froth(fa), froth(fb), swap);
  // foam comes and goes in patches, never all around
  float edge = room.x - max(abs(q.x), abs(q.y)) + 0.012 * big.x,
        ebb = 0.5 + 0.5 * sin(tick * 0.5 + 6.0 * n3(vec3(q * 0.7, 9.0))),
        patch1 = smoothstep(0.3, 0.75, n3(vec3(q * 1.1 - vec2(tick * 0.05, 0.0), 2.0))),
        wide = room.w > 0.5 ? 1.0 : 0.0;
  float m = max(run.z * (0.56 + 0.3 * patch1), (1.0 - wide) * (0.45 + 0.5 * patch1) * exp(-max(edge, 0.0) / (0.07 + 0.1 * ebb * patch1))),
        foam = 0.62 * lace * smoothstep(0.0, 0.9, 1.35 * m + 0.75 * lace - 0.85) * smoothstep(0.03, 0.4, m) + 0.1 * m;
  // the water climbs a hair up whatever stands in it, and that edge catches the light
  float rest1 = abs(run.w - 0.325 - 0.012 * fine.x), wpx = length(fwidth(q));
  float line = (1.0 - wide) * max(smoothstep(0.012 + wpx, 0.0, abs(edge - 0.018)), 0.8 * smoothstep(0.01 + wpx, 0.0, rest1));
  lit += vec3(0.86, 0.95, 1.0) * day * line * 0.2;
  diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - wide) * smoothstep(0.09, 0.0, edge);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.86) * day, foam);
  roughnessFactor = mix(0.04, 0.6, foam);
  bump = slope * 0.16 * (1.0 - foam);
}
`
