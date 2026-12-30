// How evenly the game runs in Firefox at a given screen rate, headless. Usage: node tools/pace.mjs [hz] [width] [height] [seconds] [scene]
// scene: back = always looking behind, park = from the last gate into the winner's car park
import { spawn } from 'node:child_process';
import { serve } from './serve.mjs';
const [hz = 144, W = 2560, H = 1440, secs = 20] = process.argv.slice(2, 6).map(Number), scene = process.argv[6], PORT = 4700 + Math.floor(Math.random() * 200);
const server = await serve('game'), gd = spawn('geckodriver', ['--port', PORT, '--websocket-port', PORT + 300, '--marionette-port', PORT + 600], { stdio: 'ignore' }), call = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined }); const j = await r.json(); if (j.value?.error) throw new Error(j.value.message); return j.value; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let id; try {
  await wait(1200); const s = await call('POST', '/session', { capabilities: { alwaysMatch: { 'moz:firefoxOptions': { args: ['-headless', `--width=${W}`, `--height=${H}`], prefs: { 'layout.frame_rate': hz, 'privacy.reduceTimerPrecision': false, 'webgl.force-enabled': true, 'media.autoplay.default': 0 } } } } }); id = s.sessionId; const js = (script, ...args) => call('POST', `/session/${id}/execute/sync`, { script, args });
  await call('POST', `/session/${id}/url`, { url: `http://127.0.0.1:${server.address().port}/` }); for (let i = 0; i < 60 && !(await js('return document.body.dataset.ready')); i++) await wait(250);
  await js(`window.__g = []; let p = 0; const f = (n) => { if (p) __g.push(n - p); p = n; requestAnimationFrame(f); }; requestAnimationFrame(f); window.__m = []; __pw.start(5);`); await wait(5000);
  if (scene === 'back') await js(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));`); if (scene === 'park') await js(`__pw.last('night');`);
  // The bot steers so that the road goes by at speed
  await js(`const r = __pw.race; r.player.human = false; r.player.ai.skill = 1; r.player.ai.t = 0; __g.length = 0; __pw.stats.frames = 0; __pw.stats.ms = 0; __pw.stats.worst = 0;`); await wait(secs * 1000);
  const out = await js(`const g = [...__g].sort((a, b) => a - b), n = g.length, q = (x) => g[Math.floor(n * x)]; const want = 1000 / ${hz}; return { frames: n, drawn: __pw.stats.frames, median: q(.5), p99: q(.99), max: g[n - 1], late: g.filter((x) => x > want * 1.5).length, ms: __pw.stats.ms / __pw.stats.frames, worst: __pw.stats.worst, size: innerWidth + 'x' + innerHeight, info: __pw.info(), speed: __pw.race.player.v, time: __pw.race.time, tris: __pw.R.stats.tris }`); console.log(out);
} catch (e) { console.log('FAIL', e.message); } finally { if (id) await call('DELETE', `/session/${id}`).catch(() => {}); gd.kill(); server.close(); }
