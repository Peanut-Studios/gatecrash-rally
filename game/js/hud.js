// The dashboard, drawn over the race in the same WebGL picture, at the screen's full sharpness.
// Everything is laid out in units of 1/720 of the height.
import { PARTS, KMH, T } from './data.js';
import { sample } from './track.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const INK = [0.13, 0.12, 0.16], CREAM = [1, 0.95, 0.84], RED = [0.91, 0.28, 0.17], GOLD = [0.96, 0.72, 0.17], TEAL = [0.2, 0.62, 0.57], WHITE = [1, 1, 1];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const STYLES = { huge: ['Racing', 112, '0123456789'], big: ['Racing', 60, ' !"\'.,:-+/0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'], mid: ['Racing', 34, null], txt: ['BarlowB', 23, null], small: ['BarlowB', 17, null] };
const CHARS = ' !"\'.,:;-+/%()&0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

const VS = `#version 300 es
layout(location=0) in vec2 p; layout(location=1) in vec2 t; layout(location=2) in vec4 c; uniform vec2 uS; out vec2 vT; out vec4 vC;
void main() { vT = t; vC = c; gl_Position = vec4(p.x / uS.x * 2. - 1., 1. - p.y / uS.y * 2., 0., 1.); }`;
const FS = `#version 300 es
precision mediump float; in vec2 vT; in vec4 vC; uniform sampler2D uT; out vec4 o; void main() { float a = vT.x < 0. ? 1. : texture(uT, vT).a; o = vec4(vC.rgb * vC.a * a, vC.a * a); }`;

export class Hud {
  constructor(r) {
    this.r = r; const gl = this.gl = r.gl; this.pr = r.program(VS, FS); this.max = 1400; this.f = new Float32Array(this.max * 6 * 8); this.n = 0;
    this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.f.byteLength, gl.DYNAMIC_DRAW); for (const [i, n, o] of [[0, 2, 0], [1, 2, 8], [2, 4, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); } gl.bindVertexArray(null);
    this.flashes = []; this.feed = []; this.rankT = 0; this.hint = ''; this.tex = gl.createTexture();
  }
  bake() {
    const gl = this.gl, H = this.r.canvas.height, W = this.r.canvas.width, u = Math.min(H / 720, W / 1000); this.u = u; if (this.baked === u) return; this.baked = u;
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 64; this.glyph = {}; const pad = 3, items = []; let x = 0, y = 0, row = 0; const size = 2048;
    for (const [name, [font, px, set]] of Object.entries(STYLES)) { const s = Math.max(9, Math.round(px * u)); g.font = `${s}px ${font}`; for (const ch of set || CHARS) { const w = Math.ceil(g.measureText(ch).width + s * 0.22) + pad * 2, h = Math.ceil(s * 1.25) + pad; if (x + w > size) { x = 0; y += row; row = 0; } items.push([name, ch, x, y, w, h, s, font, g.measureText(ch).width]); x += w; row = Math.max(row, h); } }
    c.width = size; c.height = Math.min(4096, y + row + 4); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    for (const [name, ch, a, b, w, h, s, font, adv] of items) { g.font = `${s}px ${font}`; g.fillText(ch, a + pad, b + s); (this.glyph[name] = this.glyph[name] || { s, map: {} }).map[ch] = { u0: a / size, v0: b / c.height, u1: (a + w) / size, v1: (b + h) / c.height, w, h, adv }; }
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  corner(o, x, y, tx, ty, c, a) { const f = this.f; f[o] = x; f[o + 1] = y; f[o + 2] = tx; f[o + 3] = ty; f[o + 4] = c[0]; f[o + 5] = c[1]; f[o + 6] = c[2]; f[o + 7] = a; }
  quad(x, y, w, h, c, a = 1, lean = 0, t = null) {
    if (this.n >= this.max) return; const o = this.n++ * 48, u0 = t ? t.u0 : -1, u1 = t ? t.u1 : -1, v0 = t ? t.v0 : -1, v1 = t ? t.v1 : -1;
    this.corner(o, x + lean, y, u0, v0, c, a); this.corner(o + 8, x + w + lean, y, u1, v0, c, a); this.corner(o + 16, x + w, y + h, u1, v1, c, a); this.corner(o + 24, x + lean, y, u0, v0, c, a); this.corner(o + 32, x + w, y + h, u1, v1, c, a); this.corner(o + 40, x, y + h, u0, v1, c, a);
  }
  // In layout units
  rect(x, y, w, h, c, a = 1, lean = 0) { const u = this.u; this.quad(Math.round(x * u), Math.round(y * u), Math.round(w * u), Math.round(h * u), c, a, lean * u); }
  width(style, s) { const g = this.glyph[style]; let w = 0; for (const ch of s) w += (g.map[ch] || g.map[' ']).adv; return w / this.u; }
  text(style, s, x, y, c = CREAM, align = 0, a = 1, scale = 1) {
    s = String(s); const g = this.glyph[style], u = this.u; let px = x * u; if (align) px -= this.width(style, s) * u * scale * align; px = Math.round(px); const py = Math.round(y * u - g.s * scale * 0.5);
    for (const ch of s) { const q = g.map[ch]; if (!q) continue; if (ch !== ' ') this.quad(px - 3 * scale, py, q.w * scale, q.h * scale, c, a, 0, q); px += q.adv * scale; }
  }
  // Text with a hard shadow, readable on any road
  shout(style, s, x, y, c, align = 0.5, a = 1, scale = 1) { const d = 3 * Math.max(1, scale); this.text(style, s, x + d, y + d, INK, align, a * 0.85, scale); this.text(style, s, x, y, c, align, a, scale); }

  say(text, o = {}) { this.flashes = this.flashes.filter((f) => f.slot !== (o.slot || 0)); this.flashes.push({ text, sub: o.sub || '', c: o.c || CREAM, t: 0, life: o.life || 1.6, slot: o.slot || 0, style: o.style || 'big' }); }
  reset() { this.flashes = []; this.feed = []; this.hint = ''; }

  draw(race, dt, opt) {
    const gl = this.gl; this.bake(); this.n = 0; const u = this.u, W = this.r.canvas.width / u, H = this.r.canvas.height / u, me = race.player, D = race.danger();
    if (opt.on) this.dash(race, dt, W, H, me, D, opt);
    for (const f of this.flashes) { f.t += dt; const q = f.t / f.life, a = q > 0.8 ? (1 - q) * 5 : 1, pop = 1 + Math.max(0, 0.12 - f.t) * 4, y = f.slot === 1 ? H * 0.83 : H * 0.29; if (a > 0) { this.shout(f.style, f.text, W / 2, y, f.c, 0.5, a, pop * (f.style === 'big' && !f.slot ? 1.15 : 1)); if (f.sub) this.shout('txt', f.sub, W / 2, y + (f.style === 'mid' ? 32 : 50), CREAM, 0.5, a); } } this.flashes = this.flashes.filter((f) => f.t < f.life);
    // A curtain of stripes between the last gate and the car park
    if (this.cover > 0) for (let k = 0, N = 9; k < N; k++) { const w = (W + 260) * clamp(this.cover * 1.5 - k * 0.055, 0, 1); this.rect(k & 1 ? W + 130 - w : -130, k * H / N - 1, w, H / N + 2, [RED, GOLD, INK][k % 3], 1, 24); }
    if (!this.n) return;
    gl.useProgram(this.pr.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(this.pr.u.uS, this.r.canvas.width, this.r.canvas.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.pr.u.uT, 0); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f, 0, this.n * 48); gl.drawArrays(gl.TRIANGLES, 0, this.n * 6); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }

  dash(race, dt, W, H, me, D, opt) {
    if (this.lastRank !== me.rank) { this.rankUp = me.rank < this.lastRank; this.lastRank = me.rank; this.rankT = 0.35; } this.rankT = Math.max(0, this.rankT - dt);
    const alive = me.alive, state = D.safe ? TEAL : RED, urgent = alive && !D.safe && D.togo < 700 && Math.floor(race.time * 5) & 1;
    // Place, and what the next gate wants
    const last = me.gate >= race.gates.length - 1, rank = String(me.rank), rw = this.width('huge', rank);
    this.rect(18, 20, Math.max(178, rw + 92), 104, INK, 0.82, 16); this.rect(18, 124, Math.max(178, rw + 92), 6, state, 1, 0);
    this.text('huge', rank, 38, 62, this.rankT > 0 ? (this.rankUp ? GOLD : [1, 0.55, 0.4]) : CREAM, 0, 1, 1); if (alive) this.text('mid', '/' + race.left, 46 + rw, 101, CREAM, 0, 0.75);
    if (alive) {
      const gap = Math.round(Math.abs(D.gap)), word = last ? (D.safe ? 'LEADING' : 'CATCH THE LEADER') : D.safe ? 'SAFE' : 'NOT SAFE', tail = `${gap} m`;
      this.rect(18, 134, 250, 34, urgent ? CREAM : state, 0.95, 6); this.text('txt', `${word}  ${D.safe ? '+' : '-'}${tail}`, 32, 151, urgent ? RED : CREAM);
    }
    // The gate and the pack: who gets through if it shut now
    const bw = Math.min(520, W - 640), bx = W / 2 - bw / 2, by = 34, togo = Math.max(0, D.togo);
    if (alive && opt.pick === undefined) {
      this.rect(bx - 12, 16, bw + 24, 66, INK, 0.78, 8);
      this.text('txt', last ? `FINISH  ${Math.round(togo)} m` : `GATE ${me.gate + 1}  ${Math.round(togo)} m`, bx, by); this.text('txt', last ? 'ONLY 1 GETS IN' : `${D.left} OF ${D.cut} PLACES LEFT`, bx + bw, by, D.left <= 3 ? GOLD : CREAM, 1);
      const cut = race.order[D.cut - 1], after = race.order[D.cut], span = 260, X = (p) => bx + bw * clamp(0.5 + (p - me.prog) / span, 0, 1), line = cut && after ? X((cut.prog + after.prog) / 2) : bx;
      this.rect(bx, 58, bw, 5, [0.4, 0.38, 0.44], 1); if (line > bx) this.rect(bx, 58, line - bx, 5, RED, 1); this.rect(line, 58, bx + bw - line, 5, TEAL, 1); this.rect(line - 1.5, 50, 3, 21, CREAM, 1);
      for (const c of race.order) if (c !== me && Math.abs(c.prog - me.prog) < span / 2) this.rect(X(c.prog) - 3.5, 54, 7, 13, CREAM, 0.85, 2); this.rect(X(me.prog) - 5, 48, 10, 25, GOLD, 1, 3);
    }
    // Parts coming up: which lane is which
    if (opt.pick !== undefined) {
      const q = race.track.parts[opt.pick], cw = 196, x0 = W / 2 - cw * 1.5 - 12; for (let k = 0; k < 3; k++) { const p = PARTS[q.pick[k]], on = opt.lane === k, x = x0 + k * (cw + 12), n = me.mods[p.id], y = on ? 20 : 14; this.rect(x, y, cw, 96, on ? hex(p.color) : INK, on ? 0.96 : 0.74, 8); if (on) this.rect(x - 1, y + 96, cw, 6, CREAM, 1); this.text('mid', p.short, x + cw / 2 + 4, y + 26, CREAM, 0.5); const words = p.text.split(' '); let a = ''; while (words.length && this.width('small', a + words[0]) < cw - 24) a += words.shift() + ' '; this.text('small', a.trim(), x + cw / 2 + 2, y + 54, CREAM, 0.5, 0.95); if (words.length) { let b = words.join(' '); this.text('small', b, x + cw / 2 + 2, y + 74, CREAM, 0.5, 0.95, Math.min(1, (cw - 14) / this.width('small', b))); } if (n) for (let i = 0; i < n; i++) this.rect(x + 12 + i * 10, y + 86, 7, 5, GOLD); }
    }
    // Speed and nitro
    const x = W - 352, y = H - 108, tank = race.tank(me), k = clamp(me.nitro / tank, 0, 1), ready = me.nitro >= T.minBurn;
    this.rect(x, y, 276, 86, INK, 0.82, 14); this.text('big', Math.round(me.v * KMH), x + 164, y + 22, CREAM, 1); this.text('small', 'km/h', x + 172, y + 43, CREAM, 0, 0.7);
    this.text('small', me.burning ? 'BURNING' : ready ? 'NITRO' : k > 0.02 ? 'TOO LOW' : 'EMPTY', x + 262, y + 14, me.burning ? GOLD : ready ? CREAM : [0.6, 0.56, 0.6], 1);
    const bars = 14; for (let i = 0; i < bars; i++) { const on = k * bars > i + 0.25; this.rect(x + 16 + i * 17.4, y + 62, 14, 14, on ? (me.burning ? (Math.floor(race.time * 20 + i) & 1 ? CREAM : GOLD) : [0.23, 0.73, 0.78]) : [0.32, 0.3, 0.36], 1, 3); }
    // Damage: the car from above, each side coloured by how badly it is bent
    this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.6); const dx = x - 100, dm = Math.round(Math.min(100, me.dmg)), bad = dm >= 75, tone = (v) => v < 0.12 ? [0.42, 0.4, 0.46] : v < 0.45 ? GOLD : v < 0.8 ? [0.95, 0.5, 0.18] : RED, dn = me.dent, blink = bad && Math.floor(race.time * 6) & 1;
    this.rect(dx, y, 92, 86, this.hurt > 0 ? INK.map((v, i) => v + (RED[i] - v) * this.hurt) : INK, 0.82, 8); const cx0 = dx + 30, cy0 = y + 10;
    for (const [k, a, b, w, h] of [[7, 0, 0, 9, 14], [0, 11, 0, 12, 10], [1, 25, 0, 9, 14], [6, 0, 17, 8, 14], [2, 26, 17, 8, 14], [5, 0, 34, 9, 14], [4, 11, 38, 12, 10], [3, 25, 34, 9, 14]]) this.rect(cx0 + a, cy0 + b, w, h, tone(dn[k]), 1); this.rect(cx0 + 11, cy0 + 13, 12, 22, [0.3, 0.28, 0.34], 1);
    this.text('small', me.wrecked ? 'WRECKED' : dm ? `DAMAGE ${dm}` : 'NO DAMAGE', dx + 48, y + 73, me.wrecked || blink ? [1, 0.55, 0.4] : bad ? CREAM : dm ? CREAM : [0.7, 0.67, 0.7], 0.5, 1, 0.86);
    // Slide charge under the car
    if (me.drift && alive) { const n = race.tier(me), t = T.tiers, a = n >= 3 ? 1 : (me.charge - (n ? t[n - 1] : 0)) / (t[n] - (n ? t[n - 1] : 0)), cols = [[0.75, 0.72, 0.7], [0.23, 0.73, 0.78], GOLD, RED], cx = W / 2 - 60, cy = H * 0.775; this.rect(cx - 4, cy - 4, 128, 16, INK, 0.75, 3); this.rect(cx, cy, 120, 8, cols[n], 0.45, 2); this.rect(cx, cy, 120 * clamp(a, 0, 1), 8, cols[Math.min(3, n + 1)], 1, 2); }
    // Parts bolted on
    let px = 26; for (const p of PARTS) { const n = me.mods[p.id]; if (!n) continue; const s = p.short + (n > 1 ? ' x' + n : ''), w = this.width('small', s) + 18; this.rect(px, H - 50, w, 26, hex(p.color), 0.95, 5); this.text('small', s, px + 10, H - 37, CREAM); px += w + 8; }
    // Somebody is coming to ram you
    let warned = -999, warns = 0; if (alive) for (const c of race.order) if (c !== me && c.path === me.path && c.burning) { const back = me.s - c.s; if (back > 3 && back < 42) { const xx = W / 2 + clamp((c.d - me.d) * 34, -330, 330); if (warns && Math.abs(xx - warned) < 250) continue; if (++warns > 2) break; warned = xx;
      const a = 0.7 + 0.3 * Math.sin(race.time * 26), g = 1 - clamp((back - 5) / 37, 0, 1), w = 150 + g * 70, yy = xx + w / 2 > dx - 12 ? H - 160 : H - 46; this.rect(xx - w / 2, yy, w, 38, RED, a, 8); this.rect(xx - w / 2 + 6, yy + 32, (w - 12) * g, 4, CREAM, 1); this.text('txt', 'RAM COMING', xx, yy + 18, CREAM, 0.5, 1); } }
    // Who is close, and is it heavier or lighter than you? That decides who gets shoved.
    this.sized = false; if (alive && race.time > 0) { const mine = race.weight(me), M = this.r.VP, near = []; for (const c of race.order) if (c !== me && !c.tum && !c.hidden && c.rx !== undefined) { const q = (c.rx - me.rx) ** 2 + (c.rz - me.rz) ** 2; if (q < 26 * 26) near.push([q, c]); } near.sort((a, b) => a[0] - b[0]);
      const taken = []; for (const [q, c] of near) { if (taken.length >= 2) break; const r = race.weight(c) / mine, heavy = r > 1.08; if (!heavy && r > 0.926) continue; const V = this.r.cam, X = c.rx - V.x, Y = c.ry + this.r.models['war_' + c.def.id].tall * 1.08 + 0.5 - V.y, Z = c.rz - V.z, w = M[3] * X + M[7] * Y + M[11] * Z + M[15]; if (w < 1.5) continue;
        let sx = ((M[0] * X + M[4] * Y + M[8] * Z + M[12]) / w * 0.5 + 0.5) * W, sy = (0.5 - (M[1] * X + M[5] * Y + M[9] * Z + M[13]) / w * 0.5) * H; const beside = q < 100; if (!beside && (sx < 70 || sx > W - 70 || sy < 190)) continue; sx = clamp(sx, 74, W - 74); sy = clamp(sy, 222, H - 200);
        if (taken.some((t) => Math.abs(t[0] - sx) < 110 && Math.abs(t[1] - sy) < 34)) continue; taken.push([sx, sy]); this.sized = true; const s = heavy ? 'HEAVIER' : 'LIGHTER', tw = this.width('small', s) + 18, col = heavy ? RED : TEAL; this.rect(sx - tw / 2, sy - 11, tw, 22, col, 0.92, 4); this.rect(sx - 2, sy + 11, 4, 9, col, 0.92); this.text('small', s, sx + 2, sy, CREAM, 0.5); } }
    // Hints for a first race
    if (this.hint) { const w = this.width('txt', this.hint) + 44; this.rect(W / 2 - w / 2, 128, w, 40, CREAM, 0.95, 6); this.text('txt', this.hint, W / 2 + 3, 148, INK, 0.5); }
    // Who went out
    this.feed = this.feed.filter((f) => (f.t += dt) < f.life); this.feed.forEach((f, i) => { const a = clamp((f.life - f.t) * 2, 0, 1); this.rect(18, 180 + i * 27, this.width('small', f.text) + 26, 23, INK, 0.72 * a, 4); this.text('small', f.text, 32, 192 + i * 27, f.c || CREAM, 0, a); });
    void sample; void WHITE;
  }
}
export const HC = { INK, CREAM, RED, GOLD, TEAL };
