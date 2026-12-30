// Skin 10: the surface of the glass board. Part of the fragment program built in ../surface.js
export default `
// (night look picked by the owner, 29 December: leave it) clear glass, not paint: you see the floor below through it, with the real shadows of the pieces lying down there and not on the glass. Half of the tiles are lightly etched
if (skin == 10) {
  vec3 tint = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.66);
  float etched = deep < 0.5 ? 1.0 : 0.0, shade = 0.0, day = smoothstep(0.02, 0.7, page.r);
  vec3 back = page;
  // what the glass mirrors: no picture, just one big soft light high up behind the board. Each point looks up at it from its own angle, so it falls off across the glass and moves a little with the camera
  vec2 aside = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), above = q - V.xz / max(V.y, 0.3) * 9.0;
  above = vec2(dot(above, aside), dot(above, vec2(-aside.y, aside.x)));
  float glow = room.w > 0.5 ? 0.55 : exp(-dot((above - vec2(-6.0, -15.0)) * vec2(0.062, 0.088), (above - vec2(-6.0, -15.0)) * vec2(0.062, 0.088)));
  {
    vec2 mid = (q - V.xz / max(V.y, 0.3) * 0.7) * 0.19;
    glow = mix(room.w > 0.5 ? 0.55 : 0.34 + 0.5 * exp(-dot(mid, mid)), glow, day);
  }
  vec3 gleam = mix(mix(vec3(0.2, 0.58, 0.6), vec3(0.42, 0.94, 0.88), glow), vec3(1.0), day);
  float sheen = mix(mix(0.02 + 0.045 * glow, 0.03 + 0.11 * glow, etched), glow * glow * 0.46 * mix(1.0, 0.78, etched), day);
#ifdef FLOORSHADE
  // from the spot on the floor back up along the light, to where that light came through the glass
  {
    float low = 0.4, wide = mix(0.075, 0.12, etched), spin = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    vec2 at = q - V.xz / max(V.y, 0.35) * low + vec2(-0.42, 0.37) * low;
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 2.4 + spin, r = sqrt((float(i) + 0.5) / 24.0) * wide * 1.06;
      vec4 c2 = directionalShadowMatrix[0] * vec4(at.x + cos(a) * r, 0.004, at.y + sin(a) * r, 1.0);
      c2.xyz /= c2.w;
      shade += 1.0 - texture2DCompare(directionalShadowMap[0], c2.xy, c2.z + directionalLightShadows[0].shadowBias);
    }
    shade /= 24.0;
  }
#endif
  vec3 through = back * mix(mix(vec3(0.86), vec3(0.84, 0.98, 0.94), day), vec3(1.0), glow) * (1.0 - 0.28 * shade) * mix(vec3(1.0), tint * vec3(0.98, 1.05, 1.03), 0.72) + tint * 0.02;
  through *= mix(mix(vec3(0.34, 0.56, 0.56), vec3(0.72, 0.9, 0.9), etched), vec3(1.0), day);
  // looking into the sheet from the side you see the green of the glass
  if (deep > 1.5) {
    float up = smoothstep(0.0, 0.9, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
    diffuseColor.rgb = vec3(0.0);
    lit = mix(mix(vec3(0.02, 0.17, 0.13), vec3(0.09, 0.42, 0.33), day), mix(through, gleam, sheen * 0.8), up);
    roughnessFactor = 0.06;
    lit += (1.0 - day) * vec3(0.0, 0.012, 0.011);
  }
  else {
    vec2 in1 = fract(q), far = min(in1, 1.0 - in1);
    float grain = n3(vec3(q * 90.0, 1.0)) - 0.5, gap = min(far.x, far.y);
    // the lower edge of the tile, seen through its thickness
    vec2 low = fract(q + ray.xz / -ray.y * 0.13), l2 = min(low, 1.0 - low);
    float below = min(l2.x, l2.y);
    through *= mix(vec3(0.62, 0.85, 0.79), vec3(1.0), smoothstep(0.0, mix(0.03, 0.05, etched), below));
    through *= 1.0 - 0.5 * smoothstep(0.016, 0.004, gap);
    diffuseColor.rgb = mix(vec3(0.5, 0.95, 0.84), vec3(0.9, 1.0, 0.98), day) * etched * mix(0.05, 0.12, day) * (1.0 + 0.15 * grain);
    roughnessFactor = mix(0.03, 0.2, etched);
    haze1 = gleam * sheen;
    lit = mix(through * (1.0 - 0.06 * etched), gleam, sheen) + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 180.0 * day;
    bump = etched * 0.012 * (vec2(grain, n3(vec3(q * 90.0 + 20.0, 1.0)) - 0.5)) + (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.035, 0.0, far) * 0.16;
  }
}
`
