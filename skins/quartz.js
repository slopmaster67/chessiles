// Skin 4: the surface of the quartz board. Part of the fragment program built in ../surface.js
export default `
// quartz: gem() from our crystal lab (v0.3), the owner's crack and flow pictures read at three depths, each slid along the bent line of sight and dimmer. Clean and polished on top
if (skin == 4) {
  bool rim = deep > 1.5;
  float day = smoothstep(0.02, 0.7, page.r), up1 = rim ? clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0) : 1.0;
  bool tall = rim && abs(q.x) > abs(q.y);
  vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q;
  vec2 in1 = fract(q), far = min(in1, 1.0 - in1), home1 = rim ? vec2(0.0) : vec2(h3(vec3(square, 14.0)), h3(vec3(square, 15.0))) * 3.0;
  float turn1 = rim ? 0.0 : 6.283 * h3(vec3(square, 13.0));
  mat2 r1 = mat2(cos(turn1), -sin(turn1), sin(turn1), cos(turn1));
  vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.645), S1 = normalize(vec3(-0.5, 0.8, -0.45)), H1 = normalize(S1 + V), L = vec3(0.0);
  vec2 at = r1 * p * 0.21 + home1, slide = r1 * ray.xz / max(-ray.y, 0.25) * 0.21;
  float left1 = 1.0, zone = mask1(1, at * 0.5 + slide * 0.35 + 0.31, 0.05);
  vec3 pale0, mid0, dark0;
  if (deep < 0.5) {
    pale0 = vec3(0.8, 0.81, 0.85);
    mid0 = vec3(0.47, 0.485, 0.54);
    dark0 = vec3(0.2, 0.215, 0.265);
  }  else {
    pale0 = vec3(0.3, 0.15, 0.56);
    mid0 = vec3(0.085, 0.02, 0.23);
    dark0 = vec3(0.018, 0.003, 0.065);
  }
  vec3 c = mix(dark0, mid0, smoothstep(0.2, 0.5, zone));
  c = mix(c, pale0, smoothstep(0.5, 0.88, zone));
  if (rim) c *= 0.6;
  // clear stone. In it, deeper and deeper: big flat growth faces, a healed crack here and there, and a veil that only lights up when it faces the lamp
  L = c * 0.6;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 w = (at + slide * (0.12 + fi * 0.3)) * (1.0 + 0.3 * fi) + fi * 0.37;
    float plane1 = mask1(2, w * 0.8 + 0.6, 0.012) - 0.5,
          patchy = mask1(1, w * 0.6 + 0.2, 0.03),
          crack1 = smoothstep(0.42, 0.85, mask1(3, w * 0.8 + 0.15, 0.0015)) * smoothstep(0.45, 0.7, patchy);
    vec3 n = normalize(vec3(plane1 * 1.5, 1.0, (patchy - 0.5) * 1.1));
    n.xz = n.xz * r1;
    float flash = pow(max(dot(n, H1), 0.0), 40.0) * smoothstep(0.4, 0.7, patchy);
    L += left1 * (c * plane1 * 1.7 + mix(c, pale0, 0.55) * (flash * 0.3 + crack1 * (0.4 + 0.6 * flash)));
    left1 *= 0.7;
  }
  L = max(L, dark0 * 0.35);
  float k = mix(0.6, 1.0, day);
  vec2 tip = rim ? vec2(0.0) : vec2(h3(vec3(square, 21.0)), h3(vec3(square, 22.0))) - 0.5;
  diffuseColor.rgb = L * 0.3;
  lit = L * 0.52 * k * (0.55 + 0.45 * up1) + vec3(0.9, 0.93, 1.0) * sheen(V, tip * 0.09) * up1 * 0.15 * mix(0.45, 1.0, day);
  roughnessFactor = 0.035;
  vec3 round1 = corner(q);
  if (!rim) bump = round1.z < 9.0 ? round1.xy * smoothstep(0.045, 0.0, round1.z) * 0.24 : (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.045, 0.0, far) * 0.24;
}
`
