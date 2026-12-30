// AMD FidelityFX Super Resolution 1 (FSR 1): a small picture drawn by the game is made big again on a second canvas.
// Ported from AMD's ffx_fsr1.h, FsrEasuF (edge adaptive upscale) and FsrRcasF (contrast adaptive sharpen), floating point path.
// Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved. MIT licence:
// https://github.com/GPUOpen-Effects/FidelityFX-FSR
// The only change is the texture gather: WebGL 2 has none, so the four texels are read one by one.

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0); gl_Position = vec4(p, 0.0, 1.0); }`

const EASU = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform vec4 con0, con1, con2, con3;
out vec4 color;
ivec2 size1;
vec3 at(ivec2 i) { return texelFetch(tex, clamp(i, ivec2(0), size1 - 1), 0).rgb; }
// the four texels around the point p, in the order of a gather: (0,1) (1,1) (1,0) (0,0)
void quad(vec2 p, out vec3 x, out vec3 y, out vec3 z, out vec3 w) {
  ivec2 i = ivec2(floor(p * vec2(size1) + 0.5)) - 1;
  x = at(i + ivec2(0, 1)); y = at(i + ivec2(1, 1)); z = at(i + ivec2(1, 0)); w = at(i);
}
float luma2(vec3 c) { return c.b * 0.5 + (c.r * 0.5 + c.g); }
void tap(inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
  vec2 v = vec2(off.x * dir.x + off.y * dir.y, off.x * -dir.y + off.y * dir.x);
  v *= len;
  float d2 = min(v.x * v.x + v.y * v.y, clp);
  float wB = 2.0 / 5.0 * d2 - 1.0, wA = lob * d2 - 1.0;
  wB *= wB; wA *= wA;
  wB = 25.0 / 16.0 * wB - (25.0 / 16.0 - 1.0);
  float w = wB * wA;
  aC += c * w; aW += w;
}
void set1(inout vec2 dir, inout float len, vec2 pp, float w, float lA, float lB, float lC, float lD, float lE) {
  float dc = lD - lC, cb = lC - lB, lenX = max(abs(dc), abs(cb));
  lenX = 1.0 / max(lenX, 1e-9);
  float dirX = lD - lB;
  dir.x += dirX * w;
  lenX = clamp(abs(dirX) * lenX, 0.0, 1.0);
  lenX *= lenX;
  len += lenX * w;
  float ec = lE - lC, ca = lC - lA, lenY = max(abs(ec), abs(ca));
  lenY = 1.0 / max(lenY, 1e-9);
  float dirY = lE - lA;
  dir.y += dirY * w;
  lenY = clamp(abs(dirY) * lenY, 0.0, 1.0);
  lenY *= lenY;
  len += lenY * w;
}
void main() {
  size1 = textureSize(tex, 0);
  vec2 pp = floor(gl_FragCoord.xy) * con0.xy + con0.zw, fp = floor(pp);
  pp -= fp;
  vec2 p0 = fp * con1.xy + con1.zw, p1 = p0 + con2.xy, p2 = p0 + con2.zw, p3 = p0 + con3.xy;
  vec3 b, c, i, j, f, e, k, l, h, g, o, n, u;
  quad(p0, b, c, u, u);
  quad(p1, i, j, f, e);
  quad(p2, k, l, h, g);
  quad(p3, u, u, o, n);
  float bL = luma2(b), cL = luma2(c), iL = luma2(i), jL = luma2(j), fL = luma2(f), eL = luma2(e), kL = luma2(k), lL = luma2(l), hL = luma2(h), gL = luma2(g), oL = luma2(o), nL = luma2(n);
  vec2 dir = vec2(0.0);
  float len = 0.0;
  set1(dir, len, pp, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
  set1(dir, len, pp, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
  set1(dir, len, pp, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
  set1(dir, len, pp, pp.x * pp.y, gL, jL, kL, lL, oL);
  vec2 dir2 = dir * dir;
  float dirR = dir2.x + dir2.y;
  bool zro = dirR < 1.0 / 32768.0;
  dirR = inversesqrt(max(dirR, 1e-9));
  dirR = zro ? 1.0 : dirR;
  dir.x = zro ? 1.0 : dir.x;
  dir *= dirR;
  len = len * 0.5;
  len *= len;
  float stretch = (dir.x * dir.x + dir.y * dir.y) / max(max(abs(dir.x), abs(dir.y)), 1e-9);
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  float lob = 0.5 + ((1.0 / 4.0 - 0.04) - 0.5) * len, clp = 1.0 / lob;
  vec3 min4 = min(min(min(f, g), j), k), max4 = max(max(max(f, g), j), k);
  vec3 aC = vec3(0.0);
  float aW = 0.0;
  tap(aC, aW, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, b);
  tap(aC, aW, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, c);
  tap(aC, aW, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, i);
  tap(aC, aW, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, j);
  tap(aC, aW, vec2(0.0, 0.0) - pp, dir, len2, lob, clp, f);
  tap(aC, aW, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, e);
  tap(aC, aW, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, k);
  tap(aC, aW, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, l);
  tap(aC, aW, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, h);
  tap(aC, aW, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, g);
  tap(aC, aW, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, o);
  tap(aC, aW, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, n);
  color = vec4(min(max4, max(min4, aC / aW)), 1.0);
}`

const RCAS = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform float sharp;
out vec4 color;
vec3 at(ivec2 i) { return texelFetch(tex, clamp(i, ivec2(0), textureSize(tex, 0) - 1), 0).rgb; }
float luma2(vec3 c) { return c.b * 0.5 + (c.r * 0.5 + c.g); }
void main() {
  ivec2 sp = ivec2(gl_FragCoord.xy);
  vec3 b = at(sp + ivec2(0, -1)), d = at(sp + ivec2(-1, 0)), e = at(sp), f = at(sp + ivec2(1, 0)), h = at(sp + ivec2(0, 1));
  float bL = luma2(b), dL = luma2(d), eL = luma2(e), fL = luma2(f), hL = luma2(h);
  // noise detection: a grainy picture is not sharpened into more grain
  float nz = 0.25 * bL + 0.25 * dL + 0.25 * fL + 0.25 * hL - eL;
  float spread = max(max(max(bL, dL), max(eL, fL)), hL) - min(min(min(bL, dL), min(eL, fL)), hL);
  nz = clamp(abs(nz) / max(spread, 1e-5), 0.0, 1.0);
  nz = -0.5 * nz + 1.0;
  vec3 mn4 = min(min(min(b, d), f), h), mx4 = max(max(max(b, d), f), h);
  vec2 peakC = vec2(1.0, -4.0);
  vec3 hitMin = min(mn4, e) / max(4.0 * mx4, 1e-5), hitMax = (peakC.x - max(mx4, e)) / min(4.0 * mn4 + peakC.y, -1e-5), lobe3 = max(-hitMin, hitMax);
  float lobe = max(-(0.25 - 1.0 / 16.0), min(max(max(lobe3.r, lobe3.g), lobe3.b), 0.0)) * sharp;
  lobe *= nz;
  float rcpL = 1.0 / (4.0 * lobe + 1.0);
  color = vec4((lobe * b + lobe * d + lobe * h + lobe * f + e) * rcpL, 1.0);
}`

export function createUpscaler(source, sharpness = 0.2) {
  const out = document.createElement('canvas'), gl = out.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl) return null
  out.id = 'upscaled'; out.setAttribute('aria-hidden', 'true'); source.after(out)
  const program = (frag) => {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s }, p = gl.createProgram()
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    return { p, u: name => gl.getUniformLocation(p, name) }
  }
  let easu, rcas
  try { easu = program(EASU); rcas = program(RCAS) } catch (e) { console.warn('upscaler off:', e.message); out.remove(); return null }
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t }
  const from = texture(), mid = texture(), target = gl.createFramebuffer(), vao = gl.createVertexArray()
  let w = 0, h = 0, sw = 0, sh = 0, on = false
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const api = {
    canvas: out,
    get on() { return on },
    // turns the second canvas on or off. Off: the game's own canvas shows, as before
    set(v) { v = !!v; if (v === on) return; on = v; out.style.display = v ? '' : 'none'; source.style.opacity = v ? '0' : '' },
    sharp(stops) { sharpness = stops },
    // the size of the picture the screen gets, in pixels
    size(width, height) { width = Math.max(1, Math.round(width)); height = Math.max(1, Math.round(height)); if (width === w && height === h) return; w = out.width = width; h = out.height = height; gl.bindTexture(gl.TEXTURE_2D, mid); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null) },
    // call right after the game drew into its canvas, in the same frame: that picture is the one made big
    run() {
      if (!on || !w || !source.width) return
      const iw = source.width, ih = source.height
      gl.bindTexture(gl.TEXTURE_2D, from); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.bindVertexArray(vao); gl.viewport(0, 0, w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mid, 0)
      gl.useProgram(easu.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform1i(easu.u('tex'), 0)
      // FsrEasuCon: from an output pixel to a place in the small picture
      gl.uniform4f(easu.u('con0'), iw / w, ih / h, 0.5 * iw / w - 0.5, 0.5 * ih / h - 0.5)
      gl.uniform4f(easu.u('con1'), 1 / iw, 1 / ih, 1 / iw, -1 / ih)
      gl.uniform4f(easu.u('con2'), -1 / iw, 2 / ih, 1 / iw, 2 / ih)
      gl.uniform4f(easu.u('con3'), 0, 4 / ih, 0, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(rcas.p); gl.bindTexture(gl.TEXTURE_2D, mid); gl.uniform1i(rcas.u('tex'), 0); gl.uniform1f(rcas.u('sharp'), 2 ** -sharpness)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
  out.style.display = 'none'
  return api
}
