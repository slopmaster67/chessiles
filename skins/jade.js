// Skin 13: the surface of the jade board. Part of the fragment program built in ../surface.js
export default `
// jade: light sinks in and comes out again a little further on. Soft clouds at three depths, no lines; the edges are thin, so they glow
if (skin == 13) {
  bool rim = deep > 1.5;
  float day = smoothstep(0.02, 0.7, page.r), up1 = rim ? clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0) : 1.0;
  bool tall = rim && abs(q.x) > abs(q.y);
  vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q,
       in1 = fract(q),
       far = min(in1, 1.0 - in1),
       home1 = rim ? vec2(0.0) : vec2(h3(vec3(square, 14.0)), h3(vec3(square, 15.0))) * 3.0;
  vec3 round1 = corner(q);
  if (round1.z < 9.0) far = vec2(9.0);
  float gap = rim ? 1.0 : min(min(far.x, far.y), round1.z);
  vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.6);
  vec2 at = p * 0.2 + home1, slide = ray.xz / max(-ray.y, 0.3) * 0.2;
  float a1 = mask1(1, at + slide * 0.06, 0.018),
        a2 = mask1(1, (at + slide * 0.3) * 1.5 + 0.4, 0.03),
        a3 = mask1(1, at * 3.1 + slide * 0.12 + 0.7, 0.012),
        cloud = smoothstep(0.2, 0.82, a1 * 0.5 + a2 * 0.35 + a3 * 0.15),
        snow1 = smoothstep(0.55, 0.9, a1 * 0.45 + a3 * 0.55);
  vec3 c = deep < 0.5 ? mix(vec3(0.2, 0.44, 0.17), vec3(0.5, 0.68, 0.42), cloud) : mix(vec3(0.004, 0.06, 0.012), vec3(0.035, 0.22, 0.045), cloud);
  c = mix(c, deep < 0.5 ? vec3(0.7, 0.8, 0.62) : vec3(0.13, 0.36, 0.13), snow1 * 0.45);
  float thin1 = rim ? 0.8 * (1.0 - up1) : exp(-gap * 9.0);
  vec2 tip = rim ? vec2(0.0) : vec2(h3(vec3(square, 21.0)), h3(vec3(square, 22.0))) - 0.5;
  vec3 glow1 = deep < 0.5 ? vec3(0.62, 0.95, 0.42) : vec3(0.16, 0.62, 0.1);
  diffuseColor.rgb = c * 0.34;
  lit = (c * (0.36 + 0.2 * cloud) + glow1 * thin1 * 0.26) * mix(0.5, 1.0, day) + vec3(0.93, 1.0, 0.95) * sheen(V, tip * 0.09) * up1 * 0.15 * mix(0.45, 1.0, day);
  roughnessFactor = 0.035;
  if (!rim) bump = (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.05, 0.0, far) * 0.22 + round1.xy * smoothstep(0.05, 0.0, round1.z) * 0.22;
}
`
