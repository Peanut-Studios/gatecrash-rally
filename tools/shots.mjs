// Pictures of a bot race for checking by eye. Usage: node tools/shots.mjs <tour> <out dir> [seconds ...]
import fs from 'node:fs';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';
const [id = 'coast', out = 'build/shots', ...at] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const server = await serve('game'), browser = await launch({ args: ['--use-angle=gl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on('pageerror', (e) => console.log('ERR', e.stack)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/?test`); await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
await page.evaluate((id) => __pw.watch(id), id);
for (const s of at.length ? at.map(Number) : [2, 12, 25, 60, 100, 150, 200, 250]) {
  await page.evaluate((s) => { const r = __pw.race; while (r.time < s - 0.6) { r.step(); r.events.length = 0; } __pw.cam.fresh = true; for (let i = 0; i < 36; i++) __pw.tick(1 / 60, { steer: 0 }); }, s);
  await page.screenshot({ path: `${out}/${id}-${String(s).padStart(3, '0')}.png` });
}
console.log(await page.evaluate(() => __pw.info())); await browser.close(); server.close();
