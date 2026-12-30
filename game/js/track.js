// Turns a tour into roads. Pure: no DOM, runs in Node.
// A path is a line of samples DS metres apart. A car's place is (path, s along, d across; d > 0 is right).
// Heading h: forward is (sin h, cos h), right is (-cos h, sin h). A right-hand bend has k > 0 and lowers h.
import { PHRASES, BIOMES, SLOTS } from './data.js';
import { makeRng } from './rng.js';

export const DS = 3;
const rad = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

function makePath(n) {
  const p = { n, len: (n - 1) * DS };
  for (const k of ['x', 'y', 'z', 'h', 'k', 'g', 'wl', 'wr', 'sl', 'sr', 'main', 'xw']) p[k] = new Float32Array(n);
  p.leg = new Uint8Array(n); p.flag = new Uint8Array(n); // 1 tunnel, 2 bridge
  return p;
}
const blur = (a, r) => { const n = a.length, out = new Float32Array(n); let sum = 0, c = 0; for (let i = 0; i < Math.min(r, n); i++) { sum += a[i]; c++; } for (let i = 0; i < n; i++) { if (i + r < n) { sum += a[i + r]; c++; } if (i - r - 1 >= 0) { sum -= a[i - r - 1]; c--; } out[i] = sum / c; } return out; };

export function buildTrack(tour) {
  const rng = makeRng(tour.seed || 1);
  const seg = []; // per sample: turn rate, climb rate, leg
  const marks = [], legs = [];
  let heading = 0, side = rng.next() < 0.5 ? 1 : -1;
  tour.legs.forEach(([biome, pal, list], li) => {
    const B = BIOMES[biome], from = seg.length;
    const names = [li ? 'gate' : 'start', ...list.split(' '), 'run'];
    for (const name of names) {
      const ph = PHRASES[name]; if (!ph) throw new Error('unknown phrase ' + name);
      const net = ph.p.reduce((a, q) => a + q[1], 0);
      let m = Math.abs(net) < 1 ? (side = -side) : (Math.abs(heading + net) < Math.abs(heading - net) ? 1 : -1);
      if (Math.abs(net) >= 1 && Math.abs(heading) < 8) m = side = -side;
      const a = seg.length;
      for (const [len, turn, dy] of ph.p) { const c = Math.max(1, Math.round(len / DS)); for (let i = 0; i < c; i++) seg.push([turn * m * rad / (c * DS), dy / (c * DS), li]); }
      heading += net * m;
      marks.push({ ph, name, a, b: seg.length, m, li });
    }
    legs.push({ biome, pal, B, from, to: seg.length, s0: from * DS, s1: 0, slots: SLOTS[li] });
  });
  // A run-out behind the last gate.
  for (let i = 0; i < 130; i++) seg.push([0, 0, tour.legs.length - 1]);

  const n = seg.length, P = makePath(n);
  let k = new Float32Array(seg.map((q) => q[0])), g = new Float32Array(seg.map((q) => q[1]));
  k = blur(blur(k, 3), 3); g = blur(blur(blur(g, 9), 9), 7);
  P.k.set(k); P.g.set(g);
  let x = 0, y = 0, z = 0, h = 0;
  for (let i = 0; i < n; i++) {
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.h[i] = h; P.main[i] = i * DS; P.leg[i] = seg[i][2];
    const hm = h - k[i] * DS / 2; x += Math.sin(hm) * DS; z += Math.cos(hm) * DS; h -= k[i] * DS; y += g[i] * DS;
  }
  // Widths ease from one leg to the next.
  let w = new Float32Array(n), sh = new Float32Array(n);
  for (let i = 0; i < n; i++) { const B = legs[seg[i][2]].B; w[i] = B.w; sh[i] = B.sh; }
  for (const mk of marks) {
    const L = mk.b - mk.a;
    if (mk.ph.narrow) for (let i = mk.a + Math.round(L * mk.ph.narrow[0]); i < mk.a + L * mk.ph.narrow[1]; i++) w[i] = mk.ph.narrow[2];
    if (mk.ph.tunnel) for (let i = mk.a + Math.round(L * mk.ph.tunnel[0]); i < mk.a + L * mk.ph.tunnel[1]; i++) { P.flag[i] |= 1; }
    if (mk.ph.bridge) for (let i = mk.a + Math.round(L * mk.ph.bridge[0]); i < mk.a + L * mk.ph.bridge[1]; i++) { P.flag[i] |= 2; }
  }
  for (let i = 0; i < n; i++) if (P.flag[i]) sh[i] = 1.2;
  let xw = new Float32Array(n); for (const mk of marks) if (mk.ph.wide) { const L = mk.b - mk.a, [a, b, m] = mk.ph.wide; for (let i = mk.a + Math.round(L * a); i < mk.a + L * b; i++) if (!P.flag[i]) xw[i] = m; }
  // Behind the last gate the road opens into a small car park, for the one who won.
  const lot = n - 72; for (let i = lot - 16; i < lot + 22; i++) xw[i] = 8;
  xw = blur(blur(xw, 7), 7); P.xw.set(xw);
  w = blur(w, 8).map((v, i) => v + xw[i]); sh = blur(sh, 5);
  P.wl.set(w); P.wr.set(w); P.sl.set(sh); P.sr.set(sh);

  const track = { tour, P, legs, forks: [], ramps: [], cells: [], blocks: [], slicks: [], traffic: [], gates: [], parts: [], lot: { s: lot * DS }, len: n * DS };
  const extra = (path, list, a, b, m, li, half) => {
    for (const e of list || []) {
      const s = a + (b - a) * e.at, W = half || legs[li].B.w, d = (e.d || 0) * m * W;
      if (e.k === 'cells') for (let i = 0; i < e.n; i++) track.cells.push({ path, s: s + i * 14, d: clamp(d, -W + 1.4, W - 1.4), air: e.air || 0, back: 0 });
      else if (e.k === 'ramp') track.ramps.push({ path, s, d, w: Math.min(e.w, W), len: 11, h: 2.2 });
      else if (e.k === 'slick') track.slicks.push({ path, s, d, w: e.w, len: e.len });
      else if (e.k === 'rocks') track.blocks.push({ path, s, d, r: 1.5, model: 'rock', solid: true });
      else if (e.k === 'crates') track.blocks.push({ path, s, d, r: 1.2, model: 'crate', solid: false });
      else if (e.k === 'cones') for (let i = 0; i < e.n; i++) track.blocks.push({ path, s: s + i * 7, d: d * (1 - i * 0.08), r: 0.5, model: 'pylon', solid: false });
      else if (e.k === 'traffic') for (let i = 0; i < e.n; i++) track.traffic.push({ s: s + i * e.gap + rng.next() * 25, d: rng.pick([-0.62, -0.05, 0.6]) * W, v: 21 + rng.next() * 7, kind: rng.int(0, 5), leg: li });
    }
  };
  for (const mk of marks) {
    extra(P, mk.ph.x, mk.a * DS, mk.b * DS, mk.m, mk.li);
    if (mk.ph.fork) { const f = buildFork(P, mk, legs[mk.li]); if (f) { track.forks.push(f); extra(f.path, mk.ph.fork.x, 0, f.path.len, mk.m, mk.li, mk.ph.fork.w); if (f.path.cliff) track.ramps.push({ path: f.path, s: f.path.cliff * DS - 16, d: 0, w: f.w, len: 11, h: 2.2 }); } }
  }
  legs.forEach((L, i) => {
    L.s1 = L.to * DS - 60; const next = legs[i + 1]; if (next) next.s0 = L.s1;
    track.gates.push({ s: L.s1, slots: L.slots, leg: i });
    if (next) { const pool = rng.pickDistinct([0, 1, 2, 3, 4, 5], 3); track.parts.push({ s: L.s1 + 150, pick: pool, leg: i + 1 }); }
  });
  track.cells.forEach((c, i) => { c.i = i; });
  racingLine(P, w); for (const f of track.forks) racingLine(f.path, f.path.wl);
  return track;
}

// The quickest way round: the line inside the road that bends the least. The curvature of a line d(s) is k + d''.
function racingLine(p, w) {
  const step = 4, h = step * DS, m = Math.max(5, Math.ceil(p.n / step) + 1), k = new Float32Array(m), lim = new Float32Array(m), d = new Float32Array(m + 4);
  for (let i = 0; i < m; i++) { let a = 0; for (let q = 0; q < step; q++) a += p.k[Math.min(p.n - 1, i * step + q - 2 < 0 ? 0 : i * step + q - 2)]; k[i] = a / step; lim[i] = Math.max(0.5, w[Math.min(p.n - 1, i * step)] - 2.1); }
  for (let it = 0; it < 900; it++) for (let i = 0; i < m; i++) {
    const km = k[Math.max(0, i - 1)], kp = k[Math.min(m - 1, i + 1)], j = i + 2;
    const v = (-h * h * (km - 2 * k[i] + kp) - d[j - 2] + 4 * d[j - 1] + 4 * d[j + 1] - d[j + 2]) / 6;
    d[j] += (clamp(v, -lim[i], lim[i]) - d[j]) * 1.35; d[j] = clamp(d[j], -lim[i], lim[i]);
  }
  p.line = new Float32Array(p.n); p.kl = new Float32Array(p.n);
  for (let i = 0; i < p.n; i++) { const f = i / step, a = Math.min(m - 2, f | 0), u = f - a; p.line[i] = d[a + 2] + (d[a + 3] - d[a + 2]) * u; }
  p.line = blur(p.line, 2);
  for (let i = 0; i < p.n; i++) { const a = Math.max(0, i - 3), b = Math.min(p.n - 1, i + 3); p.kl[i] = p.k[i] + (p.line[a] - 2 * p.line[i] + p.line[b]) / (9 * DS * DS); }
  p.kl = blur(p.kl, 3);
}

// The short way through a fork: a smooth curve from one side of the road to the same side further on.
function buildFork(P, mk, leg) {
  const f = mk.ph.fork, L = mk.b - mk.a, ia = mk.a + Math.round(L * f.a), ib = mk.a + Math.round(L * f.b);
  const side = -mk.m, bw = f.w, W = leg.B.w, off = side * (W - bw), wave = f.wave || 0;
  const at = (i, d) => ({ x: P.x[i] - Math.cos(P.h[i]) * d, z: P.z[i] + Math.sin(P.h[i]) * d, y: P.y[i], tx: Math.sin(P.h[i]), tz: Math.cos(P.h[i]) });
  const A = at(ia, off), B = at(ib, off), D = Math.hypot(B.x - A.x, B.z - A.z);
  const pts = []; let len = 0;
  for (let i = 0; i <= 400; i++) {
    const t = i / 400, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, e = t3 - t2;
    const q = { x: a * A.x + b * D * A.tx + c * B.x + e * D * B.tx, z: a * A.z + b * D * A.tz + c * B.z + e * D * B.tz, y: A.y + (B.y - A.y) * (3 * t2 - 2 * t3) };
    if (wave) { const dx = (6 * t2 - 6 * t) * A.x + (3 * t2 - 4 * t + 1) * D * A.tx + (6 * t - 6 * t2) * B.x + (3 * t2 - 2 * t) * D * B.tx, dz = (6 * t2 - 6 * t) * A.z + (3 * t2 - 4 * t + 1) * D * A.tz + (6 * t - 6 * t2) * B.z + (3 * t2 - 2 * t) * D * B.tz, l = Math.hypot(dx, dz) || 1, o = wave * Math.sin(t * 4 * Math.PI) * Math.sin(t * Math.PI) ** 2; q.x -= dz / l * o; q.z += dx / l * o; }
    if (i) len += Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z); q.s = len; pts.push(q);
  }
  const n = Math.floor(len / DS) + 1, S = []; let j = 0;
  for (let i = 0; i < n; i++) { const s = i * DS; while (j < 399 && pts[j + 1].s < s) j++; const u = clamp((s - pts[j].s) / (pts[j + 1].s - pts[j].s || 1), 0, 1); S.push({ x: pts[j].x + (pts[j + 1].x - pts[j].x) * u, y: pts[j].y + (pts[j + 1].y - pts[j].y) * u, z: pts[j].z + (pts[j + 1].z - pts[j].z) * u }); }
  // Where the two roads have come apart, seen from the main road.
  let near = ia; const lat = [];
  for (const q of S) { let best = 1e9; for (let i = Math.max(0, near - 12); i < Math.min(P.n, near + 60); i++) { const dd = (q.x - P.x[i]) ** 2 + (q.z - P.z[i]) ** 2; if (dd < best) { best = dd; near = i; } } lat.push({ i: near, d: -(q.x - P.x[near]) * Math.cos(P.h[near]) + (q.z - P.z[near]) * Math.sin(P.h[near]) }); }
  const apart = (e) => e.d * side - W - bw;
  let a = 0; while (a < n && apart(lat[a]) < 1.4) a++;
  let b = n - 1; while (b > a && apart(lat[b]) < 1.4) b--;
  if (b - a < 20) return null;
  const widen = (from, to) => { for (let q = from; q !== to; q += Math.sign(to - from)) { const e = lat[q]; const arr = side > 0 ? P.wr : P.wl, sa = side > 0 ? P.sr : P.sl; for (let i = e.i - 1; i <= e.i + 1; i++) { arr[i] = Math.max(arr[i], e.d * side + bw); if (q >= a - 8 || q <= b + 8) sa[i] = Math.min(sa[i], 3); } } };
  widen(0, a + 1); widen(n - 1, b - 1);
  // A little further than where they meet: whoever comes out of the short cut must not land outside the road's edge.
  for (const [e, dir] of [[lat[a], 1], [lat[b], -1]]) { const arr = side > 0 ? P.wr : P.wl; for (let i = 1; i <= 3; i++) arr[e.i + dir * i] = Math.max(arr[e.i + dir * i], e.d * side + bw); }
  // The way in, seen from the main road: where the short cut's middle is and which way it heads, metre by metre until they part.
  const lead = { s: ia * DS, d: [], h: [] };
  for (let i = ia, q = 0; i <= lat[a].i + 3; i++) { while (q < n - 2 && lat[q].i < i) q++; const e = S[q], g = S[q + 1]; let dh = Math.atan2(g.x - e.x, g.z - e.z) - P.h[i]; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI; lead.d.push(lat[q].d); lead.h.push(-dh); }
  const m = b - a + 1, path = makePath(m);
  for (let i = 0; i < m; i++) {
    const q = S[a + i], q0 = S[Math.max(0, a + i - 1)], q1 = S[Math.min(n - 1, a + i + 1)];
    path.x[i] = q.x; path.y[i] = q.y; path.z[i] = q.z; path.h[i] = Math.atan2(q1.x - q0.x, q1.z - q0.z);
    path.wl[i] = path.wr[i] = bw; path.leg[i] = mk.li;
    const gap = Math.max(0, apart(lat[a + i])), sh = Math.min(leg.B.sh, 3, gap * 0.45);
    path.sl[i] = side > 0 ? sh : Math.min(3, leg.B.sh); path.sr[i] = side > 0 ? Math.min(3, leg.B.sh) : sh;
    path.main[i] = lat[a + i].i * DS;
  }
  // Grass between the roads narrows to nothing where they part.
  for (let i = 0; i < m; i++) { const e = lat[a + i], gap = Math.max(0, apart(e)), arr = side > 0 ? P.sr : P.sl; arr[e.i] = Math.min(arr[e.i], Math.max(0.3, gap * 0.45)); }
  for (let i = 0; i < m; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1); let dh = path.h[i1] - path.h[i0]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; path.k[i] = -dh / ((i1 - i0) * DS); path.g[i] = (path.y[i1] - path.y[i0]) / ((i1 - i0) * DS); }
  // Headings run on without jumps of a full turn.
  const base = P.h[lat[a].i]; let turn = Math.round((base - path.h[0]) / (2 * Math.PI)) * 2 * Math.PI; for (let i = 0; i < m; i++) { if (i) { let dh = path.h[i] + turn - path.h[i - 1]; while (dh > Math.PI) { turn -= 2 * Math.PI; dh -= 2 * Math.PI; } while (dh < -Math.PI) { turn += 2 * Math.PI; dh += 2 * Math.PI; } } path.h[i] += turn; }
  // How far along the race a car on the short way is: evenly from where the roads part to where they meet. (main is the nearest piece of the big road, which jumps.)
  path.prog = new Float32Array(m); for (let i = 0; i < m; i++) path.prog[i] = (lat[a].i + (lat[b].i - lat[a].i) * i / (m - 1)) * DS;
  path.kind = f.kind; path.look = f.look || ''; path.lift = new Float32Array(m);
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  if (f.rollers) for (let i = 0; i < m; i++) { const s = i * DS, e = smooth(Math.min(s, (m - 1) * DS - s) / 60); path.y[i] += f.rollers[0] * e * (1 - Math.cos(s / f.rollers[1] * 2 * Math.PI)); }
  if (f.deck) { const [u0, u1, u2, up] = f.deck, end = Math.round(m * u2 / 2) * 2; path.cliff = end; for (let i = 0; i < m; i++) { const q = i <= end ? up * smooth((i / m - u0) / (u1 - u0)) : 0; path.lift[i] = q; path.y[i] += q; if (q > 0.3) path.flag[i] |= 2; } }
  if (f.roof) for (let i = Math.round(m * f.roof[0] / 2) * 2; i < m * f.roof[1]; i++) path.flag[i] |= 1;
  for (let i = 0; i < m; i++) { if (path.flag[i]) path.sl[i] = path.sr[i] = 0.7; const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1); path.g[i] = (path.y[i1] - path.y[i0]) / ((i1 - i0) * DS); }
  if (f.gap) { path.gap = [path.len * 0.33, path.len * 0.33 + 24]; } // a ditch to fly over
  return { path, side, lead, sign: f.sign, kind: f.kind, w: bw, sA: ia * DS, sS: lat[a].i * DS, dS: lat[a].d, sM: lat[b].i * DS, dM: lat[b].d, sB: ib * DS, saves: (lat[b].i - lat[a].i) * DS - path.len, leg: mk.li };
}

// ---------------------------------------------------------------- reading a path
const wrapI = (p, s) => { const f = clamp(s / DS, 0, p.n - 1.001), i = f | 0; return [i, f - i]; };
export function sample(p, s, key) { const f = clamp(s / DS, 0, p.n - 1.001), i = f | 0; return p[key][i] + (p[key][i + 1] - p[key][i]) * (f - i); }
export function place(p, s, d, out) {
  const [i, u] = wrapI(p, s), h = p.h[i] + (p.h[i + 1] - p.h[i]) * u;
  // Cubic between samples so the road does not look like a chain of sticks.
  const over = s < 0 ? s : s > p.len ? s - p.len : 0;
  const m0x = Math.sin(p.h[i]) * DS, m0z = Math.cos(p.h[i]) * DS, m1x = Math.sin(p.h[i + 1]) * DS, m1z = Math.cos(p.h[i + 1]) * DS;
  const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, e = u3 - u2;
  out.x = a * p.x[i] + b * m0x + c * p.x[i + 1] + e * m1x - Math.cos(h) * d + Math.sin(h) * over;
  out.z = a * p.z[i] + b * m0z + c * p.z[i + 1] + e * m1z + Math.sin(h) * d + Math.cos(h) * over;
  out.y = p.y[i] + (p.y[i + 1] - p.y[i]) * u; out.h = h;
  return out;
}
// The (s, d) of a point in the world, starting the search at s.
export function project(p, x, z, s) {
  const o = {}; let d = 0;
  for (let i = 0; i < 6; i++) { place(p, s, 0, o); const dx = x - o.x, dz = z - o.z, f = dx * Math.sin(o.h) + dz * Math.cos(o.h); d = -dx * Math.cos(o.h) + dz * Math.sin(o.h); s += f / Math.max(0.3, 1 - sample(p, clamp(s, 0, p.len), 'k') * d); if (Math.abs(f) < 0.001) break; }
  return { s, d };
}
export const progress = (p, s) => p.kind ? sample(p, s, 'prog') : s;

// Tests and the daily road use this: two stretches of road must never share the same ground.
export function overlaps(track, room = 30) {
  const all = [], cell = 60, grid = new Map(), bad = [];
  const push = (p, id) => { for (let i = 0; i < p.n; i += 4) all.push({ x: p.x[i], y: p.y[i], z: p.z[i], m: p.main[i], w: Math.max(p.wl[i], p.wr[i]), id }); };
  push(track.P, 0);
  for (const q of all) { const k = Math.floor(q.x / cell) + ',' + Math.floor(q.z / cell); (grid.get(k) || grid.set(k, []).get(k)).push(q); }
  for (const q of all) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of grid.get((Math.floor(q.x / cell) + a) + ',' + (Math.floor(q.z / cell) + b)) || []) if (r.m - q.m > 220) { const D = Math.hypot(r.x - q.x, r.z - q.z); if (D < q.w + r.w + room) bad.push([q.m | 0, r.m | 0, D | 0]); }
  return bad;
}
