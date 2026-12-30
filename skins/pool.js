// Skin 3: the surface of the pool board. Part of the fragment program built in ../surface.js
export default `
// a shallow pool: you look down through the surface at tiles on its floor. Depth gives the colour, light draws lines on the floor, foam sits wherever the water touches something
if (skin == 3) {
  vec2 flow = vec2(tick * 0.05, tick * 0.035);
  float e = 0.05,
        w0 = n3(vec3(q * 1.5 + flow, tick * 0.28)),
        wx = n3(vec3((q + vec2(e, 0.0)) * 1.5 + flow, tick * 0.28)),
        wz = n3(vec3((q + vec2(0.0, e)) * 1.5 + flow, tick * 0.28));
  vec2 slope = vec2(w0 - wx, w0 - wz) / e;
  vec3 N = normalize(vec3(slope.x * 0.09, 1.0, slope.y * 0.09)), ray = refract(-V, N, 0.752);
  float depth = 0.618, low = depth / max(-ray.y, 0.2), side = 9.0;
  vec2 wall = vec2(ray.x > 0.0 ? room.x : -room.x, ray.z > 0.0 ? room.x : -room.x);
  if (room.z * ray.z < 0.0) wall.y = 0.0;
  vec2 reach = (wall - q) / (sign(ray.xz) * max(abs(ray.xz), 0.0001));
  side = max(min(reach.x, reach.y), 0.0);
  bool onWall = side < low;
  float far = min(low, side), down = far * -ray.y / depth;
  vec2 at = q + ray.xz * far;
  if (onWall) at -= sign(ray.xz) * 0.003;
  vec2 tile = floor(at);
  float dark = mod(tile.x + tile.y, 2.0);
  vec2 in1 = fract(at), rest = min(in1, 1.0 - in1);
  float line = min(rest.x, rest.y);
  // glazed tiles on the floor and, in the same rows, up the walls. Each lies a hair crooked and has rounded edges, so the light from the left catches it a little differently
  vec3 floor1 = (onWall ? mix(pal[0], pal[1], 0.16 + 0.42 * down) : pal[dark > 0.5 ? 1 : 0] * (0.96 + 0.08 * h3(vec3(tile, 5.0))) * (1.0 - 0.16 * smoothstep(0.03, 0.012, line)));
  float glint = 0.0;
  // hand-made glaze is never quite flat
  {
    vec2 bit = onWall ? vec2((reach.x < reach.y ? at.y : at.x) * 6.0, down * 1.5) : at * 6.0, in2 = fract(bit) - 0.5, a2 = abs(in2);
    float w2 = max(length(fwidth(q)) * 6.0, 0.02), clear = 1.0 - smoothstep(0.25, 0.7, w2), k2 = h3(vec3(floor(bit), 8.0));
    vec2 tilt = (vec2(k2, h3(vec3(floor(bit), 9.0))) - 0.5) * 0.5 + sign(in2) * smoothstep(0.33, 0.48, a2) * 0.85;
    tilt += (vec2(n3(vec3(bit * 1.3, 2.0)), n3(vec3(bit * 1.3, 7.0))) - 0.5) * 0.35;
    float face = dot(tilt, vec2(-0.62, 0.52)), joint = smoothstep(0.45 - w2, 0.485, max(a2.x, a2.y));
    floor1 *= mix(1.0, (0.93 + 0.14 * k2) * (1.0 + 0.34 * face) * (1.0 - 0.2 * joint), clear);
    glint = clear * (1.0 - joint) * pow(saturate(0.55 + face), 6.0);
    floor1 += pal[0] * glint * 0.16;
  }
  // the light of the Zen river: two copies take turns, no repeat to be seen
  vec2 on2 = at + slope * 0.05;
  vec3 web1 = mix(caustic(mat2(0.85, 0.527, -0.527, 0.85) * on2 / 2.05 - vec2(tick * 0.012, 0.0)), caustic(mat2(-0.31, 0.951, -0.951, -0.31) * on2 / 2.63 + vec2(0.37, tick * 0.01)), smoothstep(0.36, 0.64, n3(vec3(on2 * 0.62, 4.0 + tick * 0.05))));
  floor1 = floor1 * mix(vec3(1.0), 0.72 + 0.3 * web1, onWall ? 0.5 : 1.0) + 0.035 * max(web1 - 1.0, 0.0) * dot(pal[0], vec3(0.45));
  // the lamp shines in from one side
  vec2 lamp = at - vec2(0.26, -0.23) * down, stand = fract(lamp) - 0.5;
  float rimShade = max(smoothstep(0.34, 0.14, at.x + room.x), smoothstep(0.3, 0.12, room.x - at.y)),
        under = room.w > 0.5 ? 0.0 : texelFetch(feet, ivec2(clamp(floor(lamp + 4.0), 0.0, 7.0)), 0).r * smoothstep(0.42, 0.24, length(stand));
  floor1 *= 1.0 - (onWall ? 0.0 : 0.3 * max(rimShade, under));
  diffuseColor.rgb = mix(floor1, pal[1] * vec3(0.5, 0.82, 1.0), 0.3 * down + 0.1 * (1.0 - V.y));
  diffuseColor.rgb *= 0.95 + 0.1 * smoothstep(0.35, 0.65, w0);
  vec2 box = abs(q) - (room.x - room.y);
  float edge = -(length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - room.y);
  if (room.z != 0.0) edge = min(edge, abs(q.y));
  float small1 = room.w > 0.5 ? 0.45 : 1.0, // the little picture in the board picker: the foam is thinner, like it is next to eight squares
        shore = (edge + 0.03) / small1;
  if (room.w < 0.5) for (int i = 0; i < 4; i++) {
    vec2 c = floor(q - 0.5) + vec2(i % 2, i / 2);
    if (max(abs(c.x + 0.5), abs(c.y + 0.5)) > 4.0) continue;
    float foot = texelFetch(feet, ivec2(c + 4.0), 0).r, s2 = length(q - c - 0.5) - 0.29 + (1.0 - foot) * 0.8;
    shore = min(shore, s2);
  }
  float rough1 = n3(vec3(q * 5.5 + flow * 3.0, tick * 0.45)) * 0.65 + n3(vec3(q * 11.0 - flow * 4.0, tick * 0.6)) * 0.35,
        breath = 0.5 + 0.5 * sin(tick * 1.1 + n * 5.0);
  float px = length(fwidth(q)) * 0.8 / small1,
        foam = 1.0 - smoothstep(-px, px, shore + (rough1 - 0.5) * 0.13 - 0.068 - 0.038 * breath),
        here = smoothstep(0.34, 0.68, n3(vec3(q * 2.1, tick * 0.3))),
        lace = (1.0 - smoothstep(-px, px, abs(shore - 0.17 - 0.06 * breath + (rough1 - 0.5) * 0.07) - 0.031 * sqrt(here))) * smoothstep(0.0, 0.55, here) * 0.85;
  float white = max(foam, lace);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), white);
  roughnessFactor = mix(0.09, 0.7, max(foam, lace));
  bump = slope * 0.045;
  // a clean ring runs out from where a piece came down
  for (int i = 0; i < 3; i++) if (beats[i].z >= 0.0) {
    float d = distance(q, beats[i].xy),
          x1 = d - 0.3 - beats[i].z * 1.05,
          fade1 = exp(-beats[i].z * 1.9),
          ring1 = smoothstep(0.034 * fade1 + px, 0.034 * fade1 - px, abs(x1 + (rough1 - 0.5) * 0.07)) * smoothstep(0.08, 0.35, fade1) * smoothstep(0.25, 0.6, n3(vec3(q * 2.1, 3.0 + tick * 0.3)) + fade1 * 0.4);
    white = max(white, ring1);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), ring1);
  }
  // after dark lamps in both side walls light the water from inside
  float night = clamp(2.0 - 2.0 * pal[0].g / 0.79, 0.0, 1.0), beam = 0.17, bulb = 0.0, first = floor((at.y - 1.0) * 0.5) * 2.0 + 1.0;
  if (night > 0.01) for (int i = 0; i < 4; i++) {
    float z = first + float(i % 2) * 2.0;
    if (abs(z) > room.x || (room.z != 0.0 && z * at.y < 0.0)) continue;
    vec2 d = at - vec2(i < 2 ? -room.x : room.x, z);
    float r = length(d) + 0.01, ang = atan(d.y, abs(d.x));
    float rays = 0.3 + 1.5 * smoothstep(0.3, 0.8, n3(vec3(ang * 5.5 + float(i) * 7.0, r * 0.3, tick * 0.25)) * 0.6 + n3(vec3(ang * 13.0 + float(i) * 3.0, r * 0.2, tick * 0.4)) * 0.4);
    beam += 1.35 * exp(-r * 0.6) * pow(cos(ang), 1.4) * mix(1.0, rays, smoothstep(0.1, 0.9, r)) + 0.35 * exp(-r * r * 5.0);
    if (onWall && abs(d.x) < 0.02) bulb += smoothstep(0.125, 0.095, length(vec2(d.y, (down - 0.5) * depth)));
  }
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.28, 0.42), night);
  lit += night * (pow(max(floor1, vec3(0.0)), vec3(1.1)) * vec3(0.16, 0.8, 1.25) * beam * 1.45 * (1.0 - 0.7 * white) + vec3(0.0, 0.045, 0.1) * beam * (1.0 - white) + white * vec3(0.1, 0.24, 0.32) * (0.5 + beam) + bulb * vec3(0.75, 0.95, 1.0));
}
`
