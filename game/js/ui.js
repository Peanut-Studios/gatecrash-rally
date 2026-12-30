// The pages and boxes around the race. Each function returns HTML; main.js puts it on the page and handles the clicks.
import { TOURS, CARS, CLASSES, SLOTS, FIELD } from './data.js';
import { nth } from './hud.js';

const btn = (act, label, cls = '', v = '') => `<button class="btn ${cls}" data-act="${act}" data-v="${v}"><span>${label}</span></button>`;
const stripes = '<div class="stripes"><i></i><i></i><i></i></div>';
export const title = (s) => `<div id="title"><div class="band b"></div><div class="band"></div><div class="plate"></div><div class="in">
  <h1>Gatecrash<span>Rally</span></h1><p>${FIELD} cars leave. Every gate shuts behind fewer. Get through six of them and it's yours.</p>
  <div class="menu">${btn('setup', 'Race', 'go')}${btn('help', 'How to drive', 'small')}${btn('settings', 'Settings', 'small')}</div>
  <div class="foot">${s.d.races ? `${s.d.gates} gates survived in ${s.d.races} ${s.d.races === 1 ? 'race' : 'races'}. ${s.d.wins} won.` : 'Arrow keys or WASD. Pads work too.'}</div></div></div>`;

export const unlocked = (s, car) => s.d.gates >= car.need;
export const tourOpen = (s, t) => t.id === 'daily' || s.d.gates >= (t.need || 0);
const svgPath = (pts, on) => pts ? `<svg viewBox="0 0 220 112" aria-hidden="true">${pts.map((l) => `<path d="${l.d}" stroke="${l.c}"/>`).join('')}<circle cx="${pts.a[0]}" cy="${pts.a[1]}" r="6" fill="${on ? '#fff1d6' : '#26242c'}"/><rect x="${pts.b[0] - 6}" y="${pts.b[1] - 6}" width="12" height="12" fill="#e8472b"/></svg>` : '<svg viewBox="0 0 220 112"></svg>';
export function setup(s, daily, maps) {
  const pick = s.d.tour, car = CARS.find((c) => c.id === s.view) || CARS[0], own = unlocked(s, car), list = [...TOURS, daily];
  const stat = (label, v) => `<div class="bar"><span>${label}</span><i style="--v:${Math.round(Math.max(8, Math.min(100, v * 100)))}%"></i></div>`;
  return `<div class="page"><header>${btn('home', 'Back', 'small')}<h2>Pick a road</h2>${stripes}</header><div class="cols"><div class="tours">${list.map((t) => {
    const open = tourOpen(s, t), on = pick === t.id; const day = s.d.daily && s.d.daily.day === daily.day ? s.d.daily : null;
    const med = t.id === 'daily' ? `<div class="medals"><span class="${day && day.rank === 1 ? 'won' : ''}">${day ? nth(day.rank) : '-'}<small>Today</small></span></div>` : `<div class="medals">${CLASSES.map((c) => { const p = s.place(t.id, c.id); return `<span class="${p === 1 ? 'won' : ''}">${p ? nth(p) : '-'}<small>${c.name}</small></span>`; }).join('')}</div>`;
    return `<button class="pick" data-act="tour" data-v="${t.id}" aria-pressed="${on}" ${open ? '' : 'disabled'}>${svgPath(maps[t.id], on)}<div><h3>${t.name}</h3><p>${open ? t.about : `Survive ${t.need - s.d.gates} more gates to open this road`}</p></div>${open ? med : ''}</button>`;
  }).join('')}</div><div class="right"><div class="seg">${CLASSES.map((c) => `<button data-act="level" data-v="${c.id}" aria-pressed="${s.d.level === c.id}"><b>${c.name}</b><small>${c.text}</small></button>`).join('')}</div>
  <div class="car ${own ? '' : 'locked'}"><canvas id="portrait" width="300" height="220"></canvas><div class="info"><h3>${own ? car.name : 'Locked'}</h3><p>${own ? car.about : `${car.name}. Survive ${car.need - s.d.gates} more gates to get it.`}</p>${stat('Speed', (car.top - 0.955) / 0.095)}${stat('Pull', (car.accel - 0.88) / 0.32)}${stat('Grip', (car.grip - 0.9) / 0.28)}${stat('Weight', (car.mass - 0.6) / 1.05)}<div class="arrows"><button data-act="car" data-v="-1" aria-label="Previous car">&lt;</button><span>${CARS.indexOf(car) + 1} of ${CARS.length}</span><button data-act="car" data-v="1" aria-label="Next car">&gt;</button></div></div></div>
  <div class="row"><span>Places at each gate: ${SLOTS.join(', ')}</span>${btn('go', own ? 'Start' : 'Locked', own ? 'go' : '')}</div></div></div></div>`;
}
export const help = () => `<div class="veil"><div class="box wide"><h2>How to drive</h2><p>One long road, six gates. Each gate counts down as cars go through and slams shut when it is full. Everyone still behind it is out, and so is every wreck. Only one car gets through the last.</p><div class="keys">
  <b><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></b><span>Drive. <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> work too.</span>
  <b><kbd>Space</kbd></b><span>Hold it in a bend to slide. Let go once the bar under your car has filled: that is the kick. Three fills kick hardest.</span>
  <b><kbd>Shift</kbd> or <kbd>E</kbd></b><span>Burn nitro. Hit a car at full speed while burning and it flips.</span>
  <b>Ramming</b><span>Swerve hard into a car near the edge and it goes off the road. Tags show who is heavier (red) or lighter (green) than you.</span>
  <b>Damage</b><span>Every hard hit bends your car: slower, and it pulls to that side. At 100 it's a wreck and you're out. Each gate repairs it.</span>
  <b>Nitro</b><span>comes from slides, blue canisters, close calls, and sitting right behind another car.</span>
  <b><kbd>Space</kbd> in the air</b><span>A trick. Land it and you get a kick too.</span>
  <b>Three lanes</b><span>after each gate bolt a part on your car. You choose by driving through.</span>
  <b><kbd>C</kbd> <kbd>R</kbd> <kbd>Esc</kbd></b><span>Look back, start again, pause.</span></div><div class="btns">${btn('close', 'Got it', 'go')}</div></div></div>`;
export function settings(s, info, racing, gates = 0) {
  const o = s.d.opt, sw = (k, a = 'On', b = 'Off') => `<button class="switch" data-act="opt" data-v="${k}" aria-pressed="${!!o[k]}">${o[k] ? a : b}</button>`;
  return `<div class="veil"><div class="box"><h2>${racing ? 'Paused' : 'Settings'}</h2><div class="set"><span>Music</span><input type="range" min="0" max="100" value="${Math.round(o.music * 100)}" data-opt="music" aria-label="Music"><span>Sound</span><input type="range" min="0" max="100" value="${Math.round(o.sfx * 100)}" data-opt="sfx" aria-label="Sound"><span>Picture</span>${sw('sharp', 'Sharp', 'Chunky')}<span>Camera shake</span>${sw('shake')}<span>Hold the gas for me</span>${sw('autogas')}</div>
  ${gates ? `<p class="tiny">Starting again or leaving keeps the ${gates === 1 ? 'gate' : `${gates} gates`} you passed.</p>` : ''}<div class="btns">${racing ? btn('close', 'Drive on', 'go') + btn('again', 'Start again', 'small') + btn('setup', 'Leave the race', 'small') : btn('close', 'Done', 'go') + btn('wipe', 'Erase progress', 'small plain')}</div><p class="tiny">${info}</p></div></div>`;
}
export const wipe = () => `<div class="veil"><div class="box"><h2>Erase progress?</h2><p>Your cars, open roads and best places go. This cannot be undone.</p><div class="btns">${btn('wipeyes', 'Erase it all', 'go')}${btn('settings', 'Keep it', 'small')}</div></div></div>`;
export const loading = (tour, tip) => `<div id="load"><h2>${tour.name}</h2><p>${tip}</p></div>`;
export function result(s, race, tour, before) {
  const me = race.player, won = me.rank === 1, g = me.gate, L = me.log, next = CARS.find((c) => c.need > s.d.gates), fresh = CARS.filter((c) => c.need > before && c.need <= s.d.gates), road = TOURS.filter((t) => t.need > before && t.need <= s.d.gates);
  const by = me.short ? (me.short < 9 ? 'less than a car length or two' : `${Math.round(me.short)} m`) : '';
  const head = won ? 'You crashed the last gate' : me.wrecked ? (g === 0 ? 'Wrecked before the first gate' : `Wrecked on the way to ${g === 5 ? 'the last gate' : `gate ${g + 1}`}`) : g === 5 ? 'So close to the last gate' : g === 0 ? 'Shut out at the first gate' : `Shut out at gate ${g + 1}`;
  const why = won ? `Best parking spot in town. The other ${FIELD - 1} cars are scattered along ${tour.name}.` : me.wrecked ? `${by && me.short > 60 ? `The gate was ${by} away. ` : ''}Damage lasts until you are through a gate: back off when your car starts to smoke.` : `You were ${by} short when it closed.${L.rough > 6 ? ` You spent ${Math.round(L.rough)} seconds on the grass.` : L.hits > 9 ? ` You hit ${L.hits} things on the way.` : L.slides < 4 * (g + 1) ? ' More slides mean more nitro.' : me.nitro > 45 ? ' You still had nitro in the tank.' : ''}`;
  return `<div id="result" class="${won ? 'won' : ''}"><div class="top"><div class="place">${nth(me.rank)}</div><div><h2>${head}</h2><p>${why}</p></div></div>
  <div class="gates">${SLOTS.map((n, i) => `<i class="${i < g ? 'ok' : i === g ? 'no' : ''}">${i === 5 ? 'Finish' : `Gate ${i + 1}`}</i>`).join('')}</div>
  <div class="facts"><span><b>${L.slides}</b>${L.slides === 1 ? 'slide' : 'slides'}</span><span><b>${L.smash}</b>${L.smash === 1 ? 'rival' : 'rivals'} rammed</span><span><b>${L.flips}</b>flipped</span><span><b>${L.wrecks}</b>${L.wrecks === 1 ? 'rival' : 'rivals'} wrecked</span><span><b>${L.offs}</b>knocked off the road</span><span><b>${L.near}</b>close ${L.near === 1 ? 'call' : 'calls'}</span><span><b>${L.cuts}</b>short ${L.cuts === 1 ? 'cut' : 'cuts'}</span><span><b>${Math.round(L.top * 4.1)}</b>km/h top speed</span></div>
  ${fresh.length || road.length ? `<div class="unlock new">New: ${[...fresh.map((c) => c.name), ...road.map((t) => t.name)].join(', ')}</div>` : next ? `<div class="unlock"><span>${next.name}</span><i style="--v:${Math.round(100 * s.d.gates / next.need)}%"></i><span>${next.need - s.d.gates} more ${next.need - s.d.gates === 1 ? 'gate' : 'gates'}</span></div>` : ''}
  <div class="btns">${btn('again', 'Race again', 'go')}${btn('setup', 'Change road or car')}${btn('home', 'Title', 'small')}</div></div>`;
}
// The road drawn as a map, coloured by place
export function mapOf(track, colors) {
  const P = track.P; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.n; i += 8) { x0 = Math.min(x0, P.x[i]); x1 = Math.max(x1, P.x[i]); z0 = Math.min(z0, P.z[i]); z1 = Math.max(z1, P.z[i]); }
  const wide = z1 - z0 > x1 - x0, W = wide ? z1 - z0 : x1 - x0, H = wide ? x1 - x0 : z1 - z0, k = Math.min(196 / W, 88 / H), pt = (i) => { const a = wide ? P.z[i] - z0 : P.x[i] - x0, b = wide ? P.x[i] - x0 : P.z[i] - z0; return [+(110 + (a - W / 2) * k).toFixed(1), +(56 + (b - H / 2) * k).toFixed(1)]; };
  const out = track.legs.map((l, li) => { let d = ''; for (let i = l.from; i <= Math.min(P.n - 1, l.to); i += 10) d += (d ? 'L' : 'M') + pt(i).join(' '); return { d, c: colors[li] }; }); out.a = pt(0); out.b = pt(P.n - 1); return out;
}
