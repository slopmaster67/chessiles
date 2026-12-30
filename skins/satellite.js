// Skin 9: the surface of the satellite board. Part of the fragment program built in ../surface.js
export default `
// a satellite: crinkled gold foil, solar wafers under glass, one smooth ring of brushed titanium with the colours heat leaves on it
if (skin == 9) {
  float day = smoothstep(0.02, 0.7, page.r);
  vec2 in1 = fract(q), far = min(in1, 1.0 - in1), side1 = step(0.5, in1) * 2.0 - 1.0;
  float w = 0.7 * (fwidth(q.x) + fwidth(q.y));
  // gap: to the edge of the square, or to the round corner of the field
  float b0 = room.x - room.y;
  vec2 box = abs(q) - b0;
  float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y, gap = min(min(far.x, far.y), max(-out1, 0.0));
  bool turning = box.x > 0.0 && box.y > 0.0;
  // ---- the light squares: crinkled gold foil ----
  if (deep < 0.5) {
    float turn1 = floor(4.0 * h3(vec3(square, 13.0))) * 1.5708;
    mat2 r1 = mat2(cos(turn1), -sin(turn1), sin(turn1), cos(turn1));
    vec2 base1 = r1 * q, home1 = vec2(h3(vec3(square, 14.0)), h3(vec3(square, 15.0))), gx = r1 * dFdx(q), gy = r1 * dFdy(q);
    // the folds of real foil, large, small and very small
    vec2 big1 = pow(textureLod(scan, base1 * 0.13 + home1, 2.0).rg, vec2(0.4545)) * 2.0 - 1.0,
         mid1 = pow(textureGrad(scan, base1 * 0.29 + home1.yx, gx * 0.29, gy * 0.29).rg, vec2(0.4545)) * 2.0 - 1.0,
         fine1 = pow(textureGrad(scan, base1 * 0.86 + home1 * 3.1, gx * 0.86, gy * 0.86).rg, vec2(0.4545)) * 2.0 - 1.0;
    vec2 n = big1 * 0.6 + mid1 * 0.72 + fine1 * 0.09;
    n = vec2(n.x, -n.y) * r1;
    // a few sharp creases
    for (int i = 0; i < 3; i++) {
      float a = h3(vec3(square, 20.0 + float(i))) * 6.283;
      vec2 dir = vec2(cos(a), sin(a)), p1 = in1 - 0.2 - 0.6 * vec2(h3(vec3(square, 30.0 + float(i))), h3(vec3(square, 40.0 + float(i))));
      float d = dot(p1, dir), along = dot(p1, vec2(-dir.y, dir.x));
      n += dir * clamp(d / max(w, 0.004), -1.0, 1.0) * exp(-abs(d) * 16.0) * smoothstep(0.45, 0.08, abs(along)) * 0.42;
    }
    // held flat along its edges, which turn down
    n *= 0.35 + 0.65 * smoothstep(0.0, 0.09, gap);
    vec2 edge9 = turning && -out1 < min(far.x, far.y) ? normalize(box) * sign(q) : side1 * step(far, far.yx);
    bump = n * 0.55 + edge9 * (1.0 - smoothstep(0.0, 0.028, gap)) * 0.45;
    vec3 N = normalize(vec3(bump.x, 1.0, bump.y)), R = reflect(-V, N);
    float key = pow(saturate(dot(R, normalize(vec3(-0.3, 0.85, -0.43)))), 36.0);
    // which part of the room each fold mirrors: a tilt turns it from deep amber to white gold
    float t = 0.56 - dot(N.xz, vec2(0.95, 0.8)) + clamp(dot(V.xz - vec2(0.0, 0.55), vec2(0.5, 0.35)), -0.2, 0.2) + 0.3 * (in1.x * 0.4 - in1.y * 0.6 + 0.1);
    vec3 body = mix(vec3(0.13, 0.038, 0.002), vec3(0.5, 0.22, 0.008), smoothstep(0.02, 0.34, t));
    body = mix(body, vec3(0.95, 0.56, 0.065), smoothstep(0.32, 0.58, t));
    body = mix(body, vec3(1.0, 0.78, 0.25), smoothstep(0.66, 0.84, t));
    body = mix(body, vec3(1.0, 0.93, 0.66), smoothstep(0.9, 1.08, t));
    diffuseColor.rgb = body;
    shiny = 0.94;
    roughnessFactor = 0.2;
    lit = (body * (0.04 + 0.22 * smoothstep(0.55, 1.0, t)) + vec3(1.0, 0.86, 0.56) * key * 0.5) * mix(0.5, 1.0, day);
  }
  // ---- the dark squares: a solar panel, three by three wafers of a scan of a real panel ----
  // RAIL: the metal frame of a panel, from its edge in. The outer GROOVE of it is black, the rest is the silver bead
  else {
    const float RAIL = 0.028, GROOVE = 0.016, N1 = 3.0;
    float railExtra = turning ? 0.005 : 0.0; // the bead is a touch wider in the round corner, to look as thick as on the straight sides
    vec2 g2 = (in1 - RAIL) / (1.0 - 2.0 * RAIL),
         home1 = floor(8.0 * vec2(h3(vec3(square, 16.0)), h3(vec3(square, 17.0)))),
         uv = (home1 + g2 * N1) / 8.0;
    float per = N1 / 8.0 / (1.0 - 2.0 * RAIL);
    vec2 gc = vec2(q.x > 0.0 ? 1.0 - g2.x : g2.x, q.y > 0.0 ? 1.0 - g2.y : g2.y);
    // the wafer in a rounded corner has no metal finger wires, the curve cuts it. Its fine cell lines stay
    float cornerWafer = abs(q.x) > room.x - 1.0 && abs(q.y) > room.x - 1.0 && max(gc.x, gc.y) < 0.325 ? 1.0 : 0.0;
    float fx = fract(g2.x * N1), onF = cornerWafer * (1.0 - smoothstep(0.035, 0.055, min(abs(fx - 0.25), abs(fx - 0.75))));
    vec3 s = textureGrad(scan, uv + vec2((fx < 0.5 ? 1.0 : -1.0) * 0.12 / 8.0 * onF, 0.0), dFdx(q) * per, dFdy(q) * per).rgb;
    float tone = dot(s, vec3(0.25, 0.65, 0.1)),
          rail = 1.0 - smoothstep(RAIL + railExtra - w, RAIL + railExtra, gap),
          line1 = smoothstep(0.085, 0.3, tone),
          grain1 = clamp(0.35 + 0.65 * tone / 0.05, 0.55, 1.75),
          own1 = 0.86 + 0.28 * h3(vec3(floor(g2 * N1) + square * 5.0, 19.0));
    // wires between the wafers and a bead round every panel: silver
    float groove = 1.0 - smoothstep(GROOVE, GROOVE + w, gap), metal = max(line1, rail) * (1.0 - groove);
    // the glass: each panel sits a hair off level and swells very slightly, so no two catch the light alike
    vec2 lean = (vec2(h3(vec3(square, 41.0)), h3(vec3(square, 42.0))) - 0.5) * 0.07 + (g2 - 0.5) * 0.06;
    // the wires are round: lit on one side, dark on the other
    vec2 gx1 = dFdx(q) * per, gy1 = dFdy(q) * per, ex = vec2(0.0016, 0.0);
    vec3 lum = vec3(0.25, 0.65, 0.1);
    vec2 slope = vec2(dot(textureGrad(scan, uv - ex.xy, gx1, gy1).rgb - textureGrad(scan, uv + ex.xy, gx1, gy1).rgb, lum), dot(textureGrad(scan, uv - ex.yx, gx1, gy1).rgb - textureGrad(scan, uv + ex.yx, gx1, gy1).rgb, lum));
    vec2 edge9 = turning && -out1 < min(far.x, far.y) ? normalize(box) * sign(q) : side1 * step(far, far.yx);
    bump = mix(mix(lean, clamp(slope * 0.7, -0.3, 0.3), line1), edge9 * clamp((0.022 - gap) / 0.006, -1.0, 1.0) * (turning ? 0.5 * (1.0 - smoothstep(0.014, 0.018, gap)) : 0.5), rail);
    vec3 N = normalize(vec3(bump.x, 1.0, bump.y));
    float face = saturate(dot(N, V));
    // the coating: blue head on, violet on the slant, no two panels quite alike
    float violet = clamp(smoothstep(0.92, 0.6, face) * 0.55 + (h3(vec3(square, 43.0)) - 0.35) * 0.5, 0.0, 1.0);
    vec3 cell = mix(vec3(0.004, 0.03, 0.14), vec3(0.034, 0.012, 0.13), violet) * grain1 * own1 * (0.8 + 0.4 * h3(vec3(square, 44.0)));
    vec3 silver = mix(vec3(0.56, 0.59, 0.65), vec3(0.74, 0.77, 0.84), rail),
         c = mix(mix(cell * 0.7, silver, metal), vec3(0.008, 0.009, 0.014), groove);
    diffuseColor.rgb = c;
    shiny = mix(0.9 * (1.0 - groove), 1.0, metal);
    roughnessFactor = mix(0.14, 0.32, metal);
    // the surroundings are not mirrored in the glass, only faintly in the silver; the ring keeps its own
    if (deep < 1.5) mirror9 = mix(metal * 0.35, 1.0, turning ? smoothstep(-w, 0.0, out1) : 0.0);
    lit = mix(cell * 0.95, silver * 0.09, metal) * mix(0.6, 1.0, day) * (1.0 - groove);
  }
  // ---- the frame, and the corners outside the round field: brushed titanium ----
  // outside the round corner the ring itself shows: the same metal under the same light, so no edge between the two
  if (deep < 1.5 && turning && out1 > 0.003) discard;
  // the ring, and outside the round corners of the field: bare brushed titanium, and where heat has been, its oxide in the colour its thickness gives (web: scans/heat.webp)
  if (deep > 1.5 || (turning && out1 > 0.0)) {
    // the way round the ring, so the brushing follows the edge
    const float R9 = 0.57;
    float up1 = inverseTransformDirection(normalize(vNormal), viewMatrix).y,
          run = turning ? b0 + R9 * atan(max(box.y, 0.0), max(box.x, 0.0)) : box.x > box.y ? abs(q.y) : b0 + R9 * 1.5708 + b0 - abs(q.x);
    vec2 uv = vec2(run * 0.11, out1 * 0.55 + (up1 < 0.5 ? vTall : 0.0));
    float mean1 = max(textureLod(scan, vec2(0.5), 12.0).g, 0.01),
          brush = clamp((textureGrad(scan, uv, dFdx(uv), dFdy(uv)).g / mean1 - 1.0) * 1.7 + (textureGrad(scan, uv * vec2(1.7, 2.9) + 0.37, dFdx(uv) * vec2(1.7, 2.9), dFdy(uv) * vec2(1.7, 2.9)).g / mean1 - 1.0) * 1.1, -0.3, 0.3);
    // how far round the border, and how far from the seam
    bool little = room.w > 0.5;
    float R8 = max(room.y, 0.05),
          round9 = contour(q) / (8.0 * (room.x - R8) + 6.2832 * R8),
          across = (out1 + max(-vTall - 0.012, 0.0)) * (little ? 1.27 : 1.0);
    // the picker sample is small: corner heat at about twice real size, so it reads at the corners and its short sides stay bare
    if (little) {
      float at9 = round9 * 4.0;
      round9 = (floor(at9) + 0.5 + (fract(at9) - 0.5) * (8.0 * (room.x - R8) + 6.2832 * R8) / 14.0) / 4.0;
    }
    // the oxide the corners took on, where the torch dwelt (scans/torch.webp, simulated by torchmake.mjs); the brushed grain takes it a little unevenly
    float nm = textureLod(waves, vec2(round9, clamp(across / 0.5, 0.004, 0.996)), 0.0).r * 128.0;
    nm += brush * 6.0 * smoothstep(10.5, 17.0, nm);
    // brushed metal mixes a little of the light it colours
    vec3 film = textureLod(web, vec2((nm * 2.0 + 0.5) / 256.0, 0.5), 0.0).rgb;
    film = mix(film, vec3(dot(film, vec3(0.25, 0.65, 0.1))), 0.12);
    float sweep = dot(q - V.xz * 3.0, vec2(0.13, 0.1)) + 0.35,
          sheen = 0.78 + 0.24 * smoothstep(-1.1, 1.1, dot(q, vec2(-0.14, -0.17))) + 0.26 * exp(-sweep * sweep * 3.0) + 0.16 * pow(abs(dot(normalize(q), vec2(0.6, 0.8))), 8.0);
    vec3 metal1 = film * vec3(0.77, 0.83, 0.95) * sheen * (1.0 + 1.15 * brush);
    // the titanium starts at the outline, so the black groove is as wide on the curve as on the straight sides
    float keep = deep > 1.5 ? 1.0 : smoothstep(0.0, w, out1);
    diffuseColor.rgb = mix(diffuseColor.rgb, metal1, keep);
    shiny = mix(shiny, 0.85, keep);
    roughnessFactor = mix(roughnessFactor, clamp(0.34 - brush * 0.35, 0.2, 0.5), keep);
    lit = mix(lit, metal1 * 0.14 * mix(0.45, 1.0, day), keep);
    bump *= 1.0 - keep;
  }
}
`
