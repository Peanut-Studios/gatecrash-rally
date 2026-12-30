// Automated playtest, no browser. Run: node tests/playtest.mjs
// Rule checks on the pure race code, then bots drive whole races. Exit code 0 = pass, 1 = fail.
// Never delete a check to get green. The full difficulty table is tools/balance.mjs.
import fs from 'node:fs';
import { TOURS, CARS, PARTS, CLASSES, PALETTES, BIOMES, SLOTS, FIELD, STEP, T, dailyTour } from '../game/js/data.js';
import { makeRng } from '../game/js/rng.js';
import { buildTrack, sample, place, project, progress, overlaps, DS } from '../game/js/track.js';
import { Race } from '../game/js/sim.js';
import { meet, strike, Tumble } from '../game/js/crash.js';
import { songOf } from '../game/js/music.js';

const failures = [], check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const tracks = Object.fromEntries(TOURS.map((t) => [t.id, buildTrack(t)]));
const models = JSON.parse(fs.readFileSync(new URL('../game/assets/models.json', import.meta.url)));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const alone = (o = {}) => { const r = new Race({ tour: TOURS[0], seed: 1, track: tracks.coast, human: true, solo: true, ...o }); while (r.time < 0) r.step({ steer: 0, gas: 0 }); r.events.length = 0; return r; };
const run = (r, sec, input) => { for (let i = 0; i < sec / STEP; i++) r.step(typeof input === 'function' ? input(r) : input); return r; };
// A person's hand on the wheel: looks at a point ahead (path q, s, d) and steers at it.
const hand = (c, q, s, d, o = {}) => { place(q, s, d, o); let e = c.o.h - c.th - Math.atan2(o.x - c.x, o.z - c.z); e -= Math.round(e / 6.283185307) * 6.283185307; return clamp(e * 5, -1, 1); };
const along = (r) => ({ ...GAS, steer: hand(r.player, r.track.P, r.player.s + 8 + r.player.v * 0.42, 0) });
const GAS = { steer: 0, gas: 1, brake: 0, drift: false, nitro: false };

// ---- data
check(SLOTS.length === 6 && SLOTS.every((n, i) => n < (i ? SLOTS[i - 1] : FIELD)) && SLOTS[5] === 1, 'every gate lets fewer through, and the last lets one');
check(CARS.length === 24 && new Set(CARS.map((c) => c.name)).size === 24 && CARS.every((c, i) => !i || c.need >= CARS[i - 1].need) && CARS.every((c) => models['war_' + c.id]?.hubs && models['war_' + c.id].pipes.length && c.hl > 1.9 && c.hw > 1) && CARS[0].need === 0, '24 cars, each with a model and wheels, the first one free');
check(TOURS.every((t) => t.legs.length === 6 && t.legs.every((l) => BIOMES[l[0]] && PALETTES[l[1]] && songOf(l[0], PALETTES[l[1]].night))), 'every road has six legs with a place, a light and a song');
check(Object.values(BIOMES).every((b) => b.plants.every(([n]) => models[n])), 'every plant and building has a model');

// ---- roads
for (const t of TOURS) { const k = tracks[t.id]; check(overlaps(k).length === 0 && k.gates.length === 6 && k.parts.length === 5 && k.forks.length > 0, `${t.name}: ${(k.len / 1000).toFixed(1)} km, never crosses itself, six gates, five part lanes, ${k.forks.length} short cuts`); }
{ const k = tracks.peaks, o = {}; let worst = 0; for (let s = 200; s < k.len; s += 777) { place(k.P, s, 3, o); const q = project(k.P, o.x, o.z, s + 20); worst = Math.max(worst, Math.abs(q.s - s), Math.abs(q.d - 3)); } check(worst < 1, `a place on the road can be found again (${worst.toFixed(2)} m off)`); }
{ const a = JSON.stringify(dailyTour(makeRng(5), 'x').legs), b = JSON.stringify(dailyTour(makeRng(5), 'x').legs), c = JSON.stringify(dailyTour(makeRng(6), 'x').legs); check(a === b && a !== c, "today's road is the same for everyone, and another one tomorrow"); }

// ---- driving
{ const r = run(alone(), 6, GAS); check(r.player.v > 45 && r.player.s > 150, `gas gets you to ${Math.round(r.player.v * 4.1)} km/h`); run(r, 1.5, { ...GAS, gas: 0, brake: 1 }); check(r.player.v < 30, 'the brake works'); }
{ const right = run(alone(), 3, GAS), d0 = right.player.d; run(right, 0.8, { ...GAS, steer: 1 }); const left = run(alone(), 3, GAS); run(left, 0.8, { ...GAS, steer: -1 }); check(right.player.d > d0 + 0.5 && left.player.d < d0 - 0.5, 'right is right and left is left'); }
{ const r = run(alone(), 4, GAS), v0 = r.player.v; r.player.nitro = 60; run(r, 1, { ...GAS, nitro: true }); check(r.player.v > v0 + 6 && r.player.nitro < 60, 'nitro is fast and runs out'); }
{ // in the first right-hand bend that is sharp for 75 m
  const r = run(alone(), 4, GAS), me = r.player, k = tracks.coast.P.k; let i = 60; while (!k.subarray(i, i + 25).every((v) => v > 0.009)) i++; me.s = i * DS; me.d = -5; me.th = 0; me.nitro = 0; r.events.length = 0;
  let at = 0; run(r, 1.5, () => ({ ...GAS, steer: at++ < 24 ? 0.7 : Math.max(-1, Math.min(1, -me.d * 0.12 - me.th * 2.5)), drift: true })); const n = r.tier(me), v = me.v; run(r, 0.4, GAS); check(n >= 1 && r.events.some((e) => e.t === 'kick') && me.nitro > 0 && me.v > v, `a long slide ends in a kick and fills the tank (step ${n}, ${Math.round((me.v - v) * 4.1)} km/h faster)`);
}
{ const r = run(alone(), 4, GAS); r.player.nitro = 0; run(r, 1, { ...GAS, nitro: true }); check(!r.player.burning, 'an empty tank does nothing'); }

// ---- crashes
{
  const box = (o) => ({ s: 0, d: 0, phi: 0, hl: 2.15, hw: 1.05, vs: 0, vd: 0, om: 0, im: 1, ii: 0.5, ...o }); let worst = 0, gain = 0, n = 0; const rng = makeRng(4), u = () => rng.next() * 2 - 1;
  for (let i = 0; i < 3000; i++) { const a = box({ phi: u() * 3, vs: u() * 60, vd: u() * 20, om: u() * 5, im: 0.5 + rng.next() }), b = box({ s: u() * 4, d: u() * 3, phi: u() * 3, vs: u() * 60, vd: u() * 20, om: u() * 5 }); a.ii = a.im / 2; const sum = () => [a.vs / a.im + b.vs / b.im, a.vd / a.im + b.vd / b.im], e = () => (a.vs ** 2 + a.vd ** 2) / a.im + a.om ** 2 / a.ii + (b.vs ** 2 + b.vd ** 2) / b.im + b.om ** 2 / b.ii, k = meet(a, b); if (!k) continue; const p = sum(), e0 = e(); if (!strike(a, b, k)) continue; n++; const q = sum(); worst = Math.max(worst, Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); gain = Math.max(gain, e() / e0 - 1); }
  check(n > 500 && worst < 1e-6 && gain < 1e-6, `${n} crashes at every angle: momentum is kept and no crash makes speed out of nothing`);
}
{ const t = new Tumble({ path: null, s: 0, d: 0, y: 0, h: 0.4, vx: 25, vy: 10, vz: 40, wx: 7, wy: 3, wz: 5, hx: 1.05, hy: 0.8, hz: 2.15 }); let top = 0, out = 0; for (let i = 0; i < 1800 && !t.asleep; i++) { t.step(STEP, { y: 0, h: 0.4, lo: -13, hi: 13 }); top = Math.max(top, t.y); out = Math.max(out, Math.abs(t.d)); } check(t.asleep && top < 8 && out < 15 && t.y > 0.5, `a wreck tumbles and comes to rest on the road (${t.t.toFixed(1)} s)`); }
const pair = (o = {}, p = {}) => { const r = new Race({ tour: TOURS[0], seed: 1, track: tracks.coast, human: true }); r.cars = [r.player, r.cars.find((c) => !c.me)]; r.cars.forEach((c, i) => { c.i = i; c.human = true; c.def = CARS[0]; }); const [a, b] = r.cars; r.time = 1; Object.assign(a, { s: 200, d: 0, v: 60, nitro: 0 }, o); Object.assign(b, { s: 206, d: 0, v: 50, nitro: 0 }, p); r.pose(true); r.ranks(); return { r, a, b }; };
{ const { r, a, b } = pair({}, { v: 30 }); run(r, 0.4, GAS); check(a.v < 50 && b.v > 38 && a.dmg > 5 && a.dent[0] > 0.1 && b.dent[4] > 0.1 && a.dent[4] === 0, `running into the back of a car bends your nose and its tail (${a.dmg.toFixed(0)} and ${b.dmg.toFixed(0)} damage)`); }
{ // nitro into the back of a slower car: at full speed it flies, from a crawl it only spins
  const fly = (o, p, sec = 1.2) => { const { r, a, b } = pair({ nitro: 90, d: 0.5, ...o }, p); let top = 0; run(r, sec, () => { if (b.tum) top = Math.max(top, b.tum.y); return { ...GAS, nitro: true }; }); return { r, a, b, top }; };
  const { r, a, b, top } = fly({ v: 66 }, { v: 54 }); check(a.log.flips === 1 && b.off > 0 && b.dmg >= T.flipDmg && top > 3 && a.v > 55 && !a.wrecked, `a full-speed nitro hit flips a car ${top.toFixed(1)} m up, and you drive on at ${Math.round(a.v * 4.1)} km/h`);
  run(r, 2.5, GAS); check(b.alive && !b.tum && b.off === 0 && b.safeT > 0 && Math.abs(b.d) < 14, 'a flipped car is back on its wheels after two seconds and safe for a while');
  const worn = fly({ v: 66 }, { v: 54, dmg: 60 }); check(worn.b.wrecked && worn.a.log.wrecks === 1, 'a flip finishes off a car that is already badly damaged');
  const side = fly({ s: 200, d: -4, th: 0.22, v: 68 }, { s: 202, v: 66 }, 0.6); check(side.a.log.flips === 1, 'so does a full-speed nitro hit from the side');
  const none = pair({ s: 200, d: 0.5, v: 66 }, { v: 54 }); run(none.r, 1.2, GAS); check(!none.a.log.flips, 'without nitro nobody flies');
  const high = (id) => fly({ v: 66 }, { v: 54, def: CARS.find((c) => c.id === id) }).top; check(high('race') > high('garbageTruck') + 0.2, 'a light car flies higher than a garbage truck'); }
{ const { r, a, b } = pair({ nitro: 90, d: 0.5, v: 44, s: 201 }, { v: 40 }); let turn = 0; run(r, 1.2, () => { turn = Math.max(turn, Math.abs(b.slip)); return { ...GAS, nitro: a.v < 51 }; }); check(b.log.spins === 1 && turn > 1.5 && !a.log.flips, 'a slower nitro hit from behind spins it'); run(r, 1, { ...GAS, gas: 0, brake: 1 }); run(r, 2.5, GAS); check(b.spinT === 0 && b.safeT > 0 && Math.abs(b.slip) < 0.3, 'a spun car straightens out again and is safe for a while'); }
{ const heavy = pair({ s: 203, d: -2.3, th: 0.25, def: CARS.find((c) => c.id === 'garbageTruck') }, { s: 203 }), light = pair({ s: 203, d: -2.3, th: 0.25, def: CARS.find((c) => c.id === 'race') }, { s: 203 }); for (const q of [heavy, light]) { q.a.v = q.b.v = 50; run(q.r, 0.2, GAS); } check(heavy.b.d > light.b.d + 0.2, `a heavy car shoves further than a light one (${heavy.b.d.toFixed(1)} and ${light.b.d.toFixed(1)} m)`); }
{ // a real rival, not a parked one: it steers back, and it must still give way as much as the player does
  const lean = (id, mine) => { const { r, a, b } = pair({ s: 200, d: 0, v: 55 }, { s: 200.5, d: mine ? 2.9 : -2.9, v: 55, th: mine ? 0 : 0.2 }); b.human = false; b.def = CARS.find((c) => c.id === id); const a0 = a.d, b0 = b.d; run(r, 0.7, { ...GAS, steer: mine ? 0.6 : 0 }); return mine ? b.d - b0 : a.d - a0; };
  const same = lean('hatchbackSports', true), truck = lean('garbageTruck', true), me = lean('hatchbackSports', false); check(same > 1 && truck > 0.5 && truck < same && me < same * 1.6, `lean on a rival and it moves over (${same.toFixed(1)} m, a garbage truck ${truck.toFixed(1)} m, and one leaning on you moves you ${me.toFixed(1)} m)`); }
{ // slam a real rival near the edge: over it goes, takes damage, comes back; without the slam it never does
  const P = tracks.coast.P; let n = 0, over = 0, alone = 0, back = 0, paid = 0; for (let i = 100; i < 800; i += 12) { const probe = new Race({ tour: TOURS[0], seed: i, track: tracks.coast, human: true }); let ok = true; for (let q = 0; q < 50; q++) if (Math.abs(P.k[i + q]) > 0.003 || !probe.open({ path: P, s: (i + q) * 3 })) ok = false; if (!ok) continue;
    for (const slam of [true, false]) { const { r, a, b } = pair({ s: i * 3, d: P.wr[i] - 7, v: 57, y: P.y[i] }, { s: i * 3 + 1, d: P.wr[i] - 1.5, v: 57, y: P.y[i] }); a.gate = b.gate = P.leg[i]; r.gates.forEach((g, q) => { if (q < P.leg[i]) g.shut = 0; }); b.human = false; let gone = false; const nit = a.nitro; for (let t = 0; t < 600; t++) { r.step({ ...GAS, steer: slam && !gone ? clamp(((b.d - a.d) * 0.12 - a.th) * 5, -1, 1) : clamp((-a.th - a.d * 0.02) * 3, -1, 1) }); if (b.off > 0 && !gone) { gone = true; if (b.dmg >= T.offDmg && a.log.offs === 1 && a.nitro > nit + 20) paid++; } if (gone && b.alive && !(b.off > 0)) { back += Math.abs(b.d) < P.wr[i] + P.sr[i] && !b.tum ? 1 : 0; break; } } if (slam) { n++; over += gone; } else alone += gone; } }
  check(n > 4 && over / n > 0.35 && alone === 0 && back === over && paid === over, `a hard swerve near the edge knocks a rival off the road (${over} of ${n}), it pays, and the rival comes back damaged`); }
{ const P = tracks.coast.P; let wide = 0; for (let i = 0; i < P.n; i++) wide += P.xw[i] > 1.5; check(P.xw[20] > 3 && wide / P.n > 0.2 && wide / P.n < 0.6 && tracks.coast.gates.every((g) => P.xw[Math.round(g.s / DS)] < 0.6), `the road is wider for ${Math.round(100 * wide / P.n)}% of the way, and never at a gate`); }
{ // the same drive into a town wall and into a fence in open country
  const hit = (leg) => { const r = run(alone(), 4, GAS), me = r.player, L = r.track.legs[leg]; let i = L.from + 80; while (Math.abs(r.track.P.k[i]) > 0.002 || Math.abs(r.track.P.k[i + 25]) > 0.002 || r.track.P.flag[i + 10]) i++; Object.assign(me, { s: i * 3, y: r.track.P.y[i], gate: leg, d: 0, v: 55, th: 0.6, dmg: 0 }); me.dent.fill(0); let v = 99, turn = 0; run(r, 1.2, () => { v = Math.min(v, me.v); turn = Math.max(turn, Math.abs(me.slip)); return { ...GAS, steer: 0.3 }; }); return { n: me.dmg, side: me.dent[1], v, turn }; };
  const legs = tracks.coast.legs, wall = hit(legs.findIndex((l) => l.B.houses)), fence = hit(0); check(wall.n > 3 && wall.side > 0, `a wall bends the side that hits it (${wall.n.toFixed(0)} damage)`); check(fence.n < wall.n / 2 && fence.v > 38 && fence.turn < 0.05, `a fence in open country gives: ${fence.n.toFixed(0)} damage, no spin, never under ${(fence.v * 4.1).toFixed(0)} km/h`); }
{ const r = run(alone(), 4, GAS), me = r.player;
  me.dmg = 90; me.dent.fill(0); me.nitro = 0; me.v = 55; me.d = 0; me.th = 0; run(r, 3, along); const slow = me.v; me.dmg = 0; run(r, 3, along); check(slow < me.v - 2, 'a badly damaged car is slower'); me.dmg = 60; me.dent.fill(0.5); me.s = r.gates[0].s - 5; run(r, 0.5, GAS); check(me.gate === 1 && me.dmg === 0 && me.dent.every((v) => v === 0), 'a gate repairs everything'); }
{ // short cuts count the metres evenly, from where the roads part to where they meet
  let jump = 0, n = 0, back = 0; for (const t of Object.values(tracks)) for (const f of t.forks) { n++; let was = f.sS; for (let s = 0; s <= f.path.len; s += 1) { const p = progress(f.path, s); jump = Math.max(jump, p - was); if (p < was - 0.01) back++; was = p; } jump = Math.max(jump, Math.abs(f.sM - was)); } check(n >= 15 && jump < 6 && !back, `your place holds on all ${n} short cuts: never more than ${jump.toFixed(1)} m per metre driven`); }
{ // boxed in behind a wreck: set free after a moment, not ahead of where it was
  const { r, a, b } = pair({ v: 0 }, { s: 204.6, v: 0 }); r.wreck(b, null); r.over = false; Object.assign(b.tum, { s: 204.6, d: 0, vx: 0, vz: 0, vy: 0, wx: 0, wy: 0, wz: 0, m: 400 }); r.time = 5; let free = 0; for (let i = 0; i < 1200 && !free; i++) { r.step(GAS); if (r.events.some((e) => e.t === 'back' && e.stuck) || a.s > 215) free = i / 120; r.events.length = 0; } run(r, 2, GAS); check(free > 0 && free < 6 && a.s > 210 && a.v > 20, `stuck behind a wreck: free again after ${free.toFixed(1)} s`); }
{ // only a few rivals take a short cut, and not the same ones every time
  let all = 0, inn = 0, most = 0, again = 0, twice = 0; for (const t of TOURS) for (const seed of [3, 4]) { const r = new Race({ tour: t, track: tracks[t.id], seed, level: 1, human: false, skill: 0.6 }), took = new Map(); let last = null;
    while (!r.over && r.time < 420) { const was = r.cars.map((c) => c.s); r.step(); r.cars.forEach((c, i) => { if (c.me || !c.alive) return; for (const f of tracks[t.id].forks) if (c.path === r.track.P && was[i] < f.lead.s && c.s >= f.lead.s) all++; if (c.fork && c._f !== c.fork) { c._f = c.fork; inn++; took.set(c.fork, (took.get(c.fork) || new Set()).add(i)); } }); r.events.length = 0; }
    for (const f of tracks[t.id].forks) { const s = took.get(f); if (!s) continue; most = Math.max(most, s.size); if (last) for (const i of s) { again++; if (last.has(i)) twice++; } last = s; } }
  check(inn > 20 && inn / all < 0.16 && most <= 9 && twice / again < 0.2, `${Math.round(100 * inn / all)}% of the rivals take a short cut, never more than ${most} the same one, and ${twice} of ${again} also took the one before`); }
{ // jumps throw the car, and short cuts let you in
  const alone = (track, tour, o) => { const r = new Race({ tour, seed: 3, track }), c = r.player; r.time = 5; for (const q of r.cars) if (q !== c) { q.alive = false; q.hidden = true; } Object.assign(c, { th: 0, dv: 0, ...o }); c.y = sample(c.path, c.s, 'y'); return { r, c }; };
  let least = 9, falls = 0, ramps = 0, inn = 0, knocks = 0, out = 0, forks = 0; const kinds = new Set();
  for (const t of TOURS) { const track = tracks[t.id];
    for (const q of track.ramps) { ramps++; const { r, c } = alone(track, t, { path: q.path, fork: track.forks.find((f) => f.path === q.path) || null, s: Math.max(0, q.s - 10), d: q.d, v: 45 }); let air = 0, best = 0; for (let i = 0; i < 260; i++) { c.in = { steer: 0, gas: 1, drift: false, nitro: false, brake: 0 }; r.drive(c, 1 / 120); air = c.air ? air + 1 / 120 : 0; best = Math.max(best, air); if (c.fallT > 0) falls++; } least = Math.min(least, best); }
    for (const f of track.forks) { forks++; kinds.add(f.sign); for (const steer of [0, -0.6]) { const { r, c } = alone(track, t, { s: f.lead.s - 20, d: f.side * (track.legs[f.leg].B.w - 3), v: 55, me: false }); c.ai.cut = !steer; let took = 0; for (let i = 0; i < 500 && c.s < (took ? 60 : f.sS + 30); i++) { c.in = { steer: took ? 0 : steer * f.side, gas: 1, drift: false, nitro: false, brake: 0 }; r.events.length = 0; r.drive(c, 1 / 120); if (c.path !== track.P && !took) { took = 1; } if (!steer && r.events.some((e) => ['crash', 'wall', 'fence'].includes(e.t))) knocks++; } if (steer) out += !took; else inn += took; } } }
  check(least > 0.85 && !falls, `every one of ${ramps} ramps throws a car, for ${least.toFixed(2)} s or more, and over the ditch`);
  check(inn === forks && !knocks, `a rival that wants a short cut is led into all ${forks} of them and touches nothing`); check(out === forks, 'and one that steers away stays on the big road'); check(kinds.size >= 10, `${kinds.size} different kinds of short cut`); }
{ // nothing steers the player: hands off, the car keeps its heading in the world, in every bend and past every short cut
  let turned = 0, n = 0; for (const t of TOURS) { const track = tracks[t.id], P = track.P; for (let i = 60; i < P.n - 60; i += 23) { const r = new Race({ tour: t, seed: 3, track, human: true, solo: true }), c = r.player; r.time = 5; r.traffic.length = 0; r.blocks.length = 0; for (const q of r.cars) if (q !== c) { q.alive = false; q.hidden = true; } Object.assign(c, { s: i * DS, d: 0, th: 0, v: 50, y: P.y[i], gate: P.leg[i] }); r.gates.forEach((g, q) => { if (q < P.leg[i]) g.shut = 0; }); r.pose(true); const h0 = c.o.h - c.th; for (let k = 0; k < 60 && !c.fallT && c.path === P; k++) { r.step(GAS); if (r.events.some((e) => ['wall', 'fence', 'crash', 'scrape'].includes(e.t)) || Math.abs(c.th) > 1.1) break; r.events.length = 0; turned = Math.max(turned, Math.abs(Math.sin(c.o.h - c.th - h0))); } n++; } }
  check(turned < 0.002, `hands off, nothing turns the player's car: ${(turned * 57.3).toFixed(2)} degrees at most, from ${n} places`); }
{ // a person's hand gets into every short cut and out again, and the car is never moved or turned by anything else
  let n = 0, ok = 0, jump = 0, turn = 0, rise = 0; const days = ['a', 'b', 'c', 'd'].map((x, i) => ({ ...dailyTour(makeRng(900 + i), x), seed: 900 + i }));
  for (const t of [...TOURS, ...days]) { const track = tracks[t.id] || buildTrack(t), P = track.P; for (const f of track.forks) for (const off of [0, 5]) { n++;
    const r = new Race({ tour: t, seed: 3, track, human: true, solo: true }), c = r.player, L = f.lead, B = P.wr[Math.round(L.s / DS)]; r.time = 5; r.traffic.length = 0; r.blocks.length = 0; for (const q of r.cars) if (q !== c) { q.alive = false; q.hidden = true; }
    Object.assign(c, { s: L.s - 60, d: f.side * (B - 3 - off), th: 0, v: 55, gate: f.leg }); c.y = sample(P, c.s, 'y'); r.gates.forEach((g, q) => { if (q < f.leg) g.shut = 0; }); r.pose(true); let took = false, hit = false;
    for (let k = 0; k < 3600 && c.s < f.sM + 90; k++) { let q = c.path, s = c.s + 8 + c.v * 0.42, d = 0; if (q !== P) { if (s > q.len) { s += f.sM - q.len; q = P; d = f.side * 4; } } else if (took) d = f.side * 3 * Math.max(0, 1 - (c.s - f.sM) / 90); else if (s > f.sS) { q = f.path; s -= f.sS; } else d = s < L.s ? f.side * (B - 3) : L.d[clamp(Math.round((s - L.s) / DS), 0, L.d.length - 1)];
      const { x, y, z } = c, h = c.o.h - c.th; r.step({ ...GAS, steer: hand(c, q, s, d) }); if (c.path !== P) took = true; else if (!took && c.s > f.sS + 40) break; if (c.fallT > 0 || r.events.some((e) => ['wall', 'fence', 'crash'].includes(e.t))) { hit = true; break; } r.events.length = 0;
      jump = Math.max(jump, Math.abs(Math.hypot(c.x - x, c.z - z) - c.v * STEP)); turn = Math.max(turn, Math.abs(Math.sin(c.o.h - c.th - h))); rise = Math.max(rise, Math.abs(c.y - y)); } ok += took && !hit && c.path === P; } }
  check(ok === n && jump < 0.5 && turn < 0.06 && rise < 0.6, `steered by hand, in and out of short cuts ${ok} of ${n} times, and the car is never put anywhere else: ${jump.toFixed(2)} m and ${(turn * 57.3).toFixed(1)} degrees at most in a step`); }
{ const { r, a, b } = pair({}, { v: 30, dmg: 97 }); run(r, 0.4, GAS); check(!b.alive && b.wrecked && b.rank === 2 && b.tum && a.log.wrecks === 1 && r.over && r.winner === a, 'too much damage is a wreck, it counts for whoever did it, and the last car running wins'); }
{ const r = new Race({ tour: TOURS[0], seed: 2, level: 0, human: false, skill: 1, track: tracks.coast }); while (r.time < 5) r.step(); for (const c of r.cars.filter((c) => !c.me).slice(0, 13)) r.wreck(c, null); while (r.gates[0].shut < 0 && r.time < 120) r.step(); check(r.gates[0].shut > 0 && r.left >= 20 && r.left <= 23, `with 13 wrecks the first gate has room for everybody left, and still shuts (${r.left} cars)`); while (!r.over && r.time < 900) r.step(); check(r.over && r.left === 1, 'and the race still ends with one car'); }

// ---- gates
{
  const r = new Race({ tour: TOURS[0], seed: 3, level: 0, human: true, track: tracks.coast }); let bad = 0; while (!r.over && r.time < 120 && r.player.alive) { r.step({ steer: 0, gas: 0 }); for (const g of r.gates) if (g.through.length > g.slots) bad++; }
  check(!r.player.alive && r.player.gate === 0 && r.player.rank > SLOTS[0] && bad === 0, 'standing still gets you shut out at the first gate, and no gate lets in one too many');
  check(r.player.short > 1000, 'the race knows how far short you were');
}
const race = (tour, seed, level, skill, habits = {}) => { const r = new Race({ tour, seed, level, human: false, skill, track: tracks[tour.id], habits }), lefts = []; let nan = false; while (!r.over && r.time < 900) { r.step(); for (const e of r.events) if (e.t === 'shut') lefts.push(r.left); r.events.length = 0; if (!Number.isFinite(r.player.x + r.player.v + r.player.y)) { nan = true; break; } } return { r, lefts, nan }; };
{
  const a = race(TOURS[0], 7, 1, 1), b = race(TOURS[0], 7, 1, 1), c = race(TOURS[0], 8, 1, 1);
  check(a.lefts.length <= 6 && a.lefts.every((n, i) => n <= SLOTS[i] && (!i || n <= a.lefts[i - 1])) && a.lefts.at(-1) === 1, `the field shrinks as promised, wrecks shrink it more: ${a.lefts.join(', ')}`);
  check(a.r.winner && a.r.winner.alive && a.r.cars.filter((q) => q.alive).length === 1, 'one car is left at the end');
  check(new Set(a.r.cars.map((q) => q.rank)).size === FIELD, 'every car has its own place');
  check(a.r.time === b.r.time && a.r.winner.i === b.r.winner.i && a.r.time !== c.r.time, 'the same seed gives the same race, another seed another race');
}
// ---- whole races: roads can be finished, skill pays, luck does not decide
const sum = {};
for (const t of TOURS) for (const [level, skill] of [[0, 0.2], [0, 1], [2, 0.2], [2, 1]]) for (let seed = 1; seed <= 3; seed++) { const q = race(t, seed, level, skill), k = `${level}|${skill}`, s = sum[k] = sum[k] || { gates: 0, n: 0, wins: 0, time: 0, bad: 0 }; s.gates += q.r.player.gate + (q.r.player.rank === 1 ? 0 : 0); s.n++; s.wins += q.r.player.rank === 1; s.time += q.r.time; s.bad += q.nan || !q.r.over; }
for (const [k, s] of Object.entries(sum)) { const [l, sk] = k.split('|'); console.log(`     ${CLASSES[l].name.padEnd(7)}driver ${sk}: ${(s.gates / s.n).toFixed(1)} gates, ${s.wins} of ${s.n} won, ${(s.time / s.n).toFixed(0)} s`); }
check(Object.values(sum).every((s) => s.bad === 0), 'every race ends, and nothing drives off to nowhere');
check(sum['0|1'].wins >= 6, 'a good driver wins on Rookie');
check(sum['2|1'].gates + sum['0|1'].gates > sum['2|0.2'].gates + sum['0|0.2'].gates && sum['0|1'].gates >= sum['0|0.2'].gates, 'driving better gets you further');
check(sum['2|1'].gates < sum['0|1'].gates, 'Ace is harder than Rookie');
check(Object.values(sum).every((s) => s.time / s.n > 200 && s.time / s.n < 400), 'a race takes four to six minutes');
check(PARTS.length >= 6 && T.minBurn > 0, 'six parts to pick from');

if (failures.length) { console.log(`PLAYTEST FAIL (${failures.length})`); process.exit(1); }
console.log('PLAYTEST PASS');
