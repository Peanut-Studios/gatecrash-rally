// The songs, written as notes and rendered once into two loops (the band, and the layer for when it gets tight).
// Chords are scale steps; a melody is "step:length" in sixteenths, "." is a rest, one string per bar.
const SONGS = {
  // Title and garages: easy surf-rock shuffle
  menu: { bpm: 112, root: 52, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 5, 3, 4, 0, 5, 1, 4], drums: 'easy', bass: 'x...x.x.x...x.x.', lead: ['4:4 .:2 5:2 4:4 2:4', '2:6 .:2 0:4 1:4', '3:4 .:2 4:2 5:4 7:4', '6:8 .:4 4:4', '4:4 .:2 5:2 7:4 9:4', '9:6 7:2 5:4 4:4', '3:4 4:4 5:4 3:4', '4:12 .:4'], arp: [0, 2, 4, 2] },
  // Coast and farm: bright, fast, major
  sun: { bpm: 158, root: 50, scale: [0, 2, 4, 5, 7, 9, 10], chords: [0, 0, 6, 3, 0, 0, 3, 4], drums: 'drive', bass: 'x.xxx.x.x.xxx.xx', lead: ['4:3 4:3 5:2 7:4 .:4', '7:3 6:3 5:2 4:4 2:4', '6:3 6:3 5:2 4:4 .:4', '5:3 4:3 3:2 5:8', '4:3 4:3 5:2 7:4 9:4', '11:6 9:2 7:4 4:4', '5:4 7:4 9:4 10:4', '8:8 .:2 4:2 5:2 6:2', '7:6 9:2 7:4 4:4', '7:6 9:2 11:8', '6:6 8:2 6:4 3:4', '5:6 7:2 10:8', '7:3 7:3 9:2 11:4 9:4', '7:4 4:4 5:4 7:4', '10:4 9:4 7:4 5:4', '8:12 .:4'], arp: [0, 2, 4, 7] },
  // Canyon and freight: low and mean
  dust: { bpm: 148, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 0, 5, 6, 0, 0, 3, 4], drums: 'heavy', bass: 'x..xx..xx..xx.x.', lead: ['0:6 2:2 4:4 .:4', '4:2 5:2 4:2 2:2 0:4 .:4', '5:6 4:2 2:4 .:4', '6:4 5:4 4:4 1:4', '0:6 2:2 4:4 7:4', '7:2 8:2 7:2 4:2 2:4 .:4', '3:4 5:4 7:4 5:4', '4:8 6:4 8:4'], arp: [0, 4, 7, 4] },
  // Timber and snow: a long climb in dorian
  high: { bpm: 152, root: 47, scale: [0, 2, 3, 5, 7, 9, 10], chords: [0, 3, 0, 3, 2, 6, 3, 4], drums: 'drive', bass: 'x.x.x.x.x.x.x.xx', lead: ['7:4 .:2 6:2 4:4 .:4', '5:4 .:2 4:2 3:4 .:4', '2:2 4:2 7:4 9:4 7:4', '5:8 .:4 3:2 4:2', '6:4 .:2 9:2 8:4 6:4', '10:4 .:2 8:2 6:4 .:4', '7:4 5:4 3:4 5:4', '8:6 6:2 4:8'], arp: [0, 2, 4, 6] },
  // Docks and downtown after dark
  night: { bpm: 144, root: 43, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 2, 6, 0, 5, 3, 4], drums: 'four', bass: 'x.xx.xx.x.xx.xx.', lead: ['.:4 4:4 7:4 6:4', '5:6 4:2 2:8', '.:4 2:4 6:4 4:4', '8:6 6:2 4:8', '.:4 7:4 9:4 7:4', '9:6 7:2 5:8', '10:4 9:4 7:4 5:4', '6:4 8:4 11:8'], arp: [0, 4, 2, 4] },
};
const DRUMS = {
  easy: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, drive: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' },
  heavy: { k: 'x..x..x...x.x...', s: '....x.......x..x', h: 'x...x...x...x...' }, four: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
};
export const songOf = (biome, night) => night > 0.6 ? 'night' : { coast: 'sun', farm: 'sun', town: 'sun', canyon: 'dust', harbour: 'dust', forest: 'high', snow: 'high', city: 'night' }[biome] || 'sun';

export async function renderSong(id) {
  const S = SONGS[id], Off = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!S || !Off) return null;
  const step = 60 / S.bpm / 4, bars = Math.max(16, S.lead.length), len = bars * 16 * step, SR = 32000;
  const freq = (deg, oct = 0) => { const n = S.scale.length, o = Math.floor(deg / n); return 440 * 2 ** ((S.root + S.scale[deg - o * n] + 12 * (o + oct) - 69) / 12); };
  const layer = async (fill, loud) => {
    // A little longer than the loop: what rings on past the end is added back to the start.
    const x = new Off(2, Math.ceil((len + 1.2) * SR), SR), out = x.createGain(); out.gain.value = loud; out.connect(x.destination);
    const nb = x.createBuffer(1, SR, SR), nd = nb.getChannelData(0); let a = 7; for (let i = 0; i < SR; i++) { a = (a * 16807) % 2147483647; nd[i] = a / 1073741824 - 1; }
    const pulse = (duty) => { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = 2 / (i * Math.PI) * Math.sin(Math.PI * i * duty); return x.createPeriodicWave(re, im); }, P25 = pulse(0.25), P50 = pulse(0.5);
    const note = (t, f, d, v, wave, o = {}) => { const s = x.createOscillator(), g = x.createGain(); if (typeof wave === 'string') s.type = wave; else s.setPeriodicWave(wave); s.frequency.value = f; if (o.slide) { s.frequency.setValueAtTime(f * o.slide, t); s.frequency.exponentialRampToValueAtTime(f, t + 0.05); } if (o.vib && d > 0.25) { const l = x.createOscillator(), lg = x.createGain(); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.008, t + 0.3); l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + d + 0.1); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(v * (o.hold ?? 0.6), t + 0.01, o.decay || 0.12); g.gain.setTargetAtTime(0, t + d * 0.92, o.rel || 0.03); let n = s; if (o.cut) { const q = x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(o.cut, t); q.frequency.setTargetAtTime(o.cut * 0.35, t, 0.12); q.Q.value = 3; n.connect(q); n = q; } n.connect(g); if (o.pan) { const p = x.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(out); } else g.connect(out); s.start(t); s.stop(t + d + 0.25); };
    const hit = (t, d, v, type, f) => { const s = x.createBufferSource(), q = x.createBiquadFilter(), g = x.createGain(); s.buffer = nb; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(q); q.connect(g); g.connect(out); s.start(t, (t * 7.3) % 0.8); s.stop(t + d); };
    const kick = (t) => { const s = x.createOscillator(), g = x.createGain(); s.frequency.setValueAtTime(150, t); s.frequency.exponentialRampToValueAtTime(44, t + 0.11); g.gain.setValueAtTime(0.85, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); s.connect(g); g.connect(out); s.start(t); s.stop(t + 0.22); };
    fill({ x, note, hit, kick, P25, P50 }); const b = await x.startRendering(), n = Math.floor(len * SR), r = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR }); for (let c = 0; c < 2; c++) { const s = b.getChannelData(c), d = r.getChannelData(c); d.set(s.subarray(0, n)); for (let i = n; i < s.length; i++) d[i - n] += s[i]; } return r;
  };
  const at = (bar, st) => (bar * 16 + st) * step, D = DRUMS[S.drums];
  const band = await layer(({ note, hit, kick, P25, P50 }) => {
    for (let b = 0; b < bars; b++) {
      const ch = S.chords[b % S.chords.length], turn = b % 8 === 7;
      for (let i = 0; i < 16; i++) { const t = at(b, i); if (D.k[i] === 'x') kick(t); if (D.s[i] === 'x' || (turn && i > 11)) { hit(t, 0.16, 0.42, 'highpass', 1400); note(t, 190, 0.05, 0.2, 'triangle'); } if (D.h[i] === 'x') hit(t, i % 4 === 2 ? 0.09 : 0.035, 0.13, 'highpass', 7500); if (S.bass[i] === 'x') note(t, freq(ch + (i === 14 ? 4 : 0), -1), step * 1.5, 0.42, 'sawtooth', { cut: 900, hold: 0.5 }); }
      for (const i of S.drums === 'easy' ? [4, 12] : [2, 6, 10, 14]) for (const [k, p] of [[0, -0.4], [2, 0.1], [4, 0.45]]) note(at(b, i), freq(ch + k, 1), step * (S.drums === 'easy' ? 3 : 1.4), 0.075, P50, { hold: 0.4, cut: 2600, pan: p });
      let st = 0; for (const q of S.lead[b % S.lead.length].split(' ')) { const [d, l] = q.split(':'); if (d !== '.') note(at(b, st), freq(+d, 1), l * step * 0.95, 0.17, P25, { vib: 1, hold: 0.75, slide: l > 5 ? 0.94 : 0, pan: 0.12 }); st += +l; }
    }
  }, id === 'menu' ? 0.7 : 0.55);
  const tight = await layer(({ note, hit, P25 }) => { for (let b = 0; b < bars; b++) { const ch = S.chords[b % S.chords.length]; for (let i = 0; i < 16; i++) { note(at(b, i), freq(ch + S.arp[i % 4], i % 8 > 3 ? 3 : 2), step * 0.7, 0.07, P25, { hold: 0.3, pan: i & 1 ? 0.5 : -0.5 }); hit(at(b, i), 0.03, i % 4 ? 0.07 : 0.12, 'bandpass', 5200); if (i % 8 === 6) hit(at(b, i), 0.1, 0.22, 'bandpass', 900); } } }, 2.4);
  return [band, tight];
}
