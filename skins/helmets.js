// Skin 20: the surface of the helmets board. Part of the fragment program built in ../surface.js
export default `
// two robots: every player has silver on one hand and gold on the other, both brushed, with squares of black glossy plastic between, and around it all a ticker of real lamps that moves by whole lamps
if (skin == 20) {
  float day = smoothstep(0.02, 0.7, page.r), little = step(0.5, room.w), gold = step(0.0, q.x);
  bool rim = deep > 1.5;
  vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix), metal1 = mix(vec3(0.73, 0.755, 0.79), vec3(0.86, 0.57, 0.2), gold);
  bool mirror1 = false;
  float edge2 = 0.0;
  vec2 bend2 = vec2(0.0);
  if (rim) {
    vec2 box = abs(q) - (room.x - room.y);
    float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y,
          face = cameraPosition.z < 0.0 ? -1.0 : 1.0,
          P1 = mix(0.0335, 0.05, little),
          v1 = (out1 - mix(0.04, 0.03, little)) / P1,
          rows = mix(9.0, 5.0, little),
          aa = (fwidth(q.x) + fwidth(q.y)) * 0.5 / P1;
    vec2 p = q * face;
    bool sides1 = abs(p.x) > abs(p.y);
    // it runs down one side, past you and up the other, and round the corners as a bent strip does: measured along its middle line. The far side stands upright for you too
    float inside = min(v1, rows - v1), row = v1, C1 = room.x - room.y, R1 = room.y + 0.19, s1 = p.x, turn1 = 1.5708 * R1;
    bool over1 = abs(p.x) < C1 && p.y < 0.0;
    if (over1) row = rows - v1;
    else if (abs(p.x) >= C1) s1 = sign(p.x) * (p.y > C1 ? C1 + R1 * atan(abs(p.x) - C1, p.y - C1) : p.y > -C1 ? C1 + turn1 + C1 - p.y : 3.0 * C1 + turn1 + R1 * atan(-C1 - p.y, abs(p.x) - C1));
    if (inside > 0.0 && up1.y > 0.9) {
      float col = floor(s1 / P1), r1 = floor(row), on1;
      float away1 = abs(col + 0.5) + (over1 ? 420.0 : 0.0), moved = floor(tick * 13.0);
      bool line9 = away1 < tape2.x && away1 >= tape2.y;
      float at1 = line9 ? mod(col + tape2.z - tape1.z, tape1.y) : mod(col - moved + (over1 ? 77.0 : 0.0), tape1.x);
      // a bar of light opens the line and closes it
      on1 = little > 0.5 ? 1.0 : r1 > 0.5 && r1 < 7.5 ? texelFetch(waves, ivec2(int(at1), int(r1) - 1 + (line9 ? 7 : 0)), 0).r : 0.0;
      if (little < 0.5) {
        float edge9 = min(abs(away1 - tape2.x + 2.0), tape2.y > 0.0 ? abs(away1 - tape2.y + 2.0) : 9.0);
        if (edge9 < 2.0 && tape2.x > 0.0) on1 = 1.0;
      }
      // no letter is cut through the middle of a lamp
      if (!sides1) gold = step(0.0, (col + 0.5) * face);
      float d1 = length(vec2(fract(s1 / P1), fract(row)) - 0.5),
            dot1 = mix(smoothstep(0.44 + aa * 0.6, 0.38 - aa * 0.6, d1), 0.56, smoothstep(0.4, 0.9, aa)),
            hot1 = smoothstep(0.32, 0.0, d1);
      vec3 hue1 = gold > 0.5 ? rainbow(fract(col * 0.011 - floor(tick * 13.0) * 0.0035)) + 0.04 : vec3(1.0, 0.055, 0.03);
      diffuseColor.rgb = vec3(0.006);
      roughnessFactor = 0.2;
      lit = (hue1 * (0.95 + 0.25 * hot1) + 0.22 * hot1) * on1 * dot1 * smoothstep(0.0, 0.6, inside + 0.4) + vec3(0.02, 0.02, 0.023) * dot1;
      lit *= mix(1.15, 1.0, day);
    }
    else {
      mirror1 = true;
      edge2 = max(up1.y > 0.9 ? smoothstep(-0.4, 0.0, inside) : 0.0, sides1 ? 0.0 : smoothstep(0.012, 0.005, abs(q.x)));
    }
  }
  else {
    vec2 in1 = fract(q), mid = in1 - 0.5, far = min(in1, 1.0 - in1);
    float gap = min(far.x, far.y);
    vec2 toward = far.x < far.y ? vec2(sign(mid.x), 0.0) : vec2(0.0, sign(mid.y));
    if (deep < 0.5) {
      mirror1 = true;
      bend2 = toward * smoothstep(0.03, 0.008, gap) * 0.3;
      edge2 = smoothstep(0.012, 0.004, gap);
    }
    // black glossy plastic. The lamps behind it only show in the rings that run out where a piece lands
    else {
      const float N1 = 13.0;
      vec2 g1 = in1 * N1, c1 = floor(g1), tile = floor(q) + (c1 + 0.5) / N1;
      float aa = fwidth(q.x) * N1,
            dot1 = mix(smoothstep(0.4 + aa * 0.5, 0.34 - aa * 0.5, length(fract(g1) - 0.5)), 0.4, smoothstep(0.4, 1.0, aa)),
            hit = 0.0,
            inset = step(0.5, min(c1.x, c1.y)) * step(max(c1.x, c1.y), N1 - 1.5);
      for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) {
        float front = distance(tile, beats[i].xy) - beats[i].z * 4.2;
        hit += exp(-front * front * (front > 0.0 ? 30.0 : 5.0)) * exp(-beats[i].z * 1.5);
      }
      vec3 hue1 = gold > 0.5 ? rainbow(fract((tile.x + 4.0) * 0.125 + 0.02)) + 0.04 : vec3(1.0, 0.055, 0.03);
      diffuseColor.rgb = vec3(0.0075, 0.0075, 0.009);
      roughnessFactor = 0.09;
      bump = toward * smoothstep(0.04, 0.008, gap) * 0.35;
      lit = hue1 * min(hit * 1.2, 1.2) * dot1 * inset + vec3(0.62, 0.7, 0.86) * mix(0.55, 1.0, day) * 0.026 * sheen(V, (vec2(one, h3(vec3(square, 8.0))) - 0.5) * 0.12 + vec2(0.1 * sin(tick * 0.31), 0.0)) * (1.0 - 0.5 * length(mid));
#ifdef USE_ENVMAP
      // the room lies on it as on a black phone
      float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)));
      haze1 = getIBLRadiance(normalize(vViewPosition), normalize((viewMatrix * vec4(bump.x + mid.x * 0.05, 1.0, bump.y + mid.y * 0.05, 0.0)).xyz), 0.12) * (0.045 + 0.7 * pow(side, 4.0)) * mix(0.6, 1.0, day);
      lit += haze1;
#endif
    }
  }
  // brushed metal, the scan of the Silver board. Its fine lines smear the light into a streak across them, which moves as you look around; every sheet lies a hair differently
  if (mirror1) {
    bool tall = rim && abs(q.x) > abs(q.y);
    vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q;
    vec2 away = rim ? vec2(tall ? 0.37 : 0.0, sign(tall ? q.x : q.y) * 0.21) : vec2(one, h3(vec3(square, 8.0))) * 7.0,
         g1 = p * 0.5 + away,
         g2 = p * vec2(0.22, 1.5) + away.yx;
    float mean1 = max(textureLod(scan, vec2(0.5), 12.0).g, 0.004), look = texture2D(scan, g1).g / mean1, line1 = texture2D(scan, g2).g / mean1;
    float t1 = rim ? 0.0 : (h3(vec3(square, 11.0)) - 0.5) * 0.3,
          x1 = (tall ? V.z - 0.45 : V.x) + t1 + (line1 - 1.0) * 0.22,
          streak = exp(-x1 * x1 * 16.0) + 0.45 * exp(-(x1 - 0.42) * (x1 - 0.42) * 26.0) + 0.3 * exp(-(x1 + 0.46) * (x1 + 0.46) * 26.0);
    metal1 = mix(metal1, pow(metal1, vec3(1.25)), day);
    diffuseColor.rgb = metal1 * mix(0.5, 0.66, day) * clamp(mix(1.0, look, 1.25) * mix(1.0, line1, 0.7), 0.3, 1.5) * (rim ? 1.0 : 0.94 + 0.12 * h3(vec3(square, 5.0))) * (1.0 - 0.8 * edge2);
    roughnessFactor = clamp(0.36 + (1.0 - look) * 0.2, 0.2, 0.6);
    shiny = 1.0;
    bump = bend2 + vec2(0.0, (line1 - 1.0) * 0.12);
    lit = diffuseColor.rgb * (mix(0.13, 0.05, day) + 0.62 * streak) + mix(vec3(1.0), metal1, 0.6) * streak * streak * 0.06 * (1.0 - edge2);
  }
}
`
