// Builds everything that stands still: ground, road, buildings, plants, gates. Pure arrays, no WebGL, runs in Node.
// Static vertex (20 bytes): float x,y,z, int8 normal, uint8 r,g,b,flag. Flags: 0 plain, 2 lamp, 4 lit window, 6 water, 7 shadow, 8 always bright.
import { DS, sample, place } from './track.js';
import { PALETTES } from './data.js';
import { makeRng } from './rng.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul = (c, m) => [clamp(c[0] * m, 0, 255), clamp(c[1] * m, 0, 255), clamp(c[2] * m, 0, 255)];
export const BUCKET = 60; // metres of road per slice of geometry
const G = 12, REACH = 204; // ground grid, and how far the ground goes from the road

function makeNoise(seed) {
  const rng = makeRng(seed), N = 64, a = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = rng.next() * 2 - 1;
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, f = (i, j) => a[(((yi + j) % N + N) % N) * N + (((xi + i) % N + N) % N)], uu = u * u * (3 - 2 * u), vv = v * v * (3 - 2 * v); return mix(mix(f(0, 0), f(1, 0), uu), mix(f(0, 1), f(1, 1), uu), vv); };
}

// Triangles sorted into slices along the road, so that a frame draws one short run of the buffer.
export class Slices {
  constructor(n) { this.list = Array.from({ length: n }, () => []); }
  at(s) { return this.list[clamp(Math.floor(s / BUCKET), 0, this.list.length - 1)]; }
  bake() {
    let n = 0; for (const l of this.list) n += l.length / 10; const buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), b = new Uint8Array(buf), start = new Uint32Array(this.list.length + 1); let v = 0;
    this.list.forEach((l, i) => { start[i] = v; for (let q = 0; q < l.length; q += 10, v++) { f[v * 5] = l[q]; f[v * 5 + 1] = l[q + 1]; f[v * 5 + 2] = l[q + 2]; const o = v * 20 + 12; b[o] = l[q + 3] & 255; b[o + 1] = l[q + 4] & 255; b[o + 2] = l[q + 5] & 255; b[o + 3] = 0; b[o + 4] = l[q + 6]; b[o + 5] = l[q + 7]; b[o + 6] = l[q + 8]; b[o + 7] = l[q + 9]; } });
    start[this.list.length] = v; this.list = null; return { buf, start, n };
  }
}
export function tri(out, a, b, c, col, flag = 0) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = 120 / (Math.hypot(x, y, z) || 1); x = Math.round(x * l); y = Math.round(y * l); z = Math.round(z * l);
  const r = col[0] | 0, g = col[1] | 0, d = col[2] | 0; out.push(a[0], a[1], a[2], x, y, z, r, g, d, flag, b[0], b[1], b[2], x, y, z, r, g, d, flag, c[0], c[1], c[2], x, y, z, r, g, d, flag);
}
export const quad = (out, a, b, c, d, col, flag = 0) => { tri(out, a, b, c, col, flag); tri(out, a, c, d, col, flag); };
// A box from its middle at the bottom: w across, h up, l along, turned by yaw. Normals always face out.
export function box(out, x, y, z, w, h, l, yaw, col, flag = 0, top = null) {
  const S = Math.sin(yaw), C = Math.cos(yaw), p = (a, b, c) => [x + a * w / 2 * -C + c * l / 2 * S, y + b * h, z + a * w / 2 * S + c * l / 2 * C];
  const A = p(-1, 0, -1), B = p(1, 0, -1), D = p(1, 0, 1), E = p(-1, 0, 1), a = p(-1, 1, -1), b = p(1, 1, -1), d = p(1, 1, 1), e = p(-1, 1, 1);
  quad(out, A, a, b, B, col, flag); quad(out, B, b, d, D, col, flag); quad(out, D, d, e, E, col, flag); quad(out, E, e, a, A, col, flag); quad(out, a, e, d, b, top || col, flag);
}

export function buildWorld(track, seed = 7) {
  const rng = makeRng(seed + (track.tour.seed || 1) * 31), noise = makeNoise(seed), P = track.P, slices = Math.ceil(track.len / BUCKET) + 1;
  const solid = new Slices(slices), signs = [], plants = new Map(), pals = track.legs.map((l) => { const p = PALETTES[l.pal]; return { ground: p.ground.map(rgb), road: rgb(p.road), edge: p.edge.map(rgb), leaf: p.leaf.map(rgb), rock: rgb(p.rock), water: p.water.map(rgb), hill: rgb(p.hill), night: p.night }; });
  const paths = [P, ...track.forks.map((f) => f.path)];
  const plant = (name, s, x, y, z, yaw, scale, tint) => { (plants.get(name) || plants.set(name, []).get(name)).push({ s, x, y, z, yaw, scale, tint }); };

  // Which side the sea is on, and how high it stands, leg by leg.
  const seaSide = track.legs.map(() => rng.next() < 0.5 ? -1 : 1), seaAt = track.legs.map((l) => { let lo = 1e9; for (let i = Math.max(0, l.from - 40); i < Math.min(P.n, l.to + 40); i++) lo = Math.min(lo, P.y[i]); return l.B.sea ? lo - 5.5 : -1e9; });
  const span = (flag) => { const a = new Float32Array(P.n); for (let i = 0; i < P.n; i++) if (P.flag[i] & flag) a[i] = 1; const o = new Float32Array(P.n); for (let i = 0; i < P.n; i++) { let t = 0; for (let q = -5; q <= 5; q++) t += a[clamp(i + q, 0, P.n - 1)]; o[i] = t / 11; } return o; };
  const bridge = span(2), tunnel = span(1);

  // ---------------------------------------------------------------- ground: a grid that hugs the road
  const cells = new Map(), key = (i, j) => (i + 32768) * 65536 + (j + 32768), R = Math.ceil(REACH / G);
  paths.forEach((p, pi) => {
    for (let i = 0; i < p.n; i += 3) {
      const cx = Math.round(p.x[i] / G), cz = Math.round(p.z[i] / G), r = pi ? 8 : R;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (a * a + b * b > r * r) continue; const dx = (cx + a) * G - p.x[i], dz = (cz + b) * G - p.z[i], q = dx * dx + dz * dz, k = key(cx + a, cz + b), c = cells.get(k);
        if (!c) { if (!pi) cells.set(k, { i: cx + a, j: cz + b, q, p: pi, n: i, y: 0, e: 0, s: 0 }); } else if (q < c.q) { c.q = q; c.p = pi; c.n = i; }
      }
    }
  });
  const land = (leg, e, side, x, z, s, base) => {
    const B = track.legs[leg].B, n1 = noise(x / 95, z / 95), n2 = noise(x / 31 + 9, z / 31), t = Math.max(0, e - 3), sea = seaAt[leg];
    switch (B.land) {
      case 'rolling': return smooth(t / 70) * (n1 * 11 + n2 * 2.5) + smooth((t - 90) / 90) * 8;
      case 'flat': return smooth(t / 90) * (n1 * 3) - smooth((t - 110) / 80) * 3;
      case 'hills': return smooth(t / 80) * ((n1 + 0.45) * 27 + n2 * 5);
      case 'canyon': { const v = noise(x / 240 + 40, z / 240 + 3.3); const k = smooth((-0.14 - v) / 0.24), drop = -smooth((t - 4) / 26) * 34 + smooth((t - 90) / 70) * 40, rise = smooth((t - 7 - n2 * 6) / 13) * 17 + smooth((t - 34 - n1 * 14) / 12) * 20 + smooth((t - 80 - n2 * 20) / 20) * 22; return mix(rise * (0.8 + n1 * 0.35), drop, k); }
      case 'pass': { const up = side === seaSide[leg]; return up ? smooth(t / 60) * (34 + n1 * 16) + smooth((t - 55) / 90) * 46 + n2 * smooth(t / 20) * 3 : -smooth((t - 3) / 60) * (30 + n1 * 10) + smooth((t - 100) / 80) * 30; }
      case 'coast': if (side === seaSide[leg]) return Math.max(sea - 6, base - smooth((t - 12) / 46) * (base - sea + 5) + n2 * 0.7 * smooth(t / 20)) - base; return smooth(t / 70) * (9 + n1 * 9 + n2 * 2) + smooth((t - 70) / 90) * 20;
      case 'harbour': return t < 30 ? 0 : sea - 5 - base;
    }
    return 0;
  };
  const cross = (p, i, x, z) => -(x - p.x[i]) * Math.cos(p.h[i]) + (z - p.z[i]) * Math.sin(p.h[i]);
  const refine = (p, i, x, z) => { let best = 1e9, at = i; for (let q = Math.max(0, i - 3); q <= Math.min(p.n - 1, i + 3); q++) { const D = (p.x[q] - x) ** 2 + (p.z[q] - z) ** 2; if (D < best) { best = D; at = q; } } return at; };
  // Which side of the main road a place beside a short cut is on
  const sideOf = (s, x, z) => cross(P, refine(P, clamp(Math.round(s / DS), 0, P.n - 1), x, z), x, z) >= 0 ? 1 : -1;
  for (const c of cells.values()) {
    const p = paths[c.p], x = c.i * G, z = c.j * G, i = refine(p, c.n, x, z), d = cross(p, i, x, z), D = Math.hypot(p.x[i] - x, p.z[i] - z), side = p.kind ? sideOf(p.main[i], x, z) : d >= 0 ? 1 : -1;
    const w = d >= 0 ? p.wr[i] + p.sr[i] : p.wl[i] + p.sl[i], e = D - w, s = p.kind ? p.main[i] : i * DS, base = p.y[i] - 0.6 - (p.kind ? p.lift[i] : 0), leg = p.leg[i];
    let h = land(leg, e, side, x, z, s, base);
    // Legs melt into each other around their gate.
    const L = track.legs[leg], near = Math.min(s - L.from * DS, L.to * DS - s); if (near < 90 && (leg || s > 90)) { const other = s - L.from * DS < 90 ? leg - 1 : leg + 1; if (track.legs[other]) h = mix(h, land(other, e, side, x, z, s, base), 0.5 - near / 180); }
    // Next to a leg by the sea the far land sinks under the water, so that nothing ends in a cut.
    c.wet = L.B.sea ? seaAt[leg] : null; for (const [o, q] of [[leg - 1, s - L.from * DS], [leg + 1, L.to * DS - s]]) if (!L.B.sea && track.legs[o] && track.legs[o].B.sea && q < 900) { const k = smooth((900 - q) / 300) * smooth((e - 70) / 70); h = mix(h, seaAt[o] - 7 - base, k); c.wet = seaAt[o]; }
    if (L.B.sea) h = mix(h, Math.min(h, seaAt[leg] - 7 - base), smooth((e - 140) / 45));
    c.gapY = 0;
    if (!p.kind) { const b = bridge[i]; if (b > 0) h = mix(h, (L.B.sea ? seaAt[leg] - 7 : base - 24 + noise(x / 60, z / 60) * 5) - base, b); const u = tunnel[i]; if (u > 0) h = Math.max(h, 0) * (1 - u * 0.3) + u * 15 * smooth(e / 10); c.hole = tunnel[i] > 0.5 && e < 3 ? 1 : 0; } else if (p.gap && i * DS > p.gap[0] - 6 && i * DS < p.gap[1] + 6 && e < 30) h -= 11;
    c.y = base + h - (e < 9 ? 0 : 0); c.e = e; c.s = s; c.leg = leg; c.side = side; c.d = d;
  }
  // Where two stretches of road pass each other the ground between them can jump: ease it out, away from the road.
  for (let n = 0; n < 5; n++) { const set = []; for (const c of cells.values()) { if (c.e < 10) continue; let t = 0, m = 0, steep = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = cells.get(key(c.i + i, c.j + j)); if (o) { t += o.y; m++; if (Math.abs(o.y - c.y) > 23) steep = 1; } } if (steep) set.push([c, mix(c.y, t / m, 0.6)]); } for (const [c, y] of set) c.y = y; }
  // The ground's height anywhere, from the same triangles that are drawn.
  const heightAt = (x, z) => { const i = Math.floor(x / G), j = Math.floor(z / G), a = cells.get(key(i, j)), b = cells.get(key(i + 1, j)), c = cells.get(key(i, j + 1)), d = cells.get(key(i + 1, j + 1)); if (!a || !b || !c || !d) return null; const u = x / G - i, v = z / G - j; return { y: u + v < 1 ? a.y + (b.y - a.y) * u + (c.y - a.y) * v : d.y + (c.y - d.y) * (1 - u) + (b.y - d.y) * (1 - v), e: Math.min(a.e, b.e, c.e, d.e), leg: a.leg, s: a.s, hole: a.hole || b.hole || c.hole || d.hole }; };
  const seen = new Set();
  for (const a of cells.values()) {
    const b = cells.get(key(a.i + 1, a.j)), c = cells.get(key(a.i, a.j + 1)), d = cells.get(key(a.i + 1, a.j + 1)); if (!b || !c || !d) continue;
    if (a.hole || b.hole || c.hole || d.hole) { if (Math.min(a.e, b.e, c.e, d.e) < 3) continue; }
    const out = solid.at(a.s), B = track.legs[a.leg].B, pal = pals[a.leg], pa = [a.i * G, a.y, a.j * G], pb = [b.i * G, b.y, b.j * G], pc = [c.i * G, c.y, c.j * G], pd = [d.i * G, d.y, d.j * G];
    const face = (p, q, r, e) => {
      const ny = ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2])), nx = ((q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1])), nz = ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
      const x = (p[0] + q[0] + r[0]) / 3, z = (p[2] + q[2] + r[2]) / 3, y = (p[1] + q[1] + r[1]) / 3, v = noise(x / 47 + 5, z / 47) * 0.5 + 0.5;
      let col = mixC(pal.ground[0], pal.ground[1], smooth(v * 1.3 - 0.15));
      if (B.land === 'coast') col = mixC(pal.ground[0], pal.ground[1], smooth((y - seaAt[a.leg] - 5) / 7 + (v - 0.5)));
      if (B.land === 'harbour' || B.land === 'flat') col = e < 34 ? mixC(pal.road, pal.ground[0], 0.55) : col;
      if (up < 0.8 && B.land !== 'harbour') col = mixC(col, pal.rock, smooth((0.86 - up) * 5));
      if (B.land === 'canyon') { const band = Math.floor(y / 5.5) & 1; if (up < 0.85) col = mul(pal.rock, band ? 0.86 : 1.06); }
      if (B.crops && e > 16 && e < 130) { const f = Math.floor(x / 60) * 7 + Math.floor(z / 60) * 13, k = ((f % 5) + 5) % 5; if (k < 3) col = mul(mixC(col, [[214, 170, 60], [120, 148, 62], [176, 120, 66]][k], 0.55), (Math.floor((x + z) / 12) & 1) ? 1.06 : 0.92); }
      tri(out, p, q, r, mul(col, 0.95 + ((Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 43758) % 1) * 0.1));
    };
    const e = Math.min(a.e, b.e, c.e, d.e); face(pa, pc, pb, e); face(pd, pb, pc, e);
    if (a.wet !== null && Math.min(a.y, b.y, c.y, d.y) < a.wet + 0.5) { const y = a.wet; quad(out, [pa[0], y, pa[2]], [pc[0], y, pc[2]], [pd[0], y, pd[2]], [pb[0], y, pb[2]], pal.water[0], 6); }
  }

  // ---------------------------------------------------------------- road
  const at = (p, i, d, up = 0) => [p.x[i] - Math.cos(p.h[i]) * d, p.y[i] + up, p.z[i] + Math.sin(p.h[i]) * d];
  const strip = (out, p, i, j, a0, a1, b0, b1, col, up = 0, upB = up, flag = 0) => quad(out, at(p, i, a0, up), at(p, i, b0, upB), at(p, j, b1, upB), at(p, j, a1, up), col, flag);
  paths.forEach((p, pi) => {
    const lift = pi ? -0.03 : 0, STEP = 2;
    for (let i = 0; i < p.n - 1; i += STEP) {
      const j = Math.min(p.n - 1, i + STEP), leg = p.leg[i], L = track.legs[leg], pal = pals[leg], out = solid.at(p.main[i]), band = (i / STEP >> 1) & 1, dirt = p.kind === 'dirt' || p.kind === 'sand' || p.kind === 'ice';
      const wl0 = -p.wl[i], wl1 = -p.wl[j], wr0 = p.wr[i], wr1 = p.wr[j], sl0 = wl0 - p.sl[i], sl1 = wl1 - p.sl[j], sr0 = wr0 + p.sr[i], sr1 = wr1 + p.sr[j];
      const gap = p.gap && i * DS > p.gap[0] - 2 && i * DS < p.gap[1] - 2, deck = p.flag[i] & 2, tube = p.flag[i] & 1;
      if (gap || p.cliff && i === p.cliff) continue;
      const road = mul(p.kind === 'sand' ? mixC(pal.ground[0], [240, 218, 168], 0.6) : p.kind === 'ice' ? [150, 204, 234] : p.kind === 'dirt' ? mixC(pal.rock, [150, 104, 70], 0.55) : p.kind === 'deck' ? mixC(pal.road, [150, 156, 176], 0.4) : p.kind === 'alley' ? mixC(pal.road, [150, 120, 100], 0.35) : pal.road, band ? 1 : 0.92), grass = mul(deck || tube ? mixC(pal.road, [200, 196, 190], 0.4) : mixC(pal.ground[0], pal.ground[1], 0.6), band ? 1 : 0.9);
      strip(out, p, i, j, wl0 + 0.6, wl1 + 0.6, wr0 - 0.6, wr1 - 0.6, road, lift);
      const kerb = p.kind === 'ice' ? [236, 246, 250] : p.kind === 'deck' ? [[243, 182, 44], [38, 36, 44]][band] : dirt ? mul(road, 0.86) : pal.edge[band];
      strip(out, p, i, j, wl0 - 0.2, wl1 - 0.2, wl0 + 0.6, wl1 + 0.6, kerb, lift + 0.02); strip(out, p, i, j, wr0 - 0.6, wr1 - 0.6, wr0 + 0.2, wr1 + 0.2, kerb, lift + 0.02);
      strip(out, p, i, j, sl0, sl1, wl0 - 0.2, wl1 - 0.2, grass, lift - 0.06, lift - 0.02); strip(out, p, i, j, wr0 + 0.2, wr1 + 0.2, sr0, sr1, grass, lift - 0.02, lift - 0.06);
      const fall = deck ? 1.6 : 2.6; strip(out, p, i, j, sl0 - (deck ? 0 : 2.5), sl1 - (deck ? 0 : 2.5), sl0, sl1, mul(grass, 0.8), lift - fall, lift - 0.06); strip(out, p, i, j, sr0, sr1, sr0 + (deck ? 0 : 2.5), sr1 + (deck ? 0 : 2.5), mul(grass, 0.8), lift - 0.06, lift - fall);
      if (!dirt && !band && L.B.w === p.wl[i] || (!pi && !band && Math.abs(p.wl[i] - p.xw[i] - L.B.w) < 1)) { const m = 0.14, off = L.B.w / 3, more = p.xw[i] > 1.4 ? [-L.B.w, L.B.w] : []; for (const q of L.B.w >= 9.4 ? [-off, off, ...more] : [0, ...more]) strip(out, p, i, j, q - m, q - m, q + m, q + m, pal.edge[0], lift + 0.025); }
      // Rails on bridges, in town and over drops; the same rail marks the edge of the pass.
      const rail = (d0, d1, up, tall, col) => quad(out, at(p, i, d0, up), at(p, j, d1, up), at(p, j, d1, up + tall), at(p, i, d0, up + tall), col);
      if (deck || (L.B.edge === 'rail' && !tube && !p.kind)) { const c = deck ? pal.edge[band] : mixC(pal.edge[0], pal.road, band ? 0.15 : 0.4); rail(sl0, sl1, 0.25, 0.55, c); rail(sr0, sr1, 0.25, 0.55, c); if (i % 8 === 0) for (const d of [sl0, sr0]) { const q = at(p, i, d); box(out, q[0], q[1] - 0.1, q[2], 0.16, 0.9, 0.16, p.h[i], mul(pal.road, 0.8)); } }
      // Open country: a low wooden fence where the verge ends. Left out where a short cut leaves or joins.
      if (p.kind && !deck && !tube && p.kind !== 'alley' && i > 10 && i < p.n - 12) { // the edge of a short cut: posts and one rope, snow poles on the ice
        const wood = p.kind === 'ice' ? [pal.edge[1], pal.edge[0]] : [mixC(pal.rock, [240, 226, 196], 0.55), mixC(pal.rock, [150, 104, 70], 0.4)]; if (p.kind !== 'ice') { rail(sl0, sl1, 0.55, 0.14, wood[0]); rail(sr0, sr1, 0.55, 0.14, wood[0]); }
        if (i % 6 === 0) for (const d of [sl0, sr0]) { const q = at(p, i, d); box(out, q[0], q[1] - 0.3, q[2], 0.2, p.kind === 'ice' ? 2 : 1.3, 0.2, p.h[i], wood[i % 12 ? 1 : 0]); } }
      if (!deck && !tube && !p.kind && L.B.edge === 'post' && i > 2) { const wood = [mixC(pal.rock, [240, 226, 196], 0.55), mixC(pal.rock, [150, 104, 70], 0.4)]; for (const [d0, d1, side] of [[sl0, sl1, -1], [sr0, sr1, 1]]) { if (track.forks.some((f) => f.side === side && i * DS > f.sA - 40 && i * DS < f.sB + 40)) continue; rail(d0, d1, 0.62, 0.2, wood[band]); rail(d0, d1, 0.2, 0.16, wood[1]); if (i % 4 === 0) { const q = at(p, i, d0); box(out, q[0], q[1] - 0.2, q[2], 0.2, 1.2, 0.2, p.h[i], wood[1]); } } }
      if (deck && i % 14 === 0) { for (const d of [sl0 + 2, sr0 - 2]) { const q = at(p, i, d, -30); box(out, q[0], q[1], q[2], 1.5, 28.6, 1.5, p.h[i], mixC(pal.road, [230, 220, 200], 0.4)); } if (i % 42 === 0 && !p.kind) for (const d of [sl0 - 0.4, sr0 + 0.4]) { const q = at(p, i, d); box(out, q[0], q[1] - 1, q[2], 1, 19, 1, p.h[i], pal.edge[1]); const q2 = at(p, i, d, 17.9); box(out, q2[0], q2[1], q2[2], 1.3, 0.8, 1.3, p.h[i], [255, 230, 170], 2); } }
      // Over a market lane hang striped cloths, over a back alley the washing
      if (p.look === 'market' && i % 6 === 0 && i > 8 && i < p.n - 8) { const c = [[232, 71, 43], [243, 182, 44], [47, 143, 131], [240, 226, 196]], n = (i / 6) % 3; for (let q = 0; q < 6; q++) { const a = sl0 + (sr0 - sl0) * q / 6, b = sl0 + (sr0 - sl0) * (q + 1) / 6, sag = (d) => 6.6 - 1.1 * (1 - (2 * d / (sr0 - sl0)) ** 2); quad(out, at(p, i, a, sag(a)), at(p, i, b, sag(b)), at(p, j, b, sag(b) + 0.5), at(p, j, a, sag(a) + 0.5), q & 1 ? c[3] : c[n]); } }
      if (p.look === 'washing' && i % 10 === 0 && i > 8 && i < p.n - 8) { const q = at(p, i, 0, 7.2); box(out, q[0], q[1], q[2], sr0 - sl0 + 5, 0.08, 0.08, p.h[i], [60, 56, 62]); for (let k = 0; k < 4; k++) { const d = (k - 1.5) * 1.9 + ((i * 7 + k * 5) % 5) * 0.12, tall = 0.9 + ((i + k * 3) % 4) * 0.28, w = at(p, i, d, 7.2 - tall); box(out, w[0], w[1], w[2], 1.1, tall, 0.06, p.h[i], [[240, 232, 214], [96, 142, 170], [214, 110, 80], [240, 206, 120], [130, 160, 120]][(i / 10 + k) % 5 | 0]); } }
      if (tube && p.kind) { // indoors on a short cut: a barn or a mine shed, seen from inside and outside
        const mine = p.look === 'mine', skin = mine ? mixC(pal.rock, [120, 84, 58], 0.5) : [176, 58, 44], roof = mine ? mul(pal.rock, 0.8) : [92, 74, 70], beam = mine ? [112, 78, 52] : [240, 226, 196], pts = (a, b) => [[a, -1], [a, 5], [a * 0.5 + b * 0.5, mine ? 6.2 : 8.4], [b, 5], [b, -1]], A = pts(sl0 - 0.2, sr0 + 0.2), C = pts(sl1 - 0.2, sr1 + 0.2);
        for (let q = 0; q < 4; q++) { quad(out, at(p, i, A[q][0], A[q][1]), at(p, i, A[q + 1][0], A[q + 1][1]), at(p, j, C[q + 1][0], C[q + 1][1]), at(p, j, C[q][0], C[q][1]), mul(q === 0 || q === 3 ? skin : roof, band ? 1 : 0.88)); }
        if (i % 8 === 0) { for (const d of [sl0, sr0]) { const q = at(p, i, d); box(out, q[0], q[1], q[2], 0.4, 5, 0.4, p.h[i], beam); } const q = at(p, i, 0, 4.8); box(out, q[0], q[1], q[2], sr0 - sl0, 0.35, 0.35, p.h[i], beam); box(out, q[0], q[1] - 0.7, q[2], 0.45, 0.6, 0.45, p.h[i], [255, 218, 130], 2); }
        for (const [e, o] of [[i, i - STEP], [j, j + STEP]]) if (!(p.flag[clamp(o, 0, p.n - 1)] & 1)) { const R1 = pts(sl0 - 0.2, sr0 + 0.2), R2 = mine ? [[sl0 - 7, -3], [sl0 - 4, 7], [0, 10], [sr0 + 4, 7], [sr0 + 7, -3]] : [[sl0 - 1.4, -2], [sl0 - 1.4, 5.4], [0, 9.8], [sr0 + 1.4, 5.4], [sr0 + 1.4, -2]]; for (let q = 0; q < 4; q++) quad(out, at(p, e, R1[q][0], R1[q][1]), at(p, e, R2[q][0], R2[q][1]), at(p, e, R2[q + 1][0], R2[q + 1][1]), at(p, e, R1[q + 1][0], R1[q + 1][1]), mine ? mul(pal.rock, q & 1 ? 0.95 : 1.05) : [240, 226, 196]); }
      }
      if (tube && !p.kind) {
        const wall = mixC(pal.road, [226, 214, 196], 0.45), ring = [[sl0, 0], [sl0 - 0.6, 4.4], [sl0 * 0.62, 7.6], [sr0 * 0.62, 7.6], [sr0 + 0.6, 4.4], [sr0, 0]], ring1 = [[sl1, 0], [sl1 - 0.6, 4.4], [sl1 * 0.62, 7.6], [sr1 * 0.62, 7.6], [sr1 + 0.6, 4.4], [sr1, 0]];
        for (let q = 0; q < 5; q++) { const lamp = q === 2 && band && (i / STEP >> 1) % 4 === 1; quad(out, at(p, i, ring[q][0], ring[q][1]), at(p, i, ring[q + 1][0], ring[q + 1][1]), at(p, j, ring1[q + 1][0], ring1[q + 1][1]), at(p, j, ring1[q][0], ring1[q][1]), lamp ? [255, 226, 150] : mul(wall, (band ? 1 : 0.9) * (q === 2 ? 0.7 : 1)), lamp ? 2 : 0); }
        const arch = [[-34, 2], [-22, 11], [-9, 15], [9, 15], [22, 11], [34, 2]], hill = mixC(pal.ground[0], pal.ground[1], 0.5);
        for (let q = 0; q < 5; q++) quad(out, at(p, i, arch[q][0], arch[q][1]), at(p, i, arch[q + 1][0], arch[q + 1][1]), at(p, j, arch[q + 1][0], arch[q + 1][1]), at(p, j, arch[q][0], arch[q][1]), mul(hill, 0.94 + (q & 1) * 0.08));
        for (const [e, o] of [[i, i - STEP], [j, j + STEP]]) if (!(p.flag[clamp(o, 0, p.n - 1)] & 1)) { // the mouth
          const face = mixC(pal.rock, [220, 210, 196], 0.35), RR = e === i ? ring : ring1, outer = [[-36, -3], [-23, 12], [-9.5, 16.5], [9.5, 16.5], [23, 12], [36, -3]];
          for (let q = 0; q < 5; q++) quad(out, at(p, e, RR[q][0], RR[q][1]), at(p, e, outer[q][0], outer[q][1]), at(p, e, outer[q + 1][0], outer[q + 1][1]), at(p, e, RR[q + 1][0], RR[q + 1][1]), mul(face, q === 2 ? 1.05 : 0.95));
          for (let q = 0; q < 5; q++) { const a = RR[q], b = RR[q + 1], g = 1.12, A = at(p, e, a[0], a[1]), C = at(p, e, b[0], b[1]), D = at(p, e, b[0] * g, b[1] * g), E = at(p, e, a[0] * g, a[1] * g), k = e === i ? -0.4 : 0.4, n = (v) => [v[0] + Math.sin(p.h[e]) * k, v[1], v[2] + Math.cos(p.h[e]) * k]; quad(out, n(A), n(C), n(D), n(E), pal.edge[q & 1]); }
        }
      }
    }
  });

  // ---------------------------------------------------------------- roadside
  const free = (x, z, r) => { const h = heightAt(x, z); return h && !h.hole && h.e - G * 0.6 > r ? h : null; };
  const leafy = (pal) => rng.pick(pal.leaf).map((v) => v * (0.9 + rng.next() * 0.2));
  const isRock = (n) => /^(rock|statue)/.test(n);
  for (let li = 0; li < track.legs.length; li++) {
    const L = track.legs[li], B = L.B, pal = pals[li], total = B.plants.reduce((a, q) => a + q[1], 0), len = (L.to - L.from) * DS, n = Math.round(len * B.density * 0.4);
    for (let q = 0; q < n; q++) {
      const i = L.from + rng.int(0, L.to - L.from - 1), side = rng.next() < 0.5 ? -1 : 1; let r = rng.next() * total, kind = B.plants[0][0]; for (const [k, w] of B.plants) { r -= w; if (r <= 0) { kind = k; break; } }
      if (kind === 'lightPostModern') continue;
      const big = /windmill|unit_|marquee|castle/.test(kind), w = side > 0 ? P.wr[i] + P.sr[i] : P.wl[i] + P.sl[i], d = side * (w + (big ? 16 + rng.next() * 60 : 2.5 + rng.next() ** 1.7 * 95)), x = P.x[i] - Math.cos(P.h[i]) * d, z = P.z[i] + Math.sin(P.h[i]) * d;
      const h = free(x, z, big ? 9 : /rock/.test(kind) ? 5 : 1.4); if (!h || (B.sea && h.y < seaAt[li] + 0.8) || P.flag[i]) continue;
      if (B.land === 'canyon' || B.land === 'pass') { const a = heightAt(x + 3, z), b = heightAt(x, z + 3); if (a && b && Math.abs(a.y - h.y) + Math.abs(b.y - h.y) > 5 && !/pine|rock/.test(kind)) continue; }
      plant(kind, h.s, x, h.y - 0.25, z, rng.next() * 6.28, 0.8 + rng.next() * 0.5, isRock(kind) ? pal.rock : big ? pal.ground[1] : leafy(pal));
    }
    // Lamps along the road where people live
    if (B.plants.some((q) => q[0] === 'lightPostModern')) for (let i = L.from + 6; i < L.to; i += 14) for (const side of [-1, 1]) { if (P.flag[i] & 1) continue; const w = side > 0 ? P.wr[i] + P.sr[i] : P.wl[i] + P.sl[i], q = at(P, i, side * (w + 0.5)); plant('lightPostModern', i * DS, q[0], q[1], q[2], P.h[i] - side * Math.PI / 2, 1.15, [255, 255, 255]); }
    // Arrow boards on the outside of the hard bends
    for (let i = L.from + 4; i < L.to - 4; i += 5) { const k = P.k[i]; if (Math.abs(k) < 0.0125 || P.flag[i] & 1) continue; const out = -Math.sign(k), w = out > 0 ? P.wr[i] + P.sr[i] : P.wl[i] + P.sl[i]; if ((out > 0 ? P.wr[i] : P.wl[i]) - P.xw[i] > B.w + 1) continue; chevron(solid.at(i * DS), at(P, i, out * (w + 0.6)), P.h[i], Math.sign(k), pal.edge); }
  }
  // An arrow board: dark plate, two bright arrows pointing into the bend
  function chevron(out, q, h, dir, edge) {
    const rx = -Math.cos(h), rz = Math.sin(h), bx = -Math.sin(h) * 0.08, bz = -Math.cos(h) * 0.08, p = (a, b, f = 0) => [q[0] + rx * a + bx * f, q[1] + b, q[2] + rz * a + bz * f];
    quad(out, p(-1.5, 0.7), p(1.5, 0.7), p(1.5, 2.5), p(-1.5, 2.5), edge[1]); box(out, q[0], q[1] - 0.5, q[2], 0.2, 1.3, 0.2, h, [90, 86, 92]);
    for (const c of [-0.75, 0.75]) { const x = (v) => c + v * dir; quad(out, p(x(-0.5), 0.85, 1), p(x(0), 0.85, 1), p(x(0.5), 1.6, 1), p(x(0), 1.6, 1), edge[0]); quad(out, p(x(0), 1.6, 1), p(x(0.5), 1.6, 1), p(x(0), 2.35, 1), p(x(-0.5), 2.35, 1), edge[0]); }
  }

  // Buildings: plain blocks with windows, as the machines of 1993 drew them
  const wallsOf = { houses: [[232, 196, 140], [214, 130, 92], [240, 222, 184], [186, 98, 78], [226, 170, 110], [150, 164, 150], [236, 206, 170]], towers: [[120, 112, 128], [164, 150, 146], [92, 100, 124], [186, 164, 140], [140, 96, 88], [104, 120, 126]] };
  function building(out, x, y, z, yaw, w, l, h, col, pal, gable, night) {
    const C = Math.cos(yaw), S = Math.sin(yaw), p = (a, b, c) => [x - a * C + c * S, y + b, z + a * S + c * C]; box(out, x, y - 6, z, w, h + 6, l, yaw, col, 0, mul(col, 0.7));
    const floor = gable ? 3.1 : 4.2, rows = Math.floor((h - 1) / floor), glass = night > 0.4 ? [70, 72, 104] : [96, 128, 148], lit = [255, 214, 128];
    const face = (len, f) => { const n = Math.max(1, Math.floor(len / (gable ? 3 : 4))), step = len / n; for (let r = 0; r < rows; r++) for (let q = 0; q < n; q++) { if (gable && r === 0 && q === (n >> 1)) { quad(out, f(-len / 2 + (q + 0.25) * step, 0), f(-len / 2 + (q + 0.7) * step, 0), f(-len / 2 + (q + 0.7) * step, 2.3), f(-len / 2 + (q + 0.25) * step, 2.3), [92, 62, 52]); continue; } const on = rng.next() < 0.42 && night > 0.2; const a = -len / 2 + (q + 0.24) * step, b = -len / 2 + (q + 0.76) * step, y0 = 1.1 + r * floor, y1 = y0 + floor * 0.48; quad(out, f(a, y0), f(b, y0), f(b, y1), f(a, y1), on ? lit : glass, on ? 4 : 0); } };
    const o = 0.06; face(l, (t, b) => p(-w / 2 - o, b, t)); face(l, (t, b) => p(w / 2 + o, b, t)); face(w, (t, b) => p(t, b, -l / 2 - o)); if (h < 24) face(w, (t, b) => p(t, b, l / 2 + o));
    if (gable) { const roof = rng.pick([[168, 70, 50], [126, 62, 58], [92, 84, 98], [188, 96, 58]]), r = h + Math.min(w, l) * 0.4, e = 0.5; const A = p(-w / 2 - e, h, -l / 2 - e), B1 = p(w / 2 + e, h, -l / 2 - e), D = p(w / 2 + e, h, l / 2 + e), E = p(-w / 2 - e, h, l / 2 + e), T = p(0, r, -l / 2 - e), U = p(0, r, l / 2 + e); quad(out, A, T, U, E, roof); quad(out, T, B1, D, U, mul(roof, 0.92)); tri(out, A, B1, T, mul(col, 0.95)); tri(out, E, U, D, mul(col, 0.95)); } else if (rng.next() < 0.6) { box(out, x, y + h, z, w * 0.4, 2.5, l * 0.4, yaw, mul(col, 0.8)); if (h > 40) { box(out, x, y + h + 2.5, z, 0.4, 9, 0.4, yaw, [200, 60, 50]); box(out, x, y + h + 11, z, 0.9, 0.7, 0.9, yaw, [255, 70, 50], 2); } }
  }
  for (let li = 0; li < track.legs.length; li++) {
    const L = track.legs[li], B = L.B, pal = pals[li]; if (!B.houses && !B.towers && !B.cranes) continue;
    for (const p of paths) for (const side of [-1, 1]) {
      let s = p.kind ? 4 : L.from * DS + 20; const end = p.kind ? p.len - 4 : L.to * DS - 20; if (p.kind && p.leg[0] !== li) continue;
      while (s < end) {
        const i = Math.round(s / DS), w = side > 0 ? p.wr[i] + p.sr[i] : p.wl[i] + p.sl[i];
        const l = B.towers ? 16 + rng.next() * 16 : B.cranes ? 14 : 9 + rng.next() * 9, dep = B.towers ? 16 + rng.next() * 12 : B.cranes ? 9 : 8 + rng.next() * 5; s += l * 0.5; if (s >= end) break;
        if (!(p.flag[i] & 3)) for (const row of B.towers ? [0, 1] : [0]) {
          const d = side * (w + (B.cranes ? 7 + rng.next() * 8 : 2.6) + dep / 2 + row * 34), x = p.x[i] - Math.cos(p.h[i]) * d, z = p.z[i] + Math.sin(p.h[i]) * d, c = heightAt(x, z), mine = Math.max(w + 1, Math.abs(d) - dep / 2);
          if (!c || c.hole) continue; let ok = true; for (const o of paths) { const from = o === p ? 0 : 0; void from; for (let q = 0; q < o.n; q += 4) { const D = Math.hypot(o.x[q] - x, o.z[q] - z); if (D < Math.hypot(dep, l) / 2 * 0.92 + Math.max(o.wl[q], o.wr[q]) + 1 && (o !== p || D < mine)) { ok = false; break; } } if (!ok) break; } if (!ok) continue;
          const out = solid.at(p.main[i]);
          if (B.cranes) { const tall = rng.int(1, 3), y = c.y; for (let q = 0; q < tall; q++) box(out, x, y + q * 2.7, z, 3, 2.6, 12, p.h[i] + (rng.next() < 0.2 ? 0.2 : 0), rng.pick([[196, 78, 48], [58, 104, 128], [206, 160, 62], [96, 122, 82], [150, 70, 74], [212, 202, 184]])); if (rng.next() < 0.13) crane(out, x, y, z, p.h[i] + side * Math.PI / 2); } else building(out, x, Math.min(c.y, p.y[i]), z, p.h[i], dep, l * (B.towers ? 0.86 : 0.97), B.towers ? (14 + rng.next() ** 2 * 42) * (row ? 1.7 : 1) : 5.5 + rng.next() * 7, mul(rng.pick(wallsOf[B.towers ? 'towers' : 'houses']), pal.night > 0.4 ? 0.8 : 1), pal, !B.towers, pal.night);
        }
        s += l * 0.5 + (B.towers ? 2 : B.cranes ? 7 : rng.next() < 0.2 ? 7 : 0.6);
      }
    }
  }
  function crane(out, x, y, z, yaw) { const c = [214, 92, 44], C = Math.cos(yaw), S = Math.sin(yaw), p = (a, f) => [x - a * C + f * S, z + a * S + f * C]; for (const [a, f] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { const q = p(a, f); box(out, q[0], y, q[1], 1.1, 27, 1.1, yaw, c); } const m = p(0, -8); box(out, m[0], y + 27, m[1], 2.4, 2.4, 52, yaw, c); const t = p(0, 4); box(out, t[0], y + 29.4, t[1], 1, 11, 1, yaw, c); const k = p(0, 0); box(out, k[0], y + 24, k[1], 3.4, 2.6, 4, yaw, [240, 226, 196]); box(out, t[0], y + 40, t[1], 1.2, 0.8, 1.2, yaw, [255, 80, 50], 2); }

  // Ships, balloons, a crowd at every gate
  const crowd = (s, side, name) => { const i = clamp(Math.round(s / DS), 0, P.n - 1), w = side > 0 ? P.wr[i] + P.sr[i] : P.wl[i] + P.sl[i], q = at(P, i, side * (w + 7)), g = heightAt(q[0], q[2]); if (!g || P.flag[i] & 3) return; const yaw = P.h[i] - side * Math.PI / 2; plant(name, s, q[0], P.y[i] - 0.5, q[2], yaw, 1.5, [255, 255, 255]); box(solid.at(s), q[0], P.y[i] - 8, q[2], 11, 7.6, 11, P.h[i], mixC(pals[P.leg[i]].road, [220, 210, 190], 0.4)); };
  track.legs.forEach((L, li) => {
    const B = L.B, pal = pals[li];
    if (B.sea) for (let q = 0; q < 6; q++) { const i = L.from + Math.round((q + rng.next()) / 6 * (L.to - L.from - 2)), side = B.cranes ? (rng.next() < 0.5 ? -1 : 1) : seaSide[li], d = side * (120 + rng.next() * 70), x = P.x[i] - Math.cos(P.h[i]) * d, z = P.z[i] + Math.sin(P.h[i]) * d, c = heightAt(x, z); if (c && c.y < seaAt[li] - 2 && c.e > 60) plant(rng.pick(B.cranes ? ['boat029', 'boat028', 'boat019', 'boat021', 'ferry'] : ['boat001', 'boat025', 'boat001', 'ferry', 'speedboat']), i * DS, x, seaAt[li] - 0.6, z, P.h[i] + rng.next() * 0.8 - 0.4, B.cranes ? 1.8 : 1.2, [226, 90, 60]); }
    if (li > 0 || true) for (const [ds, side, name] of [[-26, -1, 'grandStandCovered'], [-26, 1, 'grandStand'], [-40, -1, 'grandStand'], [-40, 1, 'grandStandCovered'], [16, 1, 'grandStand'], [16, -1, 'grandStandCovered']]) crowd(track.gates[li].s + ds, side, name);
  });
  for (const [ds, side] of [[96, -1], [96, 1], [110, -1], [110, 1], [124, 1]]) crowd(ds, side, 'grandStand');
  const balloons = []; track.legs.forEach((L, li) => { if (/farm|coast|canyon/.test(L.biome) && pals[li].night < 0.5) for (let q = 0; q < 7; q++) { const i = L.from + rng.int(0, L.to - L.from - 1), d = (rng.next() < 0.5 ? -1 : 1) * (70 + rng.next() * 110); balloons.push({ s: i * DS, x: P.x[i] - Math.cos(P.h[i]) * d, y: P.y[i] + 45 + rng.next() * 45, z: P.z[i] + Math.sin(P.h[i]) * d, r: 7 + rng.next() * 4, c: rng.pick([[232, 71, 43], [243, 182, 44], [47, 143, 131], [122, 75, 176]]) }); } });
  for (const b of balloons) { const out = solid.at(b.s), N = 8, ring = (t, k) => { const a = k / N * 6.283, r = Math.sin(t) * b.r * (t > 1.9 ? 0.85 : 1); return [b.x + Math.cos(a) * r, b.y + Math.cos(t) * b.r * 1.15, b.z + Math.sin(a) * r]; }; for (let t = 0; t < 5; t++) for (let k = 0; k < N; k++) quad(out, ring(t * 0.55 + 0.02, k), ring(t * 0.55 + 0.02, k + 1), ring((t + 1) * 0.55, k + 1), ring((t + 1) * 0.55, k), k & 1 ? b.c : [250, 238, 210]); box(out, b.x, b.y - b.r * 1.7, b.z, 2, 1.6, 2, 0, [140, 96, 60]); }

  // Gates: two checkered towers and a beam. The shutter and the numbers move, so the painter draws those.
  track.gates.forEach((g, gi) => {
    const i = Math.round(g.s / DS), out = solid.at(g.s), pal = pals[g.leg], w = P.wr[i] + 0.8, last = gi === track.gates.length - 1;
    for (const side of [-1, 1]) { const q = at(P, i, side * (w + 1.6)); for (let k = 0; k < 10; k++) box(out, q[0], q[1] - 1 + k * 1.15, q[2], 3.2, 1.15, 3.2, P.h[i], (k + (side > 0 ? 1 : 0)) & 1 ? [38, 36, 44] : [244, 236, 214]); box(out, q[0], q[1] + 10.5, q[2], 4, 5.2, 2.6, P.h[i], last ? [243, 182, 44] : [216, 60, 42]); box(out, q[0], q[1] + 15.7, q[2], 1, 1, 1, P.h[i], [255, 230, 150], 2); }
    const m = at(P, i, 0, 10.5); box(out, m[0], m[1], m[2], w * 2, 5.2, 2.6, P.h[i], last ? [243, 182, 44] : [216, 60, 42]); box(out, m[0], m[1] - 0.5, m[2], w * 2, 0.5, 3, P.h[i], [38, 36, 44]);
    signs.push({ kind: 'gate', gate: gi, s: g.s, x: m[0], y: m[1] + 2.6, z: m[2], h: P.h[i], w: 10.5, tall: 4.2, off: 1.42, side: -w * 0.46 });
  });
  // The winner's car park: five bays, one of them golden, a sign, stands, flags and a cup. The painter adds the crowd.
  { const i0 = Math.round(track.lot.s / DS), S0 = track.lot.s, o = {}, h = P.h[i0], out = solid.at(S0), W = P.wr[i0] - 0.8, pt = (f, d, up = 0) => { place(P, S0 + f, d, o); return [o.x, o.y + up, o.z]; }, flat = (f0, f1, d0, d1, up, c) => quad(out, pt(f0, d0, up), pt(f0, d1, up), pt(f1, d1, up), pt(f1, d0, up), c), at3 = (f, d, up, w, tall, l, c, fl = 0, turn = 0) => { const q = pt(f, d, up); box(out, q[0], q[1], q[2], w, tall, l, h + turn, c, fl); }, white = [244, 236, 214], ink = [38, 36, 44], gold = [243, 182, 44], red = [216, 60, 42];
    for (let f = -24; f < 9; f += 3) flat(f, f + 3, -W, W, 0.07, mixC(pals[track.legs.length - 1].road, [120, 116, 128], 0.35));
    for (let k = 0; k < 14; k++) flat(-25.6, -24, -W + k * W / 7, -W + (k + 1) * W / 7, 0.08, k & 1 ? ink : white); // a chequered line to cross on the way in
    flat(-3.9, 3.9, -2.75, 2.75, 0.1, gold); for (let k = -3; k < 3; k++) flat(-3.9, 3.9, (k + 0.5) * 5.5 - 0.12, (k + 0.5) * 5.5 + 0.12, 0.13, white); flat(3.7, 3.95, -13.9, 13.9, 0.13, white);
    for (let k = -2; k <= 2; k++) at3(3.1, k * 5.5, 0.1, 2.6, 0.28, 0.4, k ? white : red);
    for (let k = -8; k < 8; k++) at3(6.4, (k + 0.5) * 2, 0, 2, 0.9, 0.5, k & 1 ? red : white); // a low wall, the crowd stands behind it
    for (const e of [-1, 1]) { for (let k = 0; k < 7; k++) at3(9, e * 8.6, k * 1.05, 0.9, 1.05, 0.9, k & 1 ? ink : white); for (let k = 0; k < 6; k++) at3(-20 + k * 4.6, e * (W + 0.3), 0, 0.6, 0.7, 4.6, k & 1 ? red : white); const g = pt(-1, e * 9.4); box(out, g[0], g[1], g[2], 1.3, 0.5, 1.6, h, ink); box(out, g[0], g[1] + 0.5, g[2], 0.8, 1.3, 0.8, h, gold); box(out, g[0], g[1] + 1.8, g[2], 1, 0.3, 1, h, red);
      for (const [f, d] of [[-22, W + 1.6], [-8, W + 1.6], [6, W + 1.6]]) { const q = pt(f, e * d, -0.2); plant(f === -8 ? 'flagCheckers' : 'flagRed', S0, q[0], q[1], q[2], h + (e > 0 ? Math.PI : 0), 1.2, [255, 255, 255]); } const t = pt(9.6, e * 14.2, -0.3); plant('bannerTowerRed', S0, t[0], t[1], t[2], h, 1.1, [255, 255, 255]); }
    at3(9, 0, 7.2, 18.4, 3.8, 0.5, red); signs.push({ kind: 'win', s: S0, ...(([x, y, z]) => ({ x, y, z }))(pt(9, 0, 9.1)), h, w: 17.4, tall: 3.3, off: 0.34, side: 0 });
    for (const [f, d, turn, name] of [[21, 0, 0, 'grandStandCovered'], [21, 11.5, 0, 'grandStand'], [21, -11.5, 0, 'grandStand'], [-14, W + 9, -1, 'grandStand'], [-14, -W - 9, 1, 'grandStand'], [-2, W + 9, -1, 'grandStandCovered'], [-2, -W - 9, 1, 'grandStandCovered']]) { const q = pt(f, d); plant(name, S0, q[0], q[1] + 0.4, q[2], h + turn * Math.PI / 2, 1.5, [255, 255, 255]); box(out, q[0], q[1] - 7.2, q[2], 11, 7.6, 11, h, mixC(pals[track.legs.length - 1].road, [220, 210, 190], 0.4)); }
    // The cup, on a plinth between two bays
    const c = pt(1.6, -5.5); for (let k = 0; k < 2; k++) box(out, c[0], c[1] + k * 0.7, c[2], 2 - k * 0.5, 0.7, 2 - k * 0.5, h, k ? white : ink); const prof = [[0.55, 1.4], [0.18, 1.7], [0.18, 2.2], [0.62, 2.6], [0.86, 3.6], [0.95, 3.75]], N = 8, ring = (q, k) => { const a = k / N * 6.2832; return [c[0] + Math.cos(a) * prof[q][0], c[1] + prof[q][1], c[2] + Math.sin(a) * prof[q][0]]; }; for (let q = 0; q < prof.length - 1; q++) for (let k = 0; k < N; k++) quad(out, ring(q, k), ring(q + 1, k), ring(q + 1, k + 1), ring(q, k + 1), k & 1 ? gold : [255, 214, 104]); for (const e of [-1, 1]) at3(1.6, -5.5 + e * 1.05, 2.8, 0.42, 0.7, 0.2, gold);
    // Pennants from pole to pole, with a lamp at each end
    for (const f of [-22, 6]) for (let k = 0; k < 16; k++) { const d = (q) => -W - 1.6 + (2 * W + 3.2) * q / 16, sag = (q) => 8 - 1.7 * (1 - (q / 8 - 1) ** 2), a = pt(f, d(k + 0.1), sag(k + 0.1)), b = pt(f, d(k + 0.9), sag(k + 0.9)), m = pt(f, d(k + 0.5), sag(k + 0.5) - 1); tri(out, a, b, m, [red, gold, [47, 143, 131], white][k & 3]); }
    for (const [f, d] of [[-24, W + 2.6], [-24, -W - 2.6], [8, W + 2.6], [8, -W - 2.6]]) { const q = pt(f, d); plant('lightPostModern', S0, q[0], q[1], q[2], h - Math.sign(d) * Math.PI / 2, 1.3, [255, 255, 255]); }
  }
  // Lane boards for the parts
  track.parts.forEach((q, n) => { const i = Math.round(q.s / DS), out = solid.at(q.s), w = P.wr[i]; for (const side of [-1, 1]) { const o = at(P, i, side * (w + 0.8)); box(out, o[0], o[1] - 0.5, o[2], 0.6, 10, 0.6, P.h[i], [58, 54, 62]); } const m = at(P, i, 0, 9.2); box(out, m[0], m[1], m[2], w * 2 + 2, 0.5, 0.6, P.h[i], [58, 54, 62]); for (let k = 0; k < 3; k++) signs.push({ kind: 'part', n, lane: k, part: q.pick[k], s: q.s, ...(([x, y, z]) => ({ x, y, z }))(at(P, i, (k - 1) * w * 0.667, 7.2)), h: P.h[i], w: w * 0.6, tall: 3, off: 0.2, side: 0 }); });
  // Ramps
  for (const r of track.ramps) { const p = r.path, o = {}, out = solid.at(p.kind ? sample(p, r.s, 'main') : r.s), pal = pals[p.leg[Math.round(r.s / DS)]], pt = (s, d, up) => { place(p, s, d, o); return [o.x, o.y + up, o.z]; }; for (let q = 0; q < 4; q++) { const a = q / 4, b = (q + 1) / 4; quad(out, pt(r.s + a * r.len, r.d - r.w, a * r.h + 0.04), pt(r.s + a * r.len, r.d + r.w, a * r.h + 0.04), pt(r.s + b * r.len, r.d + r.w, b * r.h + 0.04), pt(r.s + b * r.len, r.d - r.w, b * r.h + 0.04), q & 1 ? pal.edge[0] : pal.edge[1]); } if (p.look === 'logs') for (let q = 0; q < 6; q++) { const m = pt(r.s + (q + 0.5) / 6 * r.len, r.d, (q + 0.5) / 6 * r.h - 0.22); box(out, m[0], m[1], m[2], r.w * 2 + 0.6, 0.42, 0.7, o.h, q & 1 ? [150, 104, 70] : [122, 82, 56]); }
    for (const e of [-1, 1]) tri(out, pt(r.s, r.d + e * r.w, 0), pt(r.s + r.len, r.d + e * r.w, 0), pt(r.s + r.len, r.d + e * r.w, r.h), [90, 70, 60]); quad(out, pt(r.s + r.len, r.d - r.w, 0), pt(r.s + r.len, r.d + r.w, 0), pt(r.s + r.len, r.d + r.w, r.h), pt(r.s + r.len, r.d - r.w, r.h), [110, 84, 66]); }
  // Slick patches, the nose between two roads, start line
  for (const q of track.slicks) { const p = q.path, o = {}, snow = track.legs[p.leg[Math.round(q.s / DS)]].B.slippery, c = snow ? [176, 214, 236] : [70, 74, 92], pt = (s, d) => { place(p, s, d, o); return [o.x, o.y + 0.05, o.z]; }; for (let k = 0; k < 6; k++) { const a = q.s - q.len / 2 + k * q.len / 6, b = a + q.len / 6, wa = q.w * Math.sin((k + 0.25) / 6.5 * Math.PI), wb = q.w * Math.sin((k + 1.25) / 6.5 * Math.PI) || q.w * 0.2; quad(solid.at(q.s), pt(a, q.d - wa), pt(a, q.d + wa), pt(b, q.d + wb), pt(b, q.d - wb), k & 1 ? c : mul(c, 1.12)); } }
  for (const f of track.forks) { const pal = pals[f.leg]; for (const [s, turn] of [[f.sS, 1], [f.sM, 0]]) { const o = place(P, s, f.side * (Math.abs(turn ? f.dS : f.dM) - f.w - 0.7), {}); if (turn) { for (let k = 0; k < 3; k++) box(solid.at(s), o.x, o.y + k * 0.7, o.z, 1.2, 0.7, 1.4, o.h, k & 1 ? pal.edge[0] : pal.edge[1]); signs.push({ kind: 'fork', side: 0, dir: f.side, s, x: o.x, y: o.y + 3.6, z: o.z, h: o.h, w: 5.2, tall: 2.6, off: 0.3, name: f.sign }); } }
    const p = f.path; if (p.cliff) { const q = p.cliff, hi = (d) => at(p, q, d, 0), a = -p.wl[q] - p.sl[q], b = p.wr[q] + p.sr[q]; const wall = (d) => at(p, q, d, -p.lift[q] - 1); for (let k = 0; k < 8; k++) quad(solid.at(p.main[q]), wall(a + (b - a) * k / 8), wall(a + (b - a) * (k + 1) / 8), hi(a + (b - a) * (k + 1) / 8), hi(a + (b - a) * k / 8), k & 1 ? [243, 182, 44] : [38, 36, 44]); }
  }
  // Billboards on long legs
  for (let q = 0; q < track.legs.length * 7; q++) { const s = 300 + rng.next() * (track.len - 900), i = Math.round(s / DS), side = rng.next() < 0.5 ? -1 : 1; if (P.flag[i] || track.gates.some((g) => Math.abs(g.s - s) < 160)) continue; const w = side > 0 ? P.wr[i] + P.sr[i] : P.wl[i] + P.sl[i], d = side * (w + 9), p = at(P, i, d), c = free(p[0], p[2], 1.5); if (!c || c.y < P.y[i] - 7 || track.legs[P.leg[i]].B.houses || track.legs[P.leg[i]].B.towers) continue; const yaw = P.h[i] - side * 0.35; for (const e of [-3.4, 3.4]) box(solid.at(s), p[0] - Math.cos(yaw) * e, c.y - 1, p[2] + Math.sin(yaw) * e, 0.35, 5, 0.35, yaw, [96, 76, 62]); signs.push({ kind: 'ad', ad: rng.int(0, 7), s, x: p[0], y: c.y + 5.6, z: p[2], h: yaw, w: 9, tall: 4.4, off: 0, side: 0, back: 1 }); }

  const inst = {}; for (const [name, list] of plants) { list.sort((a, b) => a.s - b.s); const f = new Float32Array(list.length * 8), ss = new Float32Array(list.length); list.forEach((p, i) => { f.set([p.x, p.y, p.z, p.yaw, p.tint[0] / 255, p.tint[1] / 255, p.tint[2] / 255, p.scale], i * 8); ss[i] = p.s; }); inst[name] = { f, s: ss, n: list.length }; }
  // The far ground under everything: the lowest road ahead, or the sea.
  const floor = new Float32Array(P.n); for (let i = 0; i < P.n; i++) { const leg = P.leg[i]; if (seaAt[leg] > -1e8) { floor[i] = seaAt[leg] - 0.3; continue; } let lo = 1e9; for (let q = i - 40; q < i + 260; q += 10) lo = Math.min(lo, P.y[clamp(q, 0, P.n - 1)]); floor[i] = lo - 14; }
  const groundY = (x, z) => { const h = heightAt(x, z); return h ? h.y : null; }, waterY = (x, z) => { const c = cells.get(key(Math.round(x / G), Math.round(z / G))); return c && c.wet !== null && c.wet > -1e8 ? c.wet : null; };
  return { groundY, waterY, solid: solid.bake(), inst, signs: signs.sort((a, b) => a.s - b.s), floor, seaAt, seaSide };
}
