// Skin 11: the surface of the photo board. Part of the fragment program built in ../surface.js
export default `
// a photographed surface, cut and laid like the real thing: every square is its own piece, the frame has mitred corners
if (skin == 11) {
  bool edge = deep > 1.5, poured = real.w < -2.5, slabs = real.w < -0.5 && !poured, tall = edge && abs(q.x) > abs(q.y);
  vec2 p = edge ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q,
       away = edge && slabs ? vec2(h3(vec3(floor(tall ? q.y : q.x), tall ? 1.0 : 2.0, sign(tall ? q.x : q.y))), 0.3) * 5.0 : edge ? vec2(tall ? 0.37 : 0.0, sign(tall ? q.x : q.y) * 0.21) : vec2(one, h3(vec3(square, 8.0))) * 7.0;
  // poured concrete is one piece, not cut
  vec2 spot = p * real.y + (poured ? vec2(0.0) : away);
  // big soft clouds, as a trowel leaves them
  vec3 look = textureGrad(scan, spot, dFdx(p * real.y), dFdy(p * real.y)).rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  if (real.w > 0.5) look = vec3(look.g);
  float cloud = 1.0;
  if (poured && real.w > -3.5) {
    cloud = clamp(textureLod(scan, p * 0.13 + 0.3, 5.0).g / max(textureLod(scan, vec2(0.5), 12.0).g, 0.01), 0.7, 1.3);
    cloud = pow(cloud, 4.5);
    look *= cloud;
  }
  diffuseColor.rgb *= max(mix(vec3(1.0), look, real.x), vec3(0.03));
  roughnessFactor = clamp(real.z + (1.0 - look.g) * 0.12 + (real.w > 0.5 ? 0.0 : (texture2D(grain, q * 0.7).b - 0.5) * 0.16 * fine * uneven), 0.05, 1.0);
  shiny = max(real.w, 0.0);
  // fine varnished wood. Its fibres rise and dip in waves, so bands of it light up and go dark as you look around (after Marschner and others, 2005)
  if (edge && real.w < -0.03 && real.w > -0.09) {
    vec3 N1 = inverseTransformDirection(normalize(vNormal), viewMatrix);
    float run = p.x + (tall ? 40.0 : 0.0),
          wander = n3(vec3(run * 0.8, p.y * 2.0, 7.0)),
          wave1 = n3(vec3(run * 3.1 + wander * 3.0, p.y * 1.3 + wander * 1.5, 2.0)) * 0.7 + n3(vec3(run * 11.0 + wander * 7.0, p.y * 2.6, 5.0)) * 0.3 - 0.5;
    vec3 G1 = normalize((tall ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) + N1 * wave1 * 0.8), v2 = -refract(-V, N1, 0.667);
    float shimmer = 0.0;
    for (int i = 0; i < 2; i++) {
      vec3 L1 = i == 0 ? inverseTransformDirection(directionalLights[0].direction, viewMatrix) : normalize(vec3(6.0, 10.0, -9.0));
      float a1 = asin(clamp(dot(G1, v2), -1.0, 1.0)) + asin(clamp(dot(G1, -refract(-L1, N1, 0.667)), -1.0, 1.0));
      shimmer += exp(-a1 * a1 / 0.045) * saturate(dot(N1, L1)) * (i == 0 ? 0.75 : 0.5);
    }
    diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.08)) * (0.86 + 0.34 * shimmer);
    lit += diffuseColor.rgb * vec3(1.0, 0.86, 0.62) * shimmer * 0.16 * smoothstep(-0.4, 0.7, page.r);
#ifdef USE_ENVMAP
    // clear varnish
    float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)));
    lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.1) * (0.02 + 0.5 * pow(side, 4.0));
#endif
  }
  if (poured) {
    roughnessFactor = clamp(real.z + 0.1 * (1.0 - cloud), 0.08, 0.6);
#ifdef USE_ENVMAP
    // a sealed floor: soft light of the room lies on it
    float side = 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)));
    lit += getIBLRadiance(normalize(vViewPosition), normalize(vNormal), 0.32) * vec3(1.0, 0.98, 0.95) * (0.09 + 0.55 * side * side) * clamp(0.3 + 0.75 * cloud, 0.3, 1.7);
#endif
  }
  if (slabs) {
    vec2 box = abs(q) - (room.x - room.y);
    float out1 = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y,
          along = tall ? q.y : q.x,
          joint = min(abs(along - floor(along + 0.5)), 9.0);
    if (room.x - abs(along) < 0.5) joint = 9.0;
    joint = min(joint, abs(abs(q.x) - abs(q.y)) * 0.7);
    diffuseColor.rgb *= (1.0 - 0.3 * smoothstep(0.013, 0.005, joint));
    shiny = 0.0;
    // no two stones are quite the same
    diffuseColor.rgb *= 0.95 + 0.1 * h3(vec3(floor(along + 0.5), tall ? 1.0 : 2.0, sign(tall ? q.x : q.y) + 5.0));
    float wet = 0.0;
    // splashed by the pool, from a photograph of real splashes: soaked right at the water, then patches, then single drops further out. Around them the stone has drunk some of it: darker, but no longer shiny
    if (real.w < -1.2) {
      vec2 u2 = q * 0.31 + 0.13;
      vec4 thrown = texture2D(waves, u2);
      float off2 = max(out1, 0.0), heavy = smoothstep(0.3, 0.7, n3(vec3(q * 0.7, 3.0))), far2 = 0.16 + 0.36 * heavy;
      // one height for drops and soaked edge together, so near drops melt into the edge like water does
      float level = thrown.r * 0.9 + 0.75 * smoothstep(far2, 0.0, off2) + 0.3 * (thrown.g - 0.4) * smoothstep(0.55, 0.0, off2) - 0.46 - 0.5 * smoothstep(far2 * 0.8, far2 * 1.9, off2) - 1.2 * (1.0 - smoothstep(0.55, 0.92, inverseTransformDirection(normalize(vNormal), viewMatrix).y)),
            w2 = max(fwidth(level), 0.02);
      // splashes show by day. After dark the edge is clean, only the glow of the water lies on it
      float sunny = smoothstep(0.02, 0.7, page.r);
      wet = smoothstep(-w2, w2, level) * sunny;
      float damp1 = smoothstep(-0.34, 0.0, level) * 0.22 * sunny;
      diffuseColor.rgb = mix(diffuseColor.rgb, pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.2)) * vec3(0.8, 0.84, 0.86), max(wet, damp1) * mix(0.35, 1.0, smoothstep(0.02, 0.7, page.r)));
      roughnessFactor = mix(mix(roughnessFactor, 0.4, damp1), mix(0.16, 0.04, smoothstep(0.02, 0.7, page.r)), wet);
      // the water has a round edge that catches the light
      vec2 slope2 = (vec2(texture2D(waves, u2 + vec2(0.008, 0.0)).r, texture2D(waves, u2 + vec2(0.0, 0.008)).r) - thrown.r) * vec2(-1.0, 1.0);
      float brim = wet * smoothstep(0.3, 0.0, level);
      bump += slope2 * brim * mix(0.12, 0.9, smoothstep(0.02, 0.7, page.r));
      lit += wet * vec3(0.75, 0.9, 1.0) * (0.05 + 0.2 * brim * smoothstep(0.05, 0.3, dot(slope2, vec2(-0.7, 0.7)))) * 0.55 * smoothstep(0.02, 0.7, page.r);
#ifdef USE_ENVMAP
      vec3 N2 = normalize(normalize(vNormal) + vec3(bump, 0.0));
      lit += getIBLRadiance(normalize(vViewPosition), N2, 0.08) * wet * mix(0.25, 1.0, smoothstep(0.02, 0.7, page.r)) * (0.05 + 0.6 * pow(1.0 - saturate(dot(N2, normalize(vViewPosition))), 4.0));
#endif
    }
    // round a pool: light from the water plays over the stone, and after dark the lamps in it shine on the edge
    if (real.w < -1.2) {
      float day = smoothstep(0.02, 0.7, page.r),
            off1 = max(out1, 0.0),
            r1 = 1.0 - abs(2.0 * n3(vec3(q * 2.3, tick * 0.35)) - 1.0),
            r2 = 1.0 - abs(2.0 * n3(vec3(q * 3.7 + 9.0, tick * 0.5)) - 1.0),
            play1 = pow(r1 * r2, 4.0) * exp(-off1 * 3.0),
            grey1 = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
      lit += diffuseColor.rgb * play1 * vec3(0.7, 0.8, 0.75) * day + (1.0 - day) * grey1 * vec3(0.05, 0.42, 1.0) * 1.05 * exp(-off1 * 3.8);
      diffuseColor.rgb = mix(mix(vec3(grey1), diffuseColor.rgb, 0.4) * vec3(0.5, 0.52, 0.6), diffuseColor.rgb, day);
    }
  }
  else if (edge) {
    float mitre = abs(q.x) - abs(q.y);
    diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.014, 0.004, abs(mitre));
    // construction plywood: a plain face, its thin layers show on the side, screwed down
    if (real.w < -0.1 && !poured) {
      float side = 1.0 - smoothstep(0.3, 0.65, abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y)),
            ply = (vTall + 0.4) / 0.052,
            odd = mod(floor(ply), 2.0),
            glue = min(fract(ply), 1.0 - fract(ply));
      diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.012, 0.004, abs(q.y));
      diffuseColor.rgb *= mix(1.0, mix(1.06, 0.6, odd) * (1.0 - 0.4 * smoothstep(0.14, 0.02, glue)), side);
      // four screws on every side
      float along = abs(p.x), over = (tall ? abs(q.x) : abs(q.y)) - 4.29 - (room.x - 4.0);
      vec2 head = vec2(abs(along - 3.236) < abs(along - 1.236) ? along - 3.236 : along - 1.236, over);
      float r = length(head), w = fwidth(r), a = 0.4 + 3.0 * h3(vec3(floor(p.x), sign(q)));
      vec2 slot = abs(mat2(cos(a), -sin(a), sin(a), cos(a)) * head);
      r *= 0.7;
      float disc = (1.0 - smoothstep(0.05 - w, 0.05, r)) * (1.0 - side),
            cross1 = (1.0 - smoothstep(0.007, 0.007 + w, min(slot.x, slot.y))) * step(max(slot.x, slot.y), 0.03);
      diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.068, 0.05, r) * (1.0 - side);
      float turn1 = atan(head.y, head.x) - 0.9 + (V.x + V.z) * 0.8,
            streaks = pow(abs(cos(turn1)), 7.0),
            dome = smoothstep(0.05, 0.036, r) * smoothstep(0.0, 0.02, r);
      float lamp1 = dot(diffuseColor.rgb, vec3(0.55));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.205, 0.215) * lamp1 * (1.0 - 0.85 * cross1), disc);
      lit += disc * (1.0 - 0.9 * cross1) * lamp1 * vec3(0.95, 0.98, 1.04) * (0.42 + 1.15 * streaks * dome + 0.6 * smoothstep(0.036, 0.044, r) * smoothstep(-0.2, 0.9, dot(normalize(head + 0.0001), vec2(-0.6, -0.8))));
      shiny = 0.7 * disc;
      roughnessFactor = mix(0.62, 0.22, disc);
      bump += sign(q) * vec2(1.0, -1.0) * sign(mitre) * smoothstep(0.022, 0.0, abs(mitre)) * 0.08;
    }
  }
  else {
    vec2 in1 = fract(q), far = min(in1, 1.0 - in1);
    vec2 cc9 = abs(q) - (room.x - room.y);
    float arc9 = cc9.x > 0.0 && cc9.y > 0.0 ? 1.0 : 0.0, rim9 = room.y - length(max(cc9, 0.0));
    vec2 out9 = arc9 > 0.5 ? normalize(cc9) * sign(q) : vec2(0.0);
    far = mix(far, vec2(9.0), arc9);
    float gap = min(min(far.x, far.y), mix(9.0, rim9, arc9));
    /* the corner arc gets exactly the edge the straight sides have;
    nothing else changes */ diffuseColor.rgb *= (1.0 + 0.1 * vary * (h3(vec3(square, 5.0)) - 0.5)) * (1.0 - (poured ? 0.3 * smoothstep(0.009, 0.003, gap) : 0.5 * smoothstep(0.016, 0.004, gap)));
    if (!poured) bump += (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.02 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16 + out9 * smoothstep(0.035, 0.0, rim9) * 0.16 * arc9;
    if (real.w < -4.5) {
      diffuseColor.rgb *= (1.0 - 0.5 * smoothstep(0.02, 0.007, gap)) * (0.97 + 0.06 * h3(vec3(square, 5.0)));
      vec2 gx = dFdx(p * real.y), gy = dFdy(p * real.y);
      const float E = 0.003;
      float h0 = textureGrad(scan, spot, gx, gy).g;
      vec2 rise = (vec2(textureGrad(scan, spot + vec2(E, 0.0), gx, gy).g, textureGrad(scan, spot + vec2(0.0, E), gx, gy).g) - h0) / E * real.y;
      bump = (vec2(h3(vec3(square, 1.0)), h3(vec3(square, 2.0))) - 0.5) * 0.014 + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.045, 0.004, far) * 0.21 + out9 * smoothstep(0.045, 0.004, rim9) * 0.21 * arc9 - clamp(rise * 0.022, -0.1, 0.1);
    }
    if (inlay.r > 0.0) {
      float w = fwidth(gap), strip = 1.0 - smoothstep(0.018 - w * 0.5, 0.018 + w, gap);
      diffuseColor.rgb = mix(diffuseColor.rgb, inlay, strip);
      shiny = mix(shiny, 1.0, strip);
      roughnessFactor = mix(roughnessFactor, 0.3, strip);
    }
  }
  // metal has nothing bright to mirror from above, so it gets a soft broad light across it
  if (shiny > 0.0) {
    float sheen = q.x * 0.16 - q.y * 0.1;
    lit += diffuseColor.rgb * shiny * (0.3 + 0.3 * exp(-sheen * sheen * 5.0));
  }
}
`
