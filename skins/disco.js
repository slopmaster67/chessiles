// Skin 16: the surface of the disco board. Part of the fragment program built in ../surface.js
export default DANCE => `
// an infinity mirror dance floor. Light squares: milky plastic lit from below, colours drift and breathe. Black squares: a mirrored shaft with small lights along its walls, repeated down until they are lost. The square a piece lands on flashes in the colour of the piece
if (skin == 16) {
  float day = smoothstep(0.02, 0.7, page.r);
  vec3 up1 = inverseTransformDirection(normalize(vNormal), viewMatrix);
  bool rim = deep > 1.5, tall = abs(q.x) > abs(q.y);
  // the frame: black plastic, rubbed grey along its edges where feet and hands touch it. The marks are scans
  if (rim) {
    vec2 p = tall ? vec2(q.y, q.x - vTall) : vec2(q.x, q.y - vTall);
    vec3 mark1 = texture2D(scan, p * 0.31 + (tall ? 0.4 : 0.0)).rgb, fine = texture2D(scan, p * 0.83 + 0.2).rgb;
    float curve = smoothstep(0.985, 0.8, up1.y) * smoothstep(0.02, 0.35, up1.y),
          rubbed = smoothstep(0.62, 0.95, curve * 0.72 + mark1.b * 1.5 + 0.35 * fine.r - 0.12),
          scratch = clamp(mark1.r * 1.5 + fine.g * 0.7, 0.0, 1.0);
    diffuseColor.rgb = vec3(0.012, 0.0125, 0.015) + rubbed * vec3(0.12, 0.122, 0.13) + scratch * 0.075 * (0.35 + curve);
    roughnessFactor = clamp(0.24 + 0.5 * mark1.b + 0.3 * rubbed + 0.2 * scratch, 0.1, 0.8);
    // the squares shine onto the frame
    if (room.w < 0.5) {
      float off9 = max(max(abs(q.x), abs(q.y)) - room.x, 0.0);
      lit += texture2D(party, clamp(q, -3.5, 3.5) / 8.0 + 0.5).rgb * exp(-off9 * 4.5) * (0.03 + 0.14 * rubbed + 0.1 * scratch) * mix(1.0, 0.7, day);
    }
  }
  else {
    vec2 in1 = fract(q), far = min(in1, 1.0 - in1), mid = in1 - 0.5;
    float gap = min(far.x, far.y), on1 = deep < 0.5 ? 1.0 : 0.0, turn1 = one > 0.5 ? 1.0 : -1.0;
    if (room.w > 0.5) on1 = 1.0;
    vec2 uv = (one > 0.75 || one < 0.25 ? q.yx : q) * 0.31 * turn1 + vec2(one, h3(vec3(square, 8.0))) * 5.0;
    vec3 mark1 = texture2D(scan, uv).rgb, fine = texture2D(scan, uv * 2.3).rgb;
    float near = exp(-gap * 13.0),
          rubbed = smoothstep(0.5, 0.9, near * 0.62 + mark1.b * 1.45 + 0.3 * fine.r - 0.1) * near,
          scratch = clamp(mark1.r * (2.0 + 2.0 * near) + fine.g * 0.8, 0.0, 1.0),
          seam = smoothstep(0.012, 0.022, gap + 0.006 * (fine.b - 0.3));
    vec2 tile = square + 0.5;
    vec3 wave = vec3(0.0);
    float hit = 0.0;
    ${DANCE}
    // milky plastic over a light: soft and even, brighter where the strips sit along its edges, a clear bright rim
    if (on1 > 0.5) {
      vec3 own = GLOW(HUE(tile));
      if (room.w > 0.5) own = q.x < 0.0 ? (q.y < 0.0 ? vec3(1.0, 0.1, 0.5) : vec3(1.0, 0.62, 0.04)) : (q.y < 0.0 ? vec3(0.06, 0.6, 1.0) : vec3(0.42, 0.16, 1.0));
      float breath = 0.84 + 0.16 * sin(tick * 1.25 + one * 6.283 + dot(tile, vec2(0.7, 0.4)));
      vec3 c = mix(own * breath, wave * 1.3, hit * 0.85);
      float strips = exp(-far.x * 6.0) + exp(-far.y * 6.0),
            even = 0.27 + 0.6 * strips + 0.1 * (0.5 - mid.y) + 0.035 * (n3(vec3(q * 60.0, 2.0)) - 0.5);
      c = mix(pow(c, vec3(1.35)), c, smoothstep(0.2, 1.0, strips));
      // the rim
      lit = c * even * mix(1.0, 1.12, day) + dot(c, vec3(0.33)) * 0.09 * strips;
      lit += (c * 0.55 + 0.1) * smoothstep(0.05, 0.036, gap) * smoothstep(0.018, 0.03, gap);
      lit = lit * (1.0 - 0.45 * rubbed) + scratch * (0.05 + 0.16 * c);
      lit *= seam;
    }
    // a shaft that goes straight down into the board, a mirror at the bottom doubles it again and again. Your look is followed down to the wall it meets, so it lies in the board and only perspective changes it
    else {
      vec2 slope = -V.xz / max(V.y, 0.25);
      slope = mix(vec2(-0.0004), slope, step(0.0004, abs(slope)));
      vec2 wall1 = (sign(slope) * 0.478 - mid) / slope;
      bool sideways = wall1.x < wall1.y;
      float sink = max(min(wall1.x, wall1.y), 0.0);
      vec2 low = mid + slope * sink;
      const float R9 = 0.105;
      float steep = max(sideways ? abs(slope.x) : abs(slope.y), 0.05),
            px = fwidth(q.x),
            px2 = fwidth(q.y),
            row = sink / R9 - 0.45,
            along = (sideways ? low.y : low.x) / 0.956 * 15.0 + 0.5,
            thin = (sideways ? px : px2) / steep / R9,
            wide = (sideways ? px2 : px) * 15.0;
      // how fast the rows are lost in the dark; it swells and sinks slowly
      vec3 own = mix(GLOW(HUE(tile)), wave * 1.5, hit * 0.85), pale9 = mix(own, vec3(0.75, 0.8, 0.9) * (0.4 + 0.6 * dot(own, vec3(0.33))), 0.3);
      vec2 dot1 = vec2(fract(along) - 0.5, fract(row) - 0.5);
      float level = max(floor(row), 0.0), lose = 0.3 - 0.07 * sin(tick * 0.55 + one * 6.283);
      vec2 fat = vec2(0.2 + 0.5 * wide, 0.2 + 0.5 * thin);
      float bead = exp(-dot(dot1 / fat, dot1 / fat)) * (0.04 / (fat.x * fat.y)), sharp = 1.0 - smoothstep(0.4, 1.0, max(thin, wide));
      bead = mix(0.126, bead, sharp) * step(0.0, row);
      // the lamps, and a breath of their light on the wall
      lit = pale9 * bead * exp(-level * lose) * 0.95 + own * (0.1 * exp(-sink * 2.4) + 0.12 * exp(-sink * 16.0));
      lit *= mix(1.0, 0.85, day);
      lit = lit * seam + (rubbed * 0.05 + scratch * 0.045) * mix(vec3(0.5, 0.55, 0.7), vec3(1.0), day);
    }
    haze1 = mix(vec3(0.12, 0.13, 0.2), vec3(0.6), day) * (0.02 + 0.5 * pow(1.0 - saturate(V.y), 5.0)) * seam;
    diffuseColor.rgb = vec3(0.006) + (scratch * 0.05 + rubbed * 0.09) * seam;
    lit += haze1;
    roughnessFactor = clamp(0.06 + 0.4 * scratch + 0.45 * rubbed + 0.16 * mark1.b, 0.05, 0.8);
    bump = (step(0.5, in1) * 2.0 - 1.0) * smoothstep(0.034, 0.014, far) * 0.25;
  }
}
`
