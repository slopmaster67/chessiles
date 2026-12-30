// Skin 15: the surface of the lawn board. Part of the fragment program built in ../surface.js
export default `
// a lawn: a scan of real grass with its own height. Walking down the line of sight makes near blades cover what is behind them. Light squares are mown away from you, dark ones towards you
if (skin == 15) {
  const float TALL = 0.085;
  vec2 slide = V.xz / max(V.y, 0.35), px = vec2(length(dFdx(q)), length(dFdy(q)));
  float blur = max(log2(max(px.x, px.y) * real.y * 1024.0), 0.0),
        gust = n3(vec3(q * 0.55 - vec2(tick * 0.42, tick * 0.17), tick * 0.1)) + 0.4 * n3(vec3(q * 1.9 - tick * 0.7, 3.0)) - 0.7,
        level = 1.0,
        h = 0.0;
  vec2 at = q, uv = q;
  float pale = 1.0;
  for (int i = 0; i < 12 && room.w > 0.5; i++) {
    level = 1.0 - float(i) / 12.0;
    at = q + slide * level * TALL;
    vec2 cell = floor(q + 0.0001);
    pale = 1.0 - mod(cell.x + cell.y, 2.0);
    vec2 lean = vec2(0.5 * gust, (pale > 0.5 ? -1.0 : 1.0) * 0.75 + 0.35 * gust);
    uv = (at - lean * level * TALL) * real.y + (pale > 0.5 ? vec2(0.0) : vec2(0.37, 0.61));
    h = textureLod(scan, uv, blur).a;
    if (h >= level) break;
  }
  vec3 look = textureLod(scan, uv, blur).rgb / max(textureLod(scan, vec2(0.5), 12.0).rgb, vec3(0.004));
  vec2 in1 = fract(q);
  float foot = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(q + 4.0), 0.0, 7.0)), 0).r,
        trod = foot * smoothstep(0.47, 0.27, length(in1 - 0.5));
  diffuseColor.rgb = pal[pale > 0.5 ? 0 : 1] * mix(vec3(1.0), look, 0.4) * (0.34 + 0.42 * level) * (0.94 + 0.12 * h3(vec3(square, 5.0))) * (1.0 - 0.5 * trod) * (1.0 + 0.16 * gust);
  // thin blades let some sun through
  if (room.w < 0.5) {
    diffuseColor.rgb = turfground(scan, q, real.y, blur, pal[0], pal[1], foot, 1.0 - smoothstep(0.02, 0.7, page.r));
    level = 0.0;
  }
  diffuseColor.rgb *= mix(vec3(0.34, 0.6, 1.05), vec3(1.0), smoothstep(0.02, 0.7, page.r));
  lit += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * 0.14 * level * smoothstep(0.02, 0.7, page.r);
  bump = (vec2(dFdx(level), -dFdy(level)) * 0.5 + vec2(gust * 0.05, pale > 0.5 ? -0.05 : 0.05)) * step(0.5, room.w);
  roughnessFactor = 0.92;
}
`
