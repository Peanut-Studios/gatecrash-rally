// All sound. Engines, tyres, wind and nitro are loops made once and then only turned up, down, faster and slower.
// Hits and voices are short CC0 samples. Everything is decoded before the first race, so nothing starts late.
import { renderSong } from './music.js';

const FILES = ['v_1', 'v_2', 'v_3', 'v_go', 'v_final_round', 'v_hurry_up', 'v_you_win', 'v_game_over', 'v_congratulations', 'plate0', 'wood0', 'glass0', 'bell0', 'tick0'];
const SR = 32000;

export class Sound {
  constructor(opt) { this.opt = opt; this.buf = {}; this.raw = {}; this.ready = false; this.songs = {}; for (const f of FILES) fetch(`assets/sound/${f}.ogg`).then((r) => r.arrayBuffer()).then((b) => { this.raw[f] = b; if (this.ctx) this.decode(f); }).catch(() => {}); }
  // Browsers only allow sound after a click or a key
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const x = this.ctx = new A({ latencyHint: 'interactive' });
    const lim = x.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12; this.master = x.createGain(); this.master.gain.value = 0.9; this.master.connect(lim); lim.connect(x.destination);
    this.sfx = x.createGain(); this.sfx.connect(this.master); this.loops = x.createGain(); this.loops.gain.value = 0; this.loops.connect(this.sfx); this.music = x.createGain(); this.music.connect(this.master); this.volume();
    for (const f of Object.keys(this.raw)) this.decode(f);
    this.make(); this.ready = true; if (this.wantSong) this.song(this.wantSong);
  }
  decode(f) { this.ctx.decodeAudioData(this.raw[f].slice(0)).then((b) => { this.buf[f] = b; }).catch(() => {}); }
  volume() { if (!this.ctx) return; this.sfx.gain.value = this.opt.sfx ** 1.4; this.music.gain.value = this.opt.music ** 1.4 * 1.15; }
  sleep(on) { if (!this.ctx) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }
  buffer(sec, fn) { const n = Math.floor(sec * SR), b = this.ctx.createBuffer(1, n, SR), d = b.getChannelData(0); fn(d, n); return b; }
  make() {
    const x = this.ctx, B = this.buf, loopable = (d, n, k) => { const m = Math.floor(n * k); for (let i = 0; i < m; i++) { const t = i / m; d[i] = d[i] * Math.sqrt(t) + d[n - m + i] * Math.sqrt(1 - t); } };
    let a = 1; const rnd = () => { a = (a * 16807) % 2147483647; return a / 1073741824 - 1; };
    // Engines: a four-stroke's uneven pulses with a little grit. One second holds a whole number of cycles.
    const engine = (base, odd, grit) => this.buffer(1, (d, n) => { let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; let s = 0; for (let h = 1; h < 14; h++) s += Math.sin(6.2832 * base * h * t + h * h * 0.7) * (h % 4 === 0 ? 0.95 : h % 2 === 0 ? 0.6 : odd) / Math.pow(h, 0.72); s = Math.tanh(s * 0.75) + rnd() * grit * Math.max(0, Math.sin(6.2832 * base * 4 * t)); lp += (s - lp) * 0.42; d[i] = lp * 0.5; } });
    B.engine = engine(36, 0.5, 0.16); B.engine2 = engine(29, 0.75, 0.24);
    const noise = (sec, f) => this.buffer(sec, (d, n) => { f(d, n); loopable(d, n, 0.2); });
    B.wind = noise(2, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { l += (rnd() - l) * 0.09; d[i] = l * 1.6; } });
    B.skid = noise(1.5, (d, n) => { let p = 0, q = 0; for (let i = 0; i < n; i++) { const f = 0.19 + 0.02 * Math.sin(i / 900) + 0.012 * Math.sin(i / 173), r = 0.965; const s = rnd() * 0.12 + 2 * r * Math.cos(f) * p - r * r * q; q = p; p = s; d[i] = Math.tanh(s) * 0.55; } });
    B.rough = noise(1.2, (d, n) => { let l = 0, g = 0; for (let i = 0; i < n; i++) { if (rnd() > 0.995) g = 1; g *= 0.996; l += (rnd() - l) * 0.16; d[i] = l * (0.5 + g * 1.8); } });
    B.burn = noise(1.4, (d, n) => { let l = 0, m = 0; for (let i = 0; i < n; i++) { const w = rnd(); l += (w - l) * 0.35; m += (l - m) * 0.05; d[i] = (l - m) * 0.7 + Math.sin(i / SR * 6.2832 * 70) * 0.18; } });
    const tone = (sec, f) => this.buffer(sec, (d, n) => { for (let i = 0; i < n; i++) d[i] = f(i / SR, i / n) * Math.min(1, i / 60) * Math.min(1, (n - i) / 200); }), sq = (p) => (p % 1 < 0.5 ? 1 : -1), tri = (p) => 1 - 4 * Math.abs((p % 1) - 0.5);
    B.beep = tone(0.16, (t, k) => sq(t * 660) * 0.28 * (1 - k)); B.beepGo = tone(0.5, (t, k) => (sq(t * 1320) + sq(t * 1324)) * 0.16 * (1 - k) ** 1.5);
    B.cell = tone(0.22, (t, k) => tri(t * (t < 0.06 ? 988 : 1319)) * 0.5 * (1 - k) ** 1.3); B.tier1 = tone(0.12, (t, k) => tri(t * 740) * 0.45 * (1 - k)); B.tier2 = tone(0.14, (t, k) => tri(t * 988) * 0.45 * (1 - k)); B.tier3 = tone(0.2, (t, k) => tri(t * (t < 0.07 ? 1175 : 1480)) * 0.5 * (1 - k));
    // The boost: air rushing in and a turbine winding UP. It swells and never thumps, so it cannot be taken for a hit.
    B.kick = this.buffer(0.62, (d, n) => { let p = 0, q = 0, a = 0, b = 0; for (let i = 0; i < n; i++) { const k = i / n, env = Math.min(1, k / 0.16) ** 1.5 * (1 - k) ** 1.3, f = 6.2832 * (500 + 2700 * k ** 0.8) / SR, r = 0.94; const s = rnd() * 0.16 + 2 * r * Math.cos(f) * p - r * r * q; q = p; p = s; a += (240 + 640 * k ** 0.7) / SR; b += (243 + 646 * k ** 0.7) / SR; d[i] = (Math.tanh(s) * 0.8 + (tri(a) + tri(b)) * 0.32) * env; } });
    // Crashes: a dull thump of the body, then sheet metal folding: a handful of short, low knocks that come slower and softer. No hiss and no ringing.
    const crunch = (sec, low, knocks, pitch) => this.buffer(sec, (d, n) => {
      let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp(-t * (low < 70 ? 13 : 22)); ph += (low + low * 1.4 * Math.exp(-t * 45)) / SR; d[i] = Math.sin(6.2832 * ph) * e * 0.55; }
      for (let q = 0; q < knocks; q++) { const at = Math.floor((q / knocks) ** 1.7 * n * 0.62 + Math.abs(rnd()) * n * 0.05), v = 0.5 * (1 - q / knocks) ** 1.2 * (0.6 + Math.abs(rnd()) * 0.6), modes = [0, 1, 2].map((m) => [pitch * (1 + m * 0.83 + rnd() * 0.22), 55 + m * 45 + Math.abs(rnd()) * 40]); for (let i = at; i < Math.min(n, at + SR * 0.09); i++) { const t = (i - at) / SR; let s = 0; for (const [f, damp] of modes) s += Math.sin(6.2832 * f * t) * Math.exp(-t * damp); d[i] += s * v * 0.85 * Math.min(1, t * 2500); } }
      let l = 0; for (let i = 0; i < n; i++) { l += (Math.tanh(d[i] * 1.2) - l) * 0.6; d[i] = l * Math.min(1, (n - i) / 400); } });
    B.crunchS = [crunch(0.2, 105, 4, 520), crunch(0.18, 118, 3, 610), crunch(0.22, 98, 4, 470), crunch(0.2, 110, 5, 560)]; B.crunchL = [crunch(0.5, 58, 9, 400), crunch(0.55, 52, 11, 350), crunch(0.48, 62, 8, 450)];
    B.thud = this.buffer(0.26, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; ph += (54 + 50 * Math.exp(-t * 40)) / SR; d[i] = Math.sin(6.2832 * ph) * Math.exp(-t * 17) * 0.9 * Math.min(1, t * 900) * Math.min(1, (n - i) / 300); } });
    B.near = this.buffer(0.34, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const k = i / n, e = Math.sin(k * 3.1416) ** 2; l += (rnd() - l) * (0.12 + 0.5 * e); d[i] = l * e * 0.9; } });
    B.part = tone(0.6, (t, k) => { const f = [523, 659, 784, 1047][Math.min(3, Math.floor(t / 0.07))]; return (tri(t * f) * 0.4 + sq(t * f * 0.5) * 0.08) * (1 - k) ** 1.4; }); B.through = tone(0.75, (t, k) => { const f = [392, 523, 659, 784][Math.min(3, Math.floor(t / 0.09))]; return (sq(t * f) * 0.16 + tri(t * f * 2) * 0.25) * (1 - k) ** 1.2; });
    B.warn = tone(0.22, (t, k) => sq(t * (880 - 220 * (k > 0.5))) * 0.22 * (1 - k * 0.6)); B.out = tone(1.3, (t, k) => { const f = [330, 294, 262, 196][Math.min(3, Math.floor(t / 0.19))]; return (sq(t * f) * 0.14 + tri(t * f * 0.5) * 0.4) * (1 - k) ** 1.1; }); B.click = tone(0.05, (t, k) => sq(t * 420) * 0.25 * (1 - k) ** 2);
    B.tick = tone(0.05, (t, k) => sq(t * 1500) * 0.14 * (1 - k)); B.boom = this.buffer(0.9, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += (rnd() - l) * 0.14 * (1 - k); d[i] = Math.tanh((l * 5 + Math.sin(6.2832 * (62 - 34 * k) * i / SR) * 1.1) * (1 - k) ** 2.2) * 0.9; } });
    const loop = (b, filter) => { const s = x.createBufferSource(), g = x.createGain(), p = x.createStereoPanner ? x.createStereoPanner() : null; s.buffer = b; s.loop = true; g.gain.value = 0; let node = s; if (filter) { const f = x.createBiquadFilter(); f.type = filter; f.frequency.value = 900; s.connect(f); node = f; g.f = f; } node.connect(g); if (p) { g.connect(p); p.connect(this.loops); } else g.connect(this.loops); s.start(0, Math.random() * b.duration); return { s, g, p, f: g.f }; };
    this.L = { me: loop(B.engine, 'lowpass'), wind: loop(B.wind), skid: loop(B.skid), rough: loop(B.rough), burn: loop(B.burn), o: [0, 1, 2].map(() => loop(B.engine2, 'lowpass')) };
  }
  // One crash sound for everything that hits something. size 0..1, near 0..1 (1 = your own car), time = race time.
  // Only the biggest knock of a moment is heard. Many in a row grow quieter, other people's far more than your own,
  // and the crush right after the start stays in the background.
  crash(size, near, pan, mine, time) {
    if (!this.ready) return; const now = this.ctx.currentTime, H = this.hits || (this.hits = { me: { t: -9, busy: 0, v: 0 }, all: { t: -9, busy: 0, v: 0 } }), h = mine ? H.me : H.all; h.busy *= Math.exp(-(now - (h.seen ?? now)) / (mine ? 1.1 : 2.4)); h.seen = now;
    const pack = time < 18 ? 0.45 + 0.55 * Math.max(0, (time - 10) / 8) : 1; let v = mine ? (0.22 + 0.62 * size) * (0.65 + 0.35 * pack) / (1 + h.busy * 0.55) : 0.34 * near ** 2 * (0.25 + 0.75 * size) * pack / (1 + h.busy * 1.3);
    h.busy += 0.35 + size; if (v < 0.03 || now - h.t < (mine ? 0.11 : 0.24) && v < h.v * 1.6) return; if (!mine && now - H.me.t < 0.25) v *= 0.4; h.t = now; h.v = v;
    const big = size > 0.55, set = this.buf[big ? 'crunchL' : 'crunchS'], k = this.nth = ((this.nth || 0) + 1 + Math.floor(Math.random() * (set.length - 1))) % set.length; this.log?.push([time, v, mine]); this.play(set[k], v, 0.9 + Math.random() * 0.22, pan);
    if (mine && size > 0.8) this.play('glass0', 0.22 / (1 + h.busy * 0.4), 0.9);
  }
  // A rival's boost: one at a time, and only from close by
  whoosh(near, rate, pan) { if (!this.ready) return; const now = this.ctx.currentTime; if (near < 0.35 || now - (this.wh ?? -9) < 0.7) return; this.wh = now; this.play('kick', 0.2 * near ** 2, rate * 0.8, pan); }
  play(n, v = 1, rate = 1, pan = 0) { const b = typeof n === 'string' ? this.buf[n] : n; if (!this.ready || !b || this.ctx.state !== 'running') return; const x = this.ctx, s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); if (pan && x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx); s.start(); }
  voice(n, v = 0.8) { this.play('v_' + n, v); }

  // Once a frame. near = up to three rivals: {v, dist, pan}
  drive(on, c, near) {
    if (!this.ready) return; const t = this.ctx.currentTime, L = this.L, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k); set(this.loops.gain, on ? 1 : 0, 0.05); if (!on) return;
    // Five gears: the note climbs, drops, and climbs again
    const top = 64, g = Math.min(4.999, Math.max(0, c.v / top * 5)), gear = Math.floor(g), rev = c.v > top ? 1 + (c.v - top) / 40 : 0.42 + (g - gear) * 0.5 + gear * 0.045; this.rev = (this.rev || 0.5) + (rev * (c.air ? 1.18 : 1) - (this.rev || 0.5)) * 0.18;
    set(L.me.s.playbackRate, 0.55 + this.rev * 1.95, 0.02); set(L.me.f.frequency, 500 + this.rev * 1500 + (c.gas ? 900 : 0) + (c.burn ? 1200 : 0)); set(L.me.g.gain, 0.2 + (c.gas ? 0.1 : 0));
    set(L.wind.g.gain, Math.min(0.3, (c.v / 75) ** 2 * 0.24)); set(L.wind.s.playbackRate, 0.7 + c.v / 90); set(L.skid.g.gain, c.skid * 0.3, 0.03); set(L.skid.s.playbackRate, 0.8 + c.v / 200 + c.skid * 0.12); set(L.rough.g.gain, c.rough ? 0.5 : 0); set(L.rough.s.playbackRate, 0.6 + c.v / 70); set(L.burn.g.gain, c.burn ? 0.36 : 0, 0.05);
    L.o.forEach((o, i) => { const n = near[i]; if (!n) return set(o.g.gain, 0, 0.1); set(o.g.gain, 0.2 / (1 + (n.dist / 7) ** 2), 0.06); set(o.s.playbackRate, (0.75 + n.v / 64 * 1.3) * (1 - n.rel * 0.0028), 0.08); set(o.f.frequency, 700 + 1500 / (1 + n.dist / 12)); if (o.p) set(o.p.pan, n.pan, 0.06); });
  }

  render(id) { return this.songs[id] || (this.songs[id] = renderSong(id)); }
  // Write the songs ahead of time, one after the other and never during a race, so that none starts late or costs a frame
  async prepare(ids, idle) { for (const id of ids) { while (!idle()) await new Promise((r) => setTimeout(r, 500)); await this.render(id); } }
  // Music in two layers that run together: the second comes in when the gate is near or the place is in danger
  async song(id) {
    this.wantSong = id; if (!this.ready || this.playing === id) return; this.stopSong(0.4); this.playing = id; const S = await this.render(id); if (this.playing !== id || !S) return;
    const x = this.ctx, t = x.currentTime + 0.05; this.tracks = S.map((b, i) => { const s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.loop = true; g.gain.value = i ? 0 : 1; s.connect(g); g.connect(this.music); s.start(t); return { s, g }; });
  }
  stopSong(fade = 0.3) { if (this.tracks) for (const q of this.tracks) { const t = this.ctx.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, fade / 3); q.s.stop(t + fade * 2); } this.tracks = null; this.playing = null; }
  heat(v) { if (this.tracks && this.tracks[1]) this.tracks[1].g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4); }
}
