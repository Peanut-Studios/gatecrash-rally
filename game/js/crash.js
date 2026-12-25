// What happens when things hit each other. Two parts, both plain rigid-body physics, no DOM, no drawing.
// 1. Flat boxes on the road, for cars that are still racing: where they touch, how hard, which way it turns them.
// 2. A tumbling box in three dimensions, for wrecks, thrown traffic and loose parts.

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const wrap = (a) => a - Math.round(a / 6.283185307) * 6.283185307;

// ---------------------------------------------------------------- flat boxes
// A box: s, d (along the road, to the right), phi (which way it points, from along the road toward the right), hl, hw (half length and width).
const cs = new Float64Array(16);
function corners(b, o) { const c = Math.cos(b.phi), s = Math.sin(b.phi); let k = o; for (const [l, w] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { cs[k++] = b.s + c * b.hl * l - s * b.hw * w; cs[k++] = b.d + s * b.hl * l + c * b.hw * w; } }
const inside = (b, x, y) => { const c = Math.cos(b.phi), s = Math.sin(b.phi), u = x - b.s, v = y - b.d; return Math.abs(u * c + v * s) <= b.hl + 0.02 && Math.abs(v * c - u * s) <= b.hw + 0.02; };
// Where two boxes touch: the direction from a to b, how deep, and the point. Null when they do not.
export function meet(a, b) {
  const x = b.s - a.s, y = b.d - a.d, R = Math.hypot(a.hl, a.hw) + Math.hypot(b.hl, b.hw); if (x * x + y * y > R * R) return null;
  let deep = 1e9, nx = 0, ny = 0; const ca = Math.cos(a.phi), sa = Math.sin(a.phi), cb = Math.cos(b.phi), sb = Math.sin(b.phi);
  for (const [u, v] of [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]]) {
    const ra = a.hl * Math.abs(ca * u + sa * v) + a.hw * Math.abs(ca * v - sa * u), rb = b.hl * Math.abs(cb * u + sb * v) + b.hw * Math.abs(cb * v - sb * u), t = x * u + y * v, o = ra + rb - Math.abs(t);
    if (o <= 0) return null; if (o < deep) { deep = o; const g = t < 0 ? -1 : 1; nx = u * g; ny = v * g; }
  }
  corners(a, 0); corners(b, 8); let px = 0, py = 0, n = 0;
  for (let i = 0; i < 4; i++) { if (inside(b, cs[i * 2], cs[i * 2 + 1])) { px += cs[i * 2]; py += cs[i * 2 + 1]; n++; } if (inside(a, cs[8 + i * 2], cs[9 + i * 2])) { px += cs[8 + i * 2]; py += cs[9 + i * 2]; n++; } }
  if (n) { px /= n; py /= n; } else { px = a.s + x / 2; py = a.d + y / 2; }
  return { nx, ny, deep, px, py };
}
// Trade momentum at that point. im, ii: one over mass and one over turning weight, 0 for things that do not move.
// Changes vs, vd and om of both, and returns how hard it was (the impulse).
export function strike(a, b, k, bounce = 0.2, rub = 0.35) {
  const ax = k.px - a.s, ay = k.py - a.d, bx = k.px - b.s, by = k.py - b.d, { nx, ny } = k;
  const vx = b.vs - b.om * by - a.vs + a.om * ay, vy = b.vd + b.om * bx - a.vd - a.om * ax, vn = vx * nx + vy * ny; if (vn >= 0) return 0;
  const an = ax * ny - ay * nx, bn = bx * ny - by * nx, j = -(1 + bounce) * vn / (a.im + b.im + an * an * a.ii + bn * bn * b.ii);
  const tx = -ny, ty = nx, at = ax * ty - ay * tx, bt = bx * ty - by * tx, f = clamp(-(vx * tx + vy * ty) / (a.im + b.im + at * at * a.ii + bt * bt * b.ii), -rub * j, rub * j);
  const ix = nx * j + tx * f, iy = ny * j + ty * f;
  a.vs -= ix * a.im; a.vd -= iy * a.im; a.om -= (ax * iy - ay * ix) * a.ii; b.vs += ix * b.im; b.vd += iy * b.im; b.om += (bx * iy - by * ix) * b.ii;
  return j;
}

// ---------------------------------------------------------------- tumbling boxes
// Position is s, d on a road and y in metres; turning and speed are in world directions, so it flies straight while the road bends.
export class Tumble {
  constructor({ path, s, d, y, h, vx, vy, vz, wx = 0, wy = 0, wz = 0, hx, hy, hz, m = 1, pitch = 0, roll = 0 }) {
    Object.assign(this, { path, s, d, y: y + hy, vx, vy, vz, wx, wy, wz, hx, hy, hz, m }); this.still = 0; this.asleep = false; this.hard = 0; this.t = 0;
    const cy = Math.cos(h / 2), sy = Math.sin(h / 2), cx = Math.cos(-pitch / 2), sx = Math.sin(-pitch / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2); // yaw, then pitch, then roll
    this.q = [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz];
    this.R = new Float64Array(9); this.P = new Float64Array(9); this.turn(); this.P.set(this.R); const k = 3 / m; this.ix = k / (hy * hy + hz * hz); this.iy = k / (hx * hx + hz * hz); this.iz = k / (hx * hx + hy * hy);
  }
  turn() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y); }
  // One over the turning weight, applied to a push that turns
  spin(x, y, z) { const R = this.R, a = (R[0] * x + R[1] * y + R[2] * z) * this.ix, b = (R[3] * x + R[4] * y + R[5] * z) * this.iy, c = (R[6] * x + R[7] * y + R[8] * z) * this.iz; return [R[0] * a + R[3] * b + R[6] * c, R[1] * a + R[4] * b + R[7] * c, R[2] * a + R[5] * b + R[8] * c]; }
  push(rx, ry, rz, jx, jy, jz) { this.vx += jx / this.m; this.vy += jy / this.m; this.vz += jz / this.m; const w = this.spin(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); this.wx += w[0]; this.wy += w[1]; this.wz += w[2]; this.still = 0; this.asleep = false; }
  // The corner at r touches a wall that faces (nx, ny, nz)
  touch(rx, ry, rz, nx, ny, nz, bounce, rub) {
    const vx = this.vx + this.wy * rz - this.wz * ry, vy = this.vy + this.wz * rx - this.wx * rz, vz = this.vz + this.wx * ry - this.wy * rx, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) return;
    const kOf = (x, y, z) => { const w = this.spin(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x); return 1 / this.m + (w[1] * rz - w[2] * ry) * x + (w[2] * rx - w[0] * rz) * y + (w[0] * ry - w[1] * rx) * z; };
    const j = -(1 + (vn < -2.5 ? bounce : 0)) * vn / kOf(nx, ny, nz); let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const l = Math.hypot(tx, ty, tz); let f = 0; if (l > 1e-4) { tx /= l; ty /= l; tz /= l; f = Math.min(rub * j, l / kOf(tx, ty, tz)); }
    const keep = this.still; this.push(rx, ry, rz, nx * j - tx * f, ny * j - ty * f, nz * j - tz * f); this.still = keep; if (-vn > this.hard) this.hard = -vn;
  }
  // road: {y, h, lo, hi, stop}: ground height, which way the road goes, the walls, and a shutter ahead.
  // Off the road also at(x, z), the height of the land, with x and z of the road's middle and its bend k.
  step(dt, road, gravity = 30) {
    this.P.set(this.R); this.t += dt; this.hard = 0; if (this.asleep) return; const S = Math.sin(road.h), C = Math.cos(road.h);
    this.vy -= gravity * dt; this.s += (this.vx * S + this.vz * C) * dt / (road.at ? Math.max(0.4, 1 - road.k * this.d) : 1); this.d += (-this.vx * C + this.vz * S) * dt; this.y += this.vy * dt;
    const q = this.q, [x, y, z, w] = q, a = this.wx * dt / 2, b = this.wy * dt / 2, c = this.wz * dt / 2; q[0] += a * w + b * z - c * y; q[1] += b * w + c * x - a * z; q[2] += c * w + a * y - b * x; q[3] -= a * x + b * y + c * z; const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l; this.turn();
    const land = road.at, X = land ? road.x - C * this.d : 0, Z = land ? road.z + S * this.d : 0; let nx = 0, ny = 1, nz = 0;
    if (land) { const m = land(X, Z), a = land(X + 1, Z), b = land(X, Z + 1); if (m !== null && a !== null && b !== null) { nx = m - a; nz = m - b; const l = Math.hypot(nx, 1, nz); nx /= l; ny = 1 / l; nz /= l; } }
    const R = this.R; let low = 0, over = 0, past = 0, on = 0;
    for (let i = 0; i < 8; i++) {
      const ux = i & 1 ? this.hx : -this.hx, uy = i & 2 ? this.hy : -this.hy, uz = i & 4 ? this.hz : -this.hz, rx = R[0] * ux + R[3] * uy + R[6] * uz, ry = R[1] * ux + R[4] * uy + R[7] * uz, rz = R[2] * ux + R[5] * uy + R[8] * uz;
      let floor = road.y; if (land) { const m = land(X + rx, Z + rz); if (m !== null) floor = m; }
      const g = this.y + ry - floor; if (g < 0) { low = Math.min(low, g); on++; this.touch(rx, ry, rz, nx, ny, nz, 0.32, 0.55); }
      if (!land && ry + this.y - road.y > 3.2) continue; const d = this.d - rx * C + rz * S;
      if (d > road.hi) { over = Math.max(over, d - road.hi); this.touch(rx, ry, rz, C, 0, -S, 0.3, 0.3); } else if (d < road.lo) { over = Math.min(over, d - road.lo); this.touch(rx, ry, rz, -C, 0, S, 0.3, 0.3); }
      if (road.stop !== undefined) { const e = this.s + rx * S + rz * C - road.stop; if (e > 0 && e < 9) { past = Math.max(past, e); this.touch(rx, ry, rz, -S, 0, -C, 0.25, 0.4); } }
    }
    this.y -= low * 0.4; this.d -= over; this.s -= past; const k = 1 - (on ? 1.4 : 0.15) * dt; this.wx *= k; this.wy *= k; this.wz *= k;
    if (on && Math.hypot(this.vx, this.vy, this.vz) < 0.9 && Math.hypot(this.wx, this.wy, this.wz) < 0.6) { this.still += dt; if (this.still > 0.35) { this.asleep = true; this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; } } else this.still = 0;
  }
}
