// Skin 24: the surface of the cpu board. Part of the fragment program built in ../surface.js
export default `
// processor: near black silicon and pale chip metal on a green circuit board. The textures are our own plans (chipmake.mjs), their channels hold plain amounts
if (skin == 24) {
  float day = smoothstep(0.02, 0.7, page.r);
  vec2 in1 = fract(q), far = mix(min(in1, 1.0 - in1), vec2(1.0), step(room.x - 0.5, abs(q))), side1 = step(0.5, in1) * 2.0 - 1.0;
  float gap = min(far.x, far.y), broad = dot(q - V.xz * 5.0, vec2(0.15, 0.11));
  // one narrow streak of light across the whole board. It slides as you look around; only inside it the metal splits the light into colours
  const vec2 ACROSS = vec2(0.93, 0.368);
  vec3 eye = normalize(cameraPosition);
  float s1 = dot(q, ACROSS) + (room.w > 0.5 ? 0.12 : 2.0 * sin(dot(eye.xz, vec2(11.0, -8.0)) + 5.34)),
        run1 = dot(q, vec2(-ACROSS.y, ACROSS.x)),
        streak = 0.75 * exp(-s1 * s1 * 4.0) + 0.25 * exp(-s1 * s1 * 0.9);
  float h1p = abs(fract(run1 * 0.11 + s1 * 0.16 + eye.z * 0.7 + 0.12) * 2.0 - 1.0) * 3.0;
  vec3 hue1 = mix(mix(mix(vec3(0.03, 1.0, 0.22), vec3(0.0, 0.62, 1.0), clamp(h1p, 0.0, 1.0)), vec3(0.3, 0.09, 1.0), clamp(h1p - 1.0, 0.0, 1.0)), vec3(1.0, 0.1, 0.5), clamp(h1p - 2.0, 0.0, 1.0));
  // softer than a pure colour; the grain fades before it can flicker
  hue1 = mix(hue1, vec3(dot(hue1, vec3(0.25, 0.55, 0.2)) + 0.2), 0.27);
  float fine1 = 1.0 - smoothstep(0.008, 0.022, fwidth(q.x) + fwidth(q.y));
  // the frame: a circuit board, green lacquer over fine copper tracks, a few gold contacts
  if (deep > 1.5) {
    float C1 = room.x - room.y;
    vec2 box = abs(q) - C1;
    float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y,
          up1 = smoothstep(0.55, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
    bool tall = box.x > box.y, corner = box.x > 0.0 && box.y > 0.0;
    float along = tall ? q.y : q.x;
    vec2 outward = corner ? normalize(box) * sign(q) : tall ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y)),
         run = tall ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    // one picture from the middle of a side to its end, mirrored, so all four sides are alike
    vec2 uv = vec2(corner ? 0.975 : clamp(abs(along) * 0.25, 0.0005, 0.9995), clamp(out1 * 2.0, 0.004, 0.996)),
         gx = vec2((tall ? dFdx(q.y) : dFdx(q.x)) * 0.25, dFdx(out1) * 2.0),
         gy = vec2((tall ? dFdy(q.y) : dFdy(q.x)) * 0.25, dFdy(out1) * 2.0);
    vec3 t = textureGrad(scan, uv, gx, gy).rgb * up1;
    const vec2 E = vec2(1.3 / 1024.0, 1.3 / 128.0);
    float du = corner ? 0.0 : (textureGrad(scan, uv + vec2(E.x, 0.0), gx, gy).r - textureGrad(scan, vec2(abs(uv.x - E.x), uv.y), gx, gy).r) * sign(along),
          dv = textureGrad(scan, uv + vec2(0.0, E.y), gx, gy).r - textureGrad(scan, uv - vec2(0.0, E.y), gx, gy).r;
    float cloth = (n3(vec3(q * 38.0, 2.0)) - 0.5) * (1.0 - smoothstep(0.008, 0.02, fwidth(q.x))),
          high = mix(0.35, t.r, step(0.001, up1)),
          gold = t.g,
          hole = t.b;
    // bare floor in the openings, lighter lacquer over copper and on the lips
    vec3 c = mix(vec3(0.004, 0.07, 0.029), vec3(0.014, 0.165, 0.062), smoothstep(0.38, 0.66, high));
    c = mix(vec3(0.006, 0.022, 0.01), c, smoothstep(0.07, 0.31, high));
    c *= (1.0 + 0.16 * cloth) * mix(0.72, 1.0, up1);
    c = mix(c, vec3(0.86, 0.6, 0.2), gold);
    c = mix(c, vec3(0.003, 0.008, 0.005), hole);
    diffuseColor.rgb = c;
    shiny = gold * (1.0 - hole);
    roughnessFactor = mix(0.24, 0.17, gold);
    // gold, lips and track ridges take their lean from the same height
    bump = -(outward * dv + run * du) * 0.5 * up1;
    lit = c * (0.05 + 0.1 * exp(-broad * broad * 3.0)) + shiny * c * (0.16 + 0.42 * exp(-broad * broad * 5.0) + clamp(dot(bump, vec2(-0.5, -0.85)) * 2.2, -0.14, 0.75));
#ifdef USE_ENVMAP
    // the glossy lacquer
    float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)));
    lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.22) * (0.012 + 0.16 * pow(side, 4.0)) * mix(0.6, 1.0, day);
#endif
  }
  // light squares: satin silver, like the plates of the Silver board, with the wiring lying quietly under it
  else if (deep < 0.5) {
    vec2 uv = q * 0.25 + vec2(h3(vec3(square, 8.0)), h3(vec3(square, 9.0))), gx = dFdx(q) * 0.25, gy = dFdy(q) * 0.25;
    vec3 t = textureGrad(scan, uv, gx, gy).rgb, mean1 = textureLod(scan, vec2(0.5), 12.0).rgb;
    float wiring = dot(t - mean1, vec3(0.33)),
          satin = (n3(vec3(q * 44.0, 3.0)) - 0.5) * 0.7 + (n3(vec3(q * vec2(9.0, 34.0), 8.0)) - 0.5) * 0.3,
          soft1 = exp(-broad * broad * 3.5),
          fall = dot(in1 - 0.5, vec2(-0.55, -0.83)) + V.x * 0.35;
    vec3 c = vec3(0.7, 0.728, 0.772) * (1.0 + 0.36 * wiring) * mix(vec3(1.0), t / max(dot(t, vec3(0.33)), 0.01), 0.18) * (1.0 + 0.085 * satin * fine1) * (0.975 + 0.05 * h3(vec3(square, 5.0)));
    c *= 1.0 - 0.2 * smoothstep(0.014, 0.004, gap);
    diffuseColor.rgb = c * (0.93 + 0.14 * smoothstep(-0.6, 0.6, fall));
    shiny = 0.95;
    roughnessFactor = 0.32 + 0.05 * satin * fine1;
    bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.035 + side1 * (1.0 - smoothstep(0.0, 0.04, far)) * 0.32;
    lit = diffuseColor.rgb * (0.1 + 0.24 * soft1 + 0.17 * smoothstep(-0.65, 0.65, fall)) * mix(0.75, 1.0, day) + vec3(0.9, 0.95, 1.0) * streak * 0.025;
  }
  // dark squares: every one is its own die of polished silicon, set in by G^-6 from the edge of its square, with a sealed rim
  else {
    // no two neighbours share a plan or lie the same way
    const float SIDE = 0.888544;
    float c1 = floor((square.x + 4.0) * 0.5),
          r1 = square.y + 4.0,
          k1 = c1 + 4.0 * mod(r1, 4.0),
          die = mod(r1 < 4.0 ? k1 : k1 * 5.0 + 3.0, 16.0),
          turn = mod(c1 * 3.0 + r1 * 5.0, 8.0);
    vec2 m = in1 - 0.5, p = m, dx = dFdx(q), dy = dFdy(q), sgn = vec2(mod(floor(turn * 0.5), 2.0), floor(turn * 0.25)) * 2.0 - 1.0;
    if (mod(turn, 2.0) > 0.5) {
      p = p.yx;
      dx = dx.yx;
      dy = dy.yx;
    }
    p *= sgn;
    dx *= sgn;
    dy *= sgn;
    vec2 uv = (vec2(mod(die, 4.0), floor(die * 0.25)) + clamp(p / SIDE + 0.5, 0.0, 1.0) * 0.9375 + 0.03125) * 0.25;
    const float PER = 0.9375 * 0.25 / SIDE;
    vec3 t = textureGrad(scan, uv, dx * PER, dy * PER).rgb;
    vec2 box = abs(m) - SIDE * 0.5 + 0.018;
    float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - 0.018,
          aa = 0.6 * (fwidth(q.x) + fwidth(q.y)) * 0.5,
          on1 = 1.0 - smoothstep(-aa, aa, out1),
          rim1 = on1 * smoothstep(-0.013 - aa, -0.013 + aa, out1);
    vec2 side = box.x > box.y ? vec2(sign(m.x), 0.0) : vec2(0.0, sign(m.y));
    float facing = dot(side, vec2(-0.5, -0.83)), shade = 1.0 - (1.0 - on1) * 0.5 * exp(-max(out1, 0.0) * 55.0) * smoothstep(0.2, -0.6, facing);
    float tone = t.r * on1,
          wire = t.g * on1,
          speck = (n3(vec3(q * 46.0, 11.0)) - 0.5) * 0.65 * fine1,
          soft1 = exp(-broad * broad * 2.5),
          fall = smoothstep(-0.7, 0.7, dot(m, vec2(-0.55, -0.83)) + V.x * 0.35),
          own = 0.88 + 0.24 * h3(vec3(square, 21.0));
    vec3 c = mix(vec3(0.0055, 0.0062, 0.009) * shade, (vec3(0.0075, 0.0088, 0.0142) + vec3(0.03, 0.034, 0.046) * tone + vec3(0.008, 0.008, 0.011) * wire) * own, on1);
    c = mix(c, vec3(0.055, 0.064, 0.086), rim1);
    c *= (1.0 + 0.45 * speck) * (1.0 - 0.3 * smoothstep(0.014, 0.004, gap));
    diffuseColor.rgb = c;
    roughnessFactor = mix(0.55, 0.17 + 0.14 * tone, on1) + 0.1 * speck;
    bump = side1 * (1.0 - smoothstep(0.0, 0.035, far)) * 0.36 + side * rim1 * 0.4 + (vec2(h3(vec3(square, 22.0)), h3(vec3(square, 23.0))) - 0.5) * 0.03 * on1;
    float lip1 = (1.0 - smoothstep(0.004, 0.03, gap)) * max(0.0, -dot(side1 * step(far, vec2(0.03)), vec2(0.6, 0.8)));
    lit = vec3(0.6, 0.68, 0.82) * ((tone * 0.064 + wire * 0.022) * (0.2 + 0.8 * soft1) + on1 * (0.0045 * soft1 + 0.0065 * fall) * (1.0 + 1.6 * speck) * own + rim1 * (0.01 + 0.055 * max(facing, 0.0))) + vec3(0.05, 0.06, 0.085) * lip1;
    lit += hue1 * streak * (wire * 1.3 + tone * 0.23 + on1 * (0.022 + 0.016 * speck) + 0.008 + 0.09 * rim1) * mix(1.25, 1.0, day);
  }
}
`
