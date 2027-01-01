// Skin >21: the surface of the nondescript board. Part of the fragment program built in ../surface.js
export default `
// the boards of Nondescript and of the Advanced AI: polished glass over the same drifting light as in their pieces. Light squares are full of it, dark ones are nearly empty
if (skin == 22 || skin == 23) {
  bool rim = deep > 1.5;
  float up1 = rim ? clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0) : 1.0, t1 = tick * 0.24;
  vec2 in1 = fract(q), far = min(in1, 1.0 - in1);
  float gap = rim ? 1.0 : min(far.x, far.y);
  vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66),
       home1 = rim ? vec3(2.0) : vec3(one, h3(vec3(square, 8.0)), h3(vec3(square, 9.0))) * 5.0,
       at = vec3(q.x, rim ? vTall : 0.0, q.y),
       deep1 = vec3(0.0),
       soft1 = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    vec3 s = (at + ray * (0.04 + 0.13 * float(i))) * (rim ? 0.7 : 1.05) + home1;
    s += 0.42 * sin(s.yzx * 2.1 + t1 * vec3(1.0, 1.3, 0.8));
    s += 0.2 * sin(s.zxy * 4.3 - t1 * vec3(1.7, 1.1, 1.4));
    float f1 = dot(sin(s * 2.0), cos(s.zxy * 1.6)), veil = pow(0.5 + 0.5 * sin(f1 * 4.4 + t1), 4.0);
    vec3 c = spectrum(f1 * 0.3 + (s.x + s.z) * 0.17 + t1 * 0.35 + 0.05 * float(i));
    deep1 += c * veil * (1.0 - 0.13 * float(i));
    soft1 += c * 0.2;
  }
  vec3 full = skin == 22 ? vec3(0.3, 0.295, 0.31) + soft1 * 0.5 + deep1 * 0.34 : vec3(0.17, 0.09, 0.42) + soft1 * 0.62 + deep1 * 0.4,
       none = (skin == 22 ? vec3(0.008) : vec3(0.007, 0.002, 0.02)) + deep1 * deep1 * 0.05 + soft1 * soft1 * 0.06;
  diffuseColor.rgb = vec3(0.004);
  lit = (deep < 0.5 ? full : none * (rim ? 1.7 : 1.0)) * mix(0.62, 1.0, smoothstep(0.02, 0.7, page.r)) + vec3(0.9, 0.9, 1.0) * sheen(V, vec2(0.0)) * up1 * 0.07;
  lit += spectrum(at.x * 0.13 + at.z * 0.11 + t1 * 0.3) * (rim ? 0.0 : exp(-gap * 34.0) * 0.35);
  roughnessFactor = 0.05;
  vec3 round1 = corner(q);
  if (!rim) bump = round1.z < 9.0 ? round1.xy * smoothstep(0.04, 0.0, round1.z) * 0.2 : (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.04, 0.0, far) * 0.2;
}
`
