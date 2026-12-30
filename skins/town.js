// Skin 17: the surface of the town board. Part of the fragment program built in ../surface.js
export default `
// an old street in the rain at dusk: paving slabs and setts, both scans with their own height. Everything is wet, water stands where the ground is low, and the street lamps break up over the stones
if (skin == 17) {
  bool kerb = deep > 1.5, tall = abs(q.x) > abs(q.y);
  vec2 box = abs(q) - (room.x - room.y);
  float out1 = kerb ? length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y : 0.0, day = smoothstep(0.02, 0.7, page.r);
  vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec2 uv, gx = dFdx(q * real.y), gy = dFdy(q * real.y), turn1 = vec2(1.0, 0.0);
  float water = 0.0, high = 1.0;
  // one layout of street stones over the whole board. Each stone is light or dark by the square its middle falls in, so the squares meet along the stones
  const float DEEP = 0.036;
#define STONE(p) smoothstep(0.1, 0.86, textureGrad(scan, p, gx, gy).a)
#define ROUND(p) smoothstep(0.1, 0.86, textureGrad(scan, p, gx * 2.2, gy * 2.2).a) // for the outline: a little rounder than a pixel, so no edge can form steps
  float id9 = floor(vSlab.x + 0.5);
  vec2 ax9 = vec2(cos(vSlab.w), sin(vSlab.w)), loc9 = vec2(dot(q - vSlab.yz, ax9), dot(q - vSlab.yz, vec2(ax9.y, -ax9.x)));
  // every block of the kerb is textured from its own middle
  if (kerb) {
    square = vec2(id9, 40.0);
    one = h3(vec3(square, 3.0));
    float pick1 = h3(vec3(square, 8.0));
    vec2 slab1 = pick1 < 0.25 ? vec2(0.255, 0.165) : pick1 < 0.5 ? vec2(0.245, 0.505) : pick1 < 0.75 ? vec2(0.48, 0.84) : vec2(0.575, 0.165);
    if (vSpan > 0.62) slab1 = vec2(0.245, 0.505);
    vec2 out9 = up1.xz * max(-vTall, 0.0), lie9 = vSpan > 0.62 ? q - vSlab.yz + out9 : loc9 + vec2(dot(out9, ax9), dot(out9, vec2(ax9.y, -ax9.x)));
    /* down a face the grain runs on, whichever way the face looks: no drips on the curve */ /* the corner stone is read straight, or its grain runs as one slanting scratch */ uv = slab1 + abs(mod(lie9 * 0.27 - 0.11, 0.44) - 0.22) - 0.11;
    /* folded back and forth inside one scanned slab, so none of its joints come along */ float s2 = length(fwidth(q)) * 0.2 + 0.0001;
    gx = vec2(s2, 0.0);
    gy = vec2(0.0, s2);
  }
  else {
    uv = q * real.y;
    // rain stands between the stones, deeper in some places. The stones stick out of it
    water = mix(0.06, 0.5, smoothstep(0.42, 0.66, n3(vec3(q * 0.75, 11.0)) * 0.68 + n3(vec3(q * 1.9, 4.0)) * 0.32));
    // walk down the line of sight until it meets a stone or the water
    vec2 slide = (-V.xz / max(V.y, 0.35)) * DEEP * real.y;
    float k = 0.0, last1 = 1.0;
    float steps = ceil(mix(32.0, 14.0, smoothstep(0.35, 0.95, V.y)));
    for (int i = 1; i <= 32; i++) {
      if (float(i) > steps) break;
      k = float(i) / steps;
      if (k - 1.0 + max(ROUND(uv + slide * k), water) >= 0.0) {
        // the ray went under the surface between the last step and this one: halve that gap, so the edge of a stone is where it really is and not on a step
        float lo = float(i - 1) / steps, hi = k;
        for (int j = 0; j < 5; j++) { float mid = 0.5 * (lo + hi); if (mid - 1.0 + max(ROUND(uv + slide * mid), water) >= 0.0) hi = mid; else lo = mid; }
        last1 = 0.5 * (lo + hi);
        break;
      }
    }
    uv += slide * last1;
    high = 1.0 - last1;
  }
  // the stone this point belongs to (see stonemake.mjs): where its middle lies says which square it is from
  float paleS = 0.0, tone = 1.0;
  if (!kerb) {
    vec3 sm = texelFetch(waves, ivec2(fract(uv) * vec2(textureSize(waves, 0))), 0).rgb;
    vec2 c9 = floor(clamp((uv + (sm.xy * 255.0 - 128.0) / 1024.0) / real.y, 0.01 - room.x, room.x - 0.01));
    paleS = 1.0 - mod(c9.x + c9.y, 2.0);
    tone = 0.9 + 0.2 * sm.z;
  }
  // the slopes are taken over at least a pixel, or their glints crawl
  float E = max(0.008, 1.2 * (length(gx) + length(gy))), mip9 = clamp(log2(max(length(gx), length(gy)) * 1024.0), 0.0, 4.0);
#define SOFT(p) smoothstep(0.06, 0.9, textureGrad(scan, p, gx * 2.0, gy * 2.0).a)
  vec4 look = textureGrad(scan, uv, gx, gy);
  vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  // the farther away, the more of their contrast is kept
  look.rgb = mean1 * pow(max(look.rgb / mean1, vec3(0.001)), vec3(1.0 + 0.16 * mip9));
  vec2 rise = vec2(SOFT(uv + vec2(E, 0.0)) - SOFT(uv - vec2(E, 0.0)), SOFT(uv + vec2(0.0, E)) - SOFT(uv - vec2(0.0, E))) / (2.0 * E);
  float h0 = kerb ? STONE(uv) : ROUND(uv),
        soft9 = min(0.6 * (length(gx) + length(gy)) * 9.0, 0.16),
        pool = kerb ? smoothstep(0.62, 0.2, n3(vec3(q * 0.9, 11.0)) * 0.6 + n3(vec3(q * 3.1, 4.0)) * 0.4) * 0.7 * smoothstep(0.9, 0.99, up1.y) : smoothstep(water + 0.05 + soft9, water - 0.03 - soft9, h0);
  rise = kerb ? (tall ? rise.yx * sign(q.x) : vec2(rise.x, rise.y * sign(q.y))) * 0.005 * up1.y : vec2(dot(rise, turn1), dot(rise, vec2(-turn1.y, turn1.x))) * DEEP * real.y * 0.85;
  // drops
  vec2 ring = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 p1 = q * (2.3 + 1.1 * float(i)) + float(i) * 5.7, c1 = floor(p1);
    float t1 = tick * 0.8 + h3(vec3(c1, 3.0 + float(i))) * 9.0, k1 = fract(t1);
    vec2 d1 = fract(p1) - 0.3 - 0.4 * vec2(h3(vec3(c1, floor(t1))), h3(vec3(c1 + 7.0, floor(t1))));
    float r1 = length(d1) + 0.001, x1 = (r1 - k1 * 0.3) * 42.0;
    ring += d1 / r1 * sin(x1) * exp(-x1 * x1 * 0.08) * (1.0 - k1) * step(0.45, h3(vec3(c1, floor(t1) + 5.0)));
  }
  // the joints are the same grout everywhere
  vec2 lean = -rise * (1.0 - pool);
  lean /= sqrt(1.0 + 3.0 * dot(lean, lean));
  lean += ring * mix(0.03, 0.15, pool);
  /* no slope so steep that it turns black or flashes */ vec3 N = normalize((kerb ? up1 : vec3(0.0, 1.0, 0.0)) + vec3(lean.x, 0.0, lean.y)),
       spot3 = vec3(q.x, kerb ? vTall : (high - 1.0) * DEEP, q.y),
       own = kerb ? diffuseColor.rgb : mix(mix(pal[1], pal[0], 0.3), pal[paleS > 0.5 ? 0 : 1] * tone, smoothstep(0.02, 0.56, h0));
  float shut = kerb ? 1.0 : mix(1.0, smoothstep(-0.1, 0.75, h0), 1.0 - pool);
  vec3 grey1 = look.rgb / mean1;
  own *= mix(vec3(1.0), mix(vec3(dot(grey1, vec3(0.33))), grey1, 0.6), 0.95);
  diffuseColor.rgb = own * mix(vec3(0.2, 0.3, 0.52), vec3(0.5, 0.54, 0.6), day) * mix(0.34, 1.0, shut) * (1.0 - 0.35 * pool);
  roughnessFactor = mix(0.34, 0.06, pool);
  // a glint never smaller than the normals of one pixel differ
  vec3 dN = fwidth(N);
  float rough9 = dot(dN, dN), e1 = 60.0 / (1.0 + 30.0 * rough9), e2 = 500.0 / (1.0 + 250.0 * rough9);
  // steep sides of a stone do not sparkle
  vec3 R = reflect(-V, N);
  float f1 = 0.035 + 0.965 * pow(1.0 - saturate(dot(N, V)), 5.0);
  float gloss = (f1 * 1.5 + mix(kerb ? 0.07 : 0.3, 0.16, max(kerb ? 1.0 : 1.0 - paleS, pool * 0.6))) * mix(0.25, 1.0, shut) * (0.7 + 0.6 * n3(vec3(q * 2.6, 2.0))),
        calm1 = kerb ? 1.0 : smoothstep(0.6, 0.9, N.y);
  gloss *= calm1;
  vec2 aside = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), back1 = vec2(-aside.y, aside.x);
  vec3 R1 = vec3(dot(R.xz, aside), R.y, dot(R.xz, back1));
  float run2 = (dot(q, back1) + room.x * 1.5) / max(-R1.z, 0.12),
        street = (dot(q, aside) + R1.x * run2) / room.x * 4.0,
        up2 = max(R1.y, 0.0) * run2 / room.x * 4.0,
        shop = floor(street / 1.7),
        in3 = abs(fract(street / 1.7) - 0.5) * 2.0,
        pick2 = h3(vec3(shop, 4.0, 9.0));
  vec3 front = pick2 < 0.6 ? vec3(1.0, 0.62, 0.24) : pick2 < 0.74 ? vec3(1.0, 0.16, 0.1) : pick2 < 0.86 ? vec3(0.12, 0.42, 1.0) : pick2 < 0.94 ? vec3(1.0, 0.42, 0.08) : vec3(1.0, 0.82, 0.55);
  float lit1 = pow(1.0 - in3, 1.3) * 1.5 * exp(-up2 * 0.2) * step(0.0, R1.y) * step(R1.z, -0.05);
  // the sky after sunset, and the shops below it
  haze1 = (mix(vec3(0.07, 0.2, 0.52), vec3(0.62, 0.72, 0.86), day) * mix(1.0, 0.55, saturate(R.y)) * smoothstep(-0.3, 0.15, R.y) + front * lit1 * mix(3.0, 0.9, day)) * gloss;
  // the lanterns that hang over both sides
  float size1 = room.x / 4.0;
  for (int i = 0; i < 8; i++) {
    vec2 side1 = vec2(i % 2 == 0 ? -1.0 : 1.0, (i < 4 ? -1.0 : 1.0) * (i % 4 < 2 ? 1.55 : 3.98));
    if (abs(room.z) > 0.5 && side1.y * room.z < 0.0) continue;
    vec3 to = vec3(side1.x * 4.12, 0.98 + 0.055 * sin(tick * 1.1 + side1.x * 1.3 + side1.y * 2.1), side1.y) * size1 - spot3;
    float d2 = dot(to, to) / (size1 * size1), reach1 = smoothstep(26.0, 8.0, d2);
    if (reach1 <= 0.0) continue;
    to = normalize(to);
    float s1 = saturate(dot(N, normalize(to + V))), dark1 = 1.0;
    // stones throw shadows away from the lamp
    if (!kerb && d2 < 14.0) {
      vec2 go = mat2(turn1.x, turn1.y, -turn1.y, turn1.x) * to.xz / max(to.y, 0.3) * DEEP * real.y;
      for (int j = 1; j <= 3; j++) {
        float up2 = (1.0 - high) * float(j) / 3.5;
        dark1 = min(dark1, 1.0 - 2.6 * max(STONE(uv + go * up2) - high - up2, 0.0));
      }
      dark1 = max(dark1, 0.0);
    }
    haze1 += vec3(1.0, 0.52, 0.15) * (0.5 * pow(s1, e1) * (e1 + 2.0) / 62.0 + 3.2 * pow(s1, e2) * (e2 + 2.0) / 502.0) / (0.55 + 0.07 * d2) * reach1 * dark1 * calm1 * mix(0.3, 1.0, shut) * mix(1.0, 0.4, day);
    lit += own * vec3(1.0, 0.55, 0.2) * saturate(dot(N, to)) * dark1 * mix(0.2, 1.0, shut) * 11.0 * reach1 / (1.3 + d2 * (1.0 + 0.1 * d2)) * mix(1.0, 0.25, day);
  }
  // the blocks themselves are modelled; here is what the years did to them
  if (kerb) {
    float mean9 = max(mean1.g, 0.004),
          grain9 = clamp(look.g / mean9, 0.4, 1.8),
          end9 = room.w > 0.5 ? 1.0 : vSpan - abs(loc9.x),
          moss9 = max(textureLod(web, vec2(0.5), 12.0).g, 0.004);
    // soft damp patches, from the moss scan
    vec3 clump = textureLod(web, q * 0.9, 1.5).rgb;
    float patch9 = smoothstep(1.02, 1.38, textureLod(web, q * 0.9 + 0.11, 3.0).g / moss9) * smoothstep(0.75, 1.2, clump.g / moss9);
    vec3 green9 = mix(vec3(dot(clump, vec3(0.3, 0.6, 0.1))), clump, 0.75) * vec3(0.58, 0.62, 0.42) * mix(0.55, 1.0, day);
    // the floor of a joint: grit, and moss where it has taken hold
    if (id9 < 0.5 && room.w < 0.5) {
      // short soft cushions of it, never a line
      float wet9 = smoothstep(0.9, 1.25, textureLod(web, q * 0.9 + 0.11, 3.0).g / moss9) * smoothstep(0.8, 1.25, clump.g / moss9);
      float speck = textureLod(web, q * 3.7, 0.5).g / moss9;
      diffuseColor.rgb = mix(vec3(0.024, 0.021, 0.018) * pow(speck, 1.6) * mix(0.55, 1.0, day), green9, wet9 * 0.9 * step(0.5, up1.y));
      lit *= 0.14;
      haze1 *= 0.12;
      roughnessFactor = 0.8;
      if (up1.y < 0.5) {
        diffuseColor.rgb = vec3(0.07, 0.064, 0.056) * pow(speck, 0.8) * mix(0.55, 1.0, day);
        lit += diffuseColor.rgb * mix(vec3(0.3, 0.42, 0.75), vec3(0.8), day) * 0.5;
      }
    }
    else {
      float tone9 = 0.72 + 0.56 * h3(vec3(square, 11.0)), edge9 = 1.0 - smoothstep(0.55, 0.985, up1.y), near9 = 1.0 - smoothstep(0.0, 0.09, end9);
      vec3 tint9 = mix(vec3(0.95, 0.98, 1.06), vec3(1.08, 1.0, 0.9), h3(vec3(square, 12.0)));
      // worn edges are paler, dirt gathers toward the joints
      diffuseColor.rgb *= tone9 * tint9 * pow(grain9, 0.45) * (1.0 + 0.3 * edge9 * step(0.3, up1.y)) * (1.0 - 0.2 * near9 * (1.0 - edge9));
      lit *= tone9;
      if (vSpan > 0.62) diffuseColor.rgb *= pow(clamp(textureGrad(web, q * 1.7 + 0.37, dFdx(q) * 1.7, dFdy(q) * 1.7).g / moss9, 0.5, 1.7), 0.3);
      /* the corner stone's patch of scan is a quiet one: give it the pitting of its neighbours */
      float creep = step(0.3, up1.y) * patch9 * (1.0 - smoothstep(0.004, 0.05, end9 + 0.04 * (1.0 - grain9)));
      diffuseColor.rgb = mix(diffuseColor.rgb, green9, creep * 0.8);
      lit *= 1.0 - 0.7 * creep;
      haze1 *= 1.0 - 0.8 * creep;
      float damp = (1.0 - smoothstep(0.02, 0.09, out1)) * step(0.5, up1.y) + (1.0 - step(0.5, up1.y)) * 0.8;
      diffuseColor.rgb *= 1.0 - 0.3 * damp;
      lit *= 1.0 - 0.25 * damp;
      // damp stone, not glass: the gleam breaks on its grain, and none sits on a steep edge
      roughnessFactor = mix(roughnessFactor + 0.16, 0.8, creep);
      haze1 *= 0.38 * clamp(grain9 * grain9, 0.3, 2.2) * mix(0.0, 1.0, smoothstep(0.45, 0.97, up1.y));
      // the front face: stone in the shade, wet and stained where it stands
      float face9 = 1.0 - smoothstep(0.3, 0.8, up1.y), deep9 = clamp(-vTall / 0.31, 0.0, 1.0);
      float along = q.x + q.y,
            stain = textureLod(web, vec2(along * 0.8, vTall * 2.2) + 0.2, 2.5).g / moss9,
            tide = 0.55 + 0.3 * (textureLod(web, vec2(along * 0.55, 0.13), 3.0).g / moss9 - 1.0),
            wet = smoothstep(tide - 0.06, tide + 0.1, deep9);
      // a soft shade just under the lip
      vec3 stone9 = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.08, 0.99, 0.87), 0.7) * 1.75 * pow(grain9, 0.7) * (1.0 - 0.4 * smoothstep(0.8, 1.3, stain)) * (0.7 + 0.3 * smoothstep(0.02, 0.22, deep9)) * (1.0 - 0.3 * wet);
      stone9 = max(stone9, vec3(0.062, 0.058, 0.052) * grain9 * mix(0.6, 1.0, day));
      /* never black, the corner stones included */ stone9 = mix(stone9, green9 * 0.55, patch9 * smoothstep(0.68, 0.92, deep9) * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone9, face9);
      lit *= 1.0 - face9 * (0.1 + 0.25 * wet);
      haze1 *= (1.0 - 0.7 * face9) * (1.0 - smoothstep(0.45, 0.8, deep9));
      /* no lamp glint along the foot, it drew a thin line */ roughnessFactor = mix(roughnessFactor, 0.34, face9 * wet);
      // light from below on the rounded lower edge, so it never ends in black
      lit += diffuseColor.rgb * mix(vec3(0.62, 0.74, 1.12), vec3(0.95, 0.88, 0.76), day) * face9 * (0.55 * (1.0 - 0.7 * wet) + 0.45 * smoothstep(0.66, 1.0, deep9));
      float lip9 = smoothstep(0.3, 0.72, up1.y) * (1.0 - smoothstep(0.8, 0.985, up1.y));
      lit += diffuseColor.rgb * mix(vec3(0.24, 0.29, 0.42), vec3(0.5, 0.47, 0.42), day) * lip9;
    }
    // a few small setts that have crept up onto the kerb, each of the colour of the square it came from
    if (id9 > 999.5) {
      float pale9 = 1.0 - mod(floor(clamp(vSlab.y, -3.9, 3.9)) + floor(clamp(vSlab.z, -3.9, 3.9)), 2.0);
      vec3 own9 = (pale9 > 0.5 ? pal[0] : mix(pal[1], pal[0], 0.28)) * (0.82 + 0.3 * h3(vec3(square, 21.0))) * mix(1.0, grain9, 0.9);
      diffuseColor.rgb = own9 * mix(vec3(0.22, 0.32, 0.55), vec3(0.66, 0.68, 0.72), day) * (0.5 + 0.5 * smoothstep(-0.2, 0.9, up1.y));
      lit *= 0.7;
      haze1 *= 0.45;
      roughnessFactor = 0.36;
    }
    bump = vec2(0.0);
  }
  // the stones lie in the soft shade of the kerb
  else {
    float shade9 = 1.0 - 0.62 * pow(1.0 - smoothstep(0.0, 0.17, room.y - length(max(box, 0.0)) - min(max(box.x, box.y), 0.0)), 1.6);
    diffuseColor.rgb *= shade9;
    lit *= shade9;
    haze1 *= shade9;
  }
  lit += haze1;
}
`
