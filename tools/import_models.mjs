// Packs the CC0 Kenney models this game uses into game/assets/models.bin + models.json.
// Usage: node tools/import_models.mjs <folder with the kits>   (see CREDITS.md for where they come from)
// Vertex (16 bytes): int16 x,y,z, uint16 part (0 body, 1-4 wheels), int8 nx,ny,nz,0, uint8 r,g,b,flag.
// Parts 5 and 6 turn as well: 5 on an axle across the car, 6 on one along it.
// Flags: 0 plain, 1 tinted per instance (paint, leaves, rock; r is the shade), 2 lamp, 3 brake light, 4 window.
import fs from 'node:fs';
import path from 'node:path';
import { WAR, Weld } from './war_cars.mjs';

const ROOT = process.argv[2];
if (!ROOT) { console.error('Usage: node tools/import_models.mjs <kits folder>'); process.exit(1); }
const CAR = 'carkit_v1.4/Models/OBJ format', NAT = 'kenney_natureKit_2.1/Models/OBJ format', RACE = 'kenney_racingkit2/Models/OBJ format';
const GOLF = 'minigolf-kit-2.0/Models/OBJ format', HEX = 'kenney_hexagonkit_1/Models/OBJ format', BOAT = 'kenney_watercraft_updated/Models';

// h = finished height in metres, s = plain scale.
const LIST = [], WHEEL_OF = [1, 2, 3, 4];
const add = (dir, o, names) => { for (const n of names.split(' ')) { const [src, as] = n.split(':'); LIST.push({ dir, src, as: as || src, ...o }); } };
add(CAR, { s: 2.05, car: true }, 'sedan sedanSports hatchbackSports suv suvLuxury taxi police van truck ambulance delivery firetruck garbageTruck race raceFuture tractor tractorPolice tractorShovel');
for (const id of Object.keys(WAR)) LIST.push({ dir: CAR, src: WAR[id].src || id, as: 'war_' + id, s: 2.05, car: true, war: WAR[id] });
add(NAT, { h: 11 }, 'tree_palm tree_palmBend tree_palmDetailedTall tree_pineTallA tree_pineTallB tree_pineTallC tree_pineTallD tree_tall');
add(NAT, { h: 8 }, 'tree_default tree_oak tree_fat tree_simple tree_thin tree_cone tree_pineRoundA tree_pineRoundC tree_pineDefaultA');
add(NAT, { h: 5 }, 'tree_palmShort cactus_tall statue_obelisk statue_head statue_column');
add(NAT, { h: 2.2 }, 'cactus_short plant_bushLarge plant_bushDetailed log_stackLarge crops_cornStageD tent_detailedClosed');
add(NAT, { h: 0.9 }, 'plant_bush flower_redA flower_yellowA flower_purpleA crop_pumpkin');
add(NAT, { h: 9 }, 'rock_tallA rock_tallC rock_tallE rock_tallH');
add(NAT, { h: 3.4 }, 'rock_largeA rock_largeC rock_largeE');
add(NAT, { h: 6 }, 'mushroom_redTall');
add(RACE, { s: 7 }, 'grandStand grandStandCovered tent:marquee billboard billboardLow overheadLights bannerTowerRed bannerTowerGreen pitsOffice pitsGarage');
add(RACE, { h: 1.0 }, 'pylon barrierRed barrierWhite');
add(RACE, { h: 7 }, 'lightPostModern flagCheckers flagRed flagGreen');
add(GOLF, { h: 15 }, 'windmill castle');
add(HEX, { h: 7 }, 'unit_house unit_houseLarge');
add(HEX, { h: 13 }, 'unit_tower unit_mill');
add(BOAT, { h: 16 }, 'watercraftPack_026:ferry');
add(BOAT, { h: 3 }, 'watercraftPack_005:speedboat');
for (const i of ['001', '003', '012', '019', '021', '023', '025', '028', '029']) add(BOAT, { h: 10 }, `watercraftPack_${i}:boat${i}`);

// Our own colours: the kits' mint-and-peach palette is replaced so that the game has its own look.
const COL = {
  carTire: [38, 36, 42], plastic: [70, 68, 78], window: [120, 158, 178, 4], lightFront: [255, 244, 200, 2], lightBack: [214, 40, 30, 3], lightBlue: [70, 140, 235, 2],
  _defaultMat: [240, 236, 224], woodBark: [118, 78, 54], woodBarkDark: [92, 60, 46], wood: [170, 116, 70], woodDark: [120, 80, 52], woodInner: [222, 186, 136], woodBirch: [226, 218, 200],
  colorRed: [206, 52, 40], colorRedDark: [160, 36, 34], colorYellow: [244, 184, 52], colorPurple: [134, 98, 178], colorTan: [214, 160, 108], colorWhite: [244, 240, 228], corn: [238, 190, 70],
  grey: [206, 202, 196], road: [66, 64, 72], red: [214, 58, 44], glass: [86, 122, 148, 4], white: [244, 240, 228], wall: [232, 216, 186], tankco: [244, 184, 52], pylon: [240, 110, 34], bark: [118, 78, 54],
  sand: [220, 190, 136], net: [200, 200, 200], checkers: [30, 28, 32], green: [96, 140, 70], border: [214, 58, 44], metal: [190, 200, 204], dark: [58, 54, 62], blue: [58, 116, 168], roof: [178, 70, 48], iron: [90, 90, 100],
  Grey_metal_1: [206, 202, 196], Dark_metal: [58, 54, 62], Glass: [120, 158, 178, 4], Red_metal: [206, 52, 40], Green_metal: [72, 132, 104], Wood: [150, 104, 66], Dark_blue_metal: [48, 66, 104], Cloth: [240, 232, 206], Blue_metal: [58, 116, 168], Yellow_metal: [244, 184, 52], Grey_metal_3: [96, 94, 100],
  paintYellow: [255, 0, 0, 1], paintRed: [255, 0, 0, 1], paintGreen: [255, 0, 0, 1], paintBlue: [255, 0, 0, 1], paintWhite: [244, 240, 228],
  leafsGreen: [255, 0, 0, 1], leafsFall: [255, 0, 0, 1], leafsDark: [206, 0, 0, 1], grass: [255, 0, 0, 1], foliage: [255, 0, 0, 1], stone: [255, 0, 0, 1], stoneDark: [205, 0, 0, 1], dirt: [255, 0, 0, 1], dirtDark: [205, 0, 0, 1],
  water: [90, 160, 190],
};
// Hubs of wheels are painted in the kits' yellow or white; on a wheel no colour follows the livery.
const WHEEL = { paintYellow: [240, 190, 70], paintRed: [214, 58, 44] };
// Whole-white liveries take the paint colour as well.
const WHITE_PAINT = new Set(['police', 'tractorPolice', 'ambulance']);

const parts = { wheel_backLeft: 1, wheel_backRight: 2, wheel_frontLeft: 3, wheel_frontRight: 4 };
const chunks = [], meta = {}; let offset = 0;
for (const m of LIST) {
  const text = fs.readFileSync(path.join(ROOT, m.dir, m.src + '.obj'), 'utf8');
  const v = [], tris = []; let mat = '_defaultMat', part = 0;
  for (const raw of text.split('\n')) {
    const t = raw.trim().split(/\s+/);
    if (t[0] === 'v') v.push([+t[1], +t[2], +t[3]]);
    else if (t[0] === 'g') part = m.car ? parts[t[1]] || 0 : 0;
    else if (t[0] === 'usemtl') mat = t[1];
    else if (t[0] === 'f') { const ix = t.slice(1).map((q) => { const n = parseInt(q); return n < 0 ? v.length + n : n - 1; }); for (let i = 2; i < ix.length; i++) tris.push([ix[0], ix[i - 1], ix[i], mat, part]); }
  }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const t of tris) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { const q = v[t[k]][a]; lo[a] = Math.min(lo[a], q); hi[a] = Math.max(hi[a], q); }
  const s = m.s || m.h / (hi[1] - lo[1]);
  let cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, flip = 1;
  // Cars drive toward +z.
  if (m.car) { const z = (p) => { let a = 0, n = 0; for (const t of tris) if (t[4] === p) for (let k = 0; k < 3; k++) { a += v[t[k]][2]; n++; } return a / n; }; if (z(3) < z(1)) flip = -1; }
  const place = (p) => [(p[0] - cx) * s * flip, (p[1] - lo[1]) * s, (p[2] - cz) * s * flip];
  let wars = null;
  if (m.war) { // the body goes up and gets wider, the wheels get bigger and move out, and the rest is welded on
    const W = m.war, box = WHEEL_OF.map((k) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const t of tris) if (t[4] === k) for (let i = 0; i < 3; i++) place(v[t[i]]).forEach((x, n) => { a[n] = Math.min(a[n], x); b[n] = Math.max(b[n], x); }); return { c: a.map((x, i) => (x + b[i]) / 2), r: (b[1] - a[1]) / 2 }; });
    const H = box.map((b, i) => { const [f, , out] = W.wheels[i < 2 ? 0 : 1]; return [b.c[0] + Math.sign(b.c[0]) * out, b.r * f, b.c[2] * W.stretch[2]]; });
    const w = new Weld(); W.build(w, H);
    wars = { H, hub5: w.hub5, hub6: w.hub6, tris: tris.map(([a, b, c, mt, pt]) => [...[a, b, c].map((i) => { const p = place(v[i]); if (!pt) return [p[0] * W.stretch[0], p[1] * W.stretch[1] + W.lift, p[2] * W.stretch[2]]; const [f, wide] = W.wheels[pt < 3 ? 0 : 1], q = box[pt - 1], h = H[pt - 1]; return [h[0] + (p[0] - q.c[0]) * wide, h[1] + (p[1] - q.c[1]) * f, h[2] + (p[2] - q.c[2]) * f]; }), (pt && WHEEL[mt]) || (mt === 'paintWhite' && (WHITE_PAINT.has(m.src) || W.src) ? [255, 0, 0, 1] : COL[mt]), pt]).concat(w.tris) };
    lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (const t of wars.tris) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], t[k][a]); hi[a] = Math.max(hi[a], t[k][a]); }
  }
  const max = wars ? Math.max(...lo.map(Math.abs), ...hi.map(Math.abs)) : Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * s, q = 32000 / max, k1 = wars ? 1 : s;
  const seen = new Map(), verts = [], index = [];
  const hubs = [0, 1, 2, 3].map(() => ({ lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
  for (const [a, b, c, mt, pt] of wars ? wars.tris : tris) {
    const P = wars ? [a, b, c] : [a, b, c].map((i) => place(v[i]));
    const u = P[1].map((x, i) => x - P[0][i]), w = P[2].map((x, i) => x - P[0][i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...n); if (len < 1e-7) continue; n = n.map((x) => Math.round(x / len * 120));
    let col = wars ? mt : (pt && WHEEL[mt]) || COL[mt];
    if (!col) { console.error('no colour for', mt, 'in', m.src); col = [255, 0, 255]; }
    if (mt === 'paintWhite' && WHITE_PAINT.has(m.src)) col = [255, 0, 0, 1];
    for (const p of P) {
      if (pt && !wars) for (let i = 0; i < 3; i++) { hubs[pt - 1].lo[i] = Math.min(hubs[pt - 1].lo[i], p[i]); hubs[pt - 1].hi[i] = Math.max(hubs[pt - 1].hi[i], p[i]); }
      const key = [...p.map((x) => Math.round(x * q)), pt, ...n, col[0], col[1], col[2], col[3] || 0];
      const k = key.join(); let i = seen.get(k);
      if (i === undefined) { i = verts.length; seen.set(k, i); verts.push(key); }
      index.push(i);
    }
  }
  if (verts.length > 65535) throw new Error(m.src + ' has too many vertices');
  const vb = Buffer.alloc(verts.length * 16), ib = Buffer.alloc(index.length * 2 + (index.length % 2 ? 2 : 0));
  verts.forEach((e, i) => { const o = i * 16; vb.writeInt16LE(e[0], o); vb.writeInt16LE(e[1], o + 2); vb.writeInt16LE(e[2], o + 4); vb.writeUInt16LE(e[3], o + 6); vb.writeInt8(e[4], o + 8); vb.writeInt8(e[5], o + 9); vb.writeInt8(e[6], o + 10); vb.writeUInt8(e[7], o + 12); vb.writeUInt8(e[8], o + 13); vb.writeUInt8(e[9], o + 14); vb.writeUInt8(e[10], o + 15); });
  index.forEach((x, i) => ib.writeUInt16LE(x, i * 2));
  const r2 = (x) => Math.round(x * 1000) / 1000;
  meta[m.as] = { v: offset, vn: verts.length, i: offset + vb.length, in: index.length, q: 1 / q, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]].map((x) => r2(x * k1)) };
  if (m.car) meta[m.as].hubs = wars ? [...wars.H, wars.hub5 || [0, 0, 0], wars.hub6 || [0, 0, 0]].map((h) => h.map(r2)) : hubs.map((h) => h.lo.map((x, i) => r2((x + h.hi[i]) / 2))); if (wars) { // the bodywork alone, without what sticks out: dents are measured on it
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const t of wars.tris.slice(0, tris.length)) if (!t[4]) for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], t[k][i]); b[i] = Math.max(b[i], t[k][i]); }
    meta[m.as].size = [b[0] - a[0], b[1], b[2] - a[2]].map(r2); meta[m.as].pipes = m.war.pipes; meta[m.as].tall = r2(hi[1]);
  }
  chunks.push(vb, ib); offset += vb.length + ib.length;
}
fs.writeFileSync('game/assets/models.bin', Buffer.concat(chunks));
fs.writeFileSync('game/assets/models.json', JSON.stringify(meta));
console.log(`${LIST.length} models, ${(offset / 1024).toFixed(0)} KB`);
for (const [n, m] of Object.entries(meta)) console.log(n, m.in / 3, m.size.join(' x '));
