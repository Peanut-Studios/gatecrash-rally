// Renders the itch.io cover (630x500) with the game's own painter: you, just through, and the shutter coming down on the rest.
// Run after art changes: node tools/cover.mjs
import fs from 'node:fs';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';
const server = await serve('game'), browser = await launch(), page = await browser.newPage({ viewport: { width: 630, height: 500 } });
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${server.address().port}/?test`); await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
await page.evaluate(async () => {
  const { place, DS } = await import('./js/track.js'), pw = window.__pw; pw.watch('coast', { seed: 3 }); const r = pw.race, G = r.gates[3], P = r.track.P, me = r.player, o = {}; r.time = 200;
  const put = (c, ds, d, turn = 0, v = 60) => { place(P, G.s + ds, d, o); Object.assign(c, { path: P, s: G.s + ds, d, x: o.x, y: o.y, z: o.z, px: o.x, py: o.y, pz: o.z, h: o.h + turn, ph: o.h + turn, v, alive: true, hidden: false, air: false, pitch: 0, steer: turn * -2, drift: 0, burning: false }); };
  r.cars.forEach((c) => { c.hidden = true; }); put(me, 14.6, 1.7, -0.36); const by = ['taxi', 'garbageTruck', 'raceFuture', 'police', 'tractor', 'van', 'suv', 'firetruck'], own = ['#f3b62c', '#2f8f83', '#7a4bb0', '#2d4f7c', '#d9772b', '#e8c9a0', '#3aa0c0', '#c23b2a'], others = r.cars.filter((c) => c !== me).slice(0, 8); const defs = r.cars.map((c) => c.def);
  others.forEach((c, i) => { c.def = defs.find((q) => q.id === by[i]) || c.def; c.paint = own[i]; put(c, [4, -1, 1, -5, -7, -10, -12, -16][i], [-3.4, 6.6, -7.4, 2.6, -1.6, -5.4, 6, 0][i], [0.12, -0.1, 0.1, 0, 0.05, 0, -0.05, 0][i]); });
  G.through = Array(6).fill(0); G.shut = r.time - 0.158; r.traffic.forEach((t) => { t.on = false; }); me.burning = true;
  document.querySelector('#ui').innerHTML = ''; const R = pw.R; R.tall = 250; R.resize(false); place(P, G.s + 22.5, 3.2, o); const C = R.cam; C.x = o.x; C.y = o.y + 1.9; C.z = o.z; C.yaw = o.h + Math.PI - 0.1; C.pitch = -0.02; C.roll = -0.05; C.fov = 1.12; R.fx = [0, 0, 0, 0]; R.lead = me;
  const S = Math.sin(me.h), K = Math.cos(me.h), rnd = (a) => (Math.random() - 0.5) * a; for (let i = 0; i < 30; i++) R.puff(me.x - S * (3 + i * 0.4) + rnd(2), me.y + 0.4 + Math.random() * 0.6, me.z - K * (3 + i * 0.4) + rnd(2), 0, 0, 0, 0.25 + i * 0.012, 1, [232, 214, 200], { grow: 0.01 }); place(P, G.s, 0, o); for (let i = 0; i < 90; i++) { const d = rnd(19); R.puff(o.x - Math.cos(o.h) * d + rnd(1), o.y + 5 + rnd(5), o.z + Math.sin(o.h) * d + rnd(1), 0, 0, 0, 0.09 + Math.random() * 0.1, 9, [255, 214, 110], { glow: 1 }); }
  R.warm = 0; R.frame(r, G.s + 20, 1, 0.001); void DS;
  document.head.insertAdjacentHTML('beforeend', `<style>#cv { position: fixed; inset: 0; } #cv b { position: absolute; left: 18px; font: 400 121px/0.8 Racing; color: #e8472b; letter-spacing: -2px; -webkit-text-stroke: 14px #fff1d6; paint-order: stroke fill; filter: drop-shadow(5px 6px 0 #26242c); } #cv b + b { font-size: 92px; color: #26242c; } #cv i { position: absolute; }</style>`);
  document.querySelector('#ui').innerHTML = '<div id="cv"><b style="top:358px">Gatecrash</b><b style="top:20px;left:22px;display:none"></b><b style="top:428px;left:356px;font-size:74px;color:#26242c;-webkit-text-stroke-width:12px">Rally</b></div>';
});
await page.waitForTimeout(300); fs.mkdirSync('itch', { recursive: true });
await page.evaluate(() => { const R = window.__pw.R; R.frame(window.__pw.race, window.__pw.race.gates[3].s + 20, 1, 0.001); }); await page.screenshot({ path: 'itch/cover.png' });
await browser.close(); server.close(); console.log('saved itch/cover.png (630x500)');
