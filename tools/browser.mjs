// Starts Chromium for the tools and tests: Playwright's own copy when it is there, else the newest one in its cache.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function launch(opts = {}) {
  let executablePath;
  if (!fs.existsSync(chromium.executablePath())) {
    const dir = path.join(os.homedir(), '.cache/ms-playwright');
    const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]) : [];
    for (const d of all) for (const p of ['chrome-linux64/chrome', 'chrome-linux/chrome']) { const f = path.join(dir, d, p); if (!executablePath && fs.existsSync(f)) executablePath = f; }
  }
  return chromium.launch({ ...opts, ...(executablePath ? { executablePath } : {}), args: ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader', ...(opts.args || [])] });
}
