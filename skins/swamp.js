// Skin 25: the surface of the swamp board. Part of the fragment program built in ../surface.js
export default `
// a pond in a bank of peat and moss. Every light square is one big lily pad, every dark one open water you look down into. By day it is clear, at night black and green
if (skin == 25 && deep > 1.5) {
  float day = smoothstep(0.02, 0.7, page.r), shore = max(abs(q.x), abs(q.y)) - room.x;
  bool tall = abs(q.x) > abs(q.y);
  vec2 p = tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall), e = vec2(0.006, 0.0);
  vec3 peat = texture2D(scan, p * 0.42).rgb;
  vec4 green = texture2D(web, p * 0.5);
  float lump = n3(vec3(p * 1.7, 3.0)) * 0.55 + n3(vec3(p * 5.5, 8.0)) * 0.3 + green.a * 0.15,
        cover = 0.92 * smoothstep(0.43, 0.58, lump + 0.04 * smoothstep(-0.3, 0.0, vTall) - 0.3 * smoothstep(0.09, 0.0, shore)),
        soaked9 = smoothstep(0.16, 0.0, shore + 0.1 * (lump - 0.5));
  vec2 rise = vec2(texture2D(web, p * 0.5 + e).a, texture2D(web, p * 0.5 + e.yx).a) - green.a,
       rise2 = vec2(dot(texture2D(scan, p * 0.42 + e).rgb, vec3(1.0)), dot(texture2D(scan, p * 0.42 + e.yx).rgb, vec3(1.0))) - dot(peat, vec3(1.0));
  vec3 earth = peat * vec3(0.95, 0.66, 0.4) * (0.55 + 0.9 * lump) * mix(1.0, 0.5, soaked9),
       grown = mix(green.rgb, vec3(dot(green.rgb, vec3(0.33))), 0.3) * vec3(0.8, 0.66, 0.7) * (0.5 + 0.7 * green.a);
  vec2 lean1 = mix(rise2 * 9.0, rise * 4.0, cover);
  if (tall) lean1 = lean1.yx;
  diffuseColor.rgb = mix(earth, grown, cover) * mix(vec3(0.6, 0.72, 0.8), vec3(1.0), day);
  bump = -clamp(lean1, -0.7, 0.7);
  roughnessFactor = mix(mix(0.85, 0.3, soaked9), 0.92, cover);
}
else if (skin == 25) {
  float day = smoothstep(0.02, 0.7, page.r), wide = room.w > 0.5 ? 1.0 : 0.0, wpx = length(fwidth(q)), edge = room.x - max(abs(q.x), abs(q.y));
  vec2 cell = floor(q), in1 = q - cell - 0.5;
  float foot = wide > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(cell + 4.0, 0.0, 7.0)), 0).r,
        even9 = abs(mod(cell.x + cell.y, 2.0) - step(0.5, deep)); // which squares of the checker carry a leaf
  // the water of the Zen river, slower, with one more layer of small ripples: it parts around whatever stands in it
  vec4 run = current(q, room.w);
  float turn = fract(tick * 0.13), turn2 = fract(tick * 0.13 + 0.5), swap = abs(turn - 0.5) * 2.0;
  vec2 pull = run.xy * (turn - 0.5) * 0.8, pull2 = run.xy * (turn2 - 0.5) * 0.8,
       big = mix(wave((q - pull) * 0.17), wave((q - pull2) * 0.17 + 0.37), swap),
       fine = mix(wave((q - pull) * vec2(0.36, 0.41)), wave((q - pull2) * vec2(0.36, 0.41) + 0.61), swap),
       tiny = mix(wave((q - pull) * vec2(1.05, 0.93) + 0.2), wave((q - pull2) * vec2(1.05, 0.93) + 0.83), swap),
       slope = big * 0.42 + fine * 0.36 + tiny * 0.34;
  // rings run out over the water from where a piece came down
  for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) {
    vec2 to = q - beats[i].xy;
    float d = length(to) + 0.0001, x1 = d - 0.28 - beats[i].z * 0.95;
    slope += to / d * sin(x1 * 24.0) * exp(-x1 * x1 * 26.0 - beats[i].z * 1.5) * 1.5;
  }
  vec3 N = normalize(vec3(slope.x * 0.3, 1.0, slope.y * 0.3)), ray = refract(-V, N, 0.752);
  // the bottom: weed from the moss scan on brown mud. It rises to the bank, and you see its relief
  float depth = mix(0.07, 0.3, smoothstep(0.0, 0.8, edge + 0.35 * (n3(vec3(q * 1.3, 4.0)) - 0.5))), far = depth / max(-ray.y, 0.2);
  vec2 at = q + ray.xz * far, gx = dFdx(q * 0.36), gy = dFdy(q * 0.36), lean = ray.xz / max(-ray.y, 0.2) * 0.14, E = vec2(0.005, 0.0);
  float h = 0.5;
  for (int i = 0; i < 4; i++) h = mix(h, textureGrad(scan, (at + lean * (0.5 - h)) * 0.36, gx, gy).a, 0.7);
  vec2 on1 = at + lean * (0.5 - h);
  vec4 weed = textureGrad(scan, on1 * 0.36, gx, gy);
  vec2 rise = vec2(textureGrad(scan, on1 * 0.36 + E, gx, gy).a, textureGrad(scan, on1 * 0.36 + E.yx, gx, gy).a) - weed.a;
  vec3 ground = vec3(0.056, 0.066, 0.03) * (0.62 + 0.5 * weed.a); // one colour all over, only the relief changes it
  ground *= clamp(1.0 + dot(-rise, vec2(-0.75, 0.66)) * 3.5, 0.65, 1.35);
  vec2 on2 = on1 + slope * 0.05;
  vec3 light1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 1.5 - vec2(tick * 0.012, 0.0)), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 1.9 + vec2(0.37, tick * 0.01)), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05))));
  ground *= mix(vec3(1.0), 0.86 + 0.18 * light1, day);
  vec2 lamp = at + vec2(0.1, -0.09);
  ground *= 1.0 - 0.5 * smoothstep(0.42, 0.2, length(fract(lamp) - 0.5)) * (wide > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp) + 4.0, 0.0, 7.0)), 0).r);
  vec3 water = ground * exp(-vec3(1.7, 0.75, 1.5) * far * 1.9) + vec3(0.007, 0.013, 0.006);
  // ripples have a dark side and a bright one, and small sharp glints where they face the light
  float theta = saturate(dot(V, N)), sky9 = 0.02 + 0.98 * pow(1.0 - theta, 5.0), face = dot(slope, vec2(-0.55, -0.835));
  water *= mix(vec3(0.34, 0.5, 0.5), vec3(1.0), day) * (1.0 - 0.3 * smoothstep(0.1, 0.0, edge)) * (1.0 - 0.3 * smoothstep(0.05, 0.5, -face));
  diffuseColor.rgb = water;
  lit += mix(vec3(0.05, 0.1, 0.085), vec3(0.72, 0.86, 0.9), day) * (sky9 * 0.6 + 0.012 * smoothstep(0.08, 0.42, face) + 0.13 * smoothstep(0.46, 0.56, face));
  roughnessFactor = 0.05;
  mirror9 = mix(0.12, 0.3, day); // the lamps of the room would lie on the water as white smudges
  bump = slope * 0.15;
  // how far to the nearest thing the water touches: the bank, a foot, the edge of a leaf
  float stands = 9.0, leaves = 9.0;
  for (int i = 0; i < 4; i++) {
    vec2 c = floor(q - 0.5) + vec2(i % 2, i / 2);
    if (max(abs(c.x + 0.5), abs(c.y + 0.5)) > room.x) continue;
    float r = length(q - c - 0.5);
    if (mod(c.x + c.y, 2.0) == even9) leaves = min(leaves, r - 0.47);
    else if (wide < 0.5) stands = min(stands, r - 0.325 + (1.0 - texelFetch(feet, ivec2(c + 4.0), 0).r) * 0.8);
  }
  // the water climbs a hair up whatever stands in it, and that edge catches the light
  lit += mix(vec3(0.05, 0.09, 0.07), vec3(0.86, 0.95, 0.95), day) * 0.3 * (1.0 - wide) * smoothstep(0.011 + wpx, 0.0, abs(stands - 0.01 - 0.008 * slope.x));
  // foam gathers there and breathes, in lace
  {
    vec2 sway = 0.16 * (vec2(n3(vec3(q * 2.3, tick * 0.12)), n3(vec3(q * 2.3 + 31.0, tick * 0.12))) - 0.5) + 0.05 * (vec2(n3(vec3(q * 7.0, tick * 0.2)), n3(vec3(q * 7.0 + 17.0, tick * 0.2))) - 0.5);
    float lace = mix(froth(mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull) / 1.1), froth(mat2(0.8, 0.6, -0.6, 0.8) * (q + sway - pull2) / 1.1 + 0.43), swap),
          ebb = 0.5 + 0.5 * sin(tick * 0.5 + 6.0 * n3(vec3(q * 0.7, 9.0))),
          patch1 = smoothstep(0.3, 0.7, n3(vec3(q * 1.1 - vec2(tick * 0.05, 0.0), 2.0))),
          reach = 0.05 + 0.1 * ebb * patch1,
          m = max(max(exp(-max(stands, 0.0) / (reach + 0.02)), 0.95 * (1.0 - wide) * exp(-max(edge, 0.0) / reach)), 0.5 * exp(-max(leaves, 0.0) / (0.4 * reach + 0.01)));
    m *= 0.5 + 0.5 * patch1;
    float foam = 0.85 * lace * smoothstep(0.0, 0.8, 1.35 * m + 0.75 * lace - 0.72) * smoothstep(0.05, 0.4, m);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.72, 0.58) * mix(0.14, 1.0, day), foam);
    lit *= 1.0 - foam;
    roughnessFactor = mix(roughnessFactor, 0.6, foam);
    bump *= 1.0 - foam;
  }
  // duckweed: plants of three tiny round leaves, packed into mats along the bank
  {
    float crowd = smoothstep(0.26, 0.08, edge + 0.6 * (n3(vec3(q * 1.5, 11.0)) - 0.34)) * smoothstep(0.0, 0.1, stands), mat9 = 0.0, tone9 = 0.0;
    vec2 tip = vec2(0.0);
    for (int k = 0; k < 3; k++) {
      float size = 13.0 + 2.5 * float(k), away = float(k) * 1.1 + 0.3;
      vec2 w = mat2(cos(away), sin(away), -sin(away), cos(away)) * (q + slope * 0.006) * size + away * 7.0, c9 = floor(w);
      float here = h3(vec3(c9, 31.0 + away)), a9 = h3(vec3(c9, 33.0)) * 6.2832, soft9 = wpx * size * 0.6;
      if (here > crowd) continue;
      w -= c9 + 0.5 + 0.2 * (vec2(h3(vec3(c9, 34.0)), h3(vec3(c9, 35.0))) - 0.5);
      for (int l = 0; l < 3; l++) {
        float a1 = a9 + float(l) * 2.1, r9 = 0.24 - 0.045 * float(l);
        vec2 off = w - vec2(cos(a1), sin(a1)) * 0.2;
        float d9 = length(off), one9 = smoothstep(r9 + soft9, r9 - soft9, d9);
        tone9 = mix(tone9, (0.7 + 0.5 * fract(here * 91.0 + float(l) * 0.37)) * (1.0 - 0.45 * smoothstep(0.6, 1.0, d9 / r9)) + 0.18 * smoothstep(0.3, 0.0, d9 / r9), one9);
        tip = mix(tip, off / r9, one9);
        mat9 = max(mat9, one9);
      }
    }
    diffuseColor.rgb *= 1.0 - 0.45 * crowd; // little light gets through a mat
    lit *= 1.0 - 0.7 * crowd;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.1, 0.17, 0.03), vec3(0.2, 0.27, 0.05), tone9 * 0.6) * tone9 * mix(vec3(0.4, 0.55, 0.52), vec3(1.0), day), mat9);
    roughnessFactor = mix(roughnessFactor, 0.42, mat9);
    bump = mix(bump, tip * 0.35, mat9);
    lit *= 1.0 - mat9;
  }
  // the shadow of the leaves on the water, across the edge of the square too
  {
    vec2 sp = q + vec2(-0.035, 0.035), sc = floor(sp);
    bool leafy = mod(sc.x + sc.y, 2.0) == even9 && max(abs(sc.x + 0.5), abs(sc.y + 0.5)) < room.x;
    float shade9 = leafy ? smoothstep(-0.03, 0.06, 0.465 - length(sp - sc - 0.5)) : 0.0;
    diffuseColor.rgb *= 1.0 - 0.6 * shade9;
    lit *= 1.0 - 0.7 * shade9;
  }
  // the lily pad. Four outlines, laid out so that the same one never touches itself
  if (deep < 0.5) {
    vec2 uv1 = vec2(cell.x + cell.y, cell.x - cell.y) * 0.5;
    float kind = mod(floor(uv1.x) + 2.0 * floor(uv1.y), 4.0), own1 = h3(vec3(cell, 21.0)), turn1 = own1 * 6.2832,
          bob = (n3(vec3(cell * 3.1, tick * 0.22)) - 0.5) * 0.02;
    vec2 p = mat2(cos(turn1), sin(turn1), -sin(turn1), cos(turn1)) * (in1 + bob * 0.5) * 0.93;
    float r = length(p), a = atan(p.y, p.x), b9 = abs(a),
          // how wide the cut is, how deep it goes, how wavy the outline
          cut = kind < 1.0 ? 0.16 : kind < 2.0 ? 0.34 : kind < 3.0 ? 0.07 : 0.24,
          hub = kind < 1.0 ? 0.05 : kind < 2.0 ? 0.11 : kind < 3.0 ? 0.02 : 0.15,
          wavy = kind < 1.0 ? 0.008 * sin(a * 5.0 + 1.0) : kind < 2.0 ? 0.014 * sin(a * 3.0) + 0.006 * sin(a * 8.0) : kind < 3.0 ? 0.01 * cos(a * 4.0) + 0.006 * sin(a * 11.0) : 0.016 * sin(a * 2.0 + 0.7) + 0.005 * sin(a * 9.0),
          rim9 = 0.46 + wavy - 0.022 - 0.1 * exp(-b9 * b9 / (cut * cut * 2.4)), // the two lobes beside the cut are round
          slit = (b9 - cut * smoothstep(hub, rim9, r)) * max(r, 0.02),
          inside = min(rim9 - r, r > hub ? slit : 0.1);
    float pad = smoothstep(-wpx * 0.6, wpx * 0.6, inside);
    // ribs run from the middle to the edge and fork on the way, finer ones between them
    float t = r / rim9, n9 = 17.0, rib = abs(fract(a / 6.2832 * n9 + 0.5) - 0.5) / n9 * 6.2832 * r,
          fork = abs(fract(a / 6.2832 * n9) - 0.5), split1 = abs(fork - 0.27 * smoothstep(0.52, 1.0, t)) / n9 * 6.2832 * r,
          ribs = smoothstep(0.0075 + wpx, 0.0, rib) * (1.0 - 0.5 * t) + smoothstep(0.0045 + wpx, 0.0, split1) * smoothstep(0.5, 0.66, t) * 0.6;
    float mottled = n3(vec3(p * 9.0 + own1 * 50.0, 1.0)) * 0.6 + n3(vec3(p * 27.0, own1 * 9.0)) * 0.4;
    vec3 green = mix(pal[0] * vec3(0.42, 0.62, 0.5), pal[0] * vec3(1.08, 1.04, 0.85), smoothstep(0.05, 1.0, t) * 0.5 + mottled * 0.5) * (0.9 + 0.2 * h3(vec3(cell, 4.0)));
    green = mix(green, green * vec3(1.5, 1.32, 1.5) + vec3(0.02, 0.025, 0.006), ribs * 0.55);
    green = mix(green, vec3(0.26, 0.2, 0.05), 0.55 * smoothstep(0.62, 0.8, mottled) * smoothstep(0.55, 1.0, t)); // an older leaf yellows from its edge
    float lip = smoothstep(0.03, 0.004, inside), lift9 = smoothstep(0.035, 0.004, rim9 - r);
    green = mix(green, vec3(0.3, 0.27, 0.07), 0.5 * lip);
    green *= mix(vec3(0.5, 0.66, 0.68), vec3(1.0), day) * (1.0 - 0.35 * foot * smoothstep(0.45, 0.3, length(in1)));
    diffuseColor.rgb = mix(diffuseColor.rgb, green, pad);
    lit *= 1.0 - pad;
    mirror9 = mix(mirror9, 0.7, pad);
    roughnessFactor = mix(roughnessFactor, 0.34 - 0.12 * mottled, pad);
    vec2 out1 = in1 / max(length(in1), 0.001), side9 = vec2(-out1.y, out1.x);
    bump = mix(bump, -out1 * (0.4 * lift9 + 0.14 * t * t) + side9 * sin(a * n9) * 0.13 * smoothstep(0.08, 0.5, t) + (vec2(mottled, n3(vec3(p * 9.0, 5.0))) - 0.5) * 0.3, pad);
    // the water holds on to the edge of the leaf with a thin bright line
    lit += mix(vec3(0.04, 0.07, 0.05), vec3(0.6, 0.72, 0.66), day) * 0.22 * smoothstep(0.009 + wpx, 0.0, abs(inside + 0.004)) * (0.5 + 0.5 * smoothstep(-0.2, 0.4, slope.x));
    // a piece presses the leaf down in the middle: water stands around its foot
    float film = pad * foot * smoothstep(0.012, -0.012, length(in1) - 0.395 - 0.02 * sin(atan(in1.y, in1.x) * 3.0 + own1 * 20.0) - 0.006 * slope.x),
          brim = pad * foot * smoothstep(0.01 + wpx, 0.0, abs(length(in1) - 0.395 - 0.02 * sin(atan(in1.y, in1.x) * 3.0 + own1 * 20.0) - 0.006 * slope.x));
    diffuseColor.rgb *= 1.0 - 0.3 * film;
    roughnessFactor = mix(roughnessFactor, 0.05, film);
    bump = mix(bump, slope * 0.12, film);
    lit += mix(vec3(0.05, 0.09, 0.07), vec3(0.86, 0.95, 0.9), day) * (0.24 * brim + film * 0.2 * smoothstep(0.3, 0.55, face));
  }
}
`
