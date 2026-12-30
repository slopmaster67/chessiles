// Skin 6: the surface of the frost board. Part of the fragment program built in ../surface.js
export default `
// a frozen lake: squares of clear ice between squares of fresh snow
if (skin == 6) {
  vec3 own = diffuseColor.rgb, ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.76);
  vec2 dive = ray.xz / max(-ray.y, 0.3);
  bool rim = deep > 1.5;
  float day = mix(0.4, 1.0, smoothstep(0.02, 0.7, page.r));
  vec2 in1 = fract(q);
  vec2 open1 = inner(square, in1);
  float gap = rim ? 1.0 : min(open1.x, open1.y), flat1 = rim ? inverseTransformDirection(normalize(vNormal), viewMatrix).y : 1.0;
  vec2 slide = V.xz / max(V.y, 0.35), at = q;
  vec2 home = rim ? vec2(0.0) : square;
  float mine = deep < 0.5 || rim ? 1.0 : -1.0, blur = max(log2(max(length(dFdx(q)), length(dFdy(q))) * 256.0) + 0.5, 1.0), high = 0.0, shut = 0.0;
  const vec2 SUN = vec2(-0.42, 0.37);
  // walk down along the line of sight until it meets the snow, so near lumps really cover what is behind them
  if (flat1 > 0.97) {
    float before = DEEP, gone = 0.0, h = 0.0, level = DEEP;
    for (int i = 1; i <= 12; i++) {
      level = DEEP * (1.0 - float(i) / 12.0);
      h = heap(q + slide * level, home, mine, blur);
      if (h > level) {
        float k = (before - gone) / max(before - gone + h - level, 1e-4);
        high = mix(before, level, k);
        break;
      }
      before = level;
      gone = h;
    }
    if (high < 0.012) high = 0.0;
    at = q + slide * high;
    // does a lump stand between here and the sun
    for (int i = 1; i <= 5; i++) {
      float up = DEEP * float(i) / 5.0;
      shut = max(shut, (heap(at + SUN * 1.5 * up, home, mine, blur) - high - up * 0.8) / 0.035);
    }
    shut = clamp(shut, 0.0, 1.0);
  }
  // ice also lies under the rims of the snow squares
  if (deep < 0.5) own = vec3(0.028, 0.212, 0.423);
  // snow: white in the sun, sky blue away from it. Its whole form is the scan, nothing is drawn on
  if (high > 0.0) {
    float e = 0.018, h0 = heap(at, home, mine, blur);
    vec2 rise = vec2(heap(at + vec2(e, 0.0), home, mine, blur) - h0, heap(at + vec2(0.0, e), home, mine, blur) - h0) / e;
    vec2 broad = vec2(heap(at + vec2(0.05, 0.0), home, mine, blur + 2.5) - heap(at - vec2(0.05, 0.0), home, mine, blur + 2.5), heap(at + vec2(0.0, 0.05), home, mine, blur + 2.5) - heap(at - vec2(0.0, 0.05), home, mine, blur + 2.5)) / 0.1;
    rise = mix(rise, broad, 0.45);
    float facing = (1.0 - 1.7 * dot(rise, SUN)) / sqrt(1.0 + dot(rise, rise)),
          low = smoothstep(0.55, 0.15, high / DEEP),
          sky = clamp(clamp((1.18 - facing) * 0.85, 0.0, 0.8) + shut * 0.22 + smoothstep(0.75, 0.3, high / DEEP) * 0.3, 0.0, 1.0);
    // what went in comes out bluer, most of all where the snow is thin
    diffuseColor.rgb = sky < 0.4 ? mix(vec3(0.62, 0.63, 0.635), vec3(0.5, 0.6, 0.73), sky / 0.4) : mix(vec3(0.5, 0.6, 0.73), vec3(0.3, 0.46, 0.7), (sky - 0.4) / 0.6);
    lit = vec3(0.16, 0.42, 0.62) * (0.16 * low + 0.05 * sky) * day + vec3(0.02, 0.05, 0.11) * (1.0 - day);
    // two or three stray crystals on a square
    vec2 w = at * 7.0, g = floor(w);
    float star = step(0.945, h3(vec3(g, 2.0))) * smoothstep(0.14, 0.08, distance(fract(w), 0.2 + 0.6 * vec2(h3(vec3(g, 3.0)), h3(vec3(g, 4.0))))) * (0.6 + 0.4 * pow(0.5 + 0.5 * sin(23.0 * dot(V, leaning(h3(vec3(g, 5.0)) * 70.0))), 3.0));
    lit += star * vec3(1.3, 1.45, 1.6) * day;
    // light goes through the thin rim and comes out blue
    roughnessFactor = 0.9;
    bump = -rise * 0.22;
  }
  // ice: the same cracks read again and again further down the line of sight, so every crack is a wall that goes down into it
  else {
    bool tall = rim && abs(q.x) > abs(q.y);
    vec2 p = (rim ? (tall ? vec2(q.x - vTall, q.y) : vec2(q.x, q.y - vTall)) : q) + 9.3, dx = dFdx(p), dy = dFdy(p);
    float K = rim ? 0.095 : 0.17;
    vec3 skin1 = frozen(p * K, dx * K, dy * K);
    vec2 soft = vec2(0.022, 0.0);
    float top = frozen(p * K, dx * K * 0.6, dy * K * 0.6).g,
          blurred = frozen(p * K, soft, soft.yx).g,
          under = frozen((p + dive * 0.2) * K * 1.3 + 0.4, dx * 0.35, dy * 0.35).g,
          open = 1.0;
    vec3 black = own * vec3(0.05, 0.1, 0.17),
         deepBlue = own * vec3(0.3, 0.62, 0.8),
         cyan = own * vec3(1.9, 2.3, 1.9) + vec3(0.01, 0.06, 0.08),
         pale = vec3(0.8, 0.94, 1.0),
         walls = vec3(0.0);
    float plate = smoothstep(0.3, 0.62, blurred) * 0.65 + smoothstep(0.3, 0.75, under) * 0.35,
          shine = smoothstep(0.62, 0.95, top * 0.75 + under * 0.25);
    // a crack is white at the surface, then cyan, then blue, then gone in the black
    for (int i = 0; i < 10; i++) {
      float t = float(i) / 9.0, c = smoothstep(0.32, 0.52, sqrt(textureLod(scan, (p + dive * 0.17 * t) * K * 1.25, 1.8).r)) * mix(0.5, 0.16, t);
      walls += open * c * (t < 0.5 ? mix(pale, cyan, t * 2.0) : mix(cyan, deepBlue, t * 2.0 - 1.0));
      open *= 1.0 - c;
    }
    // few clean steps of colour
    diffuseColor.rgb = mix(black, deepBlue, smoothstep(0.12, 0.7, plate));
    diffuseColor.rgb = mix(diffuseColor.rgb, cyan, smoothstep(0.62, 1.0, plate) * 0.6 + shine * 0.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, pale, smoothstep(0.1, 0.2, top - blurred) * 0.7);
    // light that went into the ice and comes back out at the cracks
    diffuseColor.rgb = diffuseColor.rgb * open + walls;
    lit = vec3(0.01, 0.14, 0.2) * (smoothstep(0.45, 0.85, blurred) + 0.5 * smoothstep(0.5, 0.9, under)) * mix(0.8, 1.0, day);
    float edge1 = gap;
    if (rim) {
      vec2 box = abs(q) - (room.x - room.y);
      edge1 = 0.3 - 0.27 * smoothstep(0.99, 0.8, flat1) * smoothstep(0.1, 0.5, flat1);
      diffuseColor.rgb *= 0.62;
      lit *= 0.6;
    }
    // frost creeps in from the snow around it
    float frost = smoothstep(0.42, 0.95, exp(-edge1 * 11.0) * (rim ? 0.95 : 0.45) + (skin1.g - 0.42) * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 0.99) * mix(0.35, 1.0, day), frost * 0.72);
    lit *= 1.0 - 0.7 * frost;
    roughnessFactor = mix(0.05, 0.75, frost);
    vec2 r1 = p * 0.42, r2 = mat2(0.54, 0.84, -0.84, 0.54) * p * 0.71 + 0.3;
    const float E = 0.0016;
    float a0 = textureGrad(scan, r1, dx * 0.34, dy * 0.34).a,
          b0 = textureGrad(scan, r2, dx * 0.57, dy * 0.57).a,
          worn = smoothstep(0.44, 0.74, sqrt(textureLod(scan, p * 0.115 + 0.55, 4.0).g)),
          near = rim ? 0.0 : exp(-gap * 11.0),
          wear = clamp(0.1 + 0.25 * worn + 0.6 * near, 0.0, 1.0);
    float dense = textureLod(scan, r1 * 1.7, 3.5).a,
          rasp = clamp((a0 + 0.7 * b0) * wear, 0.0, 1.0),
          haze = clamp((worn * 0.12 + near * 0.6) * (0.3 + 1.4 * dense), 0.0, 0.42);
    vec2 groove = vec2(textureGrad(scan, r1 + vec2(E, 0.0), dx * 0.34, dy * 0.34).a, textureGrad(scan, r1 + vec2(0.0, E), dx * 0.34, dy * 0.34).a) - a0;
    bump = -groove * 0.9 * wear;
    // thin wear stays blue, so nothing turns grey
    float white = clamp(haze + rasp * 0.5, 0.0, 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.1, 0.5, 0.85), vec3(0.72, 0.88, 0.97), smoothstep(0.0, 0.45, white)) * mix(0.65, 1.0, day), white);
    lit *= 1.0 - 0.6 * haze;
    roughnessFactor = clamp(max(roughnessFactor, 0.06 + haze * 0.75 + rasp * 0.25), 0.0, 1.0);
#ifdef USE_ENVMAP
    // the light of the room in the ice
    vec3 upward = rim ? normalize(vNormal) : normalize((viewMatrix * vec4(bump.x * 0.6, 1.0, bump.y * 0.6, 0.0)).xyz);
    float side = 1.0 - saturate(dot(upward, normalize(vViewPosition)));
    lit += getIBLRadiance(normalize(vViewPosition), upward, roughnessFactor) * vec3(0.25, 0.7, 1.0) * (0.03 + 0.5 * side * side) * (1.0 - 0.7 * haze);
#endif
    // the snow shades the ice next to it
    {
      vec2 box = abs(q);
      float line = abs(max(box.x, box.y) - room.x);
      diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.02, 0.006, line);
    }
    diffuseColor.rgb *= 1.0 - 0.5 * shut;
    lit *= 1.0 - 0.5 * shut;
  }
}
`
