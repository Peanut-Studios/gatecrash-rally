// Automated playtest, no browser. Run: node tests/playtest.mjs
// Rule checks on the pure race code, then bots drive whole races. Exit code 0 = pass, 1 = fail.
// Never delete a check to get green. The full difficulty table is tools/balance.mjs.
import fs from 'node:fs';
import { TOURS, CARS, PARTS, CLASSES, PALETTES, BIOMES, SLOTS, FIELD, STEP, T, dailyTour } from '../game/js/data.js';
import { makeRng } from '../game/js/rng.js';
import { buildTrack, sample, place, project, overlaps, DS } from '../game/js/track.js';
import { Race } from '../game/js/sim.js';
import { songOf } from '../game/js/music.js';

const failures = [], check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const tracks = Object.fromEntries(TOURS.map((t) => [t.id, buildTrack(t)]));
const models = JSON.parse(fs.readFileSync(new URL('../game/assets/models.json', import.meta.url)));
const alone = (o = {}) => { const r = new Race({ tour: TOURS[0], seed: 1, track: tracks.coast, human: true, solo: true, ...o }); while (r.time < 0) r.step({ steer: 0, gas: 0 }); r.events.length = 0; return r; };
const run = (r, sec, input) => { for (let i = 0; i < sec / STEP; i++) r.step(typeof input === 'function' ? input(r) : input); return r; };
const GAS = { steer: 0, gas: 1, brake: 0, drift: false, nitro: false };

// ---- data
check(SLOTS.length === 6 && SLOTS.every((n, i) => n < (i ? SLOTS[i - 1] : FIELD)) && SLOTS[5] === 1, 'every gate lets fewer through, and the last lets one');
check(CARS.length === 12 && CARS.every((c) => models[c.id]?.hubs) && CARS[0].need === 0, 'twelve cars, each with a model and wheels, the first one free');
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

// ---- gates
{
  const r = new Race({ tour: TOURS[0], seed: 3, level: 0, human: true, track: tracks.coast }); let bad = 0; while (!r.over && r.time < 120 && r.player.alive) { r.step({ steer: 0, gas: 0 }); for (const g of r.gates) if (g.through.length > g.slots) bad++; }
  check(!r.player.alive && r.player.gate === 0 && r.player.rank > 18 && bad === 0, 'standing still gets you shut out at the first gate, and no gate lets in one too many');
  check(r.player.short > 1000, 'the race knows how far short you were');
}
const race = (tour, seed, level, skill, habits = {}) => { const r = new Race({ tour, seed, level, human: false, skill, track: tracks[tour.id], habits }), lefts = []; let nan = false; while (!r.over && r.time < 900) { r.step(); for (const e of r.events) if (e.t === 'shut') lefts.push(r.left); r.events.length = 0; if (!Number.isFinite(r.player.x + r.player.v + r.player.y)) { nan = true; break; } } return { r, lefts, nan }; };
{
  const a = race(TOURS[0], 7, 1, 1), b = race(TOURS[0], 7, 1, 1), c = race(TOURS[0], 8, 1, 1);
  check(JSON.stringify(a.lefts) === JSON.stringify(SLOTS), `the field shrinks as promised: ${a.lefts.join(', ')}`);
  check(a.r.winner && a.r.winner.alive && a.r.cars.filter((q) => q.alive).length === 1, 'one car is left at the end');
  check(new Set(a.r.cars.map((q) => q.rank)).size === FIELD, 'every car has its own place');
  check(a.r.time === b.r.time && a.r.winner.i === b.r.winner.i && a.r.time !== c.r.time, 'the same seed gives the same race, another seed another race');
}
// ---- whole races: roads can be finished, skill pays, luck does not decide
const sum = {};
for (const t of TOURS) for (const [level, skill] of [[0, 0.2], [0, 1], [2, 0.2], [2, 1]]) for (let seed = 1; seed <= 2; seed++) { const q = race(t, seed, level, skill), k = `${level}|${skill}`, s = sum[k] = sum[k] || { gates: 0, n: 0, wins: 0, time: 0, bad: 0 }; s.gates += q.r.player.gate + (q.r.player.rank === 1 ? 0 : 0); s.n++; s.wins += q.r.player.rank === 1; s.time += q.r.time; s.bad += q.nan || !q.r.over; }
for (const [k, s] of Object.entries(sum)) { const [l, sk] = k.split('|'); console.log(`     ${CLASSES[l].name.padEnd(7)}driver ${sk}: ${(s.gates / s.n).toFixed(1)} gates, ${s.wins} of ${s.n} won, ${(s.time / s.n).toFixed(0)} s`); }
check(Object.values(sum).every((s) => s.bad === 0), 'every race ends, and nothing drives off to nowhere');
check(sum['0|1'].wins >= 4, 'a good driver wins on Rookie');
check(sum['2|1'].gates > sum['2|0.2'].gates && sum['0|1'].gates >= sum['0|0.2'].gates, 'driving better gets you further');
check(sum['2|1'].gates < sum['0|1'].gates, 'Ace is harder than Rookie');
check(Object.values(sum).every((s) => s.time / s.n > 200 && s.time / s.n < 400), 'a race takes four to six minutes');
check(PARTS.length >= 6 && T.minBurn > 0, 'six parts to pick from');

if (failures.length) { console.log(`PLAYTEST FAIL (${failures.length})`); process.exit(1); }
console.log('PLAYTEST PASS');
