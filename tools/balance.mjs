// Bot races on every tour, level and driver skill, on all cores. Usage: node tools/balance.mjs [races]
// Try a number from T in data.js without changing the file: TUNE=own=1.4 node tools/balance.mjs 12 (0.pace=0.95 for a level)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { TOURS, CLASSES, T } from '../game/js/data.js';
import { buildTrack } from '../game/js/track.js';
import { Race } from '../game/js/sim.js';

const SKILLS = [0.2, 0.6, 1];
for (const kv of (process.env.TUNE || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='), [a, b] = k.split('.'); if (b) CLASSES[a][b] = +v; else T[k] = +v; }
if (isMainThread) {
  const N = +process.argv[2] || 10, jobs = [], out = new Map();
  for (const t of TOURS) for (const level of [0, 1, 2]) for (const skill of SKILLS) for (let seed = 1; seed <= N; seed++) jobs.push({ t: t.id, level, skill, seed });
  await Promise.all(Array.from({ length: Math.min(12, os.cpus().length) }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url), { workerData: 1 }); const next = () => { const j = jobs.pop(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', (r) => { const k = `${r.t}|${r.level}|${r.skill}`; (out.get(k) || out.set(k, []).get(k)).push(r); next(); }); w.on('error', (e) => { console.error(e); process.exit(1); }); next();
  })));
  const all = {};
  for (const t of TOURS) for (const level of [0, 1, 2]) console.log(t.id.padEnd(7), CLASSES[level].name.padEnd(7), SKILLS.map((s) => {
    const r = out.get(`${t.id}|${level}|${s}`), ranks = r.map((x) => x.rank).sort((a, b) => a - b), wins = ranks.filter((x) => x === 1).length;
    const a = all[level + '|' + s] = all[level + '|' + s] || []; a.push(...r);
    return `skill ${s}: median ${String(ranks[ranks.length >> 1]).padStart(2)} wins ${(100 * wins / r.length).toFixed(0).padStart(3)}% gates ${(r.reduce((q, x) => q + x.gates, 0) / r.length).toFixed(1)}`;
  }).join('   '), ' spins', (out.get(`${t.id}|${level}|1`).reduce((q, x) => q + x.spins, 0) / N).toFixed(1), 'gap', out.get(`${t.id}|${level}|0.6`).slice(0, 1).map((x) => x.gaps.join(' ')).join());
  for (const [k, r] of Object.entries(all)) console.log('all', k, 'wins', (100 * r.filter((x) => x.rank === 1).length / r.length).toFixed(0) + '%', 'gates', (r.reduce((q, x) => q + x.gates, 0) / r.length).toFixed(2));
} else {
  const tracks = {};
  parentPort.on('message', ({ t, level, skill, seed }) => {
    const tour = TOURS.find((x) => x.id === t), track = tracks[t] || (tracks[t] = buildTrack(tour)), r = new Race({ tour, seed, level, human: false, skill, track });
    const gaps = []; let first = 0;
    while (!r.over && r.time < 800) { r.step(); for (const e of r.events) { if (e.t === 'through' && e.n === 1) first = r.time; if (e.t === 'shut') gaps.push((r.time - first).toFixed(1)); } r.events.length = 0; }
    parentPort.postMessage({ t, level, skill, seed, rank: r.player.rank, gates: r.player.gate, spins: r.player.log.spins, time: r.time, gaps });
  });
}
