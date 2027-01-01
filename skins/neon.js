// Skin 12: the surface of the neon board. Part of the fragment program built in ../surface.js
export default `
// neon: frosted glass over a light in each player's own colour, the two meet in a narrow band. A solid shape too
if (skin == 12) {
  // low: where you look at the light, well below the glass
  vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66);
  float grain = n3(vec3(q * 46.0, vTall * 46.0)) * 0.6 + n3(vec3(q * 95.0, vTall * 95.0)) * 0.4, big = room.x;
  vec2 low = q + ray.xz * 1.1;
  float half1 = smoothstep(-0.8, 0.8, low.y / big * 1.15 + 0.35 * (n3(vec3(low / big * 1.6, 2.0)) - 0.5));
  vec3 glow = mix(lamp1(teams[0]), lamp1(teams[1]), half1);
  float pool = exp(-1.1 * dot(low - vec2(0.42, -0.5) * big, low - vec2(0.42, -0.5) * big) / (big * big * 0.42)) + exp(-1.1 * dot(low - vec2(-0.42, 0.5) * big, low - vec2(-0.42, 0.5) * big) / (big * big * 0.42));
  vec3 through = mix(page, mix(vec3(1.0), glow, 0.8) * max(page, vec3(0.25)), clamp(0.52 + 0.5 * pool, 0.0, 1.0));
  // the rim: the same glass, a little brighter to the side
  if (deep > 1.5) {
    float side = 1.0 - smoothstep(0.0, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
    diffuseColor.rgb *= through * mix(vec3(1.0), glow, 0.35 + 0.4 * side);
    lit = glow * (0.1 + 0.25 * side);
    roughnessFactor = 0.2;
  }
  else {
    float clear = step(0.5, deep);
    vec3 milk = mix(mix(vec3(0.3), glow, 0.3) * 0.85, vec3(0.95, 0.98, 1.0), smoothstep(0.02, 0.7, page.r));
    diffuseColor.rgb = mix(milk, through * mix(vec3(1.0), glow, 0.25) * 0.8, mix(0.32, 0.95, clear)) * (0.96 + 0.08 * grain);
    lit = glow * (0.03 + 0.07 * pool) * (0.55 + 0.45 * clear);
    roughnessFactor = 0.5 - 0.3 * clear;
    bump = 0.04 * (vec2(grain, n3(vec3(q * 46.0 + 20.0, 1.0))) - 0.5);
    vec2 in1 = fract(q), far = min(in1, 1.0 - in1);
    vec3 round1 = corner(q);
    if (round1.z < 9.0) far = vec2(9.0);
    float gap = min(min(far.x, far.y), round1.z);
    diffuseColor.rgb *= (0.97 + 0.06 * h3(vec3(square, 5.0))) * (1.0 - 0.55 * smoothstep(0.017, 0.006, gap));
    lit += glow * (0.13 * exp(-gap * 21.0) - 0.05 * smoothstep(0.017, 0.006, gap));
    bump += (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.02 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.055, 0.004, far) * 0.24 + round1.xy * smoothstep(0.055, 0.004, round1.z) * 0.24;
  }
}
`
