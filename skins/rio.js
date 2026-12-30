// Skin 18: the surface of the rio board. Part of the fragment program built in ../surface.js
export default `
// Copacabana: squares of dry and of wet sand, and around them the wave pavement of the promenade in small hand-cut stones
if (skin == 18) {
  float day = smoothstep(0.02, 0.7, page.r);
  if (deep > 1.5) {
    // the stones lie in rows that follow the wave, as the masons lay them: each point looks for the nearest line, then counts rows away from it and stones along it
    // fan: how much the pattern is spread out here, so that distances and stones keep their true size
    const float WIDE = 0.25, HIGH = 0.208, ROW = 0.043, LEN = 0.048, K = 8.638701;
    float b0 = room.x - room.y;
    vec2 box = abs(q) - b0;
    float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y,
          run = promenade(q, b0),
          wideness = 0.5 * length(vec2(promenade(q + vec2(0.004, 0.0), b0) - promenade(q - vec2(0.004, 0.0), b0), promenade(q + vec2(0.0, 0.004), b0) - promenade(q - vec2(0.0, 0.004), b0))) / 0.004,
          fan = wideness > 1.6 ? 1.0 : clamp(wideness, 0.22, 1.6);
    // the outer bend is pushed towards the corner until it is round
    float mid1 = (out1 - 0.33) / 0.33, swell = 0.04 + 0.12 * max(0.0, 1.0 - mid1 * mid1);
#define FROM(r) (mod(r, 8.000628) - 4.000314)
#define PUSH(r) (swell * exp(-FROM(r) * FROM(r) / 0.0256))
#define BOW(r) (0.07 * cos(3.0 * (r) * K) - cos((r) * K) + PUSH(r) / HIGH)
    float hand = 0.007 * (n3(vec3(q * 9.0, 3.0)) - 0.5),
          v = out1 + hand - 0.256 + 0.5 * WIDE,
          u = (v + HIGH * BOW(run)) / WIDE,
          band = floor(u),
          best = 9.0,
          other = 9.0,
          foot = run,
          mine = band;
    for (int i = 0; i < 2; i++) {
      float id = band + float(i), r = run;
      for (int j = 0; j < 4; j++) {
        float s1 = HIGH * K * (0.21 * sin(3.0 * r * K) - sin(r * K)) * fan + PUSH(r) * 2.0 * FROM(r) / 0.0256 * fan,
              e = v - (id * WIDE - HIGH * BOW(r));
        r += fan * clamp(((run - r) / fan + e * s1) / (1.0 + s1 * s1), -0.12, 0.12);
      }
      float d = length(vec2((run - r) / fan, v - (id * WIDE - HIGH * BOW(r))));
      if (d < best) {
        other = best;
        best = d;
        foot = r;
        mine = id;
      }  else other = d;
    }
    // studied on the picture: one neat row hugs every line, and the inside is filled freely with uneven four-sided stones, wide sandy joints between them
    float thick = best + other,
          wide1 = thick < 3.0 * ROW ? thick * 0.5 : ROW,
          w = max(length(dFdx(q)), length(dFdy(q))),
          upright = 1.0 - smoothstep(0.5, 0.8, inverseTransformDirection(normalize(vNormal), viewMatrix).y),
          gap = 0.0;
    vec3 id3;
    if (best < wide1) {
      float key = band * 17.0 + mine * 5.0,
            along1 = (1.5663 * foot + -0.7142 / (2.0 * K) * sin(2.0 * foot * K) + 0.1413 / (4.0 * K) * sin(4.0 * foot * K)) / LEN * (fan < 0.38 ? 3.0 : fan < 0.7 ? 2.0 : 1.0),
            c = floor(along1),
            slant = (best / wide1 - 0.5) * 0.3;
#define JOIN(c) ((c) + 0.6 * (h3(vec3(c, key, 4.0)) - 0.5) + slant * (h3(vec3(c, key, 6.0)) - 0.5))
      float jl = JOIN(c), jr = JOIN(c + 1.0);
      if (along1 < jl) {
        c -= 1.0;
        jr = jl;
        jl = JOIN(c);
      }  else if (along1 > jr) {
        c += 1.0;
        jl = jr;
        jr = JOIN(c + 1.0);
      }
      id3 = vec3(c, key, 1.0);
      gap = min(min(along1 - jl, jr - along1) * LEN, min(best, wide1 - best + 0.006 * (h3(vec3(c, key, 8.0)) - 0.4)));
    }
    else {
      vec2 g = q / 0.048 + 1.5 * (vec2(n3(vec3(q * 5.0, 21.0)), n3(vec3(q * 5.0, 33.0))) - 0.5), c0 = floor(g);
      gap = -9.0;
#define CORNER(o) ((o) + 0.62 * (vec2(h3(vec3(o, 3.0)), h3(vec3(o, 12.0))) - 0.5))
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
        vec2 o = c0 + vec2(x, y),
             A1 = CORNER(o),
             B1 = CORNER(o + vec2(1.0, 0.0)),
             C1 = CORNER(o + vec2(1.0, 1.0)),
             D1 = CORNER(o + vec2(0.0, 1.0)),
             e;
        float d = 9.0;
        e = normalize(B1 - A1);
        d = min(d, dot(g - A1, vec2(-e.y, e.x)));
        e = normalize(C1 - B1);
        d = min(d, dot(g - B1, vec2(-e.y, e.x)));
        e = normalize(D1 - C1);
        d = min(d, dot(g - C1, vec2(-e.y, e.x)));
        e = normalize(A1 - D1);
        d = min(d, dot(g - D1, vec2(-e.y, e.x)));
        if (d > gap) {
          gap = d;
          id3 = vec3(o, 2.0);
        }
      }
      gap = min(gap * 0.048, best - wide1);
    }
    // both edges start with a row of whole stones, a whole number of them in every quarter, each in one colour: no edge ever cuts through a stone
#define BULGE(d) (3.0 / (d.x + d.y + sqrt((d.x + d.y) * (d.x + d.y) + 3.0 * (d.x - d.y) * (d.x - d.y)))) // the corner of the board is not a true circle, it bulges a little
    bool outer1 = out1 > 0.25;
    float near1 = outer1 ? 0.541 : -0.026;
    if (box.x > 0.0 && box.y > 0.0) near1 = (room.y + near1) * BULGE(normalize(box)) - room.y;
    float deep1 = outer1 ? near1 - out1 : out1 - near1, wide2 = 0.043;
    if (deep1 > wide2) gap = min(gap, deep1 - wide2);
    else {
      vec2 way1 = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
      float mid2 = (outer1 ? 0.541 : -0.026) + (outer1 ? -0.5 : 0.5) * wide2,
            rad = room.y + mid2,
            whole = 2.0 * b0 + 1.570796 * rad,
            many = outer1 ? 181.0 : 164.0,
            pace = whole / many,
            s2 = box.y <= 0.0 ? abs(q.y) : box.x <= 0.0 ? whole - abs(q.x) : b0 + rad * atan(box.y, box.x),
            at2 = s2 / pace,
            c = min(floor(at2), many - 1.0),
            key = way1.x * 3.0 + way1.y * 7.0 + (outer1 ? 50.0 : 80.0);
#define SEAM(c) ((c) + ((c) < 0.5 || (c) > many - 0.5 ? 0.0 : 0.5 * (h3(vec3(c, key, 4.0)) - 0.5)))
      float jl = SEAM(c), jr = SEAM(c + 1.0);
      if (at2 < jl) {
        c -= 1.0;
        jr = jl;
        jl = SEAM(c);
      }  else if (at2 > jr) {
        c += 1.0;
        jl = jr;
        jr = SEAM(c + 1.0);
      }
      id3 = vec3(c, key, 3.0);
      gap = min(min(at2 - jl, jr - at2) * pace, min(deep1, wide2 - deep1));
      float s3 = 0.5 * (jl + jr) * pace, turn2 = (s3 - b0) / rad;
      vec2 heart = way1 * (s3 < b0 ? vec2(b0 + rad, s3) : s3 > whole - b0 ? vec2(whole - s3, b0 + rad) : b0 + rad * vec2(cos(turn2), sin(turn2)) * BULGE(vec2(cos(turn2), sin(turn2))));
      // the colour is the one under the middle of the stone
      float run2 = promenade(heart, b0), mid3 = (mid2 - 0.33) / 0.33;
      swell = 0.04 + 0.12 * max(0.0, 1.0 - mid3 * mid3);
      band = floor((mid2 - 0.256 + 0.5 * WIDE + HIGH * BOW(run2)) / WIDE);
      best = 9.0;
    }
    float k1 = h3(id3 + vec3(0.0, 0.0, 20.0)),
          k2 = h3(id3 + vec3(0.0, 0.0, 40.0)),
          k3 = h3(id3 + vec3(0.0, 0.0, 60.0)),
          black = mix(0.5, mod(band, 2.0), clamp(best / max(w, 1e-4), 0.0, 1.0)),
          rough1 = 0.0026 * (n3(vec3(q * 70.0, 4.0)) - 0.5),
          cut1 = 0.0021 + 0.0018 * k3 * k3,
          stone1 = smoothstep(cut1 - w * 0.35, cut1 + 0.0012 + w * 0.35, gap + rough1),
          shoulder = smoothstep(cut1, cut1 + 0.007, gap + rough1);
    vec2 wall1 = vec2(run, vTall);
    float speck = texture2D(scan, mix(q * 0.9 + k2, wall1 * 0.8, upright)).a - 0.5,
          chip = texture2D(scan, mix(q * 2.6 + k1, wall1 * 2.1, upright)).a - 0.5;
    vec3 white1 = mix(vec3(0.9, 0.885, 0.85), vec3(0.66, 0.645, 0.61), k1 * k1 * k1) * (0.92 + 0.1 * k2),
         black1 = mix(vec3(0.042, 0.043, 0.047), vec3(0.1, 0.1, 0.103), k1 * k1);
    vec3 one1 = mix(white1, black1, black) * (1.0 + 0.2 * speck + 0.25 * chip) * mix(0.74, 1.0, shoulder),
         sandy = mix(vec3(0.34, 0.32, 0.28), vec3(0.22, 0.208, 0.185), black) * (1.0 + 0.6 * chip);
    diffuseColor.rgb = mix(mix(sandy, one1, stone1), vec3(0.46, 0.45, 0.425) * (1.0 + 0.2 * speck + 0.12 * chip), upright) * mix(vec3(0.15, 0.19, 0.3), vec3(1.0), day);
    roughnessFactor = mix(0.95, 0.5 + 0.25 * k2, stone1 * (1.0 - upright));
    bump = (vec2(k1, k3) - 0.5) * 0.2 * stone1 * (1.0 - upright);
  }
  else {
#define SAND1(p) texture2D(prints, ((p) + 4.0) / 8.0).r
#define SAND(p) (0.25 * (SAND1((p) + vec2(0.042, 0.016)) + SAND1((p) + vec2(-0.016, 0.042)) + SAND1((p) + vec2(-0.042, -0.016)) + SAND1((p) + vec2(0.016, -0.042))))
    // you look down into the prints. Their shape comes from sand.js
    float real1 = 1.0 - step(0.5, room.w);
    vec2 low = V.xz / max(V.y, 0.35), p = q;
    float deep1 = real1 * SAND(q) / 32.0;
    p = q + low * -deep1 * 0.8;
    deep1 = real1 * SAND(p) / 32.0;
    vec2 at8 = p * 0.21 + 0.13, gx = dFdx(q) * 0.21, gy = dFdy(q) * 0.21;
    vec4 look = textureGrad(scan, at8, gx, gy);
    vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
    const float E = 0.0032;
    vec2 rise = vec2(textureGrad(scan, at8 + vec2(E, 0.0), gx, gy).a - textureGrad(scan, at8 - vec2(E, 0.0), gx, gy).a, textureGrad(scan, at8 + vec2(0.0, E), gx, gy).a - textureGrad(scan, at8 - vec2(0.0, E), gx, gy).a) / (2.0 * E) * 0.21 * 0.034;
    const float C = 0.034;
    vec2 dent = real1 * vec2(SAND(p + vec2(C, 0.0)) - SAND(p - vec2(C, 0.0)), SAND(p + vec2(0.0, C)) - SAND(p - vec2(0.0, C))) / (64.0 * C);
    vec2 slope3 = rise + dent;
    // it slides down unevenly and settles first in the hollows, so the border is soft
    float g1 = h3(vec3(floor(q * 170.0), 3.0)), g2 = h3(vec3(floor(q * 170.0), 8.0));
    vec2 drift = (vec2(n3(vec3(q * 2.3, 1.0)), n3(vec3(q * 2.3, 7.0))) - 0.5) * 0.15 + (vec2(n3(vec3(q * 7.0, 2.0)), n3(vec3(q * 7.0, 5.0))) - 0.5) * 0.07 + (vec2(n3(vec3(q * 21.0, 2.0)), n3(vec3(q * 21.0, 5.0))) - 0.5) * 0.026,
         at9 = q + drift,
         near9 = clamp(floor(at9 + 0.5), vec2(1.0 - room.x), vec2(room.x - 1.0)),
         far9 = smoothstep(0.0, 0.05 + 0.05 * n3(vec3(q * 3.1, 9.0)), abs(at9 - near9)),
         tile = clamp(floor(at9), vec2(-room.x), vec2(room.x - 1.0));
    float damp1 = 0.5 + 0.5 * (mod(tile.x + tile.y, 2.0) * 2.0 - 1.0) * far9.x * far9.y;
    damp1 = clamp(damp1 + (look.a - 0.5) * 0.9 * (1.0 - abs(2.0 * damp1 - 1.0)), 0.0, 1.0);
    if (room.w > 0.5) damp1 = step(0.5, deep);
    // low sun: every ripple has a bright and a dark side
    float sun1 = dot(slope3, vec2(0.62, 0.58)), hollow = clamp(1.0 + min(deep1, 0.0) * 5.5, 0.45, 1.0);
    vec3 own = mix(pal[0], pal[1], damp1) * mix(vec3(1.0), look.rgb / mean1, 0.9) * (0.93 + 0.14 * g2) * (0.93 + 0.14 * look.a) * hollow * clamp(1.0 + sun1 * 1.5, 0.5, 1.45);
    // single grains catch the light
    diffuseColor.rgb = own * mix(mix(vec3(0.3, 0.46, 0.95), vec3(0.15, 0.24, 0.52), damp1), vec3(1.0), day);
    float glint = step(0.985, h3(vec3(floor(q * 95.0), 12.0))) * pow(0.5 + 0.5 * sin(tick * (0.5 + g1) + g2 * 90.0 + dot(V.xz, vec2(37.0, 53.0))), 12.0);
    lit += glint * mix(vec3(0.1, 0.14, 0.24), vec3(0.4, 0.36, 0.28), day);
    lit += (1.0 - day) * vec3(0.05, 0.085, 0.19) * pow(clamp(0.5 + sun1 * 1.6, 0.0, 1.0), 2.0) * (1.0 - 0.5 * damp1);
    bump = -clamp(slope3, -0.8, 0.8);
    roughnessFactor = mix(0.95, 0.68, damp1);
  }
}
`
