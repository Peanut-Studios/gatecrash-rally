// The rivals' driver, and the bot that playtests the player's seat. It uses the same wheel, pedals and buttons as a person.
import { T, PARTS } from './data.js';
import { sample, DS } from './track.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const LIKES = { motor: 1, tyres: 0.95, tank: 0.9, tow: 0.7, ram: 0.6, springs: 0.6 };

export function think(c, race, dt) {
  const p = c.path, tr = race.track, A = c.ai, I = c.in, cls = race.cls, main = p === tr.P;
  const smart = c.me ? A.skill : clamp(cls.smart * 0.75 + A.skill * 0.3, 0.05, 1), v = Math.max(c.v, 8);
  A.t += dt;
  // Pace: a rival's own, plus a gentle pull toward the player so that there is always somebody to race.
  if (!c.me) {
    const lead = clamp((c.prog - race.player.prog) / 260, -1, 1), alive = race.player.alive ? 1 : 0;
    A.pace = cls.pace * (1 - cls.ease * Math.max(0, 1 - race.leg / 3)) * (0.955 + 0.075 * A.skill) * (1 - alive * lead * (lead > 0 ? 0.045 : 0.03));
  }
  const follow = c.me ? 0 : T.follow, own = c.me ? T.own : 1; // nobody helps the car in the player's seat
  const kAt = (x) => sample(p, clamp(c.s + x, 0, p.len), 'kl'); // how the quick line bends
  const at = Math.min(p.n - 1, Math.max(0, Math.round(c.s / DS))), W = main ? tr.legs[p.leg[at]].B.w + p.xw[at] : p.wl[0];
  const wNow = Math.min(W, sample(p, c.s + v * 0.5, 'wl'), sample(p, c.s + v * 0.5, 'wr'));

  // The quick line, and how far this driver keeps from it: everybody has a lane of their own on the straights.
  const look = 9 + v * 0.42, room = wNow - 1.9; let ka = 0; for (let q = 0; q <= v; q += 10) ka += Math.abs(kAt(q)); ka /= Math.floor(v / 10) + 1;
  const bend = clamp(ka * 130, 0, 1), free = (1 - bend) * 0.75 + (1 - smart) * 0.22;
  const line = sample(p, clamp(c.s + look, 0, p.len), 'line'); let to = clamp(line + (A.lane * room - line) * free, -room, room);

  // Forks: decide early, then hold to one side.
  if (main) for (const f of tr.forks) {
    const x = f.sS - c.s; if (x < -5 || c.s < f.sA - 150) continue;
    if (A.fork !== f) { A.fork = f; A.cut = c.me ? race.rng.next() < 0.15 + smart * 0.4 + c.mods.springs * 0.2 + (c.def.perk === 'rough' ? 0.4 : 0) - (c.def.perk === 'fragile' ? 0.15 : 0) && (!f.path.gap || smart > 0.45) : race.takers(f).has(c.i); if (A.habits && A.habits.cut !== undefined) A.cut = A.habits.cut; }
    if (A.cut) { const i = clamp(Math.round((c.s + v * 0.5) / DS), 0, p.n - 1), edge = f.side > 0 ? p.wr[i] : p.wl[i]; to = f.side * Math.max(edge - f.w, x < 60 ? Math.abs(f.dS) - f.w * 0.4 : 0); } else to = f.side * clamp(to * f.side, -room, room - 2);
    break;
  }
  // Parts
  if (main) for (const q of tr.parts) { const x = q.s - c.s; if (x < 0 || x > 150) continue; let best = 0, top = -1; for (let n = 0; n < 3; n++) { const id = PARTS[q.pick[n]].id, val = LIKES[id] - c.mods[id] * 0.1 + ((c.i * 7 + n * 13) % 10) * 0.04; if (val > top) { top = val; best = n; } } to = (best - 1) * W * 0.66; }

  // Nitro cells worth a small detour
  if (smart > 0.3 && c.nitro < 85) for (const q of tr.cells) if (q.path === p && race.time > q.back - 1) { const x = q.s - c.s; if (x > 10 && x < 75 && Math.abs(q.d - c.d) < x * 0.16) { to = q.d; break; } }
  // Cars in front: sit in the tow, then pull out
  let ahead = null, near = 1e9;
  for (const o of race.cars) if (o !== c && o.alive && o.path === p) { const x = o.s - c.s; if (x > 0 && x < 34 && x < near && Math.abs(o.d - c.d) < 3.4) { near = x; ahead = o; } }
  let hunt = false; const hurt = c.dmg > 55; // a car that is falling apart keeps out of trouble
  if (ahead) {
    const closing = c.v - ahead.v;
    hunt = !hurt && c.nitro > 30 && near < 20 && ahead.safeT <= 0 && ahead.spinT <= 0 && ka < 0.006 && (A.rage > 0.5 || (ahead.dmg > 60 && A.wait < cls.rage));
    if (hunt) to = ahead.d; else if (near > 9 && !hurt && smart > 0.4 && Math.abs(bend) < 0.5) to = to * 0.35 + ahead.d * 0.65; else if (near < (hurt ? 14 : 9) + closing) to = ahead.d + (ahead.d > to ? -1 : 1) * 2.8;
  }
  if (A.t > 1.2) { A.t = 0; A.rage = race.rng.next() < cls.rage * (c.me ? 0.6 : 1) * 0.6 ? 1 : 0; A.err = (race.rng.next() * 2 - 1) * (1 - smart); A.wait = race.rng.next(); if (race.rng.next() < 0.25) A.lane = race.rng.next() * 2 - 1; }
  // Things in the road
  const dodge = (s, d, r, vo) => { const x = s - c.s, reach = v * (0.9 + smart * 0.8) - (vo || 0) * 0.8; if (x < -2 || x > Math.max(14, reach)) return; const half = r + 1.9; if (Math.abs(to - d) < half) { const L = d - half, R = d + half; to = (Math.abs(L - c.d) <= Math.abs(R - c.d) && L > -room - 1.2) || R > room + 1.2 ? L : R; hunt = false; } };
  for (const b of race.blocks) if (b.path === p && !b.hit) dodge(b.s, b.d, b.r);
  if (main) for (const t of race.traffic) if (t.on && !t.hit) dodge(t.s, t.d, 1.3, t.v);
  for (const o of race.cars) if (o !== c && o.path === p && !o.hidden) { if (o.tum) dodge(o.s, o.d, 1.6, o.tum.asleep ? 0 : 20); else if (o.alive && o.spinT > 0 && smart > 0.2) dodge(o.s, o.d, 1.5, o.v); }
  if (main) for (const t of race.traffic) if (t.on && t.tum) dodge(t.tum.s, t.tum.d, 1.6, t.tum.asleep ? 0 : 20);
  if (smart > 0.5) for (const q of tr.slicks) if (q.path === p && Math.abs(q.s - c.s) < 60) dodge(q.s, q.d, q.w - 1.2);
  const cap = main && A.cut && A.fork && c.s > A.fork.sA - 60 && c.s < A.fork.sS + 6 ? 99 : wNow - 1.2; to = clamp(to, -cap, cap);

  // Cars alongside: nobody drives into a door as if the lane were empty, unless angry. Room is given to whoever is there.
  if (!hunt) for (const o of race.cars) if (o !== c && o.alive && o.path === p) {
    const x = o.s - c.s, e = o.d - c.d, wide = c.def.hw + o.def.hw + 0.5; if (Math.abs(x) > c.def.hl + o.def.hl + 0.8 || Math.abs(e) > wide + 1.6 || Math.abs(e) < 0.4) continue;
    if (A.rage > 0.5 && !hurt) continue; if (e > 0) to = Math.min(to, o.d - wide); else to = Math.max(to, o.d + wide);
  }
  to = clamp(to, -cap, cap);
  if (main && !A.cut && A.fork && A.fork.sS && c.s > A.fork.sA - 40 && c.s < A.fork.sS + 6) { const e = A.fork.side, i = clamp(Math.round((c.s + v * 0.4) / DS), 0, p.n - 1); to = e * Math.min(to * e, Math.min(room - 2, Math.max(0, (e > 0 ? p.wr[i] : p.wl[i]) - A.fork.w * 2 - 3))); } // not going in: clear of the opening, whoever is alongside

  // Steer
  const thWant = clamp((to + A.err * 1.2 - c.d) / look, -0.42, 0.42), k = kAt(v * 0.07);
  let need = k * v * (1 - follow) + (thWant - c.th) * 3.6;
  // On the way into a short cut: its line and its heading, not those of the big road
  const way = main && A.cut && A.fork && c.s > A.fork.lead.s - 4 && c.s < A.fork.sS + 9 ? A.fork.lead : null;
  if (way) { const i = clamp(Math.round((c.s + v * 0.1 - way.s) / DS), 0, way.d.length - 1), i0 = clamp(Math.round((c.s - way.s) / DS), 0, way.d.length - 1), h1 = way.h[Math.min(way.h.length - 1, i0 + 2)]; need = (h1 - way.h[Math.max(0, i0 - 2)]) / 12 * v + kAt(0) * v + (clamp(way.h[i] + (way.d[i0] - c.d) / 16, -0.9, 0.9) - c.th) * 4; }
  const grip = Math.min(T.yaw, T.grip * own * c.def.grip * (1 + c.mods.tyres * 0.07) / v), slide = Math.min(T.yawSlide, T.slide * own * c.def.grip * (1 + c.mods.tyres * 0.07) / v);
  // A slide is worth starting where the bend goes on for a while and asks for a good part of the grip.
  let kNext = 0, kFar = 0; for (let q = 4; q < v * 0.6; q += 6) { const x = kAt(q); if (Math.abs(x) > Math.abs(kNext)) kNext = x; } for (let q = v * 0.25; q < v * 1.1; q += 8) kFar += kAt(q) * 8;
  const ask = kNext * v * (1 - follow), dir = Math.sign(ask);
  if (!c.drift) {
    A.loose = 0;
    const like = Math.abs(ask) > grip * (1.05 - smart * 0.5) && Math.sign(kFar) === dir && Math.abs(kFar) > 0.55 - smart * 0.15;
    I.drift = !way && like && Math.abs(kAt(v * 0.12)) > Math.abs(kNext) * 0.45 && v > 24 && Math.sign(need) === dir && Math.abs(need) > grip * 0.4 && smart > 0.12;
    I.steer = I.drift ? dir : clamp(need / grip, -1, 1);
  } else {
    const eff = need * c.drift / slide; I.steer = clamp((eff - 0.62) / 0.38, -1, 1) * c.drift;
    A.loose = eff < 0.2 || kNext * c.drift < 0.003 ? A.loose + dt : 0;
    I.drift = A.loose < 0.12 + smart * 0.1 && eff > -0.35;
  }
  // Just been hit: the hands are busy holding on
  if (c.shock > 0) { I.steer *= 0.15; I.drift = false; }
  // Brake in time for the tightest bit ahead
  let brake = false, lift = false; const hold = T.slide * own * c.def.grip * (0.8 + smart * 0.13 + A.err * 0.05);
  for (let q = 0; q < v * 1.9; q += 9) { const kk = Math.abs(kAt(q)) * (1 - follow); if (kk < 0.004) continue; const vc = Math.sqrt(hold / kk), ok = Math.sqrt(vc * vc + 2 * T.brake * 0.55 * q); if (c.v > ok + 3) brake = true; else if (c.v > ok) lift = true; }
  if (c.fork && c.path.gap && c.s < c.path.gap[0]) { brake = lift = false; }
  if (ahead && !hunt && near < (hurt ? 9 : 5.5 + smart * 2) && c.v > ahead.v + 3 && Math.abs(ahead.d - c.d) < 1.6) lift = true;
  I.brake = brake ? 1 : 0; I.gas = brake || lift ? 0 : 1;
  // Nitro: on the straights, more freely when the gate is about to shut them out
  let kMax = 0; for (let q = 0; q < v * 1.5; q += 9) kMax = Math.max(kMax, Math.abs(kAt(q)));
  const D = race.danger(c), hot = !D.safe && D.togo < 900, gapAhead = c.path.gap && c.s < c.path.gap[0];
  const blocked = ahead && !hunt && Math.abs(ahead.d - c.d) < 2.6 && near < 9 + Math.max(0, c.v - ahead.v) * 0.9; // not into somebody's boot by accident
  const open = kMax < 0.0055 && !blocked, bar = hot ? 14 : 62 - smart * 14 + (A.wait || 0) * 20;
  I.nitro = !brake && !c.rough && (gapAhead || hunt || (c.burning ? open || (c.nitro > 85 && !blocked) : open && c.nitro > bar));
  // Tricks: only with enough air
  if (c.air && !c.drift && !(c.hop > 0) && smart > 0.45 && !c.trick && c.airT > 0.1) I.drift = !c.was && race.airLeft(c) > T.trickTime + 0.06;
  const H = A.habits; if (H) { if (H.noDrift) I.drift = false; if (H.noNitro) I.nitro = false; if (H.spam && c.nitro > 14) I.nitro = true; }
}
