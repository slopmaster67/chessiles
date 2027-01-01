// Skin 27: the surface of the pearl board. Part of the fragment program built in ../surface.js
export default `
// Black lacquer with mother-of-pearl let into it. Every light square is a plate of shell with a scene engraved, each half of the board facing its own player. Round the field runs the shore of a lake in fine lines of shell.
// Scenes and shore are cut from old Chinese woodcuts (scans/scenes.webp: sixteen scenes, the shore below them; white = a line).
// The shell: thin clear layers that lie a little wavy. Where a wave leans towards the window it lights up, and how thick the layers are gives the colour. The colours are measured from photos of real shells
if (skin == 27) {
  bool rim = deep > 1.5, plate = deep < 0.5, little = room.w > 0.5;
  float k = mix(0.5, 1.0, smoothstep(0.02, 0.7, page.r)), up1 = rim ? clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0) : 1.0,
        px1 = 0.6 * max(length(dFdx(q)), length(dFdy(q))), shell1 = 0.0, ink = 0.0; // how much shell, how much of an engraved line
  bool tall = rim && abs(q.x) > abs(q.y);
  vec2 p = rim ? (tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall)) : q;
  vec3 who = vec3(square, 13.0); // which piece of shell
  if (plate) {
    bool mine = q.y > 0.0;
    vec2 in9 = mine ? q - square : 1.0 - q + square, s9 = mine ? square : -square - 1.0;
    float n9 = mod(floor((s9.x + 8.0) * 0.5) + s9.y * 4.0 + (mine ? 0.0 : 5.0), 16.0);
    vec2 uv9 = (vec2(mod(n9, 4.0), floor(n9 / 4.0)) + 0.012 + 0.976 * in9) * vec2(0.25, 0.22222);
    ink = 0.74 * smoothstep(0.08, 0.8, pow(textureGrad(web, uv9, dFdx(q) * 0.2, dFdy(q) * 0.2).r, 0.4545)); // fine enough to stay quiet under the pieces
    shell1 = 1.0;
  } else if (rim && up1 > 0.9) {
    // the shore runs from the middle of every side to its corner, and back along the next side
    float size1 = little ? 0.62 : 1.0, R1 = max(room.y, 0.05), side1 = 2.0 * (room.x - R1) + 1.5708 * R1, along = contour(q) / side1, across = (outward(q) - (little ? 0.14 : 0.187)) / size1,
          far9 = abs(along - floor(along + 0.5)) * side1 / (size1 * (4.0 - 0.2146 * R1)), w9 = px1 * 0.18, parts = max(1.0, floor(0.75 * side1 / size1 + 0.5));
    vec2 uv9 = vec2(0.002 + 0.996 * far9, 0.88889 + 0.0625 * clamp((across + 0.128) / 0.256, 0.01, 0.99));
    shell1 = max(smoothstep(0.1, 0.72, pow(textureGrad(web, uv9, vec2(w9, 0.0), vec2(0.0, w9)).r, 0.4545)) * step(abs(across), 0.128), smoothstep(-px1, px1, (0.0042 - abs(abs(across) - 0.152)) * size1));
    who = vec3(mod(floor(along * parts + 0.5), 4.0 * parts), 12.0, 29.0);
  }
  vec3 c = vec3(0.021, 0.0185, 0.0175) * (0.7 + 2.5 * dot(texture2D(scan, p * vec2(0.3, 0.55)).rgb, vec3(0.2126, 0.7152, 0.0722))); // lacquer, the wood only just shows
  if (shell1 > 0.0) {
    float turn1 = 6.283 * h3(who), own1 = h3(who + 4.0), part = rim ? 2.2 : 1.0;
    vec2 home1 = vec2(h3(who + 1.0), h3(who + 2.0)) * 3.0;
    mat2 r1 = mat2(cos(turn1), -sin(turn1), sin(turn1), cos(turn1));
    vec3 ray = refract(-V, vec3(0.0, 1.0, 0.0), 0.65), S1 = normalize(vec3(-0.42 + 0.3 * sin(tick * 0.38), 0.8, -0.5 + 0.24 * cos(tick * 0.29))), H1 = normalize(S1 + V), L = vec3(0.0);
    const vec2 LONG = vec2(0.028, 0.072); // the waves are long and narrow, like growth lines
    vec2 at = r1 * p * LONG * part + home1, slide = r1 * ray.xz / max(-ray.y, 0.3) * LONG;
    // pink, peach, cream, lime, green, mint, aqua, sky: measured, and brought to the same brightness
    const vec3 HUES[8] = vec3[8](vec3(1.32, 0.91, 1.01), vec3(1.14, 0.98, 0.75), vec3(1.01, 1.03, 0.71), vec3(0.88, 1.08, 0.69), vec3(0.74, 1.11, 0.75), vec3(0.65, 1.14, 0.9), vec3(0.61, 1.11, 1.09), vec3(0.72, 1.07, 1.25));
    vec2 grown = pow(textureGrad(waves, at * 1.3 + slide * 0.5 + 0.43, vec2(0.02, 0.0), vec2(0.0, 0.02)).rg, vec2(0.4545)) * 2.0 - 1.0;
    // long slow waves, and finer ones a little further down. The light wanders slowly, as if you turned the shell in your hand
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 w = (at + slide * (0.05 + 0.2 * fi)) * (1.0 + 1.4 * fi) + 0.37 * fi,
           lean1 = (pow(textureGrad(waves, w, vec2(max(0.016, length(dFdx(w))), 0.0), vec2(0.0, max(0.016, length(dFdy(w))))).rg, vec2(0.4545)) * 2.0 - 1.0) * r1;
      float face1 = max(dot(normalize(vec3(lean1.x, 1.3, lean1.y)), H1), 0.0), fire1 = pow(face1, 20.0),
            hue1 = 8.0 * fract(own1 + 0.75 * grown.x + 0.35 * grown.y + 0.9 * (1.0 - face1)), h0 = floor(hue1);
      vec3 tint1 = mix(HUES[int(h0) % 8], HUES[(int(h0) + 1) % 8], hue1 - h0);
      L += (i == 0 ? 0.66 : 0.34) * mix(vec3(0.5, 0.49, 0.47), vec3(1.08, 1.07, 1.04), fire1) * mix(vec3(1.0), tint1, 0.3);
    }
    c = mix(c, L, shell1 * (1.0 - 0.9 * ink));
  }
  vec2 tip = plate ? vec2(h3(who + 8.0), h3(who + 9.0)) - 0.5 : vec2(0.0); // no two plates lie perfectly level
  diffuseColor.rgb = c * 0.34;
  lit = c * 0.52 * k * (0.6 + 0.4 * up1) + vec3(1.0, 0.98, 0.96) * sheen(V, tip * 0.05) * up1 * (0.025 + 0.05 * shell1) * k;
  roughnessFactor = mix(0.15, 0.05, shell1);
}
`
