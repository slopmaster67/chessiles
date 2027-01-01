// Skin 19: the surface of the sakura board. Part of the fragment program built in ../surface.js
export default `
// the court of a temple: large pale slabs and charcoal ones laid in fours, a scan of granite, polished like a mirror, with a few cherry petals lying on them
if (skin == 19) {
  float day = smoothstep(0.02, 0.7, page.r), little = step(0.5, room.w), low = room.x;
  bool rim = deep > 1.5;
  if (rim) {
    bool tall = abs(q.x) > abs(q.y);
    float run = tall ? q.y : q.x, x1 = abs(fract(run / 0.17) - 0.5) * 2.0;
    if (little > 0.5) {
      diffuseColor.rgb = vec3(0.095, 0.103, 0.122) * mix(0.6, 1.0, day) * mix(0.55, 1.3, 1.0 - x1 * x1);
      bump = (tall ? vec2(0.0, 1.0) : vec2(1.0, 0.0)) * (fract(run / 0.17) - 0.5) * 0.9;
      roughnessFactor = 0.3;
    }  else {
      if (max(abs(q.x), abs(q.y)) > room.x + 0.03) discard;
      diffuseColor.rgb = vec3(0.03, 0.028, 0.027);
      roughnessFactor = 0.9;
    }
  }
  else {
    float pale = 1.0 - step(0.5, deep);
    vec2 cell = floor(q), in1 = q - cell, who = vec2(0.0), side1 = in1 - 0.5;
    if (pale < 0.5) {
      who = floor(in1 * 2.0);
      side1 = (fract(in1 * 2.0) - 0.5) * 0.5;
    }
    vec2 far1 = (pale > 0.5 ? 0.5 : 0.25) - abs(side1), lean = far1.x < far1.y ? vec2(sign(side1.x), 0.0) : vec2(0.0, sign(side1.y));
    float gap = min(far1.x, far1.y);
    // one pale granite, one charcoal
    float k1 = h3(vec3(who + cell * 7.0, 5.0)), k2 = h3(vec3(who + cell * 7.0, 6.0)), w = fwidth(q.x) + fwidth(q.y);
    vec3 kind = pale > 0.5 ? vec3(0.6, 0.582, 0.555) : vec3(0.082, 0.087, 0.099);
    float a1 = k2 * 6.283;
    mat2 r1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1));
    vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004)),
         look = textureGrad(scan, r1 * q * real.y + k1 * 7.0, r1 * dFdx(q) * real.y, r1 * dFdy(q) * real.y).rgb / mean1;
    look = mix(vec3(dot(look, vec3(0.333))), look, 0.35);
    vec3 own = kind * mix(vec3(1.0), look, pale > 0.5 ? 1.0 : 1.15) * (0.95 + 0.1 * k2);
    own *= mix(vec3(0.36, 0.37, 0.56), vec3(1.0), day);
    float flat1 = smoothstep(0.006 - w * 0.3, 0.012 + w * 0.5, gap);
    own = mix(own * 0.24, own, flat1);
    diffuseColor.rgb = own;
    roughnessFactor = mix(0.5, 0.05 + 0.05 * k2, flat1);
    bump = lean * smoothstep(0.034, 0.006, gap) * 0.34 + (vec2(k1, k2) - 0.5) * 0.01;
    float idea = floor(real.z + 0.5), calm1 = 1.0, leaf1 = 0.0;
    vec3 glow2 = vec3(0.0);
    if (idea > 0.5) {
      vec2 m = in1 - 0.5;
      float g0 = min(0.5 - abs(m.x), 0.5 - abs(m.y)),
            id1 = h3(vec3(cell, 31.0)),
            rim1 = smoothstep(0.004 - w * 0.3, 0.012 + w * 0.5, g0),
            ww = w * 0.5;
      vec3 base1 = vec3(0.0), GOLD = vec3(0.83, 0.52, 0.17);
      flat1 = rim1;
      bump = (abs(m.x) > abs(m.y) ? vec2(sign(m.x), 0.0) : vec2(0.0, sign(m.y))) * smoothstep(0.034, 0.006, g0) * 0.34;
      bool lacquer1 = pale < 0.5 && (idea < 1.5 || (idea > 4.5 && idea < 5.5));
      // black lacquer, on some squares blossoms sprinkled in gold
      if (lacquer1) {
        base1 = vec3(0.011, 0.0075, 0.0085);
        roughnessFactor = 0.06;
        if (id1 < 0.62) for (int i = 0; i < 4; i++) {
          float fi = float(i), size2 = mix(0.2, 0.085, fi / 3.0) * (0.85 + 0.3 * h3(vec3(cell, 40.0 + fi)));
          vec2 c2 = (vec2(h3(vec3(cell, 50.0 + fi)), h3(vec3(cell, 60.0 + fi))) - 0.5) * 0.62;
          vec2 d2 = m - c2;
          float r2 = length(d2) / size2,
                a2 = atan(d2.y, d2.x) + id1 * 6.0,
                pet = 0.56 + 0.44 * pow(abs(cos(a2 * 2.5)), 0.55) - 0.1 * smoothstep(0.9, 1.0, abs(cos(a2 * 2.5))),
                aw = ww / size2 * 1.2;
          float in2 = smoothstep(aw, -aw, r2 - pet),
                line2 = smoothstep(0.05 + aw, 0.02, abs(r2 - pet + 0.04)),
                vein2 = smoothstep(0.1, 0.0, abs(sin(a2 * 2.5)) * r2) * step(0.18, r2) * step(r2, 0.55),
                heart2 = smoothstep(0.14 + aw, 0.14 - aw, r2);
          leaf1 = max(leaf1, max(max(line2, in2 * (i % 2 == 0 ? 0.32 + 0.5 * r2 * r2 : 0.1)), max(vein2 * 0.8, heart2)) );
        }
      }
      // tatami: woven rush, laid crosswise from square to square, with a cloth border
      else if (idea < 1.5) {
        bool turn2 = mod(cell.x, 2.0) > 0.5;
        vec2 p2 = turn2 ? m.yx : m;
        float N2 = 30.0,
              k2a = 1.0 - smoothstep(0.3, 0.8, w * N2),
              rib = abs(fract(p2.y * N2) - 0.5) * 2.0,
              t2 = h3(vec3(floor(p2.y * N2), cell + 7.0)),
              over2 = step(0.5, fract(p2.x * 11.0 + 0.5 * mod(floor(p2.y * N2), 2.0)));
        base1 = mix(vec3(0.43, 0.415, 0.2), vec3(0.6, 0.545, 0.3), 0.25 + 0.5 * t2 + 0.25 * n3(vec3(p2 * vec2(3.0, 60.0), id1 * 9.0)));
        base1 *= 1.0 - k2a * (0.42 * rib * rib + 0.1 * over2);
        roughnessFactor = 0.72;
        calm1 = 0.25;
        bump += (turn2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * (fract(p2.y * N2) - 0.5) * 0.5 * k2a;
        float hem = smoothstep(0.405 - ww, 0.405 + ww, abs(p2.y)), di = abs(fract(p2.x * 9.0) - 0.5) + abs(abs(p2.y) - 0.4525) * 9.0;
        base1 = mix(base1, vec3(0.014, 0.017, 0.03), hem);
        leaf1 = hem * smoothstep(0.27 + w * 4.0, 0.27 - w * 4.0, di) * 0.9;
      }
      // shoji: a hemp-leaf lattice of wood over paper with a lamp behind it; and dark polished wood
      else if (idea < 2.5) {
        bool turn3 = mod(cell.x + cell.y * 0.0, 2.0) > 0.5;
        vec3 grain3 = plank1(turn3 ? m.yx : m, id1 * 31.0);
        if (pale > 0.5) {
          const float B2 = 0.0092, F2 = 0.052;
          float d2 = lattice1(m),
                shut2 = g0 - F2,
                bar = max(smoothstep(B2 + ww, B2 - ww, d2), smoothstep(ww, -ww, shut2)),
                shade2 = smoothstep(B2 + 0.012, B2 - 0.004, lattice1(m + vec2(0.011, 0.013))) + smoothstep(0.02, -0.004, min(shut2, 0.5 - F2 - max(-m.x, -m.y) - 0.012)),
                fib = n3(vec3(q * vec2(17.0, 44.0), 3.0)) * 0.6 + n3(vec3(q * vec2(60.0, 21.0), 8.0)) * 0.4;
          // every bar is round on top and throws a small shadow on the paper
          float round2 = shut2 < 0.0 ? 1.0 : 1.18 - 0.5 * smoothstep(0.0, B2, d2);
          vec3 wood1 = vec3(0.17, 0.066, 0.026) * mix(vec3(1.0), grain3, 0.8) * round2;
          base1 = mix(vec3(0.8, 0.765, 0.68) * mix(0.16, 1.0, day) * (0.95 + 0.07 * fib) * (1.0 - 0.3 * min(shade2, 1.0)), wood1, bar);
          roughnessFactor = mix(0.75, 0.24, bar);
          calm1 = mix(0.08, 0.5, bar);
          float lip2 = smoothstep(0.012, 0.0, abs(shut2));
          bump += (abs(m.x) > abs(m.y) ? vec2(sign(m.x), 0.0) : vec2(0.0, sign(m.y))) * -lip2 * 0.3 * step(shut2, 0.002);
          float lamp2 = 1.0 - mix(2.6, 1.2, day) * dot(m, m);
          glow2 = mix(vec3(1.0, 0.5, 0.17) * (0.98 - 0.25 * min(shade2, 1.0)) * (0.92 + 0.1 * fib) * lamp2 * mix(0.5, 0.04, day), wood1 * 0.25 * (1.0 - day), bar) * rim1;
        }
        else {
          base1 = vec3(0.046, 0.0165, 0.0085) * mix(vec3(1.0), grain3, 1.1) * (0.88 + 0.24 * id1);
          roughnessFactor = 0.1;
          calm1 = 0.62;
        }
      }
      // kintsugi: porcelain, broken and mended with gold
      else if (idea < 3.5) {
        base1 = pale > 0.5 ? vec3(0.7, 0.69, 0.665) : vec3(0.011, 0.013, 0.019);
        roughnessFactor = 0.07;
        vec2 c2 = m * 1.55 + id1 * 37.0;
        c2 += 0.1 * (vec2(n3(vec3(c2 * 5.0, 2.0)), n3(vec3(c2 * 5.0, 9.0))) - 0.5);
        vec4 bit = cells(c2);
        float wide2 = 0.02 + 0.022 * n3(vec3(q * 6.0, 4.0));
        if (id1 > 0.18) {
          leaf1 = smoothstep(wide2 + w * 1.6, wide2 - w * 0.8, bit.x);
          base1 *= 1.0 - 0.3 * smoothstep(0.1, 0.02, bit.x);
        }
        bump += vec2(bit.z, bit.w) * 0.02;
      }
      // seigaiha: the sea as overlapping circles, glazed
      else if (idea < 4.5) {
        vec2 p2 = in1 * 4.0;
        float row2 = floor((p2.y + 0.5) * 4.0), d2 = 9.0;
        vec2 to2 = vec2(0.0);
        for (int i = 0; i < 5; i++) {
          float r2 = row2 - float(i), sh = 0.5 * mod(r2, 2.0);
          vec2 c2 = vec2(floor(p2.x - sh + 0.5) + sh, r2 * 0.25);
          to2 = p2 - c2;
          d2 = length(to2) * 2.0;
          if (d2 < 1.0) break;
        }
        float aw = w * 4.0,
              ring2 = abs(fract(d2 * 3.6 + 0.15) - 0.5) * 2.0,
              line2 = smoothstep(0.42 - aw * 3.6, 0.42 + aw * 3.6, ring2),
              edge2a = smoothstep(0.94 - aw, 0.98 + aw, d2);
        line2 = max(line2, edge2a);
        base1 = pale > 0.5 ? mix(vec3(0.7, 0.71, 0.7), vec3(0.07, 0.17, 0.42), (1.0 - line2) * 0.75) : mix(vec3(0.012, 0.032, 0.115), vec3(0.42, 0.53, 0.68), (1.0 - line2) * 0.7);
        base1 *= 0.86 + 0.14 * smoothstep(1.0, 0.2, d2);
        roughnessFactor = 0.09;
        bump += normalize(to2 + 0.001) * (line2 - 0.5) * 0.16 * (1.0 - smoothstep(0.1, 0.35, aw));
      }
      // gold leaf: thin sheets laid three by three, each a little different, bright where they overlap
      else {
        vec2 g2 = in1 * 3.0, c2 = floor(g2), f2 = fract(g2);
        float h2 = h3(vec3(c2 + cell * 3.0, 71.0)),
              seam2 = min(min(f2.x, 1.0 - f2.x), min(f2.y, 1.0 - f2.y)) + 0.05 * (n3(vec3(q * 14.0, 2.0)) - 0.5),
              wr = n3(vec3(q * 9.0 + h2 * 30.0, h2 * 9.0));
        leaf1 = 0.62 + 0.16 * h2 + 0.12 * wr + 0.3 * smoothstep(0.045, 0.0, seam2);
        base1 = vec3(0.02, 0.012, 0.005);
        roughnessFactor = 0.32;
        bump += (vec2(h2, h3(vec3(c2 + cell * 3.0, 72.0))) - 0.5) * 0.07 + (vec2(wr, n3(vec3(q * 9.0 + 40.0, h2 * 9.0))) - 0.5) * 0.1;
        calm1 = 0.4;
      }
      vec3 tone1 = mix(vec3(0.36, 0.37, 0.56), vec3(1.0), day);
      own = base1 * tone1 * mix(0.2, 1.0, rim1);
      leaf1 *= rim1;
      float str2 = 0.5 + 0.5 * n3(vec3(q * 0.8 + V.xz * 2.4, 8.0));
      own = mix(own, GOLD * tone1 * 0.8, min(leaf1, 1.0));
      diffuseColor.rgb = own;
      shiny = 0.75 * min(leaf1, 1.0);
      roughnessFactor = mix(roughnessFactor, 0.3, min(leaf1, 1.0));
      lit += GOLD * tone1 * leaf1 * (0.14 + 0.5 * str2 * str2) + glow2;
    }
    vec3 N = normalize(vec3(bump.x, 1.0, bump.y)), R = reflect(-V, N);
    float f1 = 0.035 + 0.965 * pow(1.0 - saturate(dot(N, V)), 5.0),
          side2 = smoothstep(0.35, 1.05, abs(q.x + R.x * 0.9) / low),
          crown = side2 * smoothstep(0.3, 0.62, n3(vec3(q * vec2(1.1, 1.5) + k1 * 0.3, 6.0)));
    haze1 = flat1 * mix(mix(vec3(0.16, 0.14, 0.38), vec3(0.86, 0.92, 1.0), day) * (mix(0.05, 0.1, day) + 2.6 * f1), mix(vec3(0.17, 0.1, 0.26), vec3(1.0, 0.56, 0.74), day), crown * mix(0.08, 0.03, day)) * mix(0.8, 0.36, day) * calm1;
    lit += haze1;
    // the red lanterns on the corners
    for (int i = 0; i < 4; i++) {
      vec2 at1 = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0);
      if (abs(room.z) > 0.5 && at1.y * room.z < 0.0) continue;
      vec3 to = vec3(at1.x * 4.24, 0.84, at1.y * 4.24) * low / 4.0 - vec3(q.x, 0.0, q.y);
      float d2 = dot(to, to);
      to = normalize(to);
      float s1 = saturate(dot(N, normalize(to + V)));
      lit += (1.0 - day) * (1.0 - 0.85 * little) * vec3(1.0, 0.07, 0.03) * (own * 9.0 / (0.5 + d2 * (0.6 + 0.08 * d2)) + 1.8 * flat1 * pow(s1, 160.0) / (0.6 + 0.2 * d2));
    }
    for (int i = 0; i < 2; i++) {
      float size1 = 1.7 + 0.7 * float(i);
      vec2 p1 = q * size1 + float(i) * 13.7, c1 = floor(p1);
      float k3 = h3(vec3(c1, 1.0 + float(i))), want1 = mix(0.05, 0.4, smoothstep(0.55, 1.0, max(abs(q.x), abs(q.y)) / low));
      if (k3 > want1) continue;
      vec2 d1 = fract(p1) - 0.25 - 0.5 * vec2(h3(vec3(c1, 21.0)), h3(vec3(c1, 22.0)));
      float a2 = h3(vec3(c1, 23.0)) * 6.283, co = cos(a2), si = sin(a2);
      vec2 l1 = mat2(co, -si, si, co) * d1 / size1 / 0.082, l2 = mat2(co, -si, si, co) * (d1 / size1 - vec2(0.013, 0.016)) / 0.082;
#define PETAL(v) (length(vec2((v).x * (1.5 - 0.4 * (v).y), (v).y)) - 1.0 + 0.45 * smoothstep(0.32, 0.0, abs((v).x)) * smoothstep(0.5, 1.0, (v).y))
      float f2 = PETAL(l1),
            w2 = max(fwidth(q.x) / 0.082 * 1.3, 0.03),
            on1 = smoothstep(w2, -w2, f2),
            shade1 = smoothstep(0.35, -0.35, PETAL(l2)) * (1.0 - on1);
      diffuseColor.rgb *= 1.0 - 0.4 * shade1;
      lit *= 1.0 - 0.4 * shade1;
      vec3 pink1 = mix(vec3(0.9, 0.3, 0.52), vec3(1.0, 0.72, 0.83), saturate(0.5 + 0.55 * l1.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, pink1 * mix(vec3(0.26, 0.24, 0.44), vec3(0.95), day), on1);
      lit *= 1.0 - on1;
      haze1 *= 1.0 - on1;
      roughnessFactor = mix(roughnessFactor, 0.6, on1);
      bump = mix(bump, l1 * 0.12, on1);
    }
  }
}
`
