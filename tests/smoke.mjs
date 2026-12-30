// Browser test: opens the real page, clicks through every screen, drives with real keys, lets the bot finish a race,
// fails on any script error and saves screenshots to build/screens. Run: node tests/smoke.mjs [dir]
// With ?test the page does not run its own clock: slow machines draw a few frames, and the race still goes its whole way.
import fs from 'node:fs';
import { launch } from '../tools/browser.mjs';
import { serve } from '../tools/serve.mjs';
const dir = process.argv[2] || 'game', OUT = 'build/screens'; fs.mkdirSync(OUT, { recursive: true });
const server = await serve(dir), browser = await launch(), page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), url = `http://127.0.0.1:${server.address().port}/`;
const errors = [], failures = [], check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
page.on('pageerror', (e) => errors.push(e.stack || String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
const act = (a, v) => page.click(`[data-act="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`), shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` }), ticks = (n, dt = 1 / 30) => page.evaluate(([n, dt]) => { for (let i = 0; i < n; i++) window.__pw.tick(dt); }, [n, dt]);
const colours = async () => page.evaluate(() => { const R = window.__pw.R, gl = R.gl, a = new Uint8Array(4 * R.w * R.h); gl.bindFramebuffer(gl.FRAMEBUFFER, R.fbo); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const s = new Set(); for (let i = 0; i < a.length; i += 4 * 37) s.add((a[i] >> 3) << 10 | (a[i + 1] >> 3) << 5 | a[i + 2] >> 3); return s.size; });
try {
  await page.goto(url + '?test'); await page.waitForSelector('body[data-ready="1"]', { timeout: 90000 }); await ticks(2); await shot('1-title');
  await act('help'); check(await page.isVisible('.keys'), 'how to drive opens'); await act('close');
  await act('settings'); await act('opt', 'shake'); check(await page.evaluate(() => window.__pw.save.d.opt.shake) === false, 'a setting changes and is kept'); await act('opt', 'shake'); await act('close');
  await act('setup'); await shot('2-setup'); check(await page.locator('.pick').count() === 5 && await page.locator('.pick:disabled').count() === 3, 'five roads, three of them still to earn');
  await act('car', '-1'); check(/Locked/.test(await page.textContent('.car h3')), 'the last car is still locked'); await act('car', '1');
  await page.keyboard.press('Escape'); check(await page.isVisible('#title'), 'Esc goes back to the title'); await act('setup'); await act('level', '0'); await act('go');
  await page.waitForSelector('body[data-screen="race"]', { timeout: 60000 }); await page.waitForTimeout(300);
  // Real keys, from the lights on
  await ticks(10); await page.evaluate(() => { while (window.__pw.race.time < -0.3) window.__pw.tick(1 / 15); }); await page.keyboard.down('ArrowUp'); await ticks(110); await shot('3-race'); const v = await page.evaluate(() => window.__pw.race.player.v); check(v > 35, `the Up key drives (${Math.round(v * 4.1)} km/h)`);
  const d0 = await page.evaluate(() => window.__pw.race.player.d); await page.keyboard.down('ArrowRight'); await ticks(14); await page.keyboard.up('ArrowRight'); check(await page.evaluate(() => window.__pw.race.player.d) > d0 + 0.3, 'the Right key steers right'); await page.keyboard.up('ArrowUp');
  check(await colours() > 60, `the race is drawn (${await colours()} colours)`);
  { const had = await page.evaluate(() => { const p = window.__pw; p.race.player.gate = 1; return p.save.d.gates; }); await page.keyboard.press('KeyR'); check(await page.isVisible('.veil') && await page.evaluate(() => window.__pw.race.time > 0), 'R asks first once a gate is passed'); await page.keyboard.press('KeyR'); await page.waitForTimeout(300);
    check(await page.evaluate(() => window.__pw.save.d.gates) === had + 1 && await page.evaluate(() => window.__pw.race.time < 0), 'starting again keeps the gate'); }
  await page.keyboard.press('Escape'); check(await page.isVisible('.veil'), 'Esc pauses'); await page.keyboard.press('Escape'); check(!(await page.isVisible('.veil')), 'and drives on');
  // The bot takes the wheel to the end of the race
  await page.evaluate(() => { const r = window.__pw.race; r.player.human = false; r.player.ai.skill = 1; }); for (let g = 0; g < 6; g++) { await page.evaluate((g) => { const p = window.__pw, r = p.race; let n = 0; while (!r.over && r.player.alive && r.gates[g].s - r.player.prog > 40 && n++ < 20000) { r.step(); r.events.length = 0; } p.cam.fresh = true; for (let i = 0; i < 50 && p.ended >= 0; i++) p.tick(1 / 30); }, g); if (g === 0 || g === 3) await shot(`4-gate-${g + 1}`); if (await page.evaluate(() => window.__pw.ended !== 0)) break; }
  await page.evaluate(() => { const p = window.__pw; for (let i = 0; i < 900 && !(p.ended < 0); i++) p.tick(1 / 15); }); await page.waitForTimeout(500); await ticks(8); await shot('5-result');
  const end = await page.evaluate(() => ({ rank: window.__pw.race.player.rank, gate: window.__pw.race.player.gate, saved: window.__pw.save.d })); console.log(`     the race ended ${end.rank}. after ${end.gate} gates`); check(await page.isVisible('#result') && end.saved.races === 2 && end.saved.gates === end.gate + 1 && end.saved.best.coast[0] === end.rank, 'the result is shown and kept');
  await act('again'); await page.waitForTimeout(300); check(await page.evaluate(() => window.__pw.race.time < 0 && window.__pw.screen === 'race'), 'Race again starts over');
  // Every other road, once: it has to build and draw
  for (const id of ['peaks', 'diesel', 'night', 'daily']) { await page.evaluate((id) => { window.__pw.watch(id); window.__pw.fast(3000); window.__pw.tick(1 / 30); window.__pw.tick(1 / 30); }, id); check(await colours() > 40, `${id} is drawn`); await shot('6-' + id); }
  // The page's own clock, without ?test
  await page.goto(url); await page.waitForSelector('body[data-ready="1"]', { timeout: 90000 }); await page.waitForTimeout(2500); check(await page.evaluate(() => window.__pw.stats.frames) > 1, 'the title runs by itself');
  // Left open past midnight: a race that is under way keeps its road and its day, and the next menu has the new one
  { const ctx = await browser.newContext({ timezoneId: 'America/Chicago' }), p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.stack || String(e))); await p.clock.setFixedTime(new Date('2027-01-05T05:50:00Z')); await p.goto(url + '?test'); await p.waitForSelector('body[data-ready="1"]', { timeout: 90000 });
    const road = () => p.evaluate(() => { const q = window.__pw; return { day: q.daily.day, legs: JSON.stringify(q.daily.legs), track: q.track.legs.map((l) => l.B === undefined ? '' : l.from).join(), map: document.querySelector('[data-v="daily"] svg')?.innerHTML }; }), go = async () => { await p.click('[data-act="go"]'); await p.waitForSelector('body[data-screen="race"]', { timeout: 60000 }); };
    await p.click('[data-act="setup"]'); await p.click('[data-act="tour"][data-v="daily"]'); const a = await road(); await go(); a.track = (await road()).track; await p.clock.setFixedTime(new Date('2027-01-05T06:10:00Z')); const mid = await road();
    await p.evaluate(() => { const q = window.__pw, me = q.race.player; me.human = false; me.ai.skill = 1; let n = 0; while (!q.race.over && me.alive && n++ < 80000) { q.race.step(); q.race.events.length = 0; } me.human = true; for (let i = 0; i < 900 && !(q.ended < 0); i++) { q.tick(1 / 15); if (q.race.over && !q.ended) break; } });
    const kept = await p.evaluate(() => window.__pw.save.d.daily); await p.evaluate(() => window.__pw.act.setup()); const b = await road(); const shown = await p.textContent('[data-v="daily"] .medals'); await go(); const c = await road();
    check(mid.day === a.day && mid.track === a.track, `a daily race under way at midnight keeps its road (${a.day})`); check(kept?.day === a.day, 'and its result counts for the day it belongs to');
    check(b.day === '2027-01-05' && b.legs !== a.legs && b.map !== a.map && /-/.test(shown) && c.track !== a.track, `the next menu and race have the new road without a reload (${b.day})`); await ctx.close(); }
} catch (e) { failures.push(String(e)); console.log(`FAIL ${e.stack}`); }
check(errors.length === 0, `no script errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close(); server.close(); if (failures.length) { console.log('SMOKE FAIL'); process.exit(1); } console.log(`SMOKE PASS (screenshots in ${OUT}/)`);
