// Pictures for the itch.io page, in itch/screenshots/. Run after changes players can see: node tools/store_shots.mjs
import fs from 'node:fs';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';
const out = 'itch/screenshots', PICKS = [['coast', 10], ['peaks', 9], ['diesel', 20], ['night', 11], ['coast', 90]]; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const server = await serve('game'), browser = await launch({ args: ['--use-angle=gl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on('pageerror', (e) => console.log('ERR', e.stack)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/?test`); await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
await page.evaluate(() => { __pw.save.d.seen = new Proxy({}, { get: () => 99 }); }); // no beginner hints in the pictures
// A rival flipped by a full-speed nitro hit, with the pack ahead
await page.evaluate(async () => { const { CARS } = await import('./js/data.js'); __pw.watch('coast'); const r = __pw.race, me = r.player; me.def = CARS.find((c) => c.id === 'dragon'); me.paint = me.def.paint; me.stripe = me.def.stripe; while (r.time < 6) { r.step(); r.events.length = 0; } me.human = true; me.d = 0;
  const look = ['gator', 'shark', 'spider', 'tank', 'hotdog', 'pirate', 'police', 'digger', 'suv'], L = r.cars.filter((c) => !c.me), b = L[0]; L.forEach((c, i) => { c.def = CARS.find((q) => q.id === look[i % look.length]); c.paint = c.def.paint; c.stripe = c.def.stripe; }); L.slice(1).forEach((c, i) => { Object.assign(c, { s: me.s + 17 + i * 4, d: [-5, 4.5, -7.5, 7, -2.5][i % 5], v: 72, th: 0, spinT: 0, slip: 0, om: 0 }); }); Object.assign(b, { s: me.s + 9, d: me.d - 0.5, v: 50, path: me.path, th: 0, spinT: 0, om: 0, slip: 0, burning: false, dmg: 0, safeT: 0 }); Object.assign(me, { v: 66, th: 0, nitro: 95, safeT: 0 });
  __pw.cam.fresh = true; for (let i = 0; i < 40; i++) __pw.tick(1 / 60, { steer: 0, gas: 1, nitro: true, brake: 0, drift: false }); });
await page.screenshot({ path: `${out}/1-flip.png` });
for (const [i, [id, s]] of PICKS.entries()) {
  await page.evaluate((id) => __pw.watch(id), id);
  await page.evaluate((s) => { const r = __pw.race; while (r.time < s - 0.6) { r.step(); r.events.length = 0; } __pw.cam.fresh = true; for (let i = 0; i < 36; i++) __pw.tick(1 / 60, { steer: 0 }); }, s);
  await page.screenshot({ path: `${out}/${i + 2}-${id}.png` });
}
// One on a short cut, in the air: over the ditch in the canyon
await page.evaluate(() => { __pw.watch('coast'); const r = __pw.race, f = r.track.forks.find((q) => q.sign === 'BIG JUMP'), p = f.path, c = r.player, lip = r.track.ramps.find((q) => q.path === p); r.time = 60; c.gate = f.leg; r.gates.forEach((g, i) => { if (i < f.leg) g.shut = 0; });
  const seat = [[0, 0], [16, 2.4], [30, -2], [-9, -2.6]]; r.cars.filter((q) => q !== c).forEach((q, i) => { if (i > 2) { q.alive = false; q.hidden = true; } }); [c, ...r.cars.filter((q) => q !== c && q.alive)].forEach((q, i) => { const s = lip.s - 14 + seat[i][0], k = Math.round(s / 3); Object.assign(q, { path: p, fork: f, gate: f.leg, s, d: seat[i][1], th: 0, dv: 0, v: 56, y: p.y[k], vy: 0, air: false, ramp: null, dmg: 0, nitro: 60 }); });
  r.traffic.forEach((q) => { q.on = false; q.gone = true; }); __pw.cam.fresh = true; for (let i = 0; i < 40; i++) __pw.tick(1 / 60, { steer: 0, gas: 1 }); });
await page.screenshot({ path: `${out}/7-jump.png` });
// The winner, parked behind the last gate, with the paper in the air
await page.evaluate(() => { __pw.last('peaks'); for (let i = 0; i < 1500 && !(__pw.party?.stage === 2); i++) __pw.tick(1 / 60); for (let i = 0; i < 95; i++) __pw.tick(1 / 60); __pw.hud.flashes = []; __pw.tick(1 / 60); });
await page.screenshot({ path: `${out}/8-parked.png` });
await browser.close(); server.close(); console.log(`saved ${PICKS.length + 3} pictures in ${out}`);
