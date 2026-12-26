// Pictures for the itch.io page, in itch/screenshots/. Run after changes players can see: node tools/store_shots.mjs
import fs from 'node:fs';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';
const out = 'itch/screenshots', PICKS = [['coast', 14], ['peaks', 58], ['diesel', 14], ['night', 14], ['coast', 180]]; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const server = await serve('game'), browser = await launch({ args: ['--use-angle=gl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on('pageerror', (e) => console.log('ERR', e.stack)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/?test`); await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
await page.evaluate(() => { __pw.save.d.seen = new Proxy({}, { get: () => 99 }); }); // no beginner hints in the pictures
for (const [i, [id, s]] of PICKS.entries()) {
  await page.evaluate((id) => __pw.watch(id), id);
  await page.evaluate((s) => { const r = __pw.race; while (r.time < s - 0.6) { r.step(); r.events.length = 0; } __pw.cam.fresh = true; for (let i = 0; i < 36; i++) __pw.tick(1 / 60, { steer: 0 }); }, s);
  await page.screenshot({ path: `${out}/${i + 1}-${id}.png` });
}
await browser.close(); server.close(); console.log(`saved ${PICKS.length} pictures in ${out}`);
