// Skin 7: the surface of the ember board. Part of the fragment program built in ../surface.js
export default `
// cut slabs of honed basalt lying on a lava field that is just going cold. The crust is a scan with its own height: you look down into its folds, and there it still glows
if (skin == 7) {
  bool rim = deep > 1.5, crust = deep > 0.5 && !rim, tall = rim && abs(q.x) > abs(q.y);
  float day = smoothstep(0.02, 0.7, page.r), k = mix(0.62, 1.0, day);
  vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q,
       in1 = fract(q),
       far = min(in1, 1.0 - in1),
       side1 = step(0.5, in1) * 2.0 - 1.0;
  float gap = min(far.x, far.y),
        field = n3(vec3(q * 0.42 + 2.0, tick * 0.05)),
        breath = 0.8 + 0.4 * n3(vec3(q * 1.3, tick * 0.3)),
        hot1 = smoothstep(0.28, 0.68, field) * breath;
  if (crust) {
    const float S = 0.21, DEPTH = 0.2;
    vec2 uv = q * S + 0.13, gx = dFdx(uv), gy = dFdy(uv), go = -V.xz / max(V.y, 0.35) * DEPTH * S;
    vec3 hit = dig(uv, go, gx, gy);
    vec3 t = textureGrad(scan, hit.xy, gx, gy).rgb;
    float shade1 = shaded1(hit.xy, hit.z, vec2(-0.55, -0.5) * DEPTH * S * 1.6, gx, gy);
    vec2 lean1 = leanof(hit.xy, gx, gy, 0.004);
    float heat1 = clamp(smoothstep(0.06, 0.6, t.b) * (0.12 + 1.5 * hot1), 0.0, 1.0), fold = 1.0 - hit.z;
    vec3 magma = mix(vec3(0.32, 0.012, 0.001), vec3(1.0, 0.16, 0.008), smoothstep(0.04, 0.3, heat1));
    magma = mix(magma, vec3(1.0, 0.56, 0.1), smoothstep(0.3, 0.75, heat1));
    magma = mix(magma, vec3(1.0, 0.86, 0.5), smoothstep(0.75, 1.0, heat1));
    // the slabs stand higher and shade it
    diffuseColor.rgb = vec3(0.032, 0.03, 0.031) * (0.5 + 2.2 * t.r) * mix(0.4, 1.0, shade1) * (0.45 + 0.75 * hit.z) * k;
    bump = -clamp(lean1 / 0.004 * S * 0.13, -0.75, 0.75);
    roughnessFactor = 0.42 + 0.2 * fold;
    float shut = smoothstep(0.0, 0.2, gap);
    diffuseColor.rgb *= 0.35 + 0.65 * shut;
    lit = magma * smoothstep(0.02, 0.2, heat1) * (0.3 + 1.2 * heat1) + vec3(1.0, 0.16, 0.015) * 0.16 * hot1 * fold * fold;
  }
  else {
    const float S = 0.36;
    vec2 uv = p * S + (rim ? vec2(0.0) : vec2(h3(vec3(square, 3.0)), h3(vec3(square, 4.0)))), gx = dFdx(p) * S, gy = dFdy(p) * S;
    vec3 mean1 = max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.01));
    float t = textureGrad(scan, uv, gx, gy).g / mean1.g,
          tx = textureGrad(scan, uv + vec2(0.0016, 0.0), gx, gy).g / mean1.g,
          ty = textureGrad(scan, uv + vec2(0.0, 0.0016), gx, gy).g / mean1.g,
          pit = smoothstep(0.75, 0.3, t);
    diffuseColor.rgb = (rim ? vec3(0.04, 0.036, 0.035) : vec3(0.215, 0.188, 0.172)) * (rim ? 1.0 : 0.94 + 0.12 * h3(vec3(square, 5.0))) * mix(1.0, t, 0.55) * k;
    vec2 dent = vec2(tx - t, ty - t);
    if (tall) dent = dent.yx;
    bump = -clamp(dent * 0.22, -0.35, 0.35);
    roughnessFactor = 0.24 + 0.4 * pit;
    if (!rim) {
      bump += side1 * (1.0 - smoothstep(0.0, 0.06, far)) * 0.55;
      lit = vec3(1.0, 0.2, 0.02) * hot1 * (0.3 * exp(-gap * 34.0) + 0.05 * exp(-gap * 9.0)) * mix(1.6, 1.0, day);
    }  else {
      float in2 = room.x - max(abs(q.x), abs(q.y));
      lit = vec3(1.0, 0.2, 0.02) * hot1 * 0.16 * exp(in2 * 16.0) * mix(1.6, 1.0, day);
    }
  }
}
`
