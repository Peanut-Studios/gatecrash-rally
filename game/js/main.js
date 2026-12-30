// Wiring: screens, the clock, the camera, what you see and hear when something happens.
import { TOURS, CARS, PARTS, SLOTS, STEP, T, PALETTES, dailyTour } from './data.js';
import { makeRng } from './rng.js';
import { buildTrack, sample, place, DS, overlaps } from './track.js';
import { Race } from './sim.js';
import { Renderer } from './render.js';
import { Hud, HC, nth } from './hud.js';
import { Sound } from './audio.js';
import { songOf } from './music.js';
import { Tumble } from './crash.js';
import { Save } from './save.js';
import * as In from './input.js';
import * as UI from './ui.js';

const $ = (q) => document.querySelector(q), clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const TEST = new URLSearchParams(location.search).has('test');
const save = new Save(), opt = save.d.opt, sound = new Sound(opt), ui = $('#ui');
let R, hud, race, track, tour, screen = 'boot', box = '', paused = false, acc = 0, ended = 0, slow = 1, slowT = 0, shake = 0, dirty = true, before = 0, song = '', vic = null;
const cam = { yaw: 0, y: 0, pitch: 0, fov: 1.15, roll: 0, look: 0, x: 0, z: 0 };
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const makeDaily = (d) => { let n = [...d].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0; for (let i = 0; i < 9; i++, n += 977) { const t = { ...dailyTour(makeRng(n), d), seed: n }; if (!overlaps(buildTrack(t)).length) return t; } return { ...TOURS[0], id: 'daily', name: "Today's Road", day: d }; };
let daily = makeDaily(day());
// A game left open past midnight gets the new road at the next menu or start.
function today() { const d = day(); if (daily.day === d) return false; daily = makeDaily(d); delete maps.daily; map(daily); return true; }
const tourBy = (id) => (id === 'daily' ? daily : TOURS.find((t) => t.id === id)) || TOURS[0];
const maps = {}, MAPC = { coast: '#4aa3c7', farm: '#d9a32c', town: '#c96f3a', canyon: '#c23b2a', forest: '#5f8f3f', snow: '#9db7cc', harbour: '#2d4f7c', city: '#7a4bb0' };
const map = (t) => { if (!maps[t.id]) maps[t.id] = UI.mapOf(buildTrack(t), t.legs.map((l) => MAPC[l[0]])); };
const TIPS = ['Gold signs mark short cuts. Shorter, rougher.', 'Sit right behind a car and it pulls you along.', 'Save some nitro for the last 300 metres before a gate.', 'Hit a car at full speed on nitro and it flips. An angry rival can do it to you: move over, or burn too.', 'Hold the slide until the sparks turn red.', 'Heavy cars win every shoving match.', 'Swerve into a car near the edge and it goes off the road.', 'Damage lasts until the next gate. Get through and your car is whole again.', 'Every rival you wreck is one fewer in front of the gate.', 'Spinning? Steer the other way to catch it.', 'Press Space in the air for a trick.', `Coming through the first gate ${nth(SLOTS[0])} is as good as coming through first.`];

// ---------------------------------------------------------------- screens
function show(name) { screen = name; document.body.dataset.screen = name; box = ''; dirty = true; ui.innerHTML = ''; In.clear(); $('#touch').hidden = !(name === 'race' && In.touch.on); }
function openBox(name) { box = name; ui.querySelector('.veil')?.remove(); if (name) { ui.insertAdjacentHTML('beforeend', name === 'help' ? UI.help() : name === 'wipe' ? UI.wipe() : UI.settings(save, info(), screen === 'race', screen === 'race' && race.player.gate)); focus('.veil .btn'); } dirty = true; }
const focus = (q) => ui.querySelector(q)?.focus({ preventScroll: true });
function home() { bank(); attract(); show('title'); ui.innerHTML = UI.title(save); focus('.btn'); sound.song('menu'); }
function setup() { bank(); if (!race || race.player.human) attract(); show('setup'); save.view = save.view || save.d.car; drawSetup(); sound.song('menu'); }
function drawSetup(keep) { today(); ui.innerHTML = UI.setup(save, daily, maps); portrait(); focus(keep || '.btn.go'); dirty = true; }
function portrait() {
  const c = CARS.find((q) => q.id === save.view) || CARS[0], el = $('#portrait'); if (!el) return; const img = R.portrait(c.id, c.paint, c.stripe, 300, 220); el.getContext('2d').putImageData(img, 0, 0);
}
// Behind the title: a race of eight-year-olds' dreams, driven by nobody
function attract() { if (TEST && !attract.on) return; const t = attract.t || (attract.t = TOURS[0]); useTour(t); race = landed(new Race({ tour: t, seed: 1 + Math.floor(Math.random() * 1e6), level: 1, human: false, skill: 0.9, track })); for (let i = 0; i < 1500; i++) { race.step(); race.events.length = 0; } acc = 0; ended = 0; cam.fresh = true; hud.reset(); }
const landed = (r) => { r.ground = R.world.groundY; r.water = R.world.waterY; return r; }; // where cars that leave the road come down
function useTour(t) { R.bits = []; if (track && tour === t) return; tour = t; track = buildTrack(t); R.load(track); }

const tick = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); });
async function start(seed = 0) {
  today(); const t = tourBy(save.d.tour), fresh = !(track && tour === t); before = save.d.gates; bank(); screen = 'load'; ui.innerHTML = UI.loading(t, TIPS[Math.floor(Math.random() * TIPS.length)]); if (fresh) await tick(); if (screen !== 'load') return;
  sound.stopSong(0.2); song = ''; useTour(t); race = landed(new Race({ tour: t, seed: seed || 1 + Math.floor(Math.random() * 1e9), level: save.d.level, car: save.d.car, human: true, track }));
  acc = 0; ended = 0; slow = 1; slowT = 0; shake = 0; paused = false; cam.fresh = true; hud.reset(); hud.lastRank = race.player.rank; show('race'); teach.reset(); if (fresh) { R.frame(race, race.player.s, 1, 0); await tick(); } last = 0;
}
// Leaving or restarting a race keeps the gates that were passed in it.
function bank() { if (!race || !race.player.human || race.banked) return; race.banked = true; if (race.player.gate > 0) save.leave(race.player.gate); }
function finish() { ended = -1; race.banked = true; const me = race.player; save.finish(tour.id, save.d.level, me.rank, me.gate, tour.day); In.clear(); $('#touch').hidden = true; document.body.dataset.screen = 'result'; ui.innerHTML = UI.result(save, race, tour, before); focus('.btn.go'); }

const act = {
  setup: () => setup(), home: () => home(), help: () => openBox('help'), settings: () => openBox('settings'), wipe: () => openBox('wipe'),
  close() { openBox(''); if (screen === 'race') { paused = false; last = 0; sound.sleep(false); } else focus('.btn'); },
  tour(v) { save.d.tour = v; save.store(); drawSetup(`[data-act=tour][data-v=${v}]`); }, level(v) { save.d.level = +v; save.store(); drawSetup(`[data-act=level][data-v="${v}"]`); },
  car(v) { const i = CARS.findIndex((c) => c.id === save.view), c = CARS[(i + +v + CARS.length) % CARS.length]; save.view = c.id; if (UI.unlocked(save, c)) { save.d.car = c.id; save.store(); } drawSetup(`[data-act=car][data-v="${v}"]`); },
  go() { const c = CARS.find((q) => q.id === save.view); if (!UI.unlocked(save, c)) return; if (!UI.tourOpen(save, tourBy(save.d.tour))) save.d.tour = 'coast'; start(); }, again: () => { sound.sleep(false); start(); },
  opt(v) { opt[v] = !opt[v]; save.store(); openBox('settings'); focus(`[data-act=opt][data-v=${v}]`); }, wipeyes() { save.wipe(); save.view = save.d.car; home(); },
};
addEventListener('click', (e) => { sound.start(); if (skip()) return; const b = e.target.closest?.('[data-act]'); if (!b || b.disabled) return; sound.play('click', 0.6); act[b.dataset.act](b.dataset.v); });
addEventListener('input', (e) => { const k = e.target.dataset?.opt; if (k) { opt[k] = e.target.value / 100; sound.volume(); save.store(); if (k === 'sfx') sound.play('cell', 0.6); } });
function pause() { if (screen !== 'race' || paused || ended) return; paused = true; sound.sleep(true); openBox('settings'); }
addEventListener('keydown', (e) => {
  sound.start(); if (e.repeat) return;
  if ((e.code === 'Enter' || e.code === 'Space') && skip()) { e.preventDefault(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (box) act.close(); else if (screen === 'race' && !ended) pause(); else if (screen === 'setup') home(); }
  // Once a gate is behind you R asks first: press it again to really start over.
  if (e.code === 'KeyR' && screen === 'race') { if (paused ? !!ui.querySelector('.veil [data-act=again]') : ended || race.player.gate === 0) act.again(); else if (!paused) { pause(); focus('[data-act=again]'); } }
  if (ui.childElementCount && /^Arrow/.test(e.code) && (screen !== 'race' || paused || ended < 0) && e.target.type !== 'range') { e.preventDefault(); move(e.code.slice(5).toLowerCase()); }
});
// Arrow keys and pads walk between the buttons by where they are on the screen
function move(dir) {
  const root = ui.querySelector('.veil') || ui, list = [...root.querySelectorAll('button:not(:disabled), input')], at = document.activeElement; if (!list.includes(at)) return list[0]?.focus(); const a = at.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let best = null, score = 1e9;
  for (const el of list) { if (el === at) continue; const r = el.getBoundingClientRect(), dx = r.x + r.width / 2 - ax, dy = r.y + r.height / 2 - ay, f = { left: -dx, right: dx, up: -dy, down: dy }[dir], s = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx); if (f < 6) continue; const v = f + s * 2.2; if (v < score) { score = v; best = el; } } best?.focus();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { In.clear(); if (screen === 'race' && !TEST) pause(); sound.sleep(true); } else { last = 0; if (!paused) sound.sleep(false); if (screen === 'setup' && today()) drawSetup(); } });
addEventListener('resize', () => { dirty = true; });

// ---------------------------------------------------------------- first-race hints, one at a time, each only once
const teach = {
  list: [
    ['wait', () => race.time < 0, 'Wait for GO, then hold ↑ or W', () => race.time > 0.4],
    ['gas', () => race.time > 0.4, 'Hold ↑ or W for gas. Steer with ← and →', () => race.time > 4],
    ['gate', () => race.time > 3 && race.time < 30, `Only ${SLOTS[0]} cars fit through the first gate`, () => race.time > 9],
    ['slide', () => bendSoon(), 'Hold Space through a bend, then let go', () => race.player.log.slides > 0],
    ['nitro', () => race.player.nitro > 38, 'Hold Shift or E to burn nitro', () => race.player.burning],
    ['tow', () => race.player.draft > 0.7, "You're in its slipstream: free speed and nitro", () => teach.t > 3.5],
    ['fork', () => track.forks.some((f) => f.sS - race.player.s > 60 && f.sS - race.player.s < 260 && race.player.path === track.P), 'Gold sign ahead: a short cut. Keep to that side of the road', () => teach.t > 3.5],
    ['trick', () => track.ramps.some((q) => q.path === race.player.path && q.s - race.player.s > 30 && q.s - race.player.s < 190), 'Jump ahead: tap Space in the air for a trick', () => teach.t > 4.5],
    ['size', () => hud.sized, 'Red tag: heavier than you, it shoves harder. Green: lighter', () => teach.t > 4.5],
    ['part', () => track.parts.some((q) => q.s - race.player.s > 20 && q.s - race.player.s < 150), 'Drive through a lane to bolt on that part', () => teach.t > 2.6],
    ['danger', () => race.time > 20 && !race.danger().safe && race.danger().togo < 900, 'Red means shut out. Catch the cars ahead', () => teach.t > 4],
  ], now: null, t: 0,
  reset() { this.now = null; hud.hint = ''; },
  step(dt) { if (In.touch.on || !race.player.alive) { hud.hint = ''; return; } this.t += dt; if (this.now) { if (this.now[3]() || this.t > 9) { save.d.seen[this.now[0]] = 1; save.store(); this.now = null; hud.hint = ''; this.t = 0; } return; } if (this.t < 1.2 && race.time > 0) return; for (const h of this.list) if (!save.d.seen[h[0]] && h[1]()) { this.now = h; hud.hint = h[2].replace('↑', 'Up').replace('←', 'Left').replace('→', 'Right'); this.t = 0; break; } },
};
const bendSoon = () => { const me = race.player, a = clamp(Math.round((me.s + 45) / DS), 0, me.path.n - 1); return Math.abs(me.path.k[a]) > 0.0125 && race.time > 4; };

// ---------------------------------------------------------------- what happens, seen and heard
const TIERC = [[200, 190, 180], [58, 190, 205], [255, 200, 70], [255, 96, 60]];
const mineHit = { w: 0, size: 0, v: 0, pan: 0 }, otherHit = { w: 0, size: 0, v: 0, pan: 0 };
function events() {
  const me = race.player, mine = screen === 'race' && !paused; mineHit.w = otherHit.w = 0; // the biggest knock of this frame, yours and anybody else's
  for (const e of race.events) {
    const c = e.i >= 0 ? race.cars[e.i] : null, D = c ? Math.hypot(c.x - me.x, c.z - me.z) : 0, v = e.me ? 1 : clamp(1 - D / 55, 0, 1), pan = c && !e.me ? clamp(-((c.x - me.x) * Math.cos(-cam.yaw) - (c.z - me.z) * Math.sin(-cam.yaw)) / 14, -1, 1) : 0;
    if (!mine) continue; const S = (n, vol = 1, rate = 1) => { if (n === 'kick' && !e.me) sound.whoosh(v, rate, pan); else if (v > 0.05) sound.play(n, vol * (e.me ? 1 : v * v * 0.5), rate, pan); }, hit = (size) => { if (v <= 0.05) return; const q = e.me ? mineHit : otherHit, w = size * (e.me ? 1 : v); if (w > q.w) { q.w = w; q.size = size; q.v = v; q.pan = pan; } };
    switch (e.t) {
      case 'count': hud.say(String(e.n), { style: 'big', life: 0.9 }); sound.play('beep', 0.9); sound.voice(e.n, 0.55); break;
      case 'go': hud.say('GO', { life: 0.9, c: HC.GOLD }); sound.play('beepGo', 0.9); sound.voice('go', 0.6); setSong(); break;
      case 'launch': hud.say('PERFECT START', { slot: 1, style: 'mid', c: HC.GOLD, life: 1.1 }); sound.play('kick', 0.9); break;
      case 'bog': if (!opt.autogas && save.d.races) hud.say('NO PERFECT START', { sub: 'Press the gas right before GO', slot: 1, style: 'mid', life: 1.6 }); break;
      case 'early': if (!me.spinT && (save.d.seen.early || 0) < 5) { save.d.seen.early = (save.d.seen.early || 0) + 1; hud.say('LET GO TOO EARLY', { sub: 'Hold the slide until the bar fills once', slot: 1, style: 'mid', life: 1.5 }); } break;
      case 'fence': S('wood0', clamp(e.hit / 20, 0.3, 0.8), 0.9); if (e.me) shake = Math.max(shake, clamp(e.hit / 45, 0.1, 0.35)); dust(c, 5); break;
      case 'tier': if (e.me) sound.play('tier' + e.n, 0.55); break;
      case 'kick': S('kick', 0.5 + e.n * 0.13, 0.85 + e.n * 0.1); if (e.me) shake = Math.max(shake, 0.12 * e.n); break;
      case 'burn': S('kick', 0.5, 0.85); break;
      case 'cell': if (e.me) sound.play('cell', 0.55); break;
      case 'near': if (e.me) { sound.play('near', 0.8); hud.say('CLOSE CALL', { slot: 1, style: 'mid', life: 0.7 }); } break;
      case 'tow': break;
      case 'tricked': S('kick', 0.7, 1.1); if (e.me) hud.say('TRICK', { slot: 1, style: 'mid', c: HC.GOLD, life: 0.8 }); break;
      case 'stumble': hit(0.3); break; case 'land': S('thud', clamp(0.35 + c.v / 160, 0.4, 0.8), 0.9 + Math.random() * 0.15); if (e.me) shake = Math.max(shake, 0.25); dust(c, 8); break; case 'jump': S('near', 0.5, 0.8); break;
      case 'smash': hit(0.85); if (e.me) { shake = Math.max(shake, 0.5); hud.say('RAMMED ' + (e.traffic ? 'TRAFFIC' : race.cars[e.b].name.toUpperCase()), { slot: 1, style: 'mid', c: HC.GOLD, life: 1 }); } spark(c, 16); break;
      case 'spin': if (e.me) { shake = Math.max(shake, 0.5); hud.say(e.by >= 0 ? race.cars[e.by].name.toUpperCase() + ' HIT YOU' : 'SPIN', { slot: 1, style: 'mid', c: HC.RED, life: 1.1 }); } break;
      case 'bump': hit(clamp(e.rel / 22, 0.05, 0.5)); if (e.me) shake = Math.max(shake, clamp(e.rel / 40, 0.05, 0.3)); spark(c, 3); break;
      case 'wall': hit(clamp(e.hit / 26, 0.2, 0.9)); if (e.me) shake = Math.max(shake, clamp(e.hit / 30, 0.15, 0.6)); spark(c, 7, e.side); break;
      case 'scrape': spark(c, 2, e.side); if (e.me) S('tick0', 0.14, 0.8 + Math.random() * 0.4); break;
      case 'crash': hit(0.75); if (e.me) shake = Math.max(shake, 0.7); spark(c, 12); break;
      case 'crate': S('wood0', e.r > 1 ? 0.8 : 0.35, e.r > 1 ? 1 : 1.5); for (let i = 0; i < (e.r > 1 ? 9 : 3); i++) R.puff(e.x, e.y + 1, e.z, (Math.random() - 0.5) * 14, 4 + Math.random() * 7, (Math.random() - 0.5) * 14, 0.22, 0.7, e.r > 1 ? [186, 128, 74] : [240, 110, 34], { fall: 24 }); break;
      case 'over': hit(0.95); dust(c, 16); spark(c, 12, e.side); if (D < 200 && !e.me) hud.feed.push({ text: e.by === me.i ? `You knocked ${c.name} off the road` : e.by >= 0 ? `${race.cars[e.by].name} knocked ${c.name} off the road` : `${c.name} went off the road`, t: 0, life: 4, c: e.by === me.i ? HC.GOLD : undefined });
        if (e.by === me.i) { shake = Math.max(shake, 0.5); hud.say(c.name.toUpperCase() + ' IS OFF THE ROAD', { slot: 1, style: 'mid', c: HC.GOLD, life: 1.5 }); sound.play('part', 0.5, 1.2); } if (e.me) { shake = 1; hud.say('OFF THE ROAD', { slot: 1, style: 'mid', c: HC.RED, life: 1.6 }); sound.play('out', 0.5, 1.2); } break;
      case 'flip': hit(1); dust(c, 10); spark(c, 22); shed(c, 4, 20); if (D < 200 && !e.me) hud.feed.push({ text: e.by === me.i ? `You flipped ${c.name}` : `${race.cars[e.by].name} flipped ${c.name}`, t: 0, life: 4, c: e.by === me.i ? HC.GOLD : undefined });
        if (e.by === me.i) { shake = Math.max(shake, 0.6); hud.say('FLIPPED ' + c.name.toUpperCase(), { slot: 1, style: 'mid', c: HC.GOLD, life: 1.5 }); sound.play('part', 0.5, 1.2); } if (e.me) { shake = 1; hud.say(race.cars[e.by].name.toUpperCase() + ' FLIPPED YOU', { slot: 1, style: 'mid', c: HC.RED, life: 1.6 }); sound.play('out', 0.5, 1.2); } break;
      case 'splash': S('boom', 0.8, 1.5); for (let i = 0; i < 26; i++) R.puff(e.x + (Math.random() - 0.5) * 3, e.y + 0.3, e.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 9, 6 + Math.random() * 10, (Math.random() - 0.5) * 9, 0.4, 0.9, [226, 242, 246], { fall: 20 }); break;
      case 'back': if (e.me) { cam.fresh = true; if (e.stuck) hud.say('BACK ON THE ROAD', { slot: 1, style: 'mid', life: 1.2 }); } break;
      case 'ditch': S('boom', 0.8, 0.8); if (e.me) hud.say('INTO THE DITCH', { slot: 1, style: 'mid', c: HC.RED, life: 1.2 }); dust(c, 14); break;
      case 'part': if (e.me) { const p = PARTS.find((q) => q.id === e.part); sound.play('part', 0.7); hud.say(p.name.toUpperCase(), { sub: p.text, life: 1.5, style: 'mid', slot: 1 }); } break;
      case 'fork': if (e.me) hud.say(c.fork?.sign || 'SHORT CUT', { slot: 1, style: 'mid', c: HC.GOLD, life: 1.1 }); break;
      case 'through': { const g = race.gates[e.gate], left = e.slots - e.n; if (D < 160 || e.me) { sound.play('tick', left < 4 ? 0.9 : 0.5, 1 + (left < 4 ? (4 - left) * 0.12 : 0)); }
        if (e.me) { sound.play('through', 0.7); if (e.gate < 5) hud.say('THROUGH', { sub: left <= 0 ? 'The very last place' : `${nth(e.n)} of ${e.slots}`, c: HC.GOLD, life: 1.7 }); if (left <= 1 && e.gate < 5) { slow = 0.35; slowT = 0.7; } } void g; break; }
      case 'shut': { const names = e.out.map((i) => race.cars[i]).filter((q) => !q.me).map((q) => q.name); const near2 = Math.abs(race.gates[e.gate].s - me.prog) < 220; sound.play('boom', near2 ? 1 : 0.4); sound.play('plate0', near2 ? 1 : 0.35, 0.7); sound.play('bell0', near2 ? 0.8 : 0.4, 0.8); if (near2) shake = Math.max(shake, 0.45);
        if (names.length) { hud.feed.push({ text: 'Out: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : ''), t: 0, life: 5 }); }
        if (!me.alive && e.out.includes(me.i)) { sound.play('out', 0.8); hud.say('SHUT OUT', { sub: `${Math.round(me.short)} m short`, c: HC.RED, life: 3 }); slow = 0.3; slowT = 0.9; ended = 2.9; sound.voice('game_over', 0.6); setTimeout(() => sound.stopSong(1), 100); } else if (race.over && race.winner === me) { won('Nobody else fits through'); } else if (e.gate === 4 && me.alive) { hud.feed.push({ text: `${race.left} cars left. One place.`, t: 0, life: 5, c: HC.GOLD }); sound.voice('final_round', 0.7); } setSong(e.gate + 1); break; }
      case 'hurt': { if (e.n > 5) hit(clamp(e.n / 30, 0.15, 1)); if (e.me) { const by = race.time - c.hitT < 0.2 && race.cars[c.hitBy]; if (e.n > 3 && by && e.z >= 3 && e.z <= 5 && !c.spinT) hud.say('HIT FROM BEHIND', { sub: by.name, slot: 1, style: 'mid', c: HC.RED, life: 1.1 }); shake = Math.max(shake, clamp(e.n / 34, 0.1, 0.8)); hud.hurt = Math.min(1, e.n / 20 + 0.35); if (e.dmg >= 75 && e.dmg - e.n < 75 && me.alive) { hud.say('NEARLY WRECKED', { slot: 1, style: 'mid', c: HC.RED, life: 1.3 }); sound.play('out', 0.35, 1.5); } }
        spark(c, Math.min(14, 2 + e.n * 0.5 | 0)); shed(c, e.z, e.n); break; }
      case 'repair': c.lost = c.shed = 0; if (e.me) { sound.play('part', 0.5, 0.8); if (e.n > 12) hud.feed.push({ text: 'Car repaired', t: 0, life: 3, c: HC.GOLD }); } break;
      case 'slam': hit(clamp(e.hit / 20, 0.2, 0.9)); dust(c, 4); spark(c, 5); if (e.me) shake = Math.max(shake, 0.4); break;
      case 'shutter': hit(0.9); spark(c, 14); break;
      case 'wreck': shed(c, 0, 99); if (D < 200 && !e.me) hud.feed.push({ text: e.by === me.i ? `You wrecked ${c.name}` : e.by >= 0 ? `${race.cars[e.by].name} wrecked ${c.name}` : `${c.name} is wrecked`, t: 0, life: 4, c: e.by === me.i ? HC.GOLD : undefined });
        if (e.by === me.i) hud.say('WRECKED ' + c.name.toUpperCase(), { slot: 1, style: 'mid', c: HC.GOLD, life: 1.4 });
        if (e.me) { sound.play('out', 0.8); hud.say('WRECKED', { sub: e.by >= 0 ? `${race.cars[e.by].name} finished you off` : 'Too much damage', c: HC.RED, life: 3 }); slow = 0.3; slowT = 0.9; shake = 1; ended = 3.4; sound.voice('game_over', 0.6); setTimeout(() => sound.stopSong(1), 100); } else if (race.over && race.winner === me && !ended) won('Every other car is scrap');
        hit(1); S('thud', 0.8, 0.7); for (let i = 0; i < 26; i++) R.puff(e.x, e.y + 1, e.z, (Math.random() - 0.5) * 22, 3 + Math.random() * 12, (Math.random() - 0.5) * 22, 0.3 + Math.random() * 0.5, 0.9, i & 1 ? [255, 170, 60] : [70, 64, 74], { fall: 20, glow: i & 1 }); break;
    }
  }
  for (const q of [mineHit, otherHit]) if (q.w) sound.crash(q.size, q.v, q.pan, q === mineHit, race.time);
  race.events.length = 0;
}
function won(sub) { hud.say('YOU WIN', { sub, c: HC.GOLD, life: 3.5 }); slow = 0.3; slowT = 1.1; ended = 99; vic = { race, stage: 0, t: 0 }; sound.voice('you_win', 0.8); confetti(); }
// ---------------------------------------------------------------- the winner's car park, behind the last gate
// stage 0: the gate, in slow motion. 1: the car comes in and spins backwards into its bay. 2: parked, confetti. 3: the same behind the result.
const PARK = 3.3, party = () => (vic && vic.race === race && screen === 'race' && vic.stage > 0 ? vic : null);
function victory(dt) {
  if (!vic || vic.race !== race || screen !== 'race') { hud.cover = 0; return; }
  vic.t += dt; if (!vic.stage) { hud.cover = clamp((vic.t - 1.9) / 0.4, 0, 1); if (vic.t > 2.35) enter(); return; }
  hud.cover = vic.stage === 1 ? clamp(1 - vic.t / 0.35, 0, 1) : 0; race.time += dt;
  if (vic.stage === 1) { seat(Math.min(1, vic.t / PARK), dt); race.party = 0.35; if (vic.t >= PARK) parked(); }
  else { seat(1, dt); race.player.nod = 0.22 * Math.exp(-4 * vic.t) * Math.cos(vic.t * 13); race.party = Math.max(0.4, 1 - vic.t * 0.06); salvo(dt); if (vic.stage === 2 && vic.t > 3) { vic.stage = 3; finish(); } }
}
function enter() {
  vic.stage = 1; vic.t = 0; const me = race.player; R.bits = []; for (const p of R.parts) p.life = 0; for (const c of race.cars) if (c !== me) c.hidden = true; for (const t of race.traffic) t.on = false; hud.flashes = []; hud.feed = [];
  Object.assign(me, { path: track.P, tum: null, off: 0, fallT: 0, hidden: false, alive: true, air: false, burning: false, kickT: 0, spinT: 0, loose: 0, slip: 0, om: 0, body: 0, rock: 0, nod: 0, pitch: 0, trick: 0, rough: false, th: 0, dv: 0, charge: 0 }); shake = 0; slow = 1; slowT = 0; seat(0, 0); cam.y = me.y;
}
// Where the car is on its way in, u from 0 to 1: fast in from the road, a wide swing, then round on the handbrake and backwards into the golden bay.
function seat(u, dt) {
  const me = race.player, L = track.lot.s, k = 1 - (1 - u) ** 2.4, turn = clamp((u - 0.42) / 0.46, 0, 1), q = turn * turn * (3 - 2 * turn), was = me.s; me.s = L - 78 * (1 - k); me.d = 6.2 * Math.sin(Math.PI * clamp((u - 0.12) / 0.88, 0, 1)) ** 2 * (1 - u * 0.4); me.v = dt > 0 ? Math.max(0, (me.s - was) / dt) : 40; me.wheel += me.v * dt / 0.45 * (1 - q);
  place(track.P, me.s, me.d, me.o); me.x = me.px = me.o.x; me.y = me.py = me.o.y + 0.08; me.z = me.pz = me.o.z; me.h = me.ph = me.o.h + Math.PI * q; me.drift = turn > 0 && turn < 1 ? 1 : 0; me.charge = me.drift ? 1 : 0; me.steer = me.drift ? -0.8 : 0; me.rock = me.drift ? 0.07 * Math.sin(turn * Math.PI) : 0; me.in.gas = u < 0.4 ? 1 : 0; me.in.brake = u > 0.4 && u < 1 ? 1 : 0;
}
const PAPER = [[232, 71, 43], [243, 182, 44], [47, 143, 131], [255, 241, 214], [58, 186, 200], [150, 92, 210]];
// Paper out of a cannon at (f, d) in the car park: n pieces, up and inwards
function cannon(f, d, up, n, power, wide = 0.5) {
  const o = place(track.P, track.lot.s + f, d, {}), S = Math.sin(o.h), C = Math.cos(o.h), ru = Math.random; for (let i = 0; i < n; i++) { const a = ru() * 6.2832, r = Math.sqrt(ru()) * wide * power, v = power * (0.55 + ru() * 0.6), side = Math.cos(a) * r - Math.sign(d) * power * 0.2, along = Math.sin(a) * r * 0.8; R.puff(o.x, o.y + up, o.z, along * S - side * C, v, along * C + side * S, 0.11 + ru() * 0.1, 3 + ru() * 2.4, PAPER[i % 6], { fall: 7.5, glow: 1, drag: 1.1, flip: 4 + ru() * 7 }); }
}
function parked() {
  vic.stage = 2; vic.t = 0; vic.next = 1.1; hud.cover = 0; seat(1, 0); race.party = 1; for (const e of [-1, 1]) { cannon(-1, e * 9.4, 2.2, 230, 25); cannon(5, e * 4.5, 0.5, 90, 21, 0.35); } cannon(1, 0.01, 1.5, 170, 19, 0.9);
  hud.say('PARKED', { sub: `Winner of ${tour.name}`, slot: 1, c: HC.GOLD, life: 2.6 }); shake = 0.55; sound.play('boom', 0.9, 1.3); sound.play('kick', 0.9, 1.2); sound.play('through', 0.8); sound.voice('congratulations', 0.8);
}
// More paper every now and then for as long as the car stands there
function salvo() { if (vic.t < vic.next || paused) return; const e = vic.shots = (vic.shots || 0) + 1; vic.next = vic.t + (vic.stage === 2 ? 0.75 : 2.2); cannon(-1, (e & 1 ? 1 : -1) * 9.4, 2.2, vic.stage === 2 ? 130 : 90, 23); if (vic.stage === 2) sound.play('kick', 0.5, 1 + (e % 3) * 0.15); }
// Enter, Space, A or a tap goes straight to the result
function skip() { if (!party() || !(ended > 0)) return false; if (vic.stage < 2) parked(); vic.stage = 3; hud.flashes = []; finish(); return true; }
function parkCam(dt, C) {
  const me = race.player, still = vic.stage > 1, t = still ? vic.t : 0, k = still ? clamp(t / 2.4, 0, 1) : 0, e = k * k * (3 - 2 * k), res = cam.res = ended < 0 ? Math.min(1, (cam.res || 0) + dt * 1.6) : 0, r2 = res * res * (3 - 2 * res), r = mix(17.5, 10.2, e) + r2 * 3.4, a = mix(-0.52, 0.42 * Math.sin(Math.max(0, t - 1.2) * 0.28 + 0.35), e), up = mix(2.7, 3.1, e) + r2 * 1.2, o = place(track.P, track.lot.s - Math.cos(a) * r, Math.sin(a) * r, camO);
  shake = Math.max(0, shake - dt * 1.5); const sh = opt.shake ? shake * shake * 0.7 : 0; C.x = o.x + (Math.random() - 0.5) * sh; C.z = o.z + (Math.random() - 0.5) * sh; C.y = o.y + up; const dx = me.x - C.x, dz = me.z - C.z; C.yaw = cam.yaw = Math.atan2(dx, dz); C.pitch = Math.atan2(me.y + mix(1.3, 2.6, e) - r2 * 5.4 - C.y, Math.hypot(dx, dz)); C.roll = 0; C.fov = 1.02; cam.x = C.x; cam.z = C.z; cam.y = me.y; cam.fresh = false; return track.lot.s;
}
function setSong(gi = 0) { const l = track.legs[Math.min(gi, 5)], s = songOf(l.biome, PALETTES[l.pal].night); if (s !== song && screen === 'race' && race.player.alive) { song = s; sound.song(s); } }
function spark(c, n, side = 0) { if (!c || Math.abs(c.x - cam.x) > 90) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; R.puff(c.x - Math.cos(c.h) * side, c.y + 0.5, c.z + Math.sin(c.h) * side, Math.sin(c.h) * c.v * 0.6 + Math.cos(a) * 7, 2 + Math.random() * 6, Math.cos(c.h) * c.v * 0.6 + Math.sin(a) * 7, 0.09, 0.25 + Math.random() * 0.25, [255, 214, 120], { fall: 26, glow: 1 }); } }
function dust(c, n) { if (!c) return; const P = PALETTES[track.legs[c.path.leg[0]].pal]; void P; for (let i = 0; i < n; i++) R.puff(c.x + (Math.random() - 0.5) * 2.4, c.y + 0.3, c.z + (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6, 0.35, 0.5, [226, 214, 196], { grow: 1.6 }); }
function confetti() { const me = race.player; for (let i = 0; i < 140; i++) R.puff(me.x + (Math.random() - 0.5) * 26, me.y + 6 + Math.random() * 12, me.z + (Math.random() - 0.5) * 26 + 8, (Math.random() - 0.5) * 6, 1 - Math.random() * 3, (Math.random() - 0.5) * 6, 0.16, 2.5 + Math.random() * 1.5, [[232, 71, 43], [243, 182, 44], [47, 143, 131], [255, 241, 214]][i & 3], { fall: 1.5, glow: 1 }); }
// Pieces that come off a car: a bumper, a door, the bonnet, wheels. Only for the eye.
const SHAPES = { bumper: [1, 0.14, 0.14], door: [0.05, 0.38, 0.55], bonnet: [0.7, 0.05, 0.5], plate: [0.3, 0.04, 0.22], wheel: [0.17, 0.36, 0.36] };
function loose(c, kind, side, up) {
  if (Math.abs(c.x - cam.x) > 110 || Math.abs(c.z - cam.z) > 110) return; const [hx, hy, hz] = SHAPES[kind], a = side * 0.7854, u = Math.cos(a), w = Math.sin(a), h = c.h, H = c.o.h, v = c.tum ? 0 : c.v, S = Math.sin(h), C = Math.cos(h), ru = Math.random, vx = (c.tum ? c.tum.vx : Math.sin(H - c.th) * v) * 0.7 + (S * u - C * w) * (3 + ru() * 5), vz = (c.tum ? c.tum.vz : Math.cos(H - c.th) * v) * 0.7 + (C * u + S * w) * (3 + ru() * 5);
  const t = new Tumble({ path: c.path, s: clamp(c.s + u * 1.8, 0, c.path.len - 1), d: c.d + w * 0.9, y: c.y + up, h, vx, vz, vy: 4 + ru() * 6, wx: (ru() - 0.5) * 22, wy: (ru() - 0.5) * 16, wz: (ru() - 0.5) * 22, hx, hy, hz, m: 1 });
  R.bits.push({ tum: t, wheel: kind === 'wheel', col: kind === 'wheel' ? [46, 44, 50] : kind === 'bumper' || kind === 'plate' ? [150, 146, 152] : R.color(c.paint).map((q) => q * 235), t: 0, gate: c.gate }); if (R.bits.length > 48) R.bits.shift();
}
const WHEEL_AT = [5, 3, 7, 1];
function shed(c, z, n) {
  if (!c) return; const off = (bit, kind, side, up) => { if (!(c.shed & bit)) { c.shed |= bit; loose(c, kind, side, up); } }, d = c.dent; if (n > 8) loose(c, 'plate', z, 0.5);
  if (d[0] > 0.35 || n === 99) off(1, 'bumper', 0, 0.3); if (d[4] > 0.4 || n === 99) off(2, 'bumper', 4, 0.3); if (d[2] > 0.4 || n === 99) off(4, 'door', 2, 0.6); if (d[6] > 0.4 || n === 99) off(8, 'door', 6, 0.6); if (d[0] > 0.8 || n === 99) off(16, 'bonnet', 0, 0.9);
  if (n === 99) for (let k = 0; k < 4; k++) if (!(c.lost >> k & 1) && (k === (c.i & 3) || Math.random() < 0.4)) { c.lost |= 1 << k; loose(c, 'wheel', WHEEL_AT[k], 0.3); }
}
function bits(dt) { for (const b of R.bits) { b.t += dt; for (let k = dt; k > 0; k -= 1 / 60) race.tumble(b.tum, b.gate, Math.min(k, 1 / 60)); } if (R.bits.length && R.bits[0].t > 9) R.bits.shift(); }
// Smoke from a car that has had enough, fire from one that is nearly gone
function smoke(c) {
  const hot = c.wrecked ? 1 : clamp((c.dmg - 45) / 55, 0, 1); if (hot <= 0 || Math.random() > 0.25 + hot * 0.7) return; const S = Math.sin(c.h), C = Math.cos(c.h), f = c.tum ? 0.4 : 1.35, vx = c.tum ? c.tum.vx : Math.sin(c.o.h - c.th) * c.v, vz = c.tum ? c.tum.vz : Math.cos(c.o.h - c.th) * c.v, x = c.rx + S * f, y = c.ry + 1.15, z = c.rz + C * f, g = 150 - hot * 105, j = () => (Math.random() - 0.5) * 1.6;
  const own = c === race.player && !c.tum; // your own smoke goes up and away, it never hides the road
  if (own) R.puff(x + j() * 0.3, y, z + j() * 0.3, vx * 0.86 + j() * 0.5, 4.2 + Math.random() * 1.5, vz * 0.86 + j() * 0.5, 0.13 + hot * 0.07, 0.36, [g, g * 0.96, g * 1.05], { grow: 0.55 });
  else R.puff(x + j() * 0.3, y, z + j() * 0.3, vx * 0.45 + j(), 2.4 + Math.random() * 1.5, vz * 0.45 + j(), 0.2 + hot * 0.12, 0.55 + hot * 0.45, [g, g * 0.96, g * 1.05], { grow: 1.1 + hot });
  if (hot > 0.55) R.puff(x + j() * 0.3, y - 0.15, z + j() * 0.3, vx * 0.8 + j(), 2 + Math.random() * 2, vz * 0.8 + j(), (own ? 0.1 : 0.2) + Math.random() * 0.12, 0.2, Math.random() < 0.5 ? [255, 214, 110] : [240, 110, 40], { glow: 1 });
}
let fxT = 0;
function trails(dt) {
  bits(dt * (screen === 'race' ? slow : 1)); fxT += dt; if (fxT < 1 / 40) return; fxT = 0; const snow = (l) => track.legs[l].B.slippery;
  for (const c of race.cars) {
    if (c.hidden || Math.abs(c.rx - cam.x) > 70 || Math.abs(c.rz - cam.z) > 70) continue; if (c.dmg > 45) smoke(c); if (c.v < 6) continue; const sy = Math.sin(c.h), cy = Math.cos(c.h), vx = Math.sin(c.o.h - c.th) * c.v, vz = Math.cos(c.o.h - c.th) * c.v, wheel = (side) => [c.rx - sy * 1.5 - cy * side * 0.95, c.ry + 0.2, c.rz - cy * 1.5 + sy * side * 0.95], leg = c.path.leg[clamp(Math.round(c.s / DS), 0, c.path.n - 1)], g = R.pals[leg].land;
    if (c.burning || c.kickT > 0) for (const q of R.models['war_' + c.def.id].pipes) { const p = [c.rx + (sy * q[2] + cy * q[0]) * 1.08, c.ry + q[1] * 1.08, c.rz + (cy * q[2] - sy * q[0]) * 1.08]; R.puff(p[0], p[1], p[2], vx * 0.72, 0.4, vz * 0.72, c.burning ? 0.2 : 0.14, 0.13, c.burning ? (Math.random() < 0.5 ? [255, 236, 170] : [70, 200, 225]) : [255, 170, 70], { glow: 1 }); }
    if (!c.air && (c.drift || c.spinT > 0 || c.loose > 0.05)) { const n = race.tier(c), q = wheel(c.drift || 1); R.puff(q[0], q[1], q[2], vx * 0.3 + (Math.random() - 0.5) * 3, 1 + Math.random(), vz * 0.3 + (Math.random() - 0.5) * 3, 0.22, 0.4, snow(leg) ? [240, 246, 250] : [214, 206, 200], { grow: 1.25 }); if (n) for (const e of [-1, 1]) { const w = wheel(e); R.puff(w[0], w[1], w[2], vx * 0.55 + (Math.random() - 0.5) * 9, 2 + Math.random() * 4, vz * 0.55 + (Math.random() - 0.5) * 9, 0.1 + n * 0.015, 0.24, TIERC[n], { fall: 20, glow: 1 }); } }
    if (!c.air && (c.rough || (c.path.kind === 'dirt' || c.path.kind === 'sand') || (snow(leg) && Math.random() < 0.4))) { const q = wheel(Math.random() < 0.5 ? 1 : -1); R.puff(q[0], q[1], q[2], vx * 0.35 + (Math.random() - 0.5) * 4, 2 + Math.random() * 3, vz * 0.35 + (Math.random() - 0.5) * 4, 0.18, 0.4, g.map((v) => v * 235), { grow: 0.7, fall: 6 }); }
  }
}

// ---------------------------------------------------------------- camera
const camO = {};
function camera(dt, a) {
  if (party()) return parkCam(dt, R.cam);
  const me = race.player, C = R.cam, lead = screen !== 'race'; let c = me;
  if (lead) { cam.t = (cam.t || 0) + dt; if (!cam.who || !cam.who.alive || cam.t > 11) { cam.t = 0; cam.who = race.order[Math.floor(Math.random() * Math.min(9, race.order.length))]; cam.shot = ((cam.shot || 0) + 1) % 3; cam.fresh = true; } c = cam.who; }
  if (cam.was && !c.tum) cam.fresh = true; cam.was = !!c.tum; // put back on the road: straight behind the car, at once
  const x = mix(c.px, c.x, a), y = mix(c.py, c.y, a), z = mix(c.pz, c.z, a), go = c.tum ? cam.yaw + dt * 0.5 : c.o.h - c.th, k = cam.fresh ? 1 : Math.min(1, dt * (c.air ? 3 : 7.5));
  let d = go - cam.yaw; d -= Math.round(d / 6.28318) * 6.28318; cam.yaw += d * k; if (Math.abs(cam.yaw) > 60) cam.yaw -= Math.sign(cam.yaw) * 50.26548;
  const wantY = y, dy = wantY - cam.y; cam.y += dy * (cam.fresh ? 1 : Math.min(1, dt * (c.air && dy > 0 && !lead ? 5 : Math.abs(dy) > 2 ? 14 : 9))); // in a jump the camera lags, so you see the car go up
  const slope = -sample(c.path, clamp(c.s + 14, 0, c.path.len), 'g'), kf = c.burning ? 0.24 : c.kickT > 0 ? 0.15 : 0; cam.fov += (1.12 + kf + clamp(c.v / 70, 0, 1) * 0.1 - cam.fov) * (cam.fresh ? 1 : Math.min(1, dt * 6)); cam.slope = mix(cam.slope || 0, slope, cam.fresh ? 1 : Math.min(1, dt * 5));
  const drift = c.drift ? c.drift * 0.9 : 0; cam.side = mix(cam.side || 0, drift, Math.min(1, dt * 4)); cam.roll += (-c.steer * 0.02 - c.drift * 0.015 - cam.roll) * Math.min(1, dt * 5);
  shake = Math.max(0, shake - dt * 1.5); const sh = opt.shake && !lead ? shake * shake * 0.9 : 0, jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
  const high = lead ? 0 : clamp(R.models['war_' + c.def.id].tall * 1.08 - 2.75, 0, 1.4); // tall cars: look over them
  let back = 7.1 + high * 0.8, up = 2.95 + high * 0.95, yaw = cam.yaw, pitch = -0.13 - high * 0.075 - cam.slope * 0.55; const look = !lead && input.back;
  if (lead && cam.shot === 1) { back = 11; up = 2.1; yaw += Math.sin(cam.t * 0.35 + 1) * 1.1 + 2.5; pitch = -0.05; } else if (lead && cam.shot === 2) { back = 13; up = 7.5; pitch = -0.32; yaw += Math.sin(cam.t * 0.2) * 0.5; } else if (lead) { back = 8.5; up = 2.6; yaw += Math.sin(cam.t * 0.3) * 0.35; }
  if (look) { yaw += Math.PI; pitch = -0.17 + cam.slope * 0.3; back = 7.4; up += 0.75; }
  if (!lead && !me.alive) { cam.end = (cam.end || 0) + dt; back = 7.5 + Math.min(3, cam.end * 1.4); up = 3 + Math.min(1.6, cam.end * 0.8); } else cam.end = 0;
  if (ended < 0) { cam.res = Math.min(1, (cam.res || 0) + dt * 3); pitch -= 0.44 * cam.res; up += 2.2 * cam.res; back += 4 * cam.res; } else cam.res = 0;
  if (!lead && race.over && race.winner === me) { yaw += Math.PI + Math.sin(performance.now() / 2600) * 0.5; back = 8 + cam.res * 4; up = 2.4 + cam.res * 3; pitch = -0.06 - cam.res * 0.48; }
  C.yaw = yaw; C.x = x - Math.sin(yaw) * back + jx - Math.cos(cam.yaw) * cam.side; C.z = z - Math.cos(yaw) * back + Math.sin(cam.yaw) * cam.side; C.y = cam.y + up + jy; C.pitch = pitch; C.roll = cam.roll; C.fov = lead ? 1.05 : cam.fov;
  // A tumbling car in town: the camera stays over the road and turns to the car, or it would end up inside a house.
  if (c.tum && !lead) { const i = clamp(Math.round((c.s - back * Math.cos(c.o.h - yaw)) / DS), 0, c.path.n - 1), B = track.legs[c.path.leg[i]].B; if (B.houses || B.towers) { const o = place(c.path, i * DS, 0, camO), K = Math.cos(o.h), S = Math.sin(o.h), d = (C.z - o.z) * S - (C.x - o.x) * K, e = clamp(d, 1.5 - c.path.wl[i], c.path.wr[i] - 1.5) - d; if (e) { C.x -= K * e; C.z += S * e; C.yaw = Math.atan2(x - C.x, z - C.z); } } }
  // On the title the page covers the left: aim so that the race sits on the right
  if (screen === 'title') C.yaw += 0.3;
  const sAt = clamp(c.path.kind ? sample(c.path, c.s, 'main') : c.s, 0, track.len); const back2 = clamp(c.s - (look ? -back : back), 0, c.path.len), ground = c.tum && c.tum.edge && race.ground ? Math.max(race.ground(C.x, C.z) ?? -1e9, race.water(C.x, C.z) ?? -1e9) : sample(c.path, back2, 'y'); if (C.y < ground + 1.5) C.y = ground + 1.5;
  cam.x = C.x; cam.z = C.z; cam.fresh = false; return sAt;
}

// ---------------------------------------------------------------- the clock
// The rules run at 120 steps a second; a frame shows a blend of the last two steps, so motion is even at 60, 75 and 144 Hz.
let last = 0, refresh = 1 / 60, best = 1, late = 0, share = 1, count = 0, input = { steer: 0, gas: 0, brake: 0, drift: false, nitro: false, back: false };
const gaps = [], stats = { frames: 0, ms: 0, worst: 0, recent: 0, late: 0 };
function learn(gap) {
  if (gap < 0.002 || gap > 0.2) return; gaps.push(gap); if (gaps.length < 60) return; gaps.sort((a, b) => a - b); refresh = gaps[30]; stats.late = gaps.filter((g) => g > refresh * 1.5).length / 60; gaps.length = 0; best = Math.min(best, refresh);
  // If this machine cannot keep up with a sharp picture, go back to the chunky one before dropping any frames.
  if (screen === 'race' && !paused && opt.sharp && refresh > best * 1.4) { if (++late > 3) { opt.sharp = false; late = 0; } } else late = 0;
}
let card = null;
function info() {
  if (card === null) { const gl = R.gl, x = gl.getExtension('WEBGL_debug_renderer_info'); card = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 80); }
  return `Screen ${Math.round(1 / Math.min(best, refresh))} Hz, drawing ${Math.round(1 / refresh / share)} a second at ${R.w} x ${R.h}, ${stats.recent.toFixed(1)} ms each. ${card}`;
}
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || TEST) { last = 0; return; }
  const gap = last ? (now - last) / 1000 : 0; learn((now - (frame.prev || now)) / 1000); frame.prev = now;
  for (const e of In.padEvents()) padDo(e);
  // Menus move at half speed of the screen or less; a covered or paused race is not drawn at all.
  const still = paused || screen === 'setup' || screen === 'load' || screen === 'boot'; if (still) { last = now; if (dirty && screen !== 'load' && screen !== 'boot') { dirty = false; R.resize(opt.sharp); if (race) paint(0, false); } return; }
  share = screen === 'title' ? Math.max(1, Math.round(1 / 36 / refresh)) : 1; if (++count % share) return;
  let dt = gap; const whole = Math.max(1, Math.round(dt / refresh)) * refresh; if (Math.abs(whole - dt) < refresh * 0.35) dt = whole; last = now; paint(Math.min(0.06, dt), true);
}
function padDo(e) {
  if (e === 'ok' && skip()) return;
  if (screen === 'race' && !paused && !ended) { if (e === 'start') pause(); return; } const at = document.activeElement; if (e === 'ok') { sound.start(); at?.click?.(); } else if (e === 'no') { if (box) act.close(); else if (screen === 'setup') home(); } else if (e === 'start') { if (box) act.close(); else ui.querySelector('.btn.go')?.click(); } else move(e);
}
function paint(dt, live, forced) {
  const t0 = performance.now(); R.resize(opt.sharp);
  if (live) {
    if (slowT > 0) { slowT -= dt; if (slowT <= 0) slow = 1; }
    input = forced || In.read(opt.autogas); acc += dt * (screen === 'race' ? slow : 1); const drive = screen === 'race' && race.player.human ? { steer: input.steer, gas: input.gas, brake: input.brake, drift: input.drift, nitro: input.nitro } : null;
    victory(dt); if (party()) acc = 0; // the race is over, only the car park moves
    while (acc >= STEP) { race.step(drive); acc -= STEP; }
    if (screen === 'title' && (race.over || race.time > 200)) attract();
  }
  const a = clamp(acc / STEP, 0, 1), s = camera(dt, a), me = race.player; if (live) events(); trails(dt);
  const D = race.danger(), scare = screen === 'race' && me.alive && !D.safe && D.togo < 700 ? 0.42 * (0.75 + 0.25 * Math.sin(race.time * 9)) : 0; R.fx = [0.85, 0.2, 0.12, mix(R.fx[3], scare, Math.min(1, dt * 5))];
  R.lead = screen === 'race' ? me : cam.who; R.frame(race, s, a, dt * (screen === 'race' ? slow : 1));
  if (screen === 'race') { if (live) teach.step(dt); const q = track.parts.findIndex((p) => p.s - me.s > -6 && p.s - me.s < 170 && me.path === track.P && me.gate > p.leg - 1), w = q >= 0 ? sample(track.P, me.s, 'wr') / 3 : 0; hud.draw(race, live ? dt : 0, { on: ended >= 0 && !(race.over && race.winner === me), pick: q >= 0 && me.alive ? q : undefined, lane: me.d < -w ? 0 : me.d > w ? 2 : 1 }); }
  if (live) hear(me, D);
  if (!ended && live && screen === 'race' && (!me.alive || race.over)) ended = 1.5; // never leave a finished race without its result
  if (ended > 0 && live) { ended -= dt; if (ended <= 0) finish(); }
  const ms = performance.now() - t0; stats.frames++; stats.ms += ms; stats.worst = Math.max(stats.worst, ms); stats.recent += (ms - stats.recent) * 0.04;
}
function hear(me, D) {
  const on = screen === 'race' && ended >= 0; const near = []; if (on) { for (const c of race.order) if (c !== me) { const dx = c.x - cam.x, dz = c.z - cam.z, dist = Math.hypot(dx, dz); if (dist < 45) near.push({ v: c.v, dist, rel: (c.prog - me.prog > 0 ? 1 : -1) * (c.v - me.v), pan: clamp(-(dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw)) / 12, -0.9, 0.9) }); } near.sort((a, b) => a.dist - b.dist); near.length = Math.min(near.length, 3); }
  sound.drive(on && race.time > -3.3, { v: race.time < 0 ? (me.in.gas ? 26 : 5) : me.v, gas: me.in.gas, air: me.air, burn: me.burning, rough: me.rough || me.path.kind === 'dirt' || me.path.kind === 'sand', skid: me.air ? 0 : me.drift ? 0.9 : me.spinT > 0 ? 1 : me.in.brake && me.v > 20 ? 0.5 : 0 }, near);
  if (on) sound.heat(me.alive && (D.togo < 650 || !D.safe && D.togo < 1200 || me.gate === 5) ? 1 : 0);
}

// ---------------------------------------------------------------- start
async function boot() {
  const [models, bin] = await Promise.all([fetch('assets/models.json').then((r) => r.json()), fetch('assets/models.bin').then((r) => r.arrayBuffer()), document.fonts.load('40px Racing'), document.fonts.load('20px BarlowB'), document.fonts.load('20px Barlow')]);
  R = new Renderer($('#view'), models, bin); hud = new Hud(R); In.bindTouch($('#touch')); R.resize(opt.sharp); hud.bake();
  if (TEST) { useTour(TOURS[0]); race = landed(new Race({ tour, seed: 1, level: 0, human: false, track })); show('title'); ui.innerHTML = UI.title(save); map(TOURS[0]); for (const t of [...TOURS, daily]) map(t); } else { home(); let i = 0; const more = () => { const t = [...TOURS, daily][i++]; if (t) { map(t); setTimeout(more, 60); } else if (screen === 'setup') drawSetup(); }; setTimeout(more, 250); }
  const want = new Set(['menu', ...[...TOURS, daily].sort((a, b) => (b.id === save.d.tour) - (a.id === save.d.tour)).flatMap((t) => t.legs.map((l) => songOf(l[0], PALETTES[l[1]].night)))]); if (!TEST) sound.prepare(want, () => screen !== 'race' || paused);
  $('#boot').remove(); requestAnimationFrame(frame); document.body.dataset.ready = '1';
}
void T; void place;
// For the browser test and for taking pictures: read everything, move the clock by hand.
window.__pw = {
  get race() { return race; }, get track() { return track; }, get screen() { return screen; }, get R() { return R; }, get hud() { return hud; }, get ended() { return ended; }, get party() { return party(); }, save, stats, sound, act, cam, get daily() { return daily; }, start, info, Race, home,
  tick(dt = 1 / 60, forced = null) { paint(dt, true, forced); }, fast(steps) { for (let i = 0; i < steps; i++) { race.step(); race.events.length = 0; } cam.fresh = true; },
  // The player's car 120 m before the last gate, alone in front
  last(id) { this.watch(id, { seed: 4 }); const r = race, me = r.player, G = r.gates, s = G[5].s - 120; G.forEach((g, i) => { if (i < 5) g.shut = 0; }); r.time = 200; r.cars.forEach((c, i) => { if (c !== me && i > 3) { c.alive = false; c.hidden = true; } else Object.assign(c, { s: c === me ? s : s - 20 - i * 8, d: i * 3 - 4, v: 60, gate: 5, th: 0, y: sample(track.P, s, 'y') }); }); r.pose(true); r.ranks(); cam.fresh = true; },
  watch(id, o = {}) { const t = tourBy(id); useTour(t); race = landed(new Race({ tour: t, seed: o.seed || 3, level: o.level ?? 1, human: false, skill: 1, track, car: o.car })); show('race'); ended = 0; hud.reset(); acc = 0; cam.fresh = true; },
};
boot().catch((e) => { console.error(e); const b = $('#boot'); if (b) b.innerHTML = `<b>Gatecrash Rally</b><span>${/WebGL/.test(e.message) ? 'This game needs WebGL 2, which this browser has turned off.' : 'Something went wrong while starting. Please reload the page.'}</span>`; });
