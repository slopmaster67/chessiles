// Skin 21: the surface of the jungle board. Part of the fragment program built in ../surface.js
export default `
// a temple the jungle took back. Calm worn slabs, deep soft moss between them, stacked old stones only in the border. All scans with their own height; you look down into them and they shade themselves
if (skin == 21) {
  bool rim = deep > 1.5, moss = deep > 0.5 && !rim, tall = rim && abs(q.x) > abs(q.y);
  float day = smoothstep(0.02, 0.7, page.r);
  vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q,
       in1 = fract(q),
       far = min(in1, 1.0 - in1),
       side1 = step(0.5, in1) * 2.0 - 1.0,
       uv,
       S;
  float gap = rim ? 1.0 : min(far.x, far.y), DEPTH = rim ? 0.1 : moss ? 0.12 : 0.02;
  if (rim) {
    S = vec2(0.5);
    uv = p * S + 0.1;
  }  else if (moss) {
    S = vec2(0.42);
    uv = q * S;
  }
  // each slab is cut out of one real paving stone
  else {
    float n = floor(h3(vec3(square, 9.0)) * 6.0);
    vec2 mid1 = n < 1.0 ? vec2(0.25, 0.17) : n < 2.0 ? vec2(0.86, 0.17) : n < 3.0 ? vec2(0.24, 0.51) : n < 4.0 ? vec2(0.86, 0.51) : n < 5.0 ? vec2(0.48, 0.84) : vec2(0.82, 0.84);
    S = vec2(0.2) * (h3(vec3(square, 10.0)) > 0.5 ? vec2(1.0, 1.0) : vec2(-1.0, 1.0));
    uv = mid1 + (in1 - 0.5) * S;
  }
  vec2 gx = dFdx(p) * S, gy = dFdy(p) * S, dive = -V.xz / max(V.y, 0.35), toL = vec2(-0.55, -0.5);
  if (tall) {
    dive = dive.yx;
    toL = toL.yx;
  }
  vec3 hit = dig(uv, dive * DEPTH * S, gx, gy);
  vec3 c = textureGrad(scan, hit.xy, gx, gy).rgb;
  float shade1 = shaded1(hit.xy, hit.z, toL * DEPTH * S * 1.5, gx, gy);
  vec2 lean1 = leanof(hit.xy, gx, gy, 0.004) / 0.004 * S;
  if (tall) lean1 = lean1.yx;
  float g0 = dot(c, vec3(0.3, 0.55, 0.15));
  float creep = n3(vec3(q * 2.3, 3.0)) * 0.65 + n3(vec3(q * 8.0, 6.0)) * 0.35,
        grown = moss || rim ? 0.0 : smoothstep(0.1, 0.0, min(length(far) * 0.7, gap + 0.05) + (creep - 0.42) * 0.3) * 0.85;
  if (moss) {
    c = mix(vec3(0.018, 0.042, 0.01), vec3(0.085, 0.15, 0.022), smoothstep(0.35, 0.95, hit.z)) * (0.65 + 0.7 * smoothstep(0.03, 0.16, g0));
    c *= mix(0.45, 1.0, shade1);
    c += vec3(0.05, 0.06, 0.005) * smoothstep(0.86, 1.0, hit.z);
    bump = -clamp(lean1 * 0.075, -0.6, 0.6);
    roughnessFactor = 0.86;
    c *= 0.55 + 0.45 * smoothstep(0.0, 0.14, gap);
  }
  else if (rim) {
    float green = smoothstep(0.0, 0.07, c.g - max(c.r * 0.92, c.b * 1.5));
    c = mix(mix(vec3(g0), c, 0.55) * 1.1, vec3(0.06, 0.105, 0.018) * (0.5 + 4.0 * g0), green * 0.85) * mix(0.4, 1.0, shade1) * (0.45 + 0.8 * hit.z);
    bump = -clamp(lean1 * 0.11, -0.75, 0.75);
    roughnessFactor = mix(0.5, 0.88, green);
  }
  else {
    c = mix(vec3(g0), c, 0.45) / 0.2 * vec3(0.43, 0.415, 0.335) * (0.94 + 0.12 * h3(vec3(square, 5.0)));
    c = mix(c, vec3(0.045, 0.085, 0.015) * (0.6 + 0.8 * creep), grown);
    bump = -clamp(lean1 * 0.03, -0.3, 0.3) + side1 * (1.0 - smoothstep(0.0, 0.055, far)) * 0.5;
    roughnessFactor = mix(0.42, 0.85, grown);
  }
  vec2 sway = vec2(sin(tick * 0.5), cos(tick * 0.37)) * 0.09;
  float leaf1 = n3(vec3((q + sway) * vec2(0.55, 0.42) + 4.0, 1.0)) * 0.7 + n3(vec3((q + sway * 1.8) * 1.3, 5.0)) * 0.3,
        sun1 = smoothstep(0.36, 0.66, leaf1);
  c *= mix(vec3(0.46, 0.52, 0.56), mix(vec3(0.74, 0.82, 0.78), vec3(1.14, 1.09, 0.95), sun1), day);
  diffuseColor.rgb = c;
  if (!rim) {
    vec2 cell = floor(q * 0.5),
         k = vec2(h3(vec3(cell, 31.0)), h3(vec3(cell, 32.0))),
         fly = (cell + 0.5 + 0.34 * vec2(sin(tick * (0.3 + 0.3 * k.x) + k.y * 40.0), cos(tick * (0.25 + 0.3 * k.y) + k.x * 40.0))) * 2.0;
    float d2 = distance(q, fly), blink = smoothstep(0.1, 0.7, sin(tick * (0.9 + k.x) + k.y * 30.0));
    lit += (1.0 - day) * blink * vec3(0.75, 1.0, 0.2) * (exp(-d2 * d2 * 900.0) * 1.6 + 0.35 * exp(-d2 * 5.0) * c * 5.0);
  }
}
`
