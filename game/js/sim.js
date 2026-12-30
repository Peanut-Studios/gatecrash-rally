// The race. Pure rules: no DOM, no drawing, runs in Node. One step is STEP seconds.
import { T, STEP, FIELD, CARS, PARTS, CLASSES, RIVALS, PAINTS, TRAFFIC } from './data.js';
import { makeRng } from './rng.js';
import { buildTrack, place, project, sample, progress, DS } from './track.js';
import { think } from './driver.js';
import { meet, strike, wrap, Tumble } from './crash.js';

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const carDef = (id) => CARS.find((c) => c.id === id) || CARS[0];
export const HALF = 1.05, LONG = 4.3; // half a car's width, and the length two cars need
const LIGHT = { sedan: 1, suvLuxury: 1.15, truck: 1.5, delivery: 1.4, van: 1.2, garbageTruck: 1.7 }; // what traffic weighs

export class Race {
  // opts: tour, seed, level (0-2), car (id), human (false = the player's seat is driven too), skill (of that driver)
  constructor({ tour, seed = 1, level = 0, car = 'hatchbackSports', human = true, skill = 1, track = null, solo = false, habits = {} }) {
    this.tour = tour; this.level = level; this.cls = CLASSES[level]; this.rng = makeRng(seed);
    this.track = track || buildTrack(tour);
    const tr = this.track;
    for (const c of tr.cells) c.back = 0;
    this.traffic = tr.traffic.map((t) => ({ ...t, on: false, hit: 0, x: 0, y: 0, z: 0, h: 0, px: 0, py: 0, pz: 0, ph: 0, model: TRAFFIC[t.kind] }));
    this.blocks = tr.blocks.map((b) => ({ ...b, hit: 0 }));
    this.gates = tr.gates.map((g) => ({ ...g, through: [], shut: -1 }));
    this.time = -3.4; this.leg = 0; this.cutters = new Map(); this.events = []; this.over = false; this.tick = 0;
    const names = this.rng.pickDistinct(RIVALS, FIELD - 1), order = [];
    const seat = 17; // the player starts in the middle of the pack
    this.cars = [];
    for (let i = 0; i < FIELD; i++) {
      const me = i === seat, def = me ? carDef(car) : this.rng.pick(CARS), row = Math.floor(i / 5), col = i % 5;
      // Rivals from quickest to slowest, shuffled a little on the grid.
      const c = {
        i, me, human: me && human, name: me ? 'You' : names.pop(), def, paint: me ? def.paint : this.rng.pick(PAINTS), stripe: me ? def.stripe : this.rng.pick(['#fff1d6', '#2a2730', '#f3b62c', '#e8472b']), number: me ? 1 : 2 + i,
        mods: { motor: 0, tyres: 0, tank: 0, ram: 0, tow: 0, springs: 0 },
        path: tr.P, s: 118 - row * 11.5 - (col % 2) * 4.5, d: (col - 2) * 4.6, th: 0, v: 0, y: 0, vy: 0, dv: 0, air: false, airT: 0, trick: 0, trickOk: false,
        drift: 0, charge: 0, body: 0, steer: 0, kickT: 0, kickN: 0, nitro: 0, burning: false, draft: 0, spinT: 0, safeT: 0, om: 0, dmg: 0, dent: new Float32Array(8), wrecked: false, tum: null, lost: 0, shed: 0, hitBy: -1, hitT: -9, hurtT: -9, hurtN: 0, shock: 0, loose: 0, knockT: -9, stuckT: 0, off: 0, cut: false, rock: 0, rockV: 0, nod: 0, nodV: 0, fallT: 0, rough: false, slick: false,
        in: { steer: 0, gas: 0, brake: 0, drift: false, nitro: false }, was: false, gasT: 0,
        alive: true, outT: -1, rank: i + 1, prog: 0, gate: 0, near: new Set(), hidden: false,
        x: 0, z: 0, h: 0, px: 0, py: 0, pz: 0, ph: 0, pitch: 0, slip: 0, wheel: 0, part: '', hop: 0, towed: 0, tierWas: 0, lastFork: null, fork: null, bx: null, o: null, short: 0, late: 0, rx: undefined, ry: undefined, rz: undefined,
        ai: { skill: me ? skill : 0, lane: this.rng.next() * 2 - 1, t: this.rng.next(), fork: -1, cut: false, err: 0, rage: 0, seed: this.rng.next(), taste: 0.3 + this.rng.next(), took: false },
        log: { rough: 0, hits: 0, smash: 0, flips: 0, slides: 0, burnt: 0, spins: 0, cuts: 0, cells: 0, near: 0, top: 0, wrecks: 0, offs: 0, hurt: 0, worst: 0 },
      };
      if (c.def.perk === 'start') c.nitro = 30;
      this.cars.push(c); order.push(c);
    }
    this.player = this.cars[seat]; this.player.ai.habits = habits;
    if (solo) { this.cars = [this.player]; this.player.i = 0; }
    // Every rival has a pace of its own, evenly spread, so each gate has somebody it can catch.
    const rv = this.cars.filter((c) => !c.me), rank = this.rng.pickDistinct(rv.map((_, i) => i), rv.length);
    rv.forEach((c, i) => { c.ai.skill = rank[i] / (rv.length - 1); });
    this.pose(true); this.ranks();
  }

  say(t, c, o) { this.events.push({ t, i: c ? c.i : -1, x: c ? c.x : 0, y: c ? c.y : 0, z: c ? c.z : 0, me: !!(c && c.me), ...o }); }

  // ------------------------------------------------------------ one step
  step(input) {
    const dt = STEP; this.tick++;
    for (const c of this.cars) { c.px = c.x; c.py = c.y; c.pz = c.z; c.ph = c.h; }
    for (const t of this.traffic) if (t.on) { t.px = t.x; t.py = t.y; t.pz = t.z; t.ph = t.h; }
    const before = this.time; this.time += dt;
    for (const n of [3, 2, 1]) if (before < -n && this.time >= -n) this.say('count', null, { n });
    if (before < 0 && this.time >= 0) { this.say('go'); this.launch(); }
    if (input) Object.assign(this.player.in, input);
    const me = this.player; me.gasT = me.in.gas > 0.5 ? me.gasT + dt : 0;
    if (this.time < 0) { this.pose(); return; }
    for (const c of this.cars) {
      if (!c.alive) { if (c.tum) this.roll(c, dt); else this.coast(c, dt); continue; }
      if (c.off > 0) { this.offRoad(c, dt); continue; }
      if (!c.human && (this.tick + c.i) % 4 === 0) think(c, this, dt * 4);
      this.drive(c, dt);
    }
    this.moveTraffic(dt);
    this.contacts(dt);
    this.pose();
    if (this.tick % 6 === 0) this.ranks();
    this.checkGates();
  }

  launch() {
    const me = this.player;
    for (const c of this.cars) {
      if (c.human) { if (me.gasT > 0.05 && me.gasT < 0.75) { this.kick(c, 2); this.say('launch', c); } else if (me.gasT > 1.6) this.say('bog', c); } else if (this.rng.next() < 0.2 + this.cls.smart * 0.3) this.kick(c, 1);
    }
  }
  kick(c, n) { c.kickT = Math.max(c.kickT, T.kick[n]); c.kickN = n; c.v += T.kickPush[n]; }
  tank(c) { return T.tank * (1 + c.mods.tank * 0.25 + (c.def.perk === 'tank' ? 0.4 : 0)); }
  fill(c, n) { c.nitro = Math.min(this.tank(c), c.nitro + n); }
  top(c) {
    let t = T.top * c.def.top * (1 + c.mods.motor * 0.022);
    if (!c.human && !c.me) t *= c.ai.pace || this.cls.pace;
    return t;
  }

  drive(c, dt) {
    const p = c.path, I = c.in;
    if (c.fallT > 0) { // in the ditch: back on the road, slowly
      c.fallT -= dt; if (c.fallT <= 0) { c.s = p.gap[1] + 6; c.d = 0; c.th = 0; c.v = 24; c.safeT = 1.5; c.hidden = false; c.air = false; c.y = sample(p, c.s, 'y'); c.vy = 0; c.dv = 0; c.cut = true; this.say('back', c); }
      return;
    }
    const f = clamp(c.s / DS, 0, p.n - 1.001), i = f | 0, u = f - i;
    const k = p.k[i] + (p.k[i + 1] - p.k[i]) * u, g = p.g[i] + (p.g[i + 1] - p.g[i]) * u, yr = p.y[i] + (p.y[i + 1] - p.y[i]) * u;
    const mid = (q) => q[i] + (q[i + 1] - q[i]) * u, wl = mid(p.wl), wr = mid(p.wr), sl = mid(p.sl), sr = mid(p.sr), snow = this.track.legs[p.leg[i]].B.slippery;
    c.kickT = Math.max(0, c.kickT - dt); c.safeT = Math.max(0, c.safeT - dt);
    this.yawFree(c, dt); c.shock = Math.max(0, c.shock - dt); c.loose = Math.max(0, c.loose - dt * (c.rough ? 0.5 : 1)); c.rockV += (-70 * c.rock - 14 * c.rockV) * dt; c.rock += c.rockV * dt; c.nodV += (-90 * c.nod - 16 * c.nodV) * dt; c.nod += c.nodV * dt;
    const spin = c.spinT > 0, tough = c.def.perk;

    // Surface
    const over = c.d > 0 ? c.d - wr : -c.d - wl;
    c.rough = !c.air && over > 0.3;
    const grassy = 1 - (1 - this.cls.rough) * (tough === 'rough' ? 0.3 : tough === 'fragile' ? 1.25 : 1) * Math.pow(0.62, c.mods.springs);
    let grip = c.def.grip * (1 + c.mods.tyres * 0.07) * (snow ? 0.94 : 1) * (c.me ? T.own : 1), topK = 1;
    const under = T.surface[p.kind]; if (under) { const soft = (tough === 'rough' ? 0.2 : 1) * Math.pow(0.6, c.mods.springs); topK *= 1 - (1 - under[0]) * soft; grip *= 1 - (1 - under[1]) * soft; }
    if (c.rough) { topK *= grassy; grip *= 0.86; c.log.rough += dt; }
    if (c.slick && !c.air) grip *= 0.42;
    if (c.loose > 0) grip *= 0.6; // the tyres have let go
    const worn = clamp((c.dmg - 30) / 70, 0, 1); topK *= 1 - T.worn * worn; grip *= 1 - 0.1 * worn;

    // Steering. Keys move the wheel quickly but not at once; a pad's stick goes through the same wheel.
    const want = spin ? 0 : clamp(I.steer, -1, 1), rate = (want === 0 || Math.sign(want) !== Math.sign(c.steer) ? 11 : 6.5) * dt;
    c.steer += clamp(want - c.steer, -rate, rate);
    const press = I.drift && !c.was; c.was = I.drift;
    if (press && c.air && !c.trick) { const left = this.airLeft(c); if (left > 0.16) { c.trick = 0.001; this.say('trick', c); } }
    if (press && !c.air && !spin && c.v > 18) { c.vy += 3.4; c.y += 0.02; c.hop = 0.14; this.say('hop', c); }
    c.hop = Math.max(0, (c.hop || 0) - dt);
    if (I.drift && !c.drift && !spin && Math.abs(c.steer) > 0.25 && c.v > 20 && (!c.air || c.hop > 0)) { c.drift = Math.sign(c.steer); c.charge = 0; }
    let yaw;
    if (c.drift) {
      const m = c.steer * c.drift, eff = 0.62 + 0.38 * m;
      yaw = c.drift * eff * Math.min(T.yawSlide, T.slide * grip / Math.max(c.v, 12));
      c.charge += dt * (0.62 + 0.5 * Math.max(0, m)) * (1 + c.mods.tyres * 0.12) * (tough === 'slide' ? 1.3 : 1) * (c.rough ? 0 : 1);
      const n = this.tier(c); if (n > (c.tierWas || 0)) this.say('tier', c, { n }); c.tierWas = n;
      if (!I.drift || spin || c.v < 16) this.endDrift(c, !I.drift && !spin && c.v >= 16);
    } else yaw = c.steer * Math.min(T.yaw, T.grip * grip / Math.max(c.v, 12)) * clamp(c.v / 9, 0, 1);
    if (c.air && c.airT > 0.12) yaw *= 0.4;
    if (!spin) yaw += clamp((c.dent[2] + c.dent[1] * 0.6 + c.dent[3] * 0.4 - c.dent[6] - c.dent[7] * 0.6 - c.dent[5] * 0.4), -1, 1) * T.pull * worn * clamp(c.v / 30, 0, 1); // a bent wheel pulls to its side
    // The nose and the way the car really goes: th is the way it goes, measured from the road.
    const ds = c.v * Math.cos(c.th) / Math.max(0.35, 1 - k * c.d) * dt;
    // Rivals get help with steering: the road takes part of a bend, and the car straightens by itself. The player's car goes where the wheel points it, and nowhere else.
    const hold = c.me || c.air && c.airT > 0.12 ? 0 : T.follow;
    const aim = !c.me && p === this.track.P && !c.air ? this.leadIn(c, want) : null, pull = aim ? aim.pull : 0;
    c.th += yaw * dt + (c.me ? sample(p, c.s + ds, 'h') - sample(p, c.s, 'h') : -k * ds * (1 - hold * (1 - pull)));
    if (c.me) { /* no help */ } else if (!c.drift && Math.abs(want) < 0.08) c.th -= (c.th - (aim ? aim.th * pull : 0)) * (1.5 + 2 * pull) * dt; // hands off: the car settles along the road
    else if (pull && !c.drift) c.th += clamp(aim.th - c.th, -0.5, 0.5) * aim.firm * pull * dt;
    c.th = clamp(c.th, -1.15, 1.15);

    // Speed
    if (I.nitro && !c.burning && c.nitro >= T.minBurn && !spin) { c.burning = true; this.say('burn', c); }
    if (c.burning) { const q = Math.min(c.nitro, T.burn * dt); c.nitro -= q; c.log.burnt += q; if (!I.nitro || c.nitro <= 0 || spin) c.burning = false; }
    const tow = c.draft * T.draftTop * (1 + c.mods.tow * 0.3 + (tough === 'draft' ? 0.3 : 0));
    const top = this.top(c) * topK * (1 + tow + (c.kickT > 0 ? T.kickTop * (0.7 + c.kickN * 0.1) : 0) + (c.burning ? T.nitroTop : 0)) * (c.drift ? 0.97 : 1);
    const go = spin ? 0 : I.gas;
    if (c.v < top) c.v += (T.accel * c.def.accel * go * (1 - (c.v / top) ** 3) + (c.burning ? T.nitroAccel : 0) + (c.kickT > 0 ? 14 : 0)) * dt * (c.air ? 0.35 : 1);
    else c.v -= Math.min(c.v - top, ((c.v - top) * 1.5 + 3 + (c.rough ? T.roughDrag : 0)) * dt);
    if (!go && !c.air) c.v -= T.drag * dt;
    if (I.brake && !c.air) c.v -= T.brake * dt;
    if (!c.air) c.v -= g * 11 * dt;
    if (!c.air) c.v -= 17 * Math.abs(Math.sin(c.slip)) * dt; // tyres going sideways
    if (!c.drift && !c.air) c.v -= Math.abs(c.steer) * Math.max(0, c.v - 34) * 0.05 * dt;
    c.v = Math.max(0, c.v); c.log.top = Math.max(c.log.top, c.v);

    // Move
    c.s += ds; c.d += c.v * Math.sin(c.th) * dt + c.dv * dt; c.dv -= c.dv * Math.min(1, (c.loose > 0 ? c.rough ? T.skidGrass : T.skid : 4.5) * dt);
    this.walls(c, wl, wr, sl, sr, dt); if (!c.alive) return;

    // Height: roads fall away, ramps throw you
    const pitch = g; let ground = yr;
    if (c.path.gap && c.s > p.gap[0] && c.s < p.gap[1]) ground = yr - 14;
    const ramp = this.rampAt(c, yr), climb = ramp ? ramp.h / ramp.len : 0; if (ramp) ground = yr + (c.s - ramp.s) * climb;
    if (c.ramp && !ramp && c.s >= c.ramp.s + c.ramp.len && c.ramp.path === p && !c.air) { // off the lip
      c.y = Math.max(c.y, yr + c.ramp.h); c.vy = (g + T.ramp) * c.v * Math.cos(c.th); c.air = true; c.airT = 0; if (c.drift) this.endDrift(c, true); this.say('jump', c); }
    c.ramp = ramp;
    c.vy -= T.gravity * dt; c.y += c.vy * dt;
    const onRoad = c.y <= ground + 0.001;
    if (onRoad) {
      if (c.air) this.land(c);
      c.y = ground; c.vy = (g + climb) * c.v * Math.cos(c.th); c.air = false; c.airT = 0;
      if (ground < yr - 5) { c.fallT = 1.25; c.hidden = true; c.drift = 0; c.burning = false; this.say('ditch', c); c.log.hits++; }
    } else { c.air = c.y > ground + 0.12 || c.air; if (c.air) c.airT += dt; }
    if (c.trick) c.trick += dt;
    c.pitch += ((c.air ? clamp(c.vy / Math.max(20, c.v), -0.5, 0.5) : pitch + climb) - c.pitch) * Math.min(1, 10 * dt);

    // The body leans and slides: only for the eye
    const lean = c.drift ? c.drift * (0.34 + 0.2 * c.steer * c.drift) : c.steer * 0.07;
    c.body += (lean - c.body) * Math.min(1, 9 * dt); c.wheel += c.v * dt / 0.45;

    this.objects(c, ds); if (!c.alive) return;
    this.changePath(c); this.unstick(c, dt);
  }

  // The ramp under a car. Whoever comes at its side is held off by it instead of being lifted on top.
  rampAt(c, yr) {
    for (const r of this.track.ramps) if (r.path === c.path && c.s >= r.s && c.s < r.s + r.len) {
      const e = c.d - r.d; if (Math.abs(e) >= r.w + 0.5) return null;
      if (c.ramp !== r && c.y < yr + (c.s - r.s) / r.len * r.h - 0.8) { c.d = r.d + Math.sign(e || 1) * (r.w + 0.5); c.th *= 0.4; return null; }
      return r;
    }
    return null;
  }
  // Seconds until the wheels touch the road again, if it goes on as it does here.
  airLeft(c) { const g = sample(c.path, c.s, 'g') * c.v, up = c.vy - g, h = Math.max(0, c.y - sample(c.path, c.s, 'y')); return (up + Math.sqrt(Math.max(0, up * up + 2 * T.gravity * h))) / T.gravity; }
  // Which rivals go for a short cut: a few, drawn anew for every one. Dirt lovers more often, fragile cars and whoever took the last one less.
  takers(f) {
    let set = this.cutters.get(f); if (set) return set; this.cutters.set(f, set = new Set());
    const pool = this.cars.filter((c) => c.alive && !c.me).map((c) => ({ c, w: c.ai.taste * (c.def.perk === 'rough' ? 2.2 : c.def.perk === 'fragile' ? 0.5 : 1) * (1 + c.mods.springs * 0.5) * (c.ai.took ? 0.15 : 1) * (f.path.gap && c.ai.skill < 0.3 ? 0.1 : 1) })), n = Math.min(T.cutMost, Math.round(pool.length * (T.cutFew + (T.cutMany - T.cutFew) * this.rng.next())));
    for (const p of pool) p.c.ai.took = false;
    for (let k = 0; k < n && pool.length; k++) { let x = this.rng.next() * pool.reduce((a, p) => a + p.w, 0), i = 0; while (i < pool.length - 1 && (x -= pool[i].w) > 0) i++; const c = pool.splice(i, 1)[0].c; set.add(c.i); c.ai.took = true; }
    return set;
  }
  leadIn(c, want) {
    if (!c.ai.cut) return null; // rivals that stay on the big road are not drawn in
    for (const f of this.track.forks) if (c.s >= f.lead.s && c.s < f.sS + 9) {
      const L = f.lead, i = clamp(Math.round((c.s - L.s) / DS), 0, L.d.length - 1), x = (c.d - L.d[i]) * f.side, turn = want * f.side; if (turn < -0.2 || x < -f.w - 1) return null;
      const lane = turn > 0.2 ? 1 : clamp((x + f.w * 0.6) / (f.w * 0.6), 0, 1); if (!lane) return null;
      const o = this.aimed || (this.aimed = {}); o.th = clamp(L.h[i] - clamp(x, -4, 4) * 0.03 * f.side, -0.9, 0.9); o.pull = lane; o.firm = 1.1 + 4 * clamp(x / f.w + 0.2, 0, 1); return o;
    }
    return null;
  }
  tier(c) { return c.charge >= T.tiers[2] ? 3 : c.charge >= T.tiers[1] ? 2 : c.charge >= T.tiers[0] ? 1 : 0; }
  endDrift(c, good) {
    const n = this.tier(c);
    if (good && !n && c.me && c.charge > 0.2) this.say('early', c);
    if (good && n) { this.kick(c, n); this.fill(c, T.tierNitro[n]); c.log.slides++; this.say('kick', c, { n }); }
    c.drift = 0; c.charge = 0; c.tierWas = 0;
  }
  land(c) {
    const hard = c.airT > 0.3;
    if (c.trick) {
      if (c.trick > T.trickTime) { this.kick(c, 2); this.fill(c, T.trick * (1 + c.mods.springs * 0.4)); this.say('tricked', c); } else { c.v *= 0.86; this.say('stumble', c); }
      c.trick = 0;
    } else if (hard) c.v *= 1 - 0.05 * Math.pow(0.5, c.mods.springs);
    if (hard) this.say('land', c);
  }
  walls(c, wl, wr, sl, sr, dt) {
    const w = c.def.hw, fence = this.fenced(c), hi = wr + sr - w, lo = -(wl + sl - w);
    if (c.d <= hi && c.d >= lo) return;
    const out = c.d > hi ? 1 : -1, hit = Math.max(0, Math.sin(c.th) * out * c.v + c.dv * out), knocked = this.time < c.knockT;
    const o = this.cars[c.hitBy], far = o && (o.me || c.me && o.ai.rage > 0.5) ? 1 : T.overRival; // rivals knock about all race long: a knock that nobody meant takes more
    if (knocked && hit > T.over * far && c.dv * out > T.overShove * far && c.safeT <= 0 && this.open(c)) { this.goOver(c, out); return; }
    c.d = out > 0 ? hi : lo; c.th = out * Math.min(0, -Math.abs(c.th) * 0.35 - 0.015); c.dv = -out * Math.min(6, hit * 0.25);
    // Open country has a fence, not a wall: it gives, slows a car a little and never spins it.
    if (fence) { if (hit > 7) { c.v *= 1 - Math.min(0.12, hit * 0.005); if (c.drift && hit > 13) this.endDrift(c, false); c.log.hits++; this.say('fence', c, { hit, side: out }); this.hurt(c, (hit - 5) * (knocked ? 0.8 : 0.55) * T.fence, out > 0 ? 1 : 7); } else { c.v = Math.max(0, c.v - 6 * dt); if (this.tick % 12 === c.i % 12) this.say('scrape', c, { side: out }); } return; }
    if (hit > 7) { c.v *= 1 - Math.min(0.35, hit * 0.011); if (c.drift && hit > 13) this.endDrift(c, false); c.log.hits++; this.say('wall', c, { hit, side: out }); c.om -= out * Math.min(5, (hit - 7) * 0.16); this.hurt(c, (hit - 5) * (knocked ? 0.8 : 0.55), out > 0 ? 1 : 7); if (!c.alive) return; } else { c.v = Math.max(0, c.v - 15 * dt); if (this.tick % 12 === c.i % 12) this.say('scrape', c, { side: out }); }
  }

  fenced(c) { const p = c.path, i = clamp(Math.round(c.s / DS), 0, p.n - 1); return !p.flag[i] && this.track.legs[p.leg[i]].B.edge === 'post'; }
  // Boxed in and going nowhere with the gas down: back in the nearest gap, at a crawl, no further along than before.
  unstick(c, dt) {
    c.stuckT = c.v < 5 && c.in.gas && !c.air && this.time > 3 ? c.stuckT + dt : 0; if (c.stuckT < T.stuck) return; c.stuckT = 0;
    const p = c.path, w = Math.min(sample(p, c.s, 'wl'), sample(p, c.s, 'wr')) - 1.6, free = (d) => { let near = 99; const see = (s, e) => { const x = s - c.s; if (x > -4 && x < 16) near = Math.min(near, Math.abs(e - d)); }; for (const o of this.cars) if (o !== c && o.path === p && !o.hidden && (o.alive || o.tum)) see(o.s, o.d); for (const t of this.traffic) if (t.on && p === this.track.P) t.tum ? see(t.tum.s, t.tum.d) : see(t.s, t.d); for (const b of this.blocks) if (b.path === p && !b.hit) see(b.s, b.d); return near; };
    let best = c.d, room = -1; for (let k = 0; k <= 12; k++) { const d = -w + 2 * w * k / 12, q = Math.min(free(d), 4) - Math.abs(d - c.d) * 0.02; if (q > room) { room = q; best = d; } }
    Object.assign(c, { d: best, th: 0, dv: 0, om: 0, slip: 0, spinT: 0, v: 14, safeT: 2, loose: 0, cut: true }); this.say('back', c, { stuck: 1 });
  }
  // Can a car leave the road here? Not through a tunnel wall, not on a short cut, and not on a gate's doorstep.
  open(c) {
    const p = c.path, i = clamp(Math.round(c.s / DS), 0, p.n - 1); if (p.kind || p.flag[i] & 1) return false;
    return !this.track.gates.some((g) => c.s > g.s - 60 && c.s < g.s + 40) && !this.track.forks.some((f) => c.s > f.sS - 30 && c.s < f.sM + 30);
  }
  // Knocked over the edge: the car goes down the bank, takes a beating, and is put back on the road if it still runs.
  goOver(c, side) {
    const by = this.time - c.hitT < 2.5 ? this.cars[c.hitBy] : null, i = clamp(Math.round(c.s / DS), 0, c.path.n - 1); c.side = side; c.log.hits++;
    if (by && by !== c && by.alive) { by.log.offs++; this.fill(by, T.offFill); }
    this.say('over', c, { by: by && by !== c ? by.i : -1, side });
    c.edge = side > 0 ? c.path.wr[i] + c.path.sr[i] : c.path.wl[i] + c.path.sl[i]; c.dmg += T.offDmg; c.log.hurt += T.offDmg; c.log.worst = Math.max(c.log.worst, c.dmg); for (const k of side > 0 ? [1, 2, 3] : [5, 6, 7]) c.dent[k] = Math.min(1, c.dent[k] + 0.45);
    if (c.dmg >= 100) this.wreck(c, by); else { if (c.drift) this.endDrift(c, false); this.throwCar(c, 0.6); c.off = T.offTime; }
    const t = c.tum, B = this.track.legs[c.path.leg[i]].B; t.edge = c.edge * side; t.room = B.houses || B.towers ? 3 : 200; // in a town it is the house front that stops it
    t.vy = Math.min(t.vy, 5);
  }
  // Into the sea: a splash, and the water holds it
  sink(c, t, dt) { if (!t.edge || !this.water) return; const q = place(t.path, clamp(t.s, 0, t.path.len - 1), t.d, this.tmp2 || (this.tmp2 = {})), w = this.water(q.x, q.z); if (w === null || t.y > w + 0.3) return; if (!t.wet) { t.wet = 1; this.say('splash', c, { y: w }); } const k = 1 - Math.min(1, 3.5 * dt); t.vx *= k; t.vz *= k; t.vy *= k; t.vy += 22 * dt; t.wx *= k; t.wy *= k; t.wz *= k; }
  offRoad(c, dt) {
    const t = c.tum, p = c.path; this.tumble(t, c.gate, dt); this.sink(c, t, dt); if (t.hard > 4) this.say('slam', c, { hit: t.hard }); c.s = clamp(t.s, 0, p.len - 1); c.d = t.d; c.off -= dt; if (c.off > 0) return;
    c.off = 0; c.tum = null; const i = clamp(Math.round(c.s / DS), 0, p.n - 1);
    Object.assign(c, { d: c.side ? c.side * ((c.side > 0 ? p.wr[i] : p.wl[i]) - 1.6) : clamp(t.d, 1.6 - p.wl[i], p.wr[i] - 1.6), th: 0, v: 26, dv: 0, om: 0, slip: 0, body: 0, y: p.y[i], vy: 0, rock: 0, rockV: 0, nod: 0, nodV: 0, loose: 0, shock: 0, safeT: 3, cut: true }); this.say('back', c);
  }

  objects(c, ds) {
    const tr = this.track, p = c.path, s0 = c.s - ds;
    c.slick = false;
    for (const q of tr.slicks) if (q.path === p && Math.abs(c.s - q.s) < q.len / 2 && Math.abs(c.d - q.d) < q.w) c.slick = true;
    for (const q of tr.cells) if (q.path === p && this.time > q.back && Math.abs(q.s - c.s) < 2.2 && Math.abs(q.d - c.d) < 1.9 && Math.abs(c.y - sample(p, c.s, 'y') - q.air) < 2.6) { q.back = this.time + 1.6; this.fill(c, T.cell); c.log.cells++; this.say('cell', c, { cell: q.i }); }
    for (const b of this.blocks) if (b.path === p && !b.hit && Math.abs(b.s - c.s) < 26) {
      const a = b.s - c.s, e = b.d - c.d;
      if (Math.abs(a) < b.r + 1.9 && Math.abs(e) < b.r + HALF && c.y - sample(p, c.s, 'y') < 1.8) {
        if (b.solid && !(c.burning && c.mods.ram > 1)) { c.d = b.d - Math.sign(e || 1) * (b.r + HALF); c.dv = -Math.sign(e || 1) * 7; const v = c.v; c.v *= Math.abs(e) < b.r * 0.6 ? 0.45 : 0.72; c.log.hits++; this.say('crash', c); if (c.drift) this.endDrift(c, false); c.om -= Math.sign(e || 1) * (v - c.v) * 0.16; this.hurt(c, (v - c.v) * 0.55, e > 0 ? 1 : 7); if (!c.alive) return; } else { b.hit = this.time; b.hv = c.v; b.hd = c.th; c.v *= b.r > 1 ? 0.9 : 0.97; this.say('crate', c, { r: b.r }); }
      } else if (a < 0 && s0 < b.s && Math.abs(e) < b.r + 2.4) this.nearMiss(c);
    }
    if (p === tr.P) for (const t of this.traffic) if (t.on && !t.hit && Math.abs(t.s - c.s) < 12) {
      const a = t.s - c.s, e = t.d - c.d;
      if (c.y - t.y < 2 && this.hitTraffic(c, t)) { if (!c.alive) return; } else if (a < 0 && a > -5 && Math.abs(e) < 3.7 && !c.near.has(t)) { c.near.add(t); this.nearMiss(c); }
    }
    if (p === tr.P) for (const q of tr.parts) if (s0 < q.s && c.s >= q.s) {
      const w = sample(p, c.s, 'wr'), lane = c.d < -w / 3 ? 0 : c.d > w / 3 ? 2 : 1, part = PARTS[q.pick[lane]];
      c.mods[part.id]++; c.part = part.id; if (part.id === 'tank') this.fill(c, 40); if (c.def.perk === 'start') this.fill(c, 30);
      this.say('part', c, { part: part.id, lane });
    }
  }
  nearMiss(c) { if (this.time - Math.max(c.hitT, c.hurtT) < 1.2) return; // no close call in the middle of a crash
    this.fill(c, T.nearMiss * (c.def.perk === 'near' ? 2 : 1)); c.log.near++; this.say('near', c); }

  changePath(c) {
    const tr = this.track;
    if (c.path === tr.P) {
      for (const f of tr.forks) if (c.s >= f.sS && c.s < f.sS + 9 && c.lastFork !== f) {
        c.lastFork = f; const edge = Math.abs(f.dS) - f.w - 0.7, x = c.d * f.side;
        if (x > edge) {
          if (x < edge + 0.7) { this.say('crash', c); c.v *= 0.75; c.log.hits++; }
          const o = place(tr.P, c.s, c.d, {}), q = project(f.path, o.x, o.z, 2), hb = sample(f.path, clamp(q.s, 0, f.path.len), 'h');
          c.th += hb - o.h; c.path = f.path; c.s = clamp(q.s, -6, 20); c.d = q.d; c.fork = f; c.log.cuts++; this.say('fork', c);
        } else if (x > edge - 0.7) { this.say('crash', c); c.v *= 0.75; c.d = f.side * (edge - 0.7); c.log.hits++; }
      }
    } else if (c.s >= c.path.len - 0.01) {
      const f = c.fork, o = place(c.path, c.s, c.d, {}), q = project(tr.P, o.x, o.z, f.sM);
      c.th += sample(tr.P, q.s, 'h') - o.h; c.path = tr.P; c.s = q.s; c.d = q.d; c.fork = null;
    }
  }

  // Cars that did not make the gate: roll to a stop, or into the shutter.
  coast(c, dt) {
    if (c.hidden) return;
    const G = this.track.P, g = this.gates[c.gate]; c.outT += dt; c.burning = false; c.drift = 0; c.kickT = 0; c.body *= 0.97;
    if (c.path !== G) { c.v = Math.max(0, c.v - 40 * dt); c.s = Math.min(c.path.len - 1, c.s + c.v * dt); } else {
      const room = g.s - 3 - c.s; const hold = c.v * c.v / (2 * Math.max(2, room)); c.v = Math.max(0, c.v - clamp(hold * 0.8, 10, 34) * dt); c.s += c.v * dt; c.d += c.v * Math.sin(c.th) * dt; c.th *= 1 - 2 * dt;
      if (c.s > g.s - 3) { c.s = g.s - 3; if (c.v > 5) { this.say('shutter', c); this.throwCar(c, 0.6); return; } c.v = 0; }
    }
    c.y = Math.max(sample(c.path, c.s, 'y'), c.y - 14 * dt);
    if (c.outT > 6) c.hidden = true;
  }

  moveTraffic(dt) {
    const lead = this.leadS || 0, tail = this.tailS || 0;
    for (const t of this.traffic) {
      if (!t.on) { if (t.s - lead < 420 && t.s > lead - 50 && !t.gone) { t.on = true; t.fresh = true; } else continue; }
      if (t.hit) { this.tumble(t.tum, t.leg, dt); if (this.time - t.hit > 9 && tail - t.tum.s > 60) { t.on = false; t.gone = true; } continue; }
      const end = this.gates[t.leg].s - 150, w = sample(this.track.P, t.s, 'wr');
      if (t.s > end - 120) { t.v = Math.max(0, t.v - 9 * dt); t.d += (Math.sign(t.d || 1) * (w + 2.2) - t.d) * 0.9 * dt; }
      t.s += t.v * dt; if (t.s < tail - 80) { t.on = false; t.gone = true; }
    }
  }

  contacts(dt) {
    const L = this.cars;
    for (const c of L) c.towed = 0;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive || a.fallT > 0 || a.off > 0) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.path !== a.path || b.fallT > 0 || b.off > 0) continue;
        const ds = b.s - a.s; if (ds > 40 || ds < -40) continue;
        const dd = b.d - a.d, rear = ds > 0 ? a : b, gap = Math.abs(ds);
        const far = T.draftFar * (1 + rear.mods.tow * 0.3 + (rear.def.perk === 'draft' ? 0.35 : 0));
        if (gap > T.draftNear && gap < far && Math.abs(dd) < T.draftSide && rear.v > 26 && !rear.air) rear.towed = Math.max(rear.towed, 1);
        if (gap < 5.6 && Math.abs(dd) < 5.6 && Math.abs(a.y - b.y) < 1.7) { this.bump(a, b); if (!a.alive || a.off > 0) break; }
      }
    }
    const loose = this.loose || (this.loose = []); loose.length = 0; for (const o of L) if (o.tum && !o.hidden && !o.tum.edge) loose.push(o.tum); for (const t of this.traffic) if (t.on && t.tum) loose.push(t.tum);
    if (loose.length) for (const c of L) if (c.fallT <= 0 && !(c.off > 0)) for (const t of loose) if (c.alive && !(t.by === c.i && this.time < t.free)) this.hitLoose(c, t);
    for (const c of L) if (c.alive) { const was = c.draft; c.draft = clamp(c.draft + (c.towed ? 1.7 : -1.3) * dt, 0, 1); if (c.towed && c.draft > 0.5) this.fill(c, T.draftFill * (1 + c.mods.tow * 0.3) * dt); if (was < 0.5 && c.draft >= 0.5) this.say('tow', c); }
  }
  weight(c) { return Math.pow(c.def.mass, T.massPower) * (1 + c.mods.ram * 0.3 + (c.def.perk === 'ram' ? 0.5 : 0)); }

  // ------------------------------------------------------------ crashes
  // A car as a flat box on the road. A burning car hits as if it were heavier.
  box(c) {
    const b = c.bx || (c.bx = {}), im = 1 / (this.weight(c) * (c.burning ? T.burnMass : 1));
    b.s = c.s; b.d = c.d; b.phi = c.th + c.body + c.slip; b.hl = c.def.hl; b.hw = c.def.hw; b.vs = c.v * Math.cos(c.th); b.vd = c.v * Math.sin(c.th) + c.dv; b.om = c.om; b.im = im; b.ii = im * 3 / (b.hl * b.hl + b.hw * b.hw);
    b.vs0 = b.vs; b.vd0 = b.vd; b.om0 = b.om; return b;
  }
  // Give a car what the hit did to it. Returns the change of speed it felt.
  // Part of a shove turns the way the car is really going, so somebody has to steer to get it back; the rest scrubs off on the tyres.
  take(c, b, turn = 1) {
    const x = b.vs - b.vs0, y = b.vd - b.vd0, w = (b.om - b.om0) * turn * (c.burning ? 0.2 : c.safeT > 0 ? 0.3 : 1) * (c.def.perk === 'tough' ? 0.5 : 1) * Math.pow(0.75, c.mods.ram);
    const vs = b.vs, vd = b.vd, f = Math.hypot(x, y); c.th = clamp(c.th + T.veer * y / Math.max(c.v, 25), -0.7, 0.7); c.v = Math.max(0, vs / Math.cos(c.th)); c.dv = clamp(vd - c.v * Math.sin(c.th), -T.shove, T.shove); c.om = clamp(c.om + w, -T.spinKick, T.spinKick);
    if (Math.abs(y) > T.loose) { c.loose = Math.max(c.loose, Math.min(T.looseMost, Math.abs(y) * T.looseTime)); c.knockT = this.time + c.loose + 0.7; } // a real side hit breaks the grip: the car slides on
    if (f > 3) { c.rockV = clamp(c.rockV + y * 0.45, -6, 6); c.nodV = clamp(c.nodV + x * 0.22, -4, 4); } // the body leans with the hit and comes back once: only for the eye
    if (f > 1) c.shock = Math.max(c.shock, Math.min(T.shockMost, f * T.shock)); // whoever drives it needs a moment
    return f;
  }
  // Which of the eight sides of a car a point is on: 0 front, 2 right, 4 back, 6 left
  side(b, k) { const x = k.px - b.s, y = k.py - b.d, c = Math.cos(b.phi), s = Math.sin(b.phi); return Math.round(Math.atan2((y * c - x * s) / b.hw, (x * c + y * s) / b.hl) / (Math.PI / 4)) & 7; }

  bump(a, b) {
    const A = this.box(a), B = this.box(b), k = meet(A, B); if (!k) return;
    // Whoever drives in with the nose hits with the engine behind it, the other one takes it side or tail on: the nose carries through.
    const noseIn = (q) => { const z = this.side(q, k), c = Math.cos(q.phi), e = Math.sin(q.phi); return (z < 2 || z === 7) && ((q.vs - (q === A ? B : A).vs) * c + (q.vd - (q === A ? B : A).vd) * e) > 2; }, na = noseIn(A), nb = noseIn(B); const ua = A.vd * k.ny, ub = -B.vd * k.ny; if (na !== nb || Math.abs(ua - ub) > 2.5 && Math.abs(k.ny) > 0.7) { const q = (na !== nb ? na : ua > ub) ? A : B; q.im /= T.drive; q.ii /= T.drive; } // the same for whoever leans in from the side
    const wa = A.im / (A.im + B.im); a.s -= k.nx * k.deep * wa; a.d -= k.ny * k.deep * wa; b.s += k.nx * k.deep * (1 - wa); b.d += k.ny * k.deep * (1 - wa);
    const j = strike(A, B, k); if (!j) return;
    if (Math.abs(k.ny) > 0.7 && Math.abs(ua - ub) > 2) { const q = ua > ub ? B : A, by = ua > ub ? a : b, y = q.vd - q.vd0; q.vd += y * T.slam * (by.me || (a.me || b.me) && by.ai.rage > 0.5 ? 1 : T.slamRival) * clamp((Math.abs(y) - T.slamFrom) / (T.slamFull - T.slamFrom), 0, 1); } // a slam is meant to move somebody
    const za = this.side(A, k), zb = this.side(B, k), fa = this.take(a, A), fb = this.take(b, B), key = a.i * 64 + b.i, hard = Math.max(fa, fb);
    this.hitAt = this.hitAt || new Map(); const fresh = this.time - (this.hitAt.get(key) ?? -9) > 0.35; if (hard > 1.2) this.hitAt.set(key, this.time);
    if (hard > 1.2) { a.hitBy = b.i; b.hitBy = a.i; a.hitT = b.hitT = this.time; }
    if (fresh && hard > 1.2) this.say('bump', a.me ? a : b, { rel: hard * 1.6, b: a.me ? b.i : a.i });
    // Nitro into somebody's back end: that car goes round.
    const front = b.s > a.s ? b : a, rear = front === a ? b : a, ff = front === a ? fa : fb, zf = front === a ? za : zb;
    if (rear.burning && !front.burning && front.safeT <= 0 && front.spinT <= 0 && ff > 3.5 && zf >= 3 && zf <= 5 && !this.flips(rear, front, ff, front === b ? k.nx : -k.nx, front === b ? k.ny : -k.ny)) this.spinOut(front, rear, front.d - rear.d, ff);
    const fly = this.flips(a, b, fb, k.nx, k.ny) ? b : this.flips(b, a, fa, -k.nx, -k.ny) ? a : null;
    const soft = a.me && b.ai.rage <= 0.5 || b.me && a.ai.rage <= 0.5 ? T.dmgCalm : a.me || b.me ? 1 : T.dmgRival; // rivals knock about all race long, mostly out of sight
    const nose = (z) => z < 2 || z === 7, take = (c, z, o, zo) => soft * (c.burning ? T.burnArmour : 1) * (nose(z) ? c.def.nose || 1 : 1) * (nose(zo) ? o.def.bite || 1 : 1);
    this.hurt(a, fa * take(a, za, b, zb), za, b); this.hurt(b, fb * take(b, zb, a, za), zb, a);
    if (fly && fly.alive) this.flip(fly, fly === a ? b : a, fly === a ? fa : fb);
  }
  // On nitro at full speed a solid hit throws the other car. (nx, ny) points from whoever does it to the other. Heavy cars feel less of it.
  flips(by, c, f, nx, ny) {
    if (!by.burning || c.safeT > 0 || c.path.gap || c.bx.vs0 * nx + c.bx.vd0 * ny >= by.bx.vs0 * nx + by.bx.vd0 * ny || by.bx.vs0 < T.flipSpeed) return false;
    if (!by.me && by.ai.rage <= 0.5) return false; // rivals only when they mean it
    return f > T.flip * (by.me ? 1 : T.flipRival) * (c.def.perk === 'tough' ? 1.3 : 1);
  }
  flip(c, by, f) {
    by.log.flips++; by.log.smash++; this.fill(by, T.flipFill); by.v = Math.max(by.v, by.bx.vs0 * T.flipKeep); by.om = 0;
    c.dmg += T.flipDmg; c.log.hurt += T.flipDmg; c.log.worst = Math.max(c.log.worst, c.dmg); if (c.drift) this.endDrift(c, false);
    if (c.dmg >= 100) this.wreck(c, by); else { this.say('flip', c, { by: by.i }); this.throwCar(c, 1); c.off = T.flipTime; c.side = 0; }
    c.tum.by = by.i; c.tum.free = this.time + 0.7; c.tum.vy = clamp(6 + f * 0.42, 9, 15); // light cars fly higher; whoever did it drives on underneath
  }
  spinOut(c, by, off, f = 9) {
    const turn = Math.min(T.spinKick, 4 + f * 0.8) * (c.def.perk === 'tough' ? 0.6 : 1) * Math.pow(0.8, c.mods.ram), dir = Math.sign(c.om) || Math.sign(off) || 1;
    c.om = dir * Math.max(Math.abs(c.om), turn); c.burning = false; if (c.drift) this.endDrift(c, false);
    if (by) { by.log.smash++; this.fill(by, T.smash); this.say('smash', by, { b: c.i }); }
  }
  // The nose swings free after a hit; the tyres pull it back in line. Steering against it helps.
  yawFree(c, dt) {
    if (!c.om && !c.slip) return;
    const hold = c.air ? 0 : 1;
    c.om += (-T.align * Math.sin(c.slip) * hold - T.settle * c.om * (hold || 0.2) + (c.spinT > 0 ? c.in.steer * 7 : 0)) * dt; c.slip = wrap(c.slip + c.om * dt);
    const lost = Math.abs(c.slip) > 0.6 || Math.abs(c.om) > 6.5;
    if (lost && c.spinT <= 0) { c.spinT = 1; c.burning = false; if (c.drift) this.endDrift(c, false); c.log.spins++; this.say('spin', c, { by: this.time - c.hitT < 1 ? c.hitBy : -1 }); } else if (c.spinT > 0 && Math.abs(c.slip) < 0.3 && Math.abs(c.om) < 2.5) { c.spinT = 0; c.safeT = T.spinSafe; }
    if (Math.abs(c.slip) < 0.01 && Math.abs(c.om) < 0.05) c.slip = c.om = 0;
  }
  // f: the change of speed in m/s, z: which side. Small knocks are free.
  hurt(c, f, z, by) {
    const p = c.def.perk; let n = Math.min(T.dmgMost, T.dmg * Math.pow(Math.max(0, f - T.dmgFree), 1.2)) * (p === 'tough' ? 0.65 : p === 'fragile' ? 1.2 : 1) * Math.pow(0.85, c.mods.ram) * (c.safeT > 0 ? 0.4 : 1);
    // One crash is one crash: of the knocks that come together only the worst one counts.
    if (this.time - c.hurtT < 0.9) { const w = c.hurtN; c.hurtN = Math.max(w, n); n -= w; } else if (n > 0.5) { c.hurtT = this.time; c.hurtN = n; }
    if (n < 0.5 || !c.alive) return;
    c.dmg += n; c.log.hurt += n; c.log.worst = Math.max(c.log.worst, c.dmg); const e = n / 45; c.dent[z] = Math.min(1, c.dent[z] + e); for (const q of [z + 1, z + 7]) c.dent[q & 7] = Math.min(1, c.dent[q & 7] + e * 0.4);
    this.say('hurt', c, { n, z, dmg: c.dmg }); if (c.dmg >= 100) this.wreck(c, by || (this.time - c.hitT < 2.5 ? this.cars[c.hitBy] : null));
  }
  // Too much: the car is out of the race, and one fewer is left to beat.
  wreck(c, by) {
    if (!c.alive) return; const g = this.gates[Math.min(c.gate, this.gates.length - 1)];
    c.rank = this.cars.filter((q) => q.alive).length; c.alive = false; c.wrecked = true; c.dmg = 100; for (let k = 0; k < 8; k++) c.dent[k] = Math.max(c.dent[k], 0.4 + (k * 3 + c.i) % 4 * 0.12); c.outT = 0; c.short = g.s - progress(c.path, c.s); c.late = c.short / Math.max(20, c.v); c.gate = Math.min(c.gate, this.gates.length - 1);
    if (by && by !== c && by.alive) { by.log.wrecks++; this.fill(by, T.wreckFill); } else by = null;
    this.say('wreck', c, { by: by ? by.i : -1 }); this.throwCar(c, 1); this.ranks();
    if (this.cars.length > 1 && this.left === 1) { this.over = true; this.winner = this.order[0]; this.winner.rank = 1; }
  }
  throwCar(c, lift) {
    const o = place(c.path, c.s, c.d, {}), th = c.th, vs = c.v * Math.cos(th), vd = c.v * Math.sin(th) + c.dv, S = Math.sin(o.h), C = Math.cos(o.h), w = (this.rng.next() < 0.5 ? -1 : 1) * (3 + this.rng.next() * 3) * lift, h = o.h - th - c.body - c.slip;
    c.tum = new Tumble({ path: c.path, s: c.s, d: c.d, y: c.y, h, vx: vs * S - vd * C, vz: vs * C + vd * S, vy: (5 + this.rng.next() * 4 + c.v * 0.06) * lift, wx: Math.cos(h) * c.v * 0.1 * lift + Math.sin(h) * w, wy: -c.om * 0.5, wz: -Math.sin(h) * c.v * 0.1 * lift + Math.cos(h) * w, hx: c.def.hw, hy: 0.95, hz: c.def.hl, m: this.weight(c) * 0.7, pitch: c.pitch });
    c.v = 0; c.burning = false; c.drift = 0; c.spinT = 0; c.air = false; c.kickT = 0;
  }
  // Tumbling things: wrecks and thrown traffic
  tumble(t, gate, dt) { const o = place(t.path, clamp(t.s, 0, t.path.len - 1), 0, this.tmp || (this.tmp = {})), at = (k) => sample(t.path, clamp(t.s, 0, t.path.len - 1), k), g = this.gates[gate], w = this.road || (this.road = {}); w.y = o.y; w.h = o.h; w.hi = at('wr') + at('sr') + 0.4; w.lo = -(at('wl') + at('sl') + 0.4); if (t.edge) { if (t.edge > 0) { w.lo = t.edge - 1; w.hi = t.edge + t.room; } else { w.hi = t.edge + 1; w.lo = t.edge - t.room; } w.k = at('k'); w.at = this.ground || null; w.x = o.x; w.z = o.z; w.y -= 2.6; } else w.at = null; w.stop = g && g.shut >= 0 && t.path === this.track.P && t.s < g.s + 4 ? g.s - 0.6 : undefined; t.step(dt, w); }
  roll(c, dt) {
    if (c.hidden) return; c.outT += dt; const t = c.tum; this.tumble(t, c.gate, dt); this.sink(c, t, dt); if (t.hard > 4) this.say('slam', c, { hit: t.hard });
    c.s = clamp(t.s, 0, t.path.len - 1); c.d = t.d; if (!c.me && this.tailS - progress(c.path, c.s) > 120) c.hidden = true;
  }
  // A car runs into something that is already tumbling
  hitLoose(c, t) {
    if (t.path !== c.path || Math.abs(t.s - c.s) > 6 || Math.abs(t.y - c.y - 0.7) > 1.5) return;
    const o = place(t.path, t.s, 0, this.tmp || (this.tmp = {})), S = Math.sin(o.h), C = Math.cos(o.h), im = 1 / t.m, B = this.lb || (this.lb = {}), A = this.box(c);
    B.s = t.s; B.d = t.d; B.phi = o.h - Math.atan2(t.R[6], t.R[8]); B.hl = t.hz; B.hw = t.hx; B.vs = t.vx * S + t.vz * C; B.vd = -t.vx * C + t.vz * S; B.om = -t.wy; B.im = im; B.ii = im * 3 / (t.hz * t.hz + t.hx * t.hx); const a = B.vs, b = B.vd, w = B.om;
    const k = meet(A, B); if (!k) return; t.s += k.nx * k.deep; t.d += k.ny * k.deep; const j = strike(A, B, k, 0.1, 0.2); if (!j) return;
    t.vx += (B.vs - a) * S - (B.vd - b) * C; t.vz += (B.vs - a) * C + (B.vd - b) * S; t.wy -= B.om - w; t.vy += Math.min(7, j * im * 0.3); t.still = 0; t.asleep = false;
    const f = this.take(c, A, 0.5); if (f > 1.5) this.say('bump', c, { rel: f * 1.6, b: -1 }); this.hurt(c, f * 0.6 * (c.burning ? T.burnArmour : 1), this.side(A, k));
  }
  hitTraffic(c, t) {
    const A = this.box(c), B = this.tb || (this.tb = {}), m = LIGHT[t.model] || 1.2, im = 1 / m; B.s = t.s; B.d = t.d; B.phi = 0; B.hl = 2.3; B.hw = 1.1; B.vs = t.v; B.vd = 0; B.om = 0; B.im = im; B.ii = im * 0.45;
    const k = meet(A, B); if (!k) return false; c.s -= k.nx * k.deep; c.d -= k.ny * k.deep; const j = strike(A, B, k, 0.15, 0.3); if (!j) return true;
    const big = c.burning || c.def.perk === 'ram', f = this.take(c, A, 0.7), z = this.side(A, k);
    if (j * im > 3.5) {
      const o = place(this.track.P, t.s, t.d, {}), S = Math.sin(o.h), C = Math.cos(o.h), u = j * im; t.hit = this.time;
      t.tum = new Tumble({ path: this.track.P, s: t.s, d: t.d, y: t.y, h: o.h, vx: B.vs * S - B.vd * C, vz: B.vs * C + B.vd * S, vy: Math.min(11, 2 + u * 0.35), wx: C * u * 0.12, wz: -S * u * 0.12, wy: -B.om, hx: 1.1, hy: 1, hz: 2.3, m });
      if (big) { this.say('smash', c, { traffic: 1 }); c.log.smash++; this.fill(c, T.smash); } else { this.say('crash', c); c.log.hits++; if (c.drift) this.endDrift(c, false); }
    } else { t.v = Math.max(0, B.vs); t.d += B.vd * 0.12; this.say('bump', c, { rel: f * 1.6, b: -1 }); }
    this.hurt(c, f * 0.7 * (big ? T.burnArmour : 1), z); return true;
  }

  // ------------------------------------------------------------ places and gates
  ranks() {
    let lead = 0, tail = 1e9;
    for (const c of this.cars) if (c.alive) { c.prog = progress(c.path, c.s); lead = Math.max(lead, c.prog); tail = Math.min(tail, c.prog); }
    this.leadS = lead; this.tailS = tail;
    this.order = this.cars.filter((c) => c.alive).sort((a, b) => b.prog - a.prog);
    this.order.forEach((c, i) => { c.rank = i + 1; });
    this.left = this.order.length;
  }
  checkGates() {
    for (let gi = 0; gi < this.gates.length; gi++) {
      const g = this.gates[gi]; if (g.shut >= 0 || this.leadS < g.s - 60) continue;
      for (const c of this.order) if (c.alive && !(c.off > 0) && c.gate === gi && c.path === this.track.P && c.s >= g.s) {
        g.through.push(c); c.gate = gi + 1; this.say('through', c, { n: g.through.length, slots: g.slots, gate: gi }); if (gi < this.gates.length - 1) this.repair(c);
        if (g.through.length >= g.slots) { this.shutGate(g, gi); break; }
      }
      if (g.shut < 0 && g.through.length && !this.cars.some((c) => c.alive && c.gate <= gi)) this.shutGate(g, gi); // wrecks left places over
    }
  }
  repair(c) { const n = c.dmg; if (!n) return; c.dmg = 0; c.dent.fill(0); this.say('repair', c, { n }); }
  shutGate(g, gi) {
    g.shut = this.time; this.ranks();
    const last = g.through[g.through.length - 1], out = this.order.filter((c) => c.gate <= gi), stay = this.order.length - out.length;
    out.forEach((c, k) => { c.alive = false; c.outT = 0; c.rank = stay + 1 + k; c.gate = gi; c.short = g.s - c.prog; c.late = c.short / Math.max(20, c.v); });
    this.say('shut', null, { gate: gi, out: out.map((c) => c.i), last: last.i }); this.leg = Math.min(gi + 1, this.gates.length - 1);
    this.ranks();
    if (gi === this.gates.length - 1) { this.over = true; this.winner = g.through[0]; this.winner.rank = 1; }
  }
  // The gate the player has to make next: how many places are left, and how far the last safe car is.
  danger(c = this.player) {
    const g = this.gates[Math.min(c.gate, this.gates.length - 1)], cut = g.slots - g.through.reduce((n, q) => n + (q.alive ? 0 : 1), 0), safe = c.rank <= cut;
    const other = this.order[safe ? cut : cut - 1]; // the best car outside, or the last car inside
    return { gate: g, cut, safe, left: g.slots - g.through.length, togo: g.s - c.prog, gap: other ? c.prog - other.prog : 0 };
  }

  pose(first) {
    for (const c of this.cars) { if (c.tum) { const t = c.tum, o = place(t.path, clamp(t.s, 0, t.path.len - 1), t.d, c.o); c.x = o.x; c.z = o.z; c.y = t.y - t.hy; c.h = Math.atan2(t.R[6], t.R[8]); continue; } place(c.path, c.s, c.d, c.o || (c.o = {})); c.x = c.o.x; c.z = c.o.z; c.h = c.o.h - c.th - c.body - c.slip; if (this.time < 0 || first) c.y = c.o.y; if (first || c.cut) { c.cut = false; c.px = c.x; c.py = c.y; c.pz = c.z; c.ph = c.h; } }
    for (const t of this.traffic) if (t.on && t.tum) { const o = place(t.tum.path, clamp(t.tum.s, 0, t.tum.path.len - 1), t.tum.d, t.o); t.x = o.x; t.z = o.z; t.y = t.tum.y - t.tum.hy; } else if (t.on && !t.hit) { const o = place(this.track.P, t.s, t.d, t.o || (t.o = {})); t.x = o.x; t.y = o.y; t.z = o.z; t.h = o.h; if (t.fresh) { t.fresh = false; t.px = t.x; t.py = t.y; t.pz = t.z; t.ph = t.h; } }
  }
}
