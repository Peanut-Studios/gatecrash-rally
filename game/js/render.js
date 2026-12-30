// Draws the race with WebGL2: flat polygons at a low resolution, dithered down to few colours, then scaled up in whole pixels.
import { DS, sample, place } from './track.js';
import { PHRASES, PALETTES, PARTS, CARS } from './data.js';
import { makeRng } from './rng.js';
import { buildWorld, box, quad, tri, rgb, BUCKET } from './world.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const VIEW = 720; // metres drawn ahead

const HEAD = `#version 300 es
precision highp float;`;
const LIGHT = `
uniform vec3 uCam, uSun, uLit, uShade; uniform float uNight;
vec3 lightOf(vec3 n) { float l = max(0., dot(n, uSun)) + .18 * n.y; l = floor(clamp(l, 0., 1.) * 7. + .5) / 7.; return mix(uShade, uLit, l); }`;
const FRAG = `
uniform vec3 uFog, uLampPos, uLampDir, uFlash; uniform vec2 uFogAt; uniform float uNight, uTime;
in vec3 vPos; flat in vec3 vCol; flat in vec3 vL; flat in float vF; in float vDist; out vec4 o;
float bayer(vec2 p) { ivec2 q = ivec2(p) & 3; int i = q.x + q.y * 4; const int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i]) + .5) / 16.; }
vec3 finish(vec3 c, float glow) {
  float b = bayer(gl_FragCoord.xy), f = clamp((vDist - uFogAt.x) / (uFogAt.y - uFogAt.x), 0., 1.); f = f * f * (1. - glow * .5); f = floor(f * 9. + b) / 9.;
  c = mix(c, uFog, f); return floor(c * 23. + b) / 23.;
}
vec3 lamps(vec3 c) { vec3 d = vPos - uLampPos; float a = length(d), k = smoothstep(.72, .97, dot(d / a, uLampDir)) * clamp(1. - a / 95., 0., 1.); return c * (vL + vec3(1.15, 1.05, .8) * floor(k * 5. + bayer(gl_FragCoord.xy) * .8) / 5. * uNight); }`;
const WORLD_V = `${HEAD}${LIGHT}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
uniform mat4 uVP; out vec3 vPos; flat out vec3 vCol; flat out vec3 vL; flat out float vF; out float vDist;
void main() { vPos = aP; vCol = aC.rgb; vF = floor(aC.a * 255. + .5); vL = lightOf(aN); vDist = distance(aP, uCam); gl_Position = uVP * vec4(aP - uCam, 1.); }`;
const WORLD_F = `${HEAD}${FRAG}
void main() {
  vec3 c = vCol; float glow = 0.;
  if (vF == 7.) { if (bayer(gl_FragCoord.xy) > vCol.r) discard; o = vec4(mix(vec3(.10, .08, .16), uFog, clamp(vDist / uFogAt.y, 0., 1.) * .6), 1.); return; }
  if (vF >= 9. && bayer(gl_FragCoord.xy) > (vF - 8.) * .22) discard;
  if (vF == 8. || vF == 2.) glow = 1.; else if (vF == 4.) { c *= mix(.8, 1.15, uNight); glow = uNight; }
  else if (vF == 6.) { vec2 q = floor(vPos.xz / 3.) ; float s = sin(q.x * 1.7 + uTime * 1.3) + sin(q.y * 2.3 - uTime * 1.7 + q.x * .6); c = lamps(c); c += step(1.62, s) * .28 * uFog; }
  else c = lamps(c);
  o = vec4(finish(c, glow), 1.);
}`;
const INST_V = `${HEAD}${LIGHT}
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 iA; layout(location=4) in vec4 iB;
uniform mat4 uVP; uniform float uQ; out vec3 vPos; flat out vec3 vCol; flat out vec3 vL; flat out float vF; out float vDist;
void main() { float s = sin(iA.w), c = cos(iA.w); vec3 p = aP.xyz * uQ * iB.w; p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + iA.xyz; vec3 n = vec3(aN.x * c + aN.z * s, aN.y, aN.z * c - aN.x * s);
  vF = floor(aC.a * 255. + .5); vCol = vF == 1. ? iB.rgb * aC.r : aC.rgb; if (vF == 1.) vF = 0.; if (vF == 4. && uNight > .3) vCol = vec3(1., .82, .45); vPos = p; vL = lightOf(n); vDist = distance(p, uCam); gl_Position = uVP * vec4(p - uCam, 1.); }`;
const CAR_V = `${HEAD}${LIGHT}
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
uniform mat4 uVP, uM; uniform float uQ, uSteer, uSpin, uBrake, uWhite, uDent[8], uBent; uniform vec3 uHub[6], uPaint, uSize; uniform int uLost;
out vec3 vPos, vO;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
// Bodywork gives way where it was hit: eight sides, each with its own depth. The same corner always moves the same way, so nothing tears.
void crumple(inout vec3 p, inout vec3 n, inout float worn) {
  vec2 q = p.xz / uSize.xz; float h = h3(floor(p * 40. + .5)), up = clamp(p.y / uSize.y, 0., 1.), all = 0.; vec2 go = vec2(0.);
  for (int k = 0; k < 8; k++) { float d = uDent[k]; if (d < .02) continue; float a = float(k) * .785398; vec2 z = vec2(-sin(a), cos(a)); float w = smoothstep(.3, 1.05, dot(q, z)) * d; go -= z * w; all += w; }
  if (all < .01) return; all = min(all, 1.3); p.xz += go * vec2(.3, .9) * (.45 + .75 * h); p.y += (h - .62) * all * (.12 + .5 * up); p.x += (h3(p.zyx) - .5) * .16 * all;
  n = normalize(n + (vec3(h3(p), h3(p.yzx), h3(p.zxy)) - .5) * 1.5 * min(all, 1.)); worn = all * (.35 + .65 * h);
} flat out vec3 vCol; flat out vec3 vL; flat out float vF; out float vDist;
void main() {
  vec3 p = aP.xyz * uQ, n = aN; int w = int(aP.w + .5); float worn = 0.;
  if (w > 4) { vec3 h = uHub[w - 1]; p -= h; float s = sin(uSpin * .37), c = cos(uSpin * .37); if (w == 5) { p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); } else { p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); } p += h; }
  if ((w == 0 || w > 4) && uBent > 0.) crumple(p, n, worn);
  if (w > 0 && w < 5) { vec3 h = uHub[w - 1]; p -= h; if ((uLost >> (w - 1) & 1) == 1) p *= 0.; float s = sin(uSpin), c = cos(uSpin); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); if (w > 2) { s = sin(uSteer); c = cos(uSteer); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); } if (uBent > 0.) { float d = uDent[w == 1 ? 5 : w == 2 ? 3 : w == 3 ? 7 : 1] * .32 * sign(h.x); s = sin(d); c = cos(d); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); } p += h; }
  vO = vec3(p.x, p.y, w > 0 ? 9. : p.z); vF = floor(aC.a * 255. + .5); vCol = vF == 1. ? uPaint * aC.r : aC.rgb; if (vF == 3.) vCol = mix(vCol * .75, vec3(1., .25, .12), uBrake); vCol = mix(vCol, vec3(1.), uWhite); if (worn > .3) { vCol = mix(vCol, vec3(.3, .28, .31), min(.75, worn * .8)); if (vF == 1. || vF == 2.) vF = 0.; }
  vec4 q = uM * vec4(p, 1.); vPos = q.xyz; vL = lightOf(normalize(mat3(uM) * n)); vDist = distance(q.xyz, uCam); gl_Position = uVP * vec4(q.xyz - uCam, 1.); }`;
const CAR_F = `${HEAD}${FRAG}
in vec3 vO; uniform vec3 uStripe; uniform float uBrake, uNear;
void main() { if (uNear > 0. && bayer(gl_FragCoord.xy) > (vDist - uNear * .68) / (uNear * .32)) discard; vec3 c = vCol; float glow = 0.; if (vF == 1. && abs(abs(vO.x) - .27) < .15) c = uStripe; if (vF == 2. || (vF == 3. && max(uBrake, uNight * .6) > .5)) glow = 1.; else c = lamps(c); o = vec4(finish(c, glow), 1.); }`;
const SIGN_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; uniform mat4 uVP; uniform vec3 uCam; out vec2 vT; out vec3 vPos; flat out vec3 vCol; flat out vec3 vL; flat out float vF; out float vDist;
void main() { vT = aT.xy; vF = aT.z; vCol = vec3(1.); vL = vec3(1.); vPos = aP; vDist = distance(aP, uCam); gl_Position = uVP * vec4(aP - uCam, 1.); }`;
const SIGN_F = `${HEAD}${FRAG}
in vec2 vT; uniform sampler2D uTex; void main() { if (!gl_FrontFacing) { o = vec4(finish(vec3(.27, .25, .3) * mix(1., .6, uNight), 0.), 1.); return; } vec4 t = texture(uTex, vT); o = vec4(finish(t.rgb * mix(1., .82, uNight * (1. - vF)), .6), 1.); }`;
const SKY_V = `${HEAD}
out vec2 vN; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vN = p; gl_Position = vec4(p, 1., 1.); }`;
const SKY_F = `${HEAD}
in vec2 vN; out vec4 o; uniform mat4 uInv; uniform vec3 uTop, uLow, uSunCol, uSun, uHill, uLand, uSea, uCam; uniform float uNight, uTime, uFloor, uIsSea, uFar;
float bayer(vec2 p) { ivec2 q = ivec2(p) & 3; int i = q.x + q.y * 4; const int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i]) + .5) / 16.; }
float h1(float x) { return fract(sin(x * 91.7) * 4375.5); }
float ridge(float x) { float i = floor(x), f = x - i; return mix(h1(i), h1(i + 1.), f); }
void main() {
  vec4 q = uInv * vec4(vN, 1., 1.); vec3 d = normalize(q.xyz / q.w); float b = bayer(gl_FragCoord.xy), az = atan(d.x, d.z), up = d.y;
  vec3 c = mix(uLow, uTop, floor(pow(clamp(up * 1.9, 0., 1.), .62) * 13. + b) / 13.);
  float s = dot(d, uSun), disc = .9985 - uNight * .0004; c = mix(c, uSunCol, step(.35, uNight) * 0. + clamp(floor((smoothstep(.86, 1., s) * .55) * 6. + b) / 6., 0., 1.)); if (s > disc) c = uSunCol; else if (uNight < .5 && s > disc - .0035) c = mix(c, uSunCol, .7);
  if (uNight > .5 && up > .02) { vec2 g = vec2(az * 60., up * 70.), i = floor(g); float r = h1(i.x * 1.3 + i.y * 57.1); if (r > .965 && length(g - i - .5) < .22 + .1 * sin(uTime * 2. + r * 900.)) c = mix(c, vec3(1., .97, .85), .85); }
  float r1 = ridge(az * 9.) * .075 + ridge(az * 23.) * .025 + .004, r2 = ridge(az * 5.5 + 40.) * .05 + ridge(az * 31.) * .012;
  if (up < r1 && up > -.02) c = mix(uHill, uLow, .62); if (up < r2 && up > -.02) c = mix(uHill, uLow, .34);
  if (up < 0.) { float t = (uFloor - uCam.y) / up; vec2 p = uCam.xz + d.xz * t; float f = clamp(t / uFar, 0., 1.); vec3 g = uLand * (.94 + .1 * step(.5, fract((floor(p.x / 40.) + floor(p.y / 40.)) * .5)));
    if (uIsSea > .5) { vec2 z = floor(p / 3.); float w = sin(z.x * 1.7 + uTime * 1.3) + sin(z.y * 2.3 - uTime * 1.7 + z.x * .6); g = uSea + step(1.62, w) * .28 * uLow; vec3 rf = vec3(d.x, -d.y, d.z); g = mix(g, uSunCol, smoothstep(.985, .999, dot(rf, uSun)) * step(-.3, w)); }
    f = floor(sqrt(f) * f * 9. + b) / 9.; c = mix(g, uLow, clamp(f, 0., 1.)); }
  o = vec4(floor(c * 23. + b) / 23., 1.);
}`;
// Clouds: lumps of flat triangles far out, round the camera. Lit from the sun's side, thin out towards the horizon.
const CLOUD_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform float uTurn; flat out vec3 vN; flat out float vK; out float vUp;
void main() { float s = sin(uTurn), c = cos(uTurn); mat3 m = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 p = m * aP; vN = m * aN; vK = aC.r; vUp = p.y / length(p); gl_Position = uVP * vec4(p, 1.); }`;
const CLOUD_F = `${HEAD}
flat in vec3 vN; flat in float vK; in float vUp; out vec4 o; uniform vec3 uTop, uLow, uSunCol, uSun; uniform float uNight, uCloud;
float bayer(vec2 p) { ivec2 q = ivec2(p) & 3; int i = q.x + q.y * 4; const int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i]) + .5) / 16.; }
void main() { float b = bayer(gl_FragCoord.xy); if (vK + b * .08 > uCloud) discard; vec3 n = normalize(vN); float l = clamp(dot(n, normalize(uSun + vec3(0., .55, 0.))) * .62 + .42, 0., 1.); l = floor(l * 5. + .5) / 5.;
  vec3 day = mix(vec3(1.), uSunCol, .45), lit = mix(day, mix(uTop, uLow, .75) * 1.25 + .05, uNight), dark = mix(mix(uTop, uLow, .62) * .94, uTop * 1.15 + .02, uNight), c = mix(dark, lit, l);
  float h = 1. - smoothstep(.12, .42, vUp); c = mix(c, uLow, floor(h * .7 * 9. + b) / 9.); o = vec4(floor(min(c, 1.) * 23. + b) / 23., 1.); }`;
const BLIT_F = `${HEAD}
in vec2 vN; out vec4 o; uniform sampler2D uTex; uniform vec4 uFx; uniform vec2 uPx;
void main() { vec2 t = vN * .5 + .5; o = vec4(texture(uTex, t).rgb, 1.); vec2 e = abs(vN); float v = max(e.x, e.y); if (uFx.a > 0.) o.rgb = mix(o.rgb, uFx.rgb, uFx.a * smoothstep(.55, 1.1, v)); }`;

// ---------------------------------------------------------------- small matrices (column major)
const mat = () => new Float32Array(16);
function mul4(a, b, o) { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
function invert(m, o) { const a = m, b = []; const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a; b[0] = a00 * a11 - a01 * a10; b[1] = a00 * a12 - a02 * a10; b[2] = a00 * a13 - a03 * a10; b[3] = a01 * a12 - a02 * a11; b[4] = a01 * a13 - a03 * a11; b[5] = a02 * a13 - a03 * a12; b[6] = a20 * a31 - a21 * a30; b[7] = a20 * a32 - a22 * a30; b[8] = a20 * a33 - a23 * a30; b[9] = a21 * a32 - a22 * a31; b[10] = a21 * a33 - a23 * a31; b[11] = a22 * a33 - a23 * a32; const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]); o[0] = (a11 * b[11] - a12 * b[10] + a13 * b[9]) * d; o[1] = (a02 * b[10] - a01 * b[11] - a03 * b[9]) * d; o[2] = (a31 * b[5] - a32 * b[4] + a33 * b[3]) * d; o[3] = (a22 * b[4] - a21 * b[5] - a23 * b[3]) * d; o[4] = (a12 * b[8] - a10 * b[11] - a13 * b[7]) * d; o[5] = (a00 * b[11] - a02 * b[8] + a03 * b[7]) * d; o[6] = (a32 * b[2] - a30 * b[5] - a33 * b[1]) * d; o[7] = (a20 * b[5] - a22 * b[2] + a23 * b[1]) * d; o[8] = (a10 * b[10] - a11 * b[8] + a13 * b[6]) * d; o[9] = (a01 * b[8] - a00 * b[10] - a03 * b[6]) * d; o[10] = (a30 * b[4] - a31 * b[2] + a33 * b[0]) * d; o[11] = (a21 * b[2] - a20 * b[4] - a23 * b[0]) * d; o[12] = (a11 * b[7] - a10 * b[9] - a12 * b[6]) * d; o[13] = (a00 * b[9] - a01 * b[7] + a02 * b[6]) * d; o[14] = (a31 * b[1] - a30 * b[3] - a32 * b[0]) * d; o[15] = (a20 * b[3] - a21 * b[1] + a22 * b[0]) * d; return o; }

// Triangles that change every frame. Has the same push(...) the world builder uses.
class Batch {
  constructor(n) { this.max = n; this.buf = new ArrayBuffer(n * 20); this.f = new Float32Array(this.buf); this.b = new Int8Array(this.buf); this.u = new Uint8Array(this.buf); this.n = 0; }
  push(...v) { for (let q = 0; q < v.length; q += 10) this.v(v[q], v[q + 1], v[q + 2], v[q + 3], v[q + 4], v[q + 5], v[q + 6], v[q + 7], v[q + 8], v[q + 9]); }
  v(x, y, z, nx, ny, nz, r, g, b, fl) { if (this.n >= this.max) return; const i = this.n++ * 5, o = i * 4 + 12; this.f[i] = x; this.f[i + 1] = y; this.f[i + 2] = z; this.b[o] = nx; this.b[o + 1] = ny; this.b[o + 2] = nz; this.u[o + 4] = r; this.u[o + 5] = g; this.u[o + 6] = b; this.u[o + 7] = fl; }
}

const ADS = [['MOTH OIL', 'NO MORE SQUEAKS', '#2f8f83', '#fff1d6'], ["NANA'S BRAKES", 'STOP. DEAR.', '#e8472b', '#fff1d6'], ['KLAXON COLA', 'HONK IF THIRSTY', '#2d4f7c', '#f3b62c'], ['HOTEL FINALE', 'ROOMS FOR LOSERS', '#7a4bb0', '#fff1d6'], ['GRITTO TYRES', 'ROUND SINCE 1911', '#f3b62c', '#2a2730'], ['DUSTY DINER', 'NEXT LEFT, MISSED IT', '#c96f3a', '#fff1d6'], ['ROOK & SONS', 'TOWING, SORRY', '#37353f', '#f3b62c'], ['RADIO 88', 'ALL ENGINES, ALL DAY', '#6d8f3a', '#fff1d6']];

const WRECKED = new Float32Array([0.5, 0.35, 0.2, 0.5, 0.8, 0.5, 0.2, 0.35]);
export class Renderer {
  constructor(canvas, models, bin) {
    this.canvas = canvas; this.models = models;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This browser has no WebGL 2');
    this.lost = false; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.bits = []; this.p = { world: this.program(WORLD_V, WORLD_F), inst: this.program(INST_V, WORLD_F), car: this.program(CAR_V, CAR_F), sign: this.program(SIGN_V, SIGN_F), sky: this.program(SKY_V, SKY_F), blit: this.program(SKY_V, BLIT_F), cloud: this.program(CLOUD_V, CLOUD_F) };
    this.empty = gl.createVertexArray();
    // Models
    this.mbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.mbuf); gl.bufferData(gl.ARRAY_BUFFER, bin, gl.STATIC_DRAW);
    this.ibuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bin, gl.STATIC_DRAW);
    this.carVao = {}; for (const [n, m] of Object.entries(models)) if (m.hubs) { const v = this.carVao[n] = gl.createVertexArray(); gl.bindVertexArray(v); this.modelAttribs(m); }
    // Moving triangles
    this.dyn = new Batch(48000); this.dynBuf = gl.createBuffer(); this.dynVao = gl.createVertexArray(); gl.bindVertexArray(this.dynVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf); gl.bufferData(gl.ARRAY_BUFFER, this.dyn.buf.byteLength, gl.DYNAMIC_DRAW); this.worldAttribs();
    this.sg = new Float32Array(6 * 6 * 80); this.sgN = 0; this.sgBuf = gl.createBuffer(); this.sgVao = gl.createVertexArray(); gl.bindVertexArray(this.sgVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sgBuf); gl.bufferData(gl.ARRAY_BUFFER, this.sg.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    this.makeSigns(); this.makeClouds();
    this.VP = mat(); this.proj = mat(); this.view = mat(); this.inv = mat(); this.M = mat();
    this.cam = { x: 0, y: 5, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 1.15 };
    this.parts = []; for (let i = 0; i < 1100; i++) this.parts.push({ life: 0 }); this.pi = 0;
    this.fx = [0, 0, 0, 0]; this.time = 0; this.sharp = false; this.stats = { tris: 0 };
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram(), sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }, a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i); u[q.name.replace('[0]', '')] = gl.getUniformLocation(p, q.name); } return { p, u };
  }
  worldAttribs() { const gl = this.gl; gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16); }
  modelAttribs(m) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.mbuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 16, m.v); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, m.v + 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, m.v + 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibuf); }

  // Heaps with a flat foot: a few big lumps in the middle, small ones at the ends.
  makeClouds() {
    const gl = this.gl, B = new Batch(60000), rnd = makeRng(11), N = 34, R = 1000, up3 = (f) => [f[1][1] * f[2][2] - f[1][2] * f[2][1], f[1][2] * f[2][0] - f[1][0] * f[2][2], f[1][0] * f[2][1] - f[1][1] * f[2][0]];
    for (let n = 0; n < N; n++) {
      const high = n % 3 === 0, az = (n + rnd.next() * 0.7) / N * 6.2832 * 5, el = high ? 0.42 + rnd.next() * 0.3 : 0.15 + rnd.next() * 0.17, size = (high ? 58 : 44) * (0.7 + rnd.next() * 0.8), len = 1.5 + rnd.next() * 1.3, C = Math.cos(az), S = Math.sin(az), key = ((n * 7) % N + 0.5) / N * 255, L = 5 + rnd.int(0, 3);
      const base = [S * Math.cos(el) * R, Math.sin(el) * R, C * Math.cos(el) * R];
      for (let k = 0; k < L; k++) {
        const t = L > 1 ? k / (L - 1) * 2 - 1 : 0, big = (1 - Math.abs(t) * 0.62) * (0.75 + rnd.next() * 0.4), ox = t * size * len, oz = (rnd.next() - 0.5) * size * 0.8, rx = size * big * 0.85, ry = size * big * (0.75 + rnd.next() * 0.25), rows = 4, cols = 8, turn = rnd.next(), wob = Array.from({ length: (rows + 1) * cols }, () => 0.88 + rnd.next() * 0.24);
        const at = (i, j) => { const a = (j + turn) / cols * 6.2832, e = i / rows * 1.5708, w = i === rows ? 1 : wob[i * cols + j % cols], q = Math.cos(e) * rx * w, x = ox + Math.cos(a) * q, z = oz + Math.sin(a) * q, y = i ? Math.sin(e) * ry * w : -ry * 0.1; return [base[0] + C * x + S * z, base[1] + y, base[2] - S * x + C * z]; };
        const face = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let q = up3([0, u, v]); const l = Math.hypot(...q) || 1, m = [base[0] + C * ox + S * oz, base[1], base[2] - S * ox + C * oz], out = q[0] * (a[0] - m[0]) + q[1] * (a[1] - m[1]) + q[2] * (a[2] - m[2]) < 0 ? -127 / l : 127 / l; q = q.map((x) => x * out); for (const p of [a, b, c]) B.v(p[0], p[1], p[2], q[0], q[1], q[2], key, 0, 0, 0); };
        for (let j = 0; j < cols; j++) { for (let i = 0; i < rows; i++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); face(a, b, c); if (i < rows - 1) face(a, c, d); } face(at(0, j), at(0, j + 1), [base[0] + C * ox + S * oz, base[1] - ry * 0.12, base[2] - S * ox + C * oz]); }
      }
    }
    this.cloudN = B.n; const buf = gl.createBuffer(); this.cloudVao = gl.createVertexArray(); gl.bindVertexArray(this.cloudVao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, B.u.subarray(0, B.n * 20), gl.STATIC_DRAW); this.worldAttribs(); gl.bindVertexArray(null);
  }

  // ---------------------------------------------------------------- painted boards
  makeSigns() {
    const gl = this.gl, c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d'); this.uv = {}; g.fillStyle = '#26242c'; g.fillRect(0, 0, 1024, 2048);
    const cell = (name, x, y, w, h, draw) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); this.uv[name] = [(x + 3) / 1024, (y + 3) / 2048, (x + w - 3) / 1024, (y + h - 3) / 2048]; }; // a little inside, so that small copies do not pick up the board next door
    const text = (t, x, y, size, font, col, max) => { g.fillStyle = col; g.font = `${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width; if (max && w > max) g.font = `${size * max / w}px ${font}`; g.fillText(t, x, y); };
    ADS.forEach((a, i) => cell('ad' + i, (i & 3) * 256, (i >> 2) * 126, 256, 124, (w, h) => { g.fillStyle = a[2]; g.fillRect(0, 0, w, h); g.fillStyle = a[3]; g.fillRect(0, h - 38, w, 5); text(a[0], w / 2, 48, 52, 'Racing', a[3], 236); text(a[1], w / 2, h - 16, 22, 'BarlowB', a[3], 236); }));
    PARTS.forEach((p, i) => cell('part' + i, (i % 4) * 256, 252 + (i >> 2) * 130, 256, 128, (w, h) => { g.fillStyle = p.color; g.fillRect(0, 0, w, h); g.fillStyle = '#fff1d6'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); text(p.short, w / 2, h / 2 + 3, 72, 'Racing', '#fff1d6', 230); }));
    for (let i = 0; i < 7; i++) cell('gate' + i, (i & 3) * 256, 512 + (i >> 2) * 104, 256, 102, (w, h) => { g.fillStyle = '#26242c'; g.fillRect(0, 0, w, h); text(i === 5 ? 'FINISH' : i === 6 ? 'SHUT' : `GATE ${i + 1}`, w / 2, h / 2 + 4, 76, 'Racing', i === 6 ? '#ff6a4a' : '#fff1d6', 236); });
    for (let i = 0; i < 10; i++) cell('d' + i, i * 100, 722, 98, 140, (w, h) => { g.fillStyle = '#26242c'; g.fillRect(0, 0, w, h); text(String(i), w / 2, h / 2 + 6, 140, 'Racing', '#ffd257', 92); });
    cell('win', 0, 1830, 1024, 196, (w, h) => { g.fillStyle = '#26242c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3b62c'; g.fillRect(12, 12, 172, h - 24); text('P', 98, h / 2 + 8, 190, 'Racing', '#26242c'); text('WINNER PARKING ONLY', 604, 72, 92, 'Racing', '#ffd257', 800); text('ALL OTHERS WILL BE TOWED', 604, 152, 54, 'BarlowB', '#fff1d6', 800); });
    const cuts = Object.values(PHRASES).filter((p) => p.fork).map((p) => p.fork.sign).flatMap((lab) => [[lab, 'L', -1], [lab, 'R', 1]]);
    for (const [i, [lab, way, dir]] of cuts.entries()) cell('cut' + lab + way, (i & 3) * 256, 1024 + (i >> 2) * 130, 256, 128, (w, h) => { g.fillStyle = '#f3b62c'; g.fillRect(0, 0, w, h); g.fillStyle = '#26242c'; g.fillRect(6, 6, w - 12, 4); g.fillRect(6, h - 10, w - 12, 4); text(lab, w / 2, 42, 48, 'Racing', '#26242c', 226); g.save(); g.translate(w / 2, 88); g.scale(dir, 1); g.beginPath(); g.moveTo(-60, -9); g.lineTo(20, -9); g.lineTo(20, -24); g.lineTo(62, 0); g.lineTo(20, 24); g.lineTo(20, 9); g.lineTo(-60, 9); g.fill(); g.restore(); });
    this.signTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.signTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
  }
  // A board facing the traffic. off = metres in front of its middle, along the road.
  board(name, x, y, z, h, w, tall, off = 0, side = 0, lit = 0) {
    if (this.sgN > 78) return; const u = this.uv[name], C = Math.cos(h), S = Math.sin(h), bx = x - S * off, bz = z - C * off, L = side - w / 2, R = side + w / 2, a = this.sg; let o = this.sgN++ * 36;
    const put = (d, yy, tx, ty) => { a[o++] = bx - C * d; a[o++] = yy; a[o++] = bz + S * d; a[o++] = tx; a[o++] = ty; a[o++] = lit; }; const y0 = y - tall / 2, y1 = y + tall / 2;
    put(L, y0, u[0], u[3]); put(R, y0, u[2], u[3]); put(R, y1, u[2], u[1]); put(L, y0, u[0], u[3]); put(R, y1, u[2], u[1]); put(L, y1, u[0], u[1]);
  }

  // ---------------------------------------------------------------- a new road
  load(track) {
    const gl = this.gl; this.free(); this.track = track; const w = this.world = buildWorld(track);
    this.solidBuf = gl.createBuffer(); this.solidVao = gl.createVertexArray(); gl.bindVertexArray(this.solidVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.solidBuf); gl.bufferData(gl.ARRAY_BUFFER, w.solid.buf, gl.STATIC_DRAW); this.worldAttribs(); w.solid.buf = null;
    this.inst = Object.entries(w.inst).map(([name, q]) => { const m = this.models[name], vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); this.modelAttribs(m); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, q.f, gl.STATIC_DRAW); for (const a of [3, 4]) { gl.enableVertexAttribArray(a); gl.vertexAttribDivisor(a, 1); } return { name, m, vao, buf, s: q.s, n: q.n }; });
    gl.bindVertexArray(null);
    this.pals = track.legs.map((l) => { const p = PALETTES[l.pal], v = (h) => rgb(h).map((x) => x / 255), el = p.sunAt[1] * 0.9 + 0.06; return { top: v(p.sky[0]), low: v(p.sky[1]), sun: v(p.sun), dir: [Math.sin(p.sunAt[0] * 2) * Math.cos(el), Math.sin(el), Math.cos(p.sunAt[0] * 2) * Math.cos(el)], lit: v(p.lit), shade: v(p.shade), hill: v(p.hill), land: v(p.ground[1]), sea: v(p.water[0]), night: p.night, near: p.near || 1, snowing: p.snowing ? 1 : 0, cloud: p.snowing ? 1.1 : p.night > 0.4 ? 0.4 : 0.62, isSea: l.B.sea ? 1 : 0 }; });
    this.warm = true;
  }
  free() { const gl = this.gl; if (this.solidBuf) { gl.deleteBuffer(this.solidBuf); gl.deleteVertexArray(this.solidVao); } for (const i of this.inst || []) { gl.deleteBuffer(i.buf); gl.deleteVertexArray(i.vao); } this.inst = []; }

  resize(sharp) {
    const gl = this.gl, dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(320, Math.round(this.canvas.clientWidth * dpr)), H = Math.max(180, Math.round(this.canvas.clientHeight * dpr));
    const tall = sharp ? Math.min(H, 1080) : this.tall || 400, k = Math.max(1, sharp ? H / tall : Math.round(H / tall)), w = Math.ceil(W / k), h = Math.ceil(H / k);
    if (this.canvas.width === W && this.canvas.height === H && this.w === w && this.h === h) return false;
    this.canvas.width = W; this.canvas.height = H; this.w = w; this.h = h; this.k = k;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.tex); gl.deleteRenderbuffer(this.depth); }
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth); return true;
  }

  // ---------------------------------------------------------------- sparks, smoke, snow
  puff(x, y, z, vx, vy, vz, size, life, col, o = {}) { const p = this.parts[this.pi = (this.pi + 1) % this.parts.length]; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.life = p.max = life; p.r = col[0]; p.g = col[1]; p.b = col[2]; p.grow = o.grow || 0; p.fall = o.fall || 0; p.glow = o.glow ? 8 : 0; p.drag = o.drag || 0; p.flip = o.flip || 0; }

  // ---------------------------------------------------------------- one frame. s = where the camera is along the road
  frame(race, s, a, dt, hide = -1) {
    const gl = this.gl, P = this.track.P, cam = this.cam; if (this.lost) return; this.time += dt; const T = this.time;
    // Colours of the leg, melting into the next one around the gate
    const li = P.leg[clamp(Math.round(s / DS), 0, P.n - 1)], L = this.track.legs[li], A = this.pals[li]; let B = A, t = 0; const next = L.s1 + 60 - s, prev = s - L.s0 + 60;
    if (next < 260 && this.pals[li + 1]) { B = this.pals[li + 1]; t = 0.5 - next / 520; } else if (li && prev < 260) { B = this.pals[li - 1]; t = 0.5 - prev / 520; } t = clamp(t, 0, 0.5);
    const c3 = (k) => [mix(A[k][0], B[k][0], t), mix(A[k][1], B[k][1], t), mix(A[k][2], B[k][2], t)], f1 = (k) => mix(A[k], B[k], t); let dir = c3('dir'); const dl = Math.hypot(...dir); dir = dir.map((x) => x / dl); const night = this.night = f1('night'), far = 640 * f1('near'), tun = this.tunnel = mix(this.tunnel || 0, P.flag[clamp(Math.round((s + 12) / DS), 0, P.n - 1)] & 1, Math.min(1, dt * 5));
    // How much road is in view on either side: looking back needs as much behind as driving needs ahead.
    const face = Math.cos(cam.yaw - sample(P, s, 'h')), reach = (f) => f < 0.35 ? VIEW : f < 0.7 ? 220 : 70, back = this.back = reach(face), ahead = this.ahead = reach(-face);
    // Camera
    const asp = this.w / this.h, f = 1 / Math.tan(cam.fov / 2), zn = 0.4, zf = 1500, p = this.proj; p.fill(0); p[0] = f / asp; p[5] = f; p[10] = (zf + zn) / (zn - zf); p[11] = -1; p[14] = 2 * zf * zn / (zn - zf);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cr = Math.cos(cam.roll), sr = Math.sin(cam.roll), F = [sy * cp, sp, cy * cp]; let R = [-cy, 0, sy], U = [-sy * sp, cp, -cy * sp]; const R2 = R.map((x, i) => x * cr + U[i] * sr), U2 = U.map((x, i) => x * cr - R[i] * sr); R = R2; U = U2;
    const v = this.view; for (let i = 0; i < 3; i++) { v[i * 4] = R[i]; v[i * 4 + 1] = U[i]; v[i * 4 + 2] = -F[i]; v[i * 4 + 3] = 0; } v[12] = v[13] = v[14] = 0; v[15] = 1; /* the shaders take the camera's place off first: far from the start of the road, big numbers would eat the centimetres */ mul4(p, v, this.VP); invert(this.VP, this.inv);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    const flood = race.party && s >= this.track.lot.s - 1 ? night : 0, low = c3('low'), lit = c3('lit').map((x, i) => mix(x * (1 - tun * 0.42), [1.12, 1.02, 0.86][i], flood * 0.75)), shade = c3('shade').map((x, i) => mix(x * (1 - tun * 0.25), [0.6, 0.54, 0.66][i], flood * 0.75)); // floodlights over the winner's car park
    let q = this.p.sky; gl.useProgram(q.p); gl.bindVertexArray(this.empty); gl.uniformMatrix4fv(q.u.uInv, false, this.inv); gl.uniform3fv(q.u.uTop, c3('top')); gl.uniform3fv(q.u.uLow, low); gl.uniform3fv(q.u.uSunCol, c3('sun')); gl.uniform3fv(q.u.uSun, dir); gl.uniform3fv(q.u.uHill, c3('hill')); gl.uniform3fv(q.u.uLand, c3('land').map((x, i) => x * mix(shade[i], lit[i], 0.75))); gl.uniform3fv(q.u.uSea, c3('sea')); gl.uniform3f(q.u.uCam, cam.x, cam.y, cam.z); gl.uniform1f(q.u.uNight, night); gl.uniform1f(q.u.uTime, T % 1000); gl.uniform1f(q.u.uFloor, Math.min(cam.y - 3, sample(P, s, 'y') * 0 + this.world.floor[clamp(Math.round(s / DS) - (face < 0 ? 220 : 0), 0, P.n - 1)])); gl.uniform1f(q.u.uIsSea, A.isSea); gl.uniform1f(q.u.uFar, far * 1.15); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    q = this.p.cloud; gl.useProgram(q.p); gl.bindVertexArray(this.cloudVao); gl.uniformMatrix4fv(q.u.uVP, false, this.VP); gl.uniform1f(q.u.uTurn, T * 0.0016); gl.uniform3fv(q.u.uTop, c3('top')); gl.uniform3fv(q.u.uLow, low); gl.uniform3fv(q.u.uSunCol, c3('sun')); gl.uniform3fv(q.u.uSun, dir); gl.uniform1f(q.u.uNight, night); gl.uniform1f(q.u.uCloud, f1('cloud')); gl.drawArrays(gl.TRIANGLES, 0, this.cloudN);
    const me = race.player; this.warmLamp = me.rx === undefined ? (me.rx = me.x, me.ry = me.y, me.rz = me.z) : 0; const set = (q) => { gl.useProgram(q.p); const u = q.u; gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniform3f(u.uCam, cam.x, cam.y, cam.z); if (u.uSun) { gl.uniform3fv(u.uSun, dir); gl.uniform3fv(u.uLit, lit); gl.uniform3fv(u.uShade, shade); } gl.uniform3fv(u.uFog, low); gl.uniform2f(u.uFogAt, far * 0.16, far); gl.uniform1f(u.uNight, Math.max(night, tun * 0.5)); if (u.uTime) gl.uniform1f(u.uTime, T % 1000); if (u.uLampPos) this.lampAt(u, me); };
    this.stats.tris = 0;
    // Cars first: they hide what is behind them
    set(this.p.car); gl.enable(gl.CULL_FACE); this.dyn.n = 0; this.sgN = 0; this.cars(race, a, hide); gl.disable(gl.CULL_FACE);
    set(this.p.world); const W = this.world.solid, i0 = clamp(Math.floor((s - back) / BUCKET), 0, W.start.length - 1), i1 = clamp(Math.ceil((s + ahead) / BUCKET), 0, W.start.length - 1); gl.bindVertexArray(this.solidVao); gl.drawArrays(gl.TRIANGLES, W.start[i0], W.start[i1] - W.start[i0]); this.stats.tris += (W.start[i1] - W.start[i0]) / 3;
    this.things(race, s, a, dt, f1('snowing')); const D = this.dyn; gl.bindVertexArray(this.dynVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D.u, 0, D.n * 20); gl.drawArrays(gl.TRIANGLES, 0, D.n);
    q = this.p.inst; set(q); gl.enable(gl.CULL_FACE); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    for (const e of this.inst) { const find = (x) => { let a = 0, b = e.n; while (a < b) { const m = (a + b) >> 1; if (e.s[m] < x) a = m + 1; else b = m; } return a; }, n0 = find(s - back * 0.92), n1 = find(s + ahead * 0.92), n = n1 - n0; if (n <= 0) continue; gl.bindVertexArray(e.vao); gl.bindBuffer(gl.ARRAY_BUFFER, e.buf); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, n0 * 32); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, n0 * 32 + 16); gl.uniform1f(q.u.uQ, e.m.q); gl.drawElementsInstanced(gl.TRIANGLES, e.m.in, gl.UNSIGNED_SHORT, e.m.i, n); this.stats.tris += e.m.in / 3 * n; }
    gl.disable(gl.CULL_FACE);
    if (this.sgN) { q = this.p.sign; set(q); gl.uniform1i(q.u.uTex, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.signTex); gl.bindVertexArray(this.sgVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sgBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sg, 0, this.sgN * 36); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4); gl.drawArrays(gl.TRIANGLES, 0, this.sgN * 6); gl.disable(gl.POLYGON_OFFSET_FILL); }
    // Up to the screen in whole pixels
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, this.canvas.height - this.h * this.k, this.w * this.k, this.h * this.k); gl.disable(gl.DEPTH_TEST); q = this.p.blit; gl.useProgram(q.p); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(q.u.uTex, 0); gl.uniform4fv(q.u.uFx, this.fx); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.bindVertexArray(null);
  }

  // o.R: a whole turning matrix, for cars that tumble
  carModel(id, x, y, z, yaw, pitch, roll, scale, o) {
    const gl = this.gl, q = this.p.car, m = this.models[id], M = this.M, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(-pitch), sp = Math.sin(-pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    M[0] = (cy * cr + sy * sp * sr) * scale; M[1] = cp * sr * scale; M[2] = (-sy * cr + cy * sp * sr) * scale; M[3] = 0; M[4] = (-cy * sr + sy * sp * cr) * scale; M[5] = cp * cr * scale; M[6] = (sy * sr + cy * sp * cr) * scale; M[7] = 0; M[8] = sy * cp * scale; M[9] = -sp * scale; M[10] = cy * cp * scale; M[11] = 0; M[12] = x; M[13] = y; M[14] = z; M[15] = 1;
    if (o.R) { const R = o.R; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) M[i * 4 + k] = R[i * 3 + k] * scale; M[12] = x - R[3] * o.hy; M[13] = y - R[4] * o.hy; M[14] = z - R[5] * o.hy; }
    gl.uniform1f(q.u.uBent, o.dent ? 1 : 0); gl.uniform1i(q.u.uLost, o.lost || 0); if (o.dent) { gl.uniform1fv(q.u.uDent, o.dent); gl.uniform3f(q.u.uSize, m.size[0] / 2, m.size[1], m.size[2] / 2); }
    gl.bindVertexArray(this.carVao[id]); gl.uniformMatrix4fv(q.u.uM, false, M); gl.uniform1f(q.u.uQ, m.q); gl.uniform1f(q.u.uSteer, o.steer || 0); gl.uniform1f(q.u.uSpin, o.spin || 0); gl.uniform1f(q.u.uBrake, o.brake ? 1 : 0); gl.uniform1f(q.u.uWhite, o.white || 0); if (!m.hubF) { m.hubF = new Float32Array(18); m.hubF.set(m.hubs.flat()); } gl.uniform3fv(q.u.uHub, m.hubF); gl.uniform3fv(q.u.uPaint, o.paint); gl.uniform3fv(q.u.uStripe, o.stripe || o.paint); gl.drawElements(gl.TRIANGLES, m.in, gl.UNSIGNED_SHORT, m.i); this.stats.tris += m.in / 3;
  }
  // A still of one car for the garage, on nothing
  portrait(id, paint, stripe, w, h, yaw = 0.62, el = 0.3) {
    const gl = this.gl, fb = gl.createFramebuffer(), t = gl.createTexture(), d = gl.createRenderbuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const f = 1 / Math.tan(0.19), P = mat(), V = mat(), D = 14, q = this.p.car; P[0] = f * h / w; P[5] = f; P[10] = -1.02; P[11] = -1; P[14] = -0.4; const ce = Math.cos(el), se = Math.sin(el); V[0] = 1; V[5] = ce; V[6] = se; V[9] = -se; V[10] = ce; V[15] = 1; V[13] = -1.35 * ce; V[14] = -1.35 * se - D;
    gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.uVP, false, mul4(P, V, mat())); gl.uniform3f(q.u.uCam, 0, 0, 0); gl.uniform3f(q.u.uSun, 0.35, 0.72, 0.6); gl.uniform3f(q.u.uLit, 1.06, 1.03, 0.96); gl.uniform3f(q.u.uShade, 0.5, 0.46, 0.6); gl.uniform3f(q.u.uFog, 0, 0, 0); gl.uniform2f(q.u.uFogAt, 900, 1000); gl.uniform1f(q.u.uNight, 0); gl.uniform1f(q.u.uNear, 0); gl.uniform3f(q.u.uLampPos, 0, 99, 0); gl.uniform3f(q.u.uLampDir, 0, 1, 0);
    this.carModel('war_' + id, 0, 0, 0, yaw, 0, 0, 1, { steer: 0.35, paint: this.color(paint), stripe: this.color(stripe) });
    const a = new Uint8Array(w * h * 4), img = new ImageData(w, h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); for (let y = 0; y < h; y++) img.data.set(a.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t); gl.deleteRenderbuffer(d); gl.bindVertexArray(null); return img;
  }
  // Where the player's headlights shine from
  lampAt(u, me) { const gl = this.gl, S = Math.sin(me.h), C = Math.cos(me.h); gl.uniform3f(u.uLampPos, me.rx - S * 2, me.ry + 1.6, me.rz - C * 2); gl.uniform3f(u.uLampDir, S * 0.995, -0.05, C * 0.995); }
  color(h) { const c = this.colors || (this.colors = new Map()); let v = c.get(h); if (!v) c.set(h, v = rgb(h).map((x) => x / 255)); return v; }
  shadow(x, y, z, yaw, w, l, dark = 0.62) { const C = Math.cos(yaw), S = Math.sin(yaw), d = this.dyn, p = (a, b) => [x - a * w * C + b * l * S, y + 0.07, z + a * w * S + b * l * C], r = dark * 255; tri(d, p(-1, -0.8), p(1, -0.8), p(1, 0.8), [r, 0, 0], 7); tri(d, p(-1, -0.8), p(1, 0.8), p(-1, 0.8), [r, 0, 0], 7); tri(d, p(-0.7, 0.8), p(0.7, 0.8), p(0, 1.1), [r, 0, 0], 7); }

  cars(race, a, hide) {
    const cam = this.cam, gl = this.gl, list = race.cars, me = race.player, lead = this.lead || me; let lit = 1;
    for (const c of list) {
      const x = mix(c.px, c.x, a), y = mix(c.py, c.y, a), z = mix(c.pz, c.z, a); c.rx = x; c.ry = y; c.rz = z; if (c.hidden || c.i === hide) continue;
      const D = (x - cam.x) ** 2 + (z - cam.z) ** 2; if (D > 520 * 520) continue; let dh = c.h - c.ph; while (dh > Math.PI) dh -= 6.2832; while (dh < -Math.PI) dh += 6.2832; const yaw = c.ph + dh * a;
      const look = { steer: -c.steer * 0.42 + c.drift * 0.35, spin: c.wheel, brake: c.in.brake || !c.alive, paint: this.color(c.paint), stripe: this.color(c.stripe), dent: c.dmg > 0 || c.wrecked ? c.dent : null, lost: c.lost };
      const ground = sample(c.path, c.s, 'y'), roll = clamp(-c.steer * c.v * 0.0012 - c.drift * 0.05, -0.12, 0.12) - c.rock * 0.9 + (c.trick ? Math.min(1, c.trick / 0.36) * 6.2832 * (c.i & 1 ? 1 : -1) : 0), squat = c.air ? 0 : Math.sin(this.time * 40 + c.i) * 0.012 * Math.min(1, c.v / 40);
      if (y - ground < 12 && (c === lead || D > 42)) this.shadow(x, Math.min(y, ground + (c.path.gap ? 0 : 0)), z, yaw, 1.15, 2.25, clamp(0.68 - (y - ground) * 0.09, 0.15, 0.68));
      gl.uniform1f(this.p.car.u.uNear, c === lead ? 0 : lead === me && me.human ? 5 : 3.6); if (c === lead) gl.uniform3f(this.p.car.u.uLampPos, 0, -9999, 0); else if (lit !== 1) { lit = 1; this.lampAt(this.p.car.u, me); }
      if (c === lead) lit = 0; if (c.tum) { look.R = this.turning(c.tum, a); look.hy = c.tum.hy; look.brake = 0; this.carModel('war_' + c.def.id, x, y + c.tum.hy, z, 0, 0, 0, 1.08, look); } else this.carModel('war_' + c.def.id, x, y + squat + (c.trick ? 1 : 0) * 0.5, z, yaw, c.pitch - c.nod * 0.5 + (c.burning ? 0.035 : 0) - (c.in.brake ? 0.03 : 0), roll, 1.08, look);
    }
    if (!lit) this.lampAt(this.p.car.u, me); gl.uniform1f(this.p.car.u.uNear, 6);
    for (const t of race.traffic) if (t.on) { let x = mix(t.px, t.x, a), y = mix(t.py, t.y, a), z = mix(t.pz, t.z, a); if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > 520 * 520) continue; const look = { spin: race.time * 40, paint: this.color(['#8c8792', '#c9b89a', '#5d6f7c', '#a08a72', '#7d8a72'][t.kind % 5]) }; if (t.tum) { look.R = this.turning(t.tum, a); look.hy = t.tum.hy; look.dent = WRECKED; look.spin = 0; this.carModel(t.model, x, y + t.tum.hy, z, 0, 0, 0, 1.12, look); if (t.tum.asleep) this.shadow(x, sample(t.tum.path, t.tum.s, 'y'), z, 0, 1.6, 1.8); } else { this.shadow(x, y, z, t.h, 1.2, 2.5); this.carModel(t.model, x, y, z, t.h, 0, 0, 1.12, look); } }
  }
  // Between two steps of a tumble
  turning(t, a) { const R = this.tr || (this.tr = new Float64Array(9)); for (let i = 0; i < 9; i++) R[i] = mix(t.P[i], t.R[i], a); return R; }
  // A loose piece of bodywork, or a wheel
  bit(b, race) {
    const t = b.tum, d = this.dyn, R = t.R, o = place(t.path, clamp(t.s, 0, t.path.len - 1), t.d, this.bo || (this.bo = {})), P = (x, y, z) => [o.x + R[0] * x + R[3] * y + R[6] * z, t.y + R[1] * x + R[4] * y + R[7] * z, o.z + R[2] * x + R[5] * y + R[8] * z], { hx, hy, hz } = t, C = b.col, dark = C.map((v) => v * 0.7);
    if (b.wheel) { const N = 8, q = (k, x, f) => P(x, Math.cos(k / N * 6.2832) * hy * f, Math.sin(k / N * 6.2832) * hy * f); for (let k = 0; k < N; k++) { quad(d, q(k, -hx, 1), q(k + 1, -hx, 1), q(k + 1, hx, 1), q(k, hx, 1), C); for (const x of [-hx, hx]) { tri(d, P(x, 0, 0), q(k, x, 0.55), q(k + 1, x, 0.55), [206, 202, 196]); quad(d, q(k, x, 0.55), q(k + 1, x, 0.55), q(k + 1, x, 1), q(k, x, 1), dark); } } return; }
    const c = (i) => P(i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz); for (const [a, e, f, g, k] of [[0, 1, 3, 2, 0], [4, 5, 7, 6, 0], [0, 1, 5, 4, 1], [2, 3, 7, 6, 0], [0, 2, 6, 4, 1], [1, 3, 7, 5, 1]]) quad(d, c(a), c(e), c(f), c(g), k ? dark : C); void race;
  }

  // Everything else that moves
  things(race, s, a, dt, snow) {
    const d = this.dyn, T = this.time, tr = this.track, o = {}, cam = this.cam, { back, ahead } = this, lo = s - Math.min(520, back), hi = s + Math.min(520, ahead), near = (x) => x > lo && x < hi, seen = (x) => x > s - back && x < s + ahead, main = (p, q) => p.kind ? sample(p, clamp(q, 0, p.len), 'main') : q;
    for (const c of tr.cells) { if (race.time < c.back || !near(main(c.path, c.s))) continue; place(c.path, c.s, c.d, o); const y = o.y + 1.25 + c.air + Math.sin(T * 3 + c.i) * 0.15, k = T * 2.4 + c.i; box(d, o.x, y - 0.75, o.z, 0.85, 1.35, 0.85, k, [58, 186, 200], 8); box(d, o.x, y - 0.35, o.z, 0.92, 0.42, 0.92, k, [255, 241, 214], 8); box(d, o.x, y + 0.6, o.z, 0.4, 0.3, 0.4, k, [232, 71, 43], 8); if (!c.air) this.shadow(o.x, o.y, o.z, 0, 0.7, 0.7, 0.5); }
    for (const b of race.blocks) {
      if (!near(main(b.path, b.s))) continue; place(b.path, b.s, b.d, o); let { x, y, z } = o, yaw = b.s; const q = b.hit ? race.time - b.hit : 0; if (q > 1.6) continue; if (b.hit) { const v = (b.hv || 20) * 0.9; x += Math.sin(o.h - b.hd) * v * q; z += Math.cos(o.h - b.hd) * v * q; y += Math.max(0, 9 * q - 14 * q * q); yaw += q * 9; } else if (b.r > 1) this.shadow(x, y, z, 0, b.r * 1.05, b.r);
      if (b.model === 'rock') { const C = this.color(PALETTES[tr.legs[b.path.leg[0]].pal].rock), col = C.map((v) => v * 235), r = b.r * 1.15, N = 6; for (let k = 0; k < N; k++) { const g = (n, rr) => { const w = n / N * 6.283 + b.s, e = rr * (0.8 + 0.3 * Math.abs(Math.sin(n * 2.7 + b.s))); return [x + Math.cos(w) * e, 0, z + Math.sin(w) * e]; }, A = g(k, r), B = g((k + 1) % N, r), a2 = g(k, r * 0.6), b2 = g((k + 1) % N, r * 0.6); A[1] = B[1] = y - 0.1; a2[1] = b2[1] = y + r * 0.95; quad(d, A, a2, b2, B, col); tri(d, a2, [x, y + r * 1.25, z], b2, col.map((v) => v * 1.06)); } } else if (b.model === 'crate') { box(d, x, y, z, 1.7, 1.6, 1.7, yaw, [186, 128, 74]); box(d, x, y + 0.6, z, 1.76, 0.35, 1.76, yaw, [130, 84, 52]); } else { box(d, x, y, z, 0.95, 0.12, 0.95, yaw, [60, 56, 64]); box(d, x, y + 0.1, z, 0.55, 0.45, 0.55, yaw, [240, 110, 34]); box(d, x, y + 0.55, z, 0.38, 0.3, 0.38, yaw, [250, 240, 220]); box(d, x, y + 0.85, z, 0.22, 0.32, 0.22, yaw, [240, 110, 34]); }
    }
    // Gates: the number of places left, and the shutter
    race.gates.forEach((g, gi) => {
      if (!seen(g.s)) return; place(tr.P, g.s, 0, o); const w = sample(tr.P, g.s, 'wr') + 0.8, left = g.slots - g.through.length, shut = g.shut >= 0 ? clamp((race.time - g.shut) / 0.2, 0, 1) : 0, hang = shut >= 1 ? 10.2 : shut * shut * 10.2 + 0.8;
      const N = 9, C = Math.cos(o.h), S = Math.sin(o.h); for (let k = 0; k < N; k++) { const top = 10.4 - hang + (k + 1) * hang / N, bot = 10.4 - hang + k * hang / N, p = (dd, yy, f) => [o.x - C * dd + S * f, o.y + yy, o.z + S * dd + C * f], col = k === 0 ? [243, 182, 44] : k & 1 ? [196, 190, 184] : [168, 160, 160]; quad(d, p(-w, bot, -0.35), p(w, bot, -0.35), p(w, top, 0), p(-w, top, 0), col); quad(d, p(-w, bot, 0.36), p(w, bot, 0.36), p(w, top, 0.1), p(-w, top, 0.1), col); }
      if (shut > 0) { this.board('gate6', o.x, o.y + 5.6, o.z, o.h, 9, 3.6, 0.7, 0, 1); if (back > 70 && gi < race.gates.length - 1) this.board('gate6', o.x, o.y + 5.6, o.z, o.h + Math.PI, 9, 3.6, 0.7, 0, 1); }
      const y = o.y + 13.1; if (!shut) { const n = String(left), ww = 2.7; for (let k = 0; k < n.length; k++) this.board('d' + n[k], o.x, y, o.z, o.h, ww, 4, 1.42, w * 0.5 + (k - (n.length - 1) / 2) * ww, 1); } else this.board('d0', o.x, y, o.z, o.h, 2.7, 4, 1.42, w * 0.5, 1);
    });
    for (const q of this.world.signs) { if (!seen(q.s)) continue; if (q.kind === 'gate') { this.board('gate' + q.gate, q.x, q.y, q.z, q.h, q.w, q.tall, q.off, q.side, 1); if (back > 70) this.board('gate' + q.gate, q.x, q.y, q.z, q.h + Math.PI, q.w, q.tall, q.off, 0, 1); } else if (q.kind === 'win') this.board('win', q.x, q.y, q.z, q.h, q.w, q.tall, q.off, 0, 1); else if (q.kind === 'part') this.board('part' + q.part, q.x, q.y, q.z, q.h, q.w, q.tall, q.off, 0, 1); else if (q.kind === 'fork') this.board('cut' + q.name + (q.dir > 0 ? 'R' : 'L'), q.x, q.y, q.z, q.h, q.w, q.tall, q.off, 0, 1); else this.board('ad' + q.ad, q.x, q.y, q.z, q.h, q.w, q.tall, 0, 0, 0); }
    // Lane paint under the boards: three colours to aim for
    for (const q of tr.parts) if (near(q.s) && (back > 70 || s < q.s + 5)) for (let k = 0; k < 3; k++) { const w = sample(tr.P, q.s, 'wr'), col = rgb(PARTS[q.pick[k]].color), pt = (ss, dd) => { place(tr.P, ss, dd, o); return [o.x, o.y + 0.05, o.z]; }, c = (k - 1) * w * 0.667, h = w * 0.29; for (let e = 0; e < 5; e++) { const x = q.s - 62 + e * 13; quad(d, pt(x, c - h), pt(x + 4, c), pt(x + 8, c), pt(x + 4, c - h), col, 8); quad(d, pt(x, c + h), pt(x + 4, c), pt(x + 8, c), pt(x + 4, c + h), col, 8); } }
    for (const b of this.bits) if (b.tum.s - s > -Math.min(260, back) && b.tum.s - s < 260) this.bit(b, race);
    // Snow falls around the camera
    if (snow > 0.05) { const R = 26; for (let i = 0; i < 260 * snow; i++) { const f = (v, m) => ((v % m) + m) % m, x = cam.x + f(i * 7.31 + T * 3 - cam.x, R * 2) - R, y = cam.y + f(i * 3.77 - T * (6 + i % 4) - cam.y, 20) - 8, z = cam.z + f(i * 5.13 + T * 2 - cam.z, R * 2) - R; this.spot(x, y, z, 0.05 + (i % 3) * 0.02, 250, 252, 255, 8); } }
    for (const p of this.parts) if (p.life > 0) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= p.fall * dt; if (p.drag) { const q = Math.exp(-p.drag * dt); p.vx *= q; p.vy *= q; p.vz *= q; } p.size += p.grow * dt; const k = p.life / p.max; if (k > 0) { if (p.grow > 0) this.cloud(p.x, p.y, p.z, p.size, p.r, p.g, p.b, 8 + Math.ceil(k * 3)); else if (p.flip) { if ((p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2 > 16) this.spot(p.x, p.y, p.z, p.size * Math.min(1, k * 5), p.r, p.g, p.b, p.glow, 0.15 + 0.85 * Math.abs(Math.sin(p.life * p.flip))); } else this.spot(p.x, p.y, p.z, p.size * (0.4 + 0.6 * k), p.r, p.g, p.b, p.glow); } }
    if (seen(tr.lot.s)) this.fans(tr, race.party || 0);
  }
  // The crowd round the winner's car park. party: 0 waiting, 1 beside themselves.
  fans(tr, party) {
    const d = this.dyn, o = {}, T = this.time, W = sample(tr.P, tr.lot.s, 'wr') - 0.8, SHIRT = [[232, 71, 43], [243, 182, 44], [47, 143, 131], [122, 75, 176], [240, 226, 196], [58, 104, 160]], SKIN = [[240, 200, 160], [196, 140, 100], [120, 80, 60]], K = 54;
    for (let k = 0; k < K; k++) {
      const row = k % 2, side = k < 30 ? 0 : k < 42 ? 1 : -1, n = side ? (k - 30) % 12 : k, f = side ? -20 + n * 2.1 : 7.8 + row * 1.3, across = side ? side * (W + 1.7 + row * 1.1) : -14.5 + n + (n * 7 % 5) * 0.08; place(tr.P, tr.lot.s + f, across, o);
      const beat = T * (5 + (k * 5 % 7) * 0.4) + k * 1.7, hop = Math.max(0, Math.sin(beat)) * (0.06 + party * 0.75), yaw = o.h + (side ? side * 1.57 : 0), y = o.y + 0.1 + row * 0.35 + hop, C = SHIRT[k * 5 % 6], S = SKIN[k * 7 % 3], cx = Math.cos(yaw), cz = Math.sin(yaw);
      box(d, o.x, y, o.z, 0.42, 0.7, 0.3, yaw, [52, 54, 78]); box(d, o.x, y + 0.7, o.z, 0.62, 0.72, 0.36, yaw, C); box(d, o.x, y + 1.46, o.z, 0.36, 0.38, 0.36, yaw, S); if (k % 3 === 0) box(d, o.x, y + 1.8, o.z, 0.42, 0.14, 0.46, yaw, C.map((v) => v * 0.7));
      const up = 0.5 + party * (0.5 + 0.5 * Math.sin(beat * 1.3)); for (const e of [-1, 1]) box(d, o.x + cx * e * 0.42, y + 0.8 + up * 0.5, o.z - cz * e * 0.42, 0.15, 0.62, 0.15, yaw, up > 0.7 ? S : C);
    }
  }
  // A ball of smoke: eight corners, thinning out in dither steps
  cloud(x, y, z, r, R, G, B, fl) { const v = this.view, d = this.dyn, c = (i) => { const a = i * 0.7854 + 0.39, p = Math.cos(a) * r, q = Math.sin(a) * r; d.v(x + v[0] * p + v[1] * q, y + v[4] * p + v[5] * q, z + v[8] * p + v[9] * q, 0, 100, 0, R, G, B, fl); }; for (let i = 1; i < 7; i++) { c(0); c(i); c(i + 1); } }
  // A square that faces the camera
  spot(x, y, z, r, R, G, B, fl, thin = 1) { const v = this.view, d = this.dyn, ra = r * thin; const ax = v[0] * ra, ay = v[4] * ra, az = v[8] * ra, bx = v[1] * r, by = v[5] * r, bz = v[9] * r; d.v(x - ax - bx, y - ay - by, z - az - bz, 0, 100, 0, R, G, B, fl); d.v(x + ax - bx, y + ay - by, z + az - bz, 0, 100, 0, R, G, B, fl); d.v(x + ax + bx, y + ay + by, z + az + bz, 0, 100, 0, R, G, B, fl); d.v(x - ax - bx, y - ay - by, z - az - bz, 0, 100, 0, R, G, B, fl); d.v(x + ax + bx, y + ay + by, z + az + bz, 0, 100, 0, R, G, B, fl); d.v(x - ax + bx, y - ay + by, z - az + bz, 0, 100, 0, R, G, B, fl); }
}
void CARS;
