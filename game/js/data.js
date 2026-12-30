// All content and tuning. Pure data: no DOM, runs in Node.

export const TITLE = 'Gatecrash Rally';
export const FIELD = 36;                       // cars at the start
export const SLOTS = [27, 19, 13, 8, 4, 1];    // how many each gate lets through
export const STEP = 1 / 120;                   // rules step
export const KMH = 4.1;                        // metres per second to the number on the dashboard

// ---------------------------------------------------------------- driving
export const T = {
  top: 60, accel: 21, brake: 46, drag: 9,
  grip: 35, slide: 63, yaw: 1.7, yawSlide: 2.0,    // sideways grip (m/s2) and the most a car can turn (rad/s)
  follow: 0.22, own: 1.5,                         // how much of a bend the road takes for a rival. Nothing steers the player's car, which gets this much more grip instead, so that both can take the same bend
  gravity: 34, ramp: 0.25,                        // what a ramp's lip adds: metres up per metre forward
  tiers: [0.75, 1.65, 2.8], kick: [0, 0.5, 0.85, 1.3], kickTop: 0.2, kickPush: [0, 5, 8, 11], tierNitro: [0, 6, 13, 24],
  tank: 100, burn: 34, nitroTop: 0.27, nitroAccel: 34, minBurn: 12,
  draftNear: 3, draftFar: 26, draftSide: 1.7, draftTop: 0.075, draftFill: 9,
  cell: 20, nearMiss: 7, smash: 16, trick: 12, trickTime: 0.36,
  roughDrag: 8, surface: { dirt: [0.95, 0.86], sand: [0.93, 0.8], ice: [1, 0.55] }, // short cuts: top speed and grip next to tarmac
  spinSafe: 5, spinKick: 11, align: 20, settle: 2.2, // a knocked car: how fast it can be turned, and how the tyres straighten it
  shove: 21, burnMass: 1.35, burnArmour: 0.35,      // hits: the most a car is pushed sideways, and what nitro is worth
  massPower: 0.5, drive: 1.35, veer: 0.35,          // how much weight matters (1 = all of it), what driving in nose first is worth, and how much of a shove turns the car's way
  shock: 0.075, shockMost: 1.0,                    // seconds a rival needs to collect itself, per m/s of hit
  loose: 3, looseTime: 0.1, looseMost: 1.4, skid: 0.95, skidGrass: 0.4, // a sideways hit over this (m/s) breaks the grip: for how long per m/s, and how slowly the slide then dies, on tarmac and on grass
  slam: 1.35, slamRival: 0.35, slamFrom: 1, slamFull: 3.5,           // whoever leans in passes on this much more of a side hit, from and fully at (m/s), and for a rival that does not mean it
  fence: 0.3, stuck: 2.2,                          // open country: what the roadside fence costs next to a wall, and seconds stuck before a car is set free
  flip: 5.5, flipRival: 1.45, flipSpeed: 52, flipTime: 2, flipDmg: 30, flipFill: 25, flipKeep: 0.93, // a hit on nitro at full speed (m/s) that throws the other car (change of speed it feels, m/s), how much more it takes when a rival does it, how long it is gone, what it costs and earns, and the speed the rammer keeps
  cutFew: 0.04, cutMany: 0.2, cutMost: 6,          // short cuts: the smallest and biggest share of the rivals still racing that goes for one, and never more than this
  over: 4, overShove: 1.5, overRival: 2.2, offTime: 2.3, offDmg: 35, offFill: 35,   // knocked over the edge: how fast it takes and how much of that is the shove (m/s), how much more between two rivals, how long the car is gone, what it costs, what it earns
  dmg: 0.74, dmgFree: 2.4, dmgMost: 45, dmgRival: 0.9, dmgCalm: 0.85, // damage out of 100, from the change of speed (m/s) a hit gives
  worn: 0.09, pull: 0.16, wreckFill: 35,            // at full damage: lost top speed, and how hard it pulls to one side
};

// ---------------------------------------------------------------- vehicles
// hl, hw: half its length and width in a crash. nose: how much of the damage its own front takes. bite: how much more its front does to others.
// top, accel, grip, mass are around 1. `need` is how many gates you must have survived, in all your races, to own it.
export const CARS = [
  { id: 'hatchbackSports', name: 'Rat Bite', about: "A small car with somebody else's engine in it. Does everything well enough.", hl: 2.15, hw: 1.08, top: 1, accel: 1, grip: 1, mass: 1, need: 0, paint: '#e8472b', stripe: '#fff1d6' },
  { id: 'taxi', name: 'Last Fare', about: 'Squeezing past anything fills twice the nitro. The jaw takes the hits.', hl: 2.2, hw: 1.12, nose: 0.7, top: 0.99, accel: 1.04, grip: 1.02, mass: 1, need: 0, paint: '#f3b62c', stripe: '#2a2730', perk: 'near' },
  { id: 'van', name: 'Loudmouth', about: 'Tows itself along on the bass: the longest slipstream.', hl: 2.15, hw: 1.15, top: 0.985, accel: 0.98, grip: 1, mass: 1.15, need: 0, paint: '#2f8f83', stripe: '#fff1d6', perk: 'draft' },
  { id: 'shark', name: 'Deep Cut', about: 'Smells a gap from three miles off. Squeezing past anything fills twice the nitro.', hl: 2.3, hw: 1.1, bite: 1.2, top: 0.995, accel: 1.02, grip: 1.01, mass: 1, need: 2, paint: '#5f8aa6', stripe: '#f0ead8', perk: 'near' },
  { id: 'suv', name: 'Mudslinger', about: 'Wheels first, then a car. Grass and dirt barely slow it.', hl: 2.15, hw: 1.28, top: 0.985, accel: 1, grip: 1.02, mass: 1.15, need: 5, paint: '#6d8f3a', stripe: '#fff1d6', perk: 'rough' },
  { id: 'hotdog', name: 'Hot Link', about: 'Lunch, at two hundred. Extra nitro under the mustard.', hl: 2.45, hw: 1.14, top: 0.99, accel: 0.99, grip: 1, mass: 1.2, need: 8, paint: '#d8392b', stripe: '#f3b62c', perk: 'tank' },
  { id: 'police', name: 'Bad Cop', about: 'Starts every leg with some nitro, behind a steel ram.', hl: 2.35, hw: 1.12, nose: 0.65, top: 1.005, accel: 1.02, grip: 0.99, mass: 1.05, need: 10, paint: '#2d4f7c', stripe: '#fff1d6', perk: 'start' },
  { id: 'gator', name: 'Bog Standard', about: 'A swamp boat that found the road. Mud and grass are home.', hl: 2.35, hw: 1.2, bite: 1.25, top: 0.99, accel: 1.03, grip: 0.98, mass: 1.1, need: 13, paint: '#4d7f45', stripe: '#f3b62c', perk: 'rough' },
  { id: 'tractor', name: 'Grim Harvest', about: 'Slow, turns on a plate, and the drum in front chews up whatever it touches.', hl: 2.05, hw: 1.28, bite: 1.4, top: 0.965, accel: 1.18, grip: 1.16, mass: 1.25, need: 16, paint: '#c23b2a', stripe: '#f3b62c', perk: 'rough' },
  { id: 'pirate', name: 'Bad Harbour', about: 'Sails close behind anybody: the longest slipstream.', hl: 2.35, hw: 1.16, top: 1, accel: 0.98, grip: 0.99, mass: 1.15, need: 20, paint: '#2a2730', stripe: '#d8392b', perk: 'draft' },
  { id: 'sedanSports', name: 'Last Rites', about: 'The organ is the exhaust. Long slides charge faster.', hl: 2.3, hw: 1.08, top: 1.01, accel: 0.98, grip: 1.02, mass: 0.95, need: 24, paint: '#7a4bb0', stripe: '#f3b62c', perk: 'slide' },
  { id: 'cannon', name: 'Big Top', about: 'Fired from the circus. Starts every leg with some nitro.', hl: 2.3, hw: 1.14, top: 1.005, accel: 1.04, grip: 0.98, mass: 1.1, need: 29, paint: '#c8323c', stripe: '#fff1d6', perk: 'start' },
  { id: 'ambulance', name: 'Bonesaw', about: 'Three saws in front. Takes a third less damage and shrugs off a spin.', hl: 2.5, hw: 1.18, bite: 1.3, top: 1, accel: 1, grip: 0.98, mass: 1.25, need: 34, paint: '#f0ead8', stripe: '#d8392b', perk: 'tough' },
  { id: 'digger', name: 'Gold Digger', about: 'Old money, new drill. Nobody bites deeper with the nose.', hl: 2.6, hw: 1.12, nose: 0.65, bite: 1.5, top: 1.005, accel: 0.97, grip: 0.98, mass: 1.2, need: 40, paint: '#3a3442', stripe: '#f3b62c' },
  { id: 'garbageTruck', name: 'Chomper', about: 'The heaviest shove in the field, and a plough that hardly dents.', hl: 2.6, hw: 1.22, nose: 0.55, top: 1, accel: 0.94, grip: 0.96, mass: 1.6, need: 46, paint: '#3f9a62', stripe: '#f3b62c', perk: 'ram' },
  { id: 'tank', name: 'Quiet Neighbour', about: 'Takes a third less damage and shrugs off a spin. Slow to turn, slower to care.', hl: 2.25, hw: 1.32, nose: 0.7, top: 0.98, accel: 1.02, grip: 0.96, mass: 1.55, need: 53, paint: '#7d8250', stripe: '#f0ead8', perk: 'tough' },
  { id: 'firetruck', name: 'Big Burn', about: 'Puts them out, or starts them. Heavy, with a tank to match.', hl: 2.5, hw: 1.18, nose: 0.75, top: 1.01, accel: 0.93, grip: 0.95, mass: 1.5, need: 60, paint: '#cf2f2a', stripe: '#fff1d6', perk: 'tank' },
  { id: 'roller', name: 'Flat Out', about: 'Whatever goes under it comes out as a rug. A very heavy shove.', hl: 2.35, hw: 1.32, nose: 0.55, bite: 1.1, top: 0.975, accel: 1.02, grip: 1.03, mass: 1.6, need: 70, paint: '#e08a2c', stripe: '#2a2730', perk: 'ram' },
  { id: 'race', name: 'Stinger', about: 'Fast and fragile, with a spear on its nose. Hates grass.', hl: 2.15, hw: 1.1, bite: 1.35, top: 1.03, accel: 1.02, grip: 1.06, mass: 0.72, need: 80, paint: '#ff7a1f', stripe: '#2a2730', perk: 'fragile' },
  { id: 'wrecker', name: 'Swing Shift', about: 'A wrecking ball on the back and a grudge in front. Heavy, and hard to spin.', hl: 2.6, hw: 1.2, nose: 0.7, bite: 1.2, top: 1.005, accel: 0.95, grip: 0.97, mass: 1.5, need: 92, paint: '#2f6fa8', stripe: '#f3b62c', perk: 'tough' },
  { id: 'raceFuture', name: 'Afterburner', about: 'Half a car, half a missile. Quickest there is, for whoever can hold it.', hl: 2.15, hw: 1.1, bite: 1.15, top: 1.045, accel: 1.05, grip: 0.97, mass: 0.75, need: 110, paint: '#e9e2cf', stripe: '#e8472b', perk: 'fragile' },
  { id: 'spider', name: 'Long Legs', about: 'Eight legs, four wheels. Long slides charge faster.', hl: 2.2, hw: 1.15, bite: 1.15, top: 1.02, accel: 1.02, grip: 1.05, mass: 0.85, need: 126, paint: '#3b3350', stripe: '#e8472b', perk: 'slide' },
  { id: 'dragon', name: 'Pilot Light', about: 'Breathes fire, drinks nitro: a bigger tank than anybody this quick should have.', hl: 2.45, hw: 1.12, bite: 1.25, top: 1.025, accel: 0.99, grip: 1, mass: 1.05, need: 145, paint: '#2f9a68', stripe: '#f3b62c', perk: 'tank' },
  { id: 'bat', name: 'Night Shift', about: 'Works late, drives close. Twice the nitro for a near miss, and nearly as quick as Afterburner.', hl: 2.2, hw: 1.1, bite: 1.1, top: 1.038, accel: 1.03, grip: 1, mass: 0.78, need: 170, paint: '#4a3d6e', stripe: '#e8472b', perk: 'near' },
];
export const TRAFFIC = ['sedan', 'suvLuxury', 'truck', 'delivery', 'van', 'garbageTruck'];

export const RIVALS = ['Dot', 'Marlowe', 'Big Ines', 'Tuck', 'Vera K', 'Otis', 'Pepper', 'Sable', 'Juno', 'Rook', 'Hattie', 'Moss', 'Cricket', 'Dario', 'Wren', 'Boone', 'Fig', 'Lottie', 'Gus', 'Zephyr', 'Nell', 'Ozzy', 'Priya', 'Cass', 'Bram', 'Tilda', 'Knox', 'Maude', 'Skeeter', 'Lulu', 'Rufus', 'Opal', 'Duke', 'Ivy', 'Chuck', 'Frankie', 'Mabel', 'Bea', 'Hank', 'Zola'];
export const PAINTS = ['#e8472b', '#f3b62c', '#2f8f83', '#6d8f3a', '#2d4f7c', '#7a4bb0', '#f0ead8', '#3f9a62', '#ff7a1f', '#c96f8e', '#4aa3c7', '#8c5a3a', '#d9c23a', '#37353f', '#b03a5b', '#7fb069'];

// ---------------------------------------------------------------- parts
// After every gate the road splits into three painted lanes. The lane you drive through bolts that part on.
export const PARTS = [
  { id: 'motor', name: 'Hot motor', short: 'MOTOR', text: 'Higher top speed', color: '#e8472b' },
  { id: 'tyres', name: 'Soft tyres', short: 'TYRES', text: 'Turn tighter, slides charge faster', color: '#2f8f83' },
  { id: 'tank', name: 'Big tank', short: 'TANK', text: 'More nitro, and some right now', color: '#4aa3c7' },
  { id: 'ram', name: 'Bull bar', short: 'BULL BAR', text: 'Shove harder, spin less', color: '#6b6474' },
  { id: 'tow', name: 'Tow scoop', short: 'SCOOP', text: 'Longer, stronger slipstream', color: '#7a4bb0' },
  { id: 'springs', name: 'Long springs', short: 'SPRINGS', text: 'Rough ground and jumps cost less, tricks give more', color: '#6d8f3a' },
];

// ease: how much slower rivals start, gone by the fourth leg, so that the first gates are kind and the last ones are not. rough: top speed on grass.
export const CLASSES = [
  { id: 0, name: 'Rookie', pace: 0.945, ease: 0.09, rough: 0.8, smart: 0.35, rage: 0.08, text: 'Rivals leave gaps' },
  { id: 1, name: 'Pro', pace: 0.963, ease: 0.025, rough: 0.72, smart: 0.65, rage: 0.22, text: 'Rivals fight for the gate' },
  { id: 2, name: 'Ace', pace: 0.977, ease: 0, rough: 0.66, smart: 0.88, rage: 0.32, text: 'Rivals ram and cut' },
];

// ---------------------------------------------------------------- road phrases
// A leg is a list of phrases. Each piece: [length m, turn degrees (+ is away from the last bend's side), climb m].
// The builder mirrors phrases by itself to keep the road heading the right way.
// Extras: at = place in the phrase 0..1, d = place across the road -1..1.
export const PHRASES = {
  // wide: from, to, and how many metres more road on each side
  start: { p: [[230, 0, 0]], wide: [0, 0.95, 4.5] },
  straight: { p: [[230, 0, 0]], wide: [0.15, 0.85, 3.5], x: [{ k: 'cells', at: 0.55, d: 0.55, n: 2 }] },
  long: { p: [[400, 0, 0]], wide: [0.1, 0.9, 4], x: [{ k: 'cells', at: 0.35, d: -0.6, n: 2 }, { k: 'cells', at: 0.75, d: 0.6, n: 2 }] },
  traffic: { p: [[420, 0, 0]], wide: [0.08, 0.92, 3.5], x: [{ k: 'traffic', at: 0.1, n: 5, gap: 75 }] },
  sweep: { p: [[210, 62, 0], [60, 0, 0]], wide: [0.12, 0.8, 2.5], x: [{ k: 'cells', at: 0.45, d: 0.75, n: 2 }] },
  bend: { p: [[40, 0, 0], [105, 72, 0], [70, 0, 0]], wide: [0.2, 0.8, 2] },
  tight: { p: [[60, 0, 0], [82, 88, 0], [90, 0, 0]], x: [{ k: 'cells', at: 0.45, d: 0.8, n: 1 }] },
  hairpin: { p: [[110, 0, 0], [100, 150, 0], [60, 0, 0], [125, -88, 0], [40, 0, 0]], wide: [0.15, 0.6, 2.5] },
  hairpinUp: { p: [[90, 0, 6], [100, 150, 5], [60, 0, 5], [125, -88, 5], [40, 0, 0]] },
  hairpinDown: { p: [[90, 0, -6], [100, 150, -5], [60, 0, -5], [125, -88, -5], [40, 0, 0]] },
  ess: { p: [[95, 58, 0], [25, 0, 0], [95, -58, 0], [50, 0, 0]] },
  esses: { p: [[80, 48, 0], [90, -66, 0], [90, 62, 0], [80, -44, 0], [40, 0, 0]], x: [{ k: 'cells', at: 0.5, d: 0, n: 1 }] },
  chicane: { p: [[70, 0, 0], [48, 46, 0], [60, -58, 0], [40, 12, 0], [60, 0, 0]], x: [{ k: 'cones', at: 0.52, d: 0.9, n: 4 }] },
  crest: { p: [[110, 0, 9], [100, 0, -9], [70, 0, 0]] },
  hop: { p: [[90, 0, 0], [120, 0, 0], [80, 0, 0]], x: [{ k: 'ramp', at: 0.42, d: 0, w: 5 }, { k: 'cells', at: 0.6, d: 0, n: 1, air: 3 }] },
  leap: { p: [[120, 0, 4], [150, 0, -14], [80, 0, 0]], x: [{ k: 'ramp', at: 0.36, d: 0, w: 9 }] },
  climb: { p: [[90, 20, 9], [110, -34, 13], [90, 14, 9]] },
  drop: { p: [[90, -20, -9], [120, 34, -15], [90, -14, -9]] },
  dive: { p: [[70, 0, 2], [130, 30, -24], [60, 0, 0]] },
  // Forks: the main road swings wide, the short way goes through on something else. Every kind is its own little place:
  // kind = what the tyres roll on, wave = it winds this many metres to each side, roof = indoors from..to, rollers = [height, metres between crests],
  // deck = [climb from, up at, ends at, metres high], sign = what the gold board says.
  forkDirt: { p: [[60, 0, 0], [125, 58, 0], [250, -116, 0], [125, 58, 0], [60, 0, 0]], fork: { a: 0.08, b: 0.93, w: 4.6, kind: 'dirt', sign: 'DIRT TRACK', wave: 11, x: [{ k: 'rocks', at: 0.35, d: 0.6 }, { k: 'rocks', at: 0.62, d: -0.6 }, { k: 'cells', at: 0.8, d: 0, n: 2 }] }, x: [{ k: 'cells', at: 0.5, d: 0.7, n: 2 }] },
  forkBarn: { p: [[70, 0, 0], [120, 64, 0], [230, -128, 0], [120, 64, 0], [60, 0, 0]], fork: { a: 0.09, b: 0.93, w: 5, kind: 'dirt', sign: 'THE BARN', roof: [0.36, 0.64], look: 'barn', x: [{ k: 'crates', at: 0.44, d: -0.55 }, { k: 'cells', at: 0.5, d: 0.4, n: 3 }, { k: 'crates', at: 0.6, d: 0.6 }] }, x: [{ k: 'cells', at: 0.5, d: 0.7, n: 2 }] },
  forkBeach: { p: [[60, 0, 0], [115, 52, 0], [70, 0, 0], [200, -104, 0], [70, 0, 0], [115, 52, 0], [60, 0, 0]], fork: { a: 0.07, b: 0.94, w: 7, kind: 'sand', sign: 'BEACH RUN', rollers: [0.5, 42], x: [{ k: 'cells', at: 0.3, d: -0.5, n: 2 }, { k: 'cells', at: 0.7, d: 0.5, n: 2 }] }, x: [{ k: 'cells', at: 0.5, d: 0.6, n: 2 }] },
  forkJump: { p: [[60, 0, 0], [130, 62, 0], [260, -124, 0], [130, 62, 0], [70, 0, 0]], fork: { a: 0.08, b: 0.93, w: 4.4, kind: 'dirt', sign: 'BIG JUMP', gap: true, x: [{ k: 'ramp', at: 0.3, d: 0, w: 4.4 }, { k: 'cells', at: 0.42, d: 0, n: 1, air: 4.5 }, { k: 'rocks', at: 0.78, d: 0.6 }] }, x: [{ k: 'cells', at: 0.35, d: 0.7, n: 2 }, { k: 'cells', at: 0.62, d: 0.7, n: 2 }] },
  forkLogs: { p: [[70, 0, 0], [120, 60, 0], [250, -120, 0], [120, 60, 0], [60, 0, 0]], fork: { a: 0.09, b: 0.93, w: 5, kind: 'dirt', sign: 'LOG HOPS', look: 'logs', x: [{ k: 'ramp', at: 0.12, d: 0, w: 5 }, { k: 'cells', at: 0.25, d: 0, n: 1, air: 4 }, { k: 'ramp', at: 0.42, d: 0, w: 5 }, { k: 'cells', at: 0.55, d: 0, n: 1, air: 4 }, { k: 'ramp', at: 0.72, d: 0, w: 5 }] }, x: [{ k: 'cells', at: 0.5, d: 0.7, n: 2 }] },
  forkMine: { p: [[60, 0, 0], [120, 66, 0], [260, -132, 0], [120, 66, 0], [70, 0, 0]], fork: { a: 0.08, b: 0.93, w: 4.6, kind: 'dirt', sign: 'OLD MINE', roof: [0.2, 0.68], look: 'mine', wave: 3, x: [{ k: 'crates', at: 0.32, d: 0.6 }, { k: 'cells', at: 0.45, d: 0, n: 3 }, { k: 'crates', at: 0.58, d: -0.6 }, { k: 'ramp', at: 0.7, d: 0, w: 4.6 }] }, x: [{ k: 'cells', at: 0.5, d: 0.7, n: 2 }] },
  forkAlley: { p: [[50, 0, 0], [110, 60, 0], [70, 0, 0], [220, -120, 0], [70, 0, 0], [110, 60, 0], [50, 0, 0]], fork: { a: 0.07, b: 0.94, w: 3.9, kind: 'alley', sign: 'BACK ALLEY', look: 'washing', x: [{ k: 'crates', at: 0.25, d: -0.5 }, { k: 'crates', at: 0.5, d: 0.55 }, { k: 'crates', at: 0.75, d: -0.4 }] }, x: [{ k: 'cells', at: 0.5, d: 0, n: 2 }] },
  forkMarket: { p: [[60, 0, 0], [100, 50, 0], [70, 0, 0], [230, -140, 0], [80, 0, 0], [60, 0, 0]], fork: { a: 0.08, b: 0.9, w: 5.4, kind: 'alley', sign: 'MARKET LANE', look: 'market', x: [{ k: 'cones', at: 0.2, d: -0.8, n: 4 }, { k: 'crates', at: 0.36, d: 0.75 }, { k: 'cells', at: 0.5, d: -0.2, n: 2 }, { k: 'crates', at: 0.62, d: -0.75 }, { k: 'cones', at: 0.7, d: 0.8, n: 4 }] }, x: [{ k: 'cells', at: 0.5, d: 0.6, n: 2 }] },
  forkFly: { p: [[60, 0, 0], [120, 62, 0], [50, 0, 0], [230, -124, 0], [50, 0, 0], [120, 62, 0], [60, 0, 0]], fork: { a: 0.07, b: 0.94, w: 5.4, kind: 'deck', sign: 'FLYOVER', deck: [0.12, 0.34, 0.64, 6.5], x: [{ k: 'cells', at: 0.44, d: 0, n: 2 }] }, x: [{ k: 'cells', at: 0.5, d: 0, n: 2 }] },
  forkIce: { p: [[60, 0, 0], [130, 56, 0], [240, -112, 0], [130, 56, 0], [60, 0, 0]], fork: { a: 0.08, b: 0.93, w: 7.5, kind: 'ice', sign: 'FROZEN LAKE', wave: 8, x: [{ k: 'cells', at: 0.33, d: 0.4, n: 2 }, { k: 'cells', at: 0.66, d: -0.4, n: 2 }] }, x: [{ k: 'cells', at: 0.5, d: 0.7, n: 2 }] },
  tunnel: { p: [[60, 0, 0], [240, 26, 0], [60, 0, 0]], tunnel: [0.16, 0.86] },
  bridge: { p: [[420, 0, 0]], bridge: [0.03, 0.97], x: [{ k: 'traffic', at: 0.15, n: 3, gap: 95 }] },
  bridgeBend: { p: [[120, 0, 6], [230, 48, 4], [120, 0, -10]], bridge: [0.04, 0.96] },
  pinch: { p: [[60, 0, 0], [180, 0, 0], [60, 0, 0]], narrow: [0.25, 0.78, 6.2], x: [{ k: 'cells', at: 0.5, d: 0, n: 2 }] },
  slick: { p: [[60, 0, 0], [120, 40, 0], [120, -40, 0], [40, 0, 0]], x: [{ k: 'slick', at: 0.32, d: 0.45, len: 34, w: 4 }, { k: 'slick', at: 0.68, d: -0.45, len: 34, w: 4 }] },
  gate: { p: [[190, 0, 0]] },
  run: { p: [[190, 0, 0]], wide: [0, 0.5, 3.5] }, // the last stretch to a gate: broad, then it closes in
};

// ---------------------------------------------------------------- places
// w = half the road's width, sh = grass beside it before the wall. `land` shapes the ground, `plants` dress it.
export const BIOMES = {
  coast: { name: 'The Coast', w: 9.5, sh: 6, land: 'coast', edge: 'post', plants: [['tree_palm', 5], ['tree_palmBend', 4], ['tree_palmDetailedTall', 2], ['tree_palmShort', 3], ['plant_bushLarge', 4], ['rock_largeA', 1], ['marquee', 0.4]], density: 0.75, sea: true },
  farm: { name: 'The Flats', w: 9.5, sh: 7, land: 'rolling', edge: 'post', plants: [['tree_default', 4], ['tree_oak', 5], ['tree_fat', 3], ['plant_bushLarge', 4], ['windmill', 0.5], ['unit_house', 0.6], ['unit_mill', 0.25], ['crop_pumpkin', 3], ['log_stackLarge', 0.7]], density: 0.75, crops: true },
  town: { name: 'Old Town', w: 8.5, sh: 1.6, land: 'flat', edge: 'rail', houses: true, plants: [['tree_thin', 3], ['tree_simple', 3], ['lightPostModern', 2]], density: 0.35 },
  canyon: { name: 'Red Canyon', w: 9, sh: 5, land: 'canyon', edge: 'post', plants: [['cactus_tall', 5], ['cactus_short', 5], ['rock_tallA', 1.2], ['rock_tallE', 1.2], ['rock_tallH', 1.2], ['rock_largeC', 2], ['rock_largeE', 2]], density: 0.7 },
  forest: { name: 'The Timbers', w: 8.5, sh: 5, land: 'hills', edge: 'post', plants: [['tree_default', 4], ['tree_oak', 5], ['tree_tall', 5], ['tree_fat', 3], ['tree_pineTallA', 4], ['tree_pineTallC', 4], ['tree_cone', 2], ['plant_bushLarge', 4], ['log_stackLarge', 0.8], ['mushroom_redTall', 0.5]], density: 1.7 },
  snow: { name: 'White Pass', w: 8.5, sh: 4.5, land: 'pass', edge: 'rail', slippery: true, plants: [['tree_pineTallA', 5], ['tree_pineTallB', 4], ['tree_pineTallD', 5], ['tree_pineRoundA', 3], ['tree_pineRoundC', 3], ['rock_largeA', 1.5], ['rock_tallC', 1], ['tent_detailedClosed', 0.3]], density: 1.1 },
  harbour: { name: 'The Docks', w: 9, sh: 1.4, land: 'harbour', edge: 'rail', cranes: true, plants: [['lightPostModern', 3], ['barrierRed', 2]], density: 0.3, sea: true },
  city: { name: 'Downtown', w: 10, sh: 1.6, land: 'flat', edge: 'rail', towers: true, plants: [['lightPostModern', 4], ['tree_simple', 1.5]], density: 0.4 },
};

// Light and colour of a leg. Hex in, turned to numbers by the painter. `leaf` and `rock` tint the plants.
export const PALETTES = {
  noon: { sky: ['#2f86c9', '#bfe3df'], sun: '#fff6cf', sunAt: [0.5, 0.75], lit: '#fff7e2', shade: '#7f95b8', ground: ['#d9c587', '#8fae58'], road: '#6d6a76', edge: ['#f4efe0', '#d8402f'], leaf: ['#3f9a52', '#5cb052', '#2f8560'], rock: '#c9b48e', water: ['#2a9bb0', '#7fd6cf'], hill: '#7fae9b', night: 0 },
  gold: { sky: ['#4f9fc0', '#f6dfa0'], sun: '#fff0b0', sunAt: [-0.6, 0.45], lit: '#fff0cc', shade: '#8a86a6', ground: ['#c9b04a', '#9aa83e'], road: '#75706f', edge: ['#f7efd9', '#c9542c'], leaf: ['#7a9a34', '#b0a03a', '#5d8a3e'], rock: '#b8a88a', water: ['#3b8fa0', '#a6d8c0'], hill: '#b7a765', night: 0 },
  siesta: { sky: ['#3c79b8', '#f3cfa6'], sun: '#fff2c4', sunAt: [0.7, 0.4], lit: '#fff0d2', shade: '#8c7fa3', ground: ['#c79f6a', '#b98e5c'], road: '#7d7270', edge: ['#f7efd9', '#2f6f8f'], leaf: ['#5d8a3e', '#78963c', '#466f45'], rock: '#c8a683', water: ['#2f8fa8', '#9ad4c8'], hill: '#c4926b', night: 0 },
  redrock: { sky: ['#2b7fb5', '#f7d9a8'], sun: '#fff3c0', sunAt: [0.3, 0.6], lit: '#ffeccb', shade: '#8d6a8c', ground: ['#c9693a', '#a84a30'], road: '#7a6163', edge: ['#f7e6c4', '#2d4f7c'], leaf: ['#4f8a4a', '#6d9a4c', '#3f7a52'], rock: '#c65f36', water: ['#2f8fa8', '#9ad4c8'], hill: '#b8583a', night: 0 },
  sunset: { sky: ['#4a3f86', '#ff9a56'], sun: '#ffe27a', sunAt: [0.0, 0.14], lit: '#ffc890', shade: '#6d4d86', ground: ['#a8553e', '#7d3f4c'], road: '#6a5364', edge: ['#ffe6c0', '#d8402f'], leaf: ['#6d6a3c', '#8a6a3a', '#54603f'], rock: '#a84a3c', water: ['#5a4f8c', '#ff9f6a'], hill: '#7f3f5e', night: 0.25 },
  dusk: { sky: ['#2b3a72', '#f08f7a'], sun: '#ffd48a', sunAt: [-0.3, 0.1], lit: '#ffbf9a', shade: '#4f4b84', ground: ['#a98a72', '#5d6f5c'], road: '#595469', edge: ['#ffe9d0', '#d8402f'], leaf: ['#3f6f5a', '#50765a', '#33605a'], rock: '#8a7480', water: ['#33467f', '#f0967e'], hill: '#574f7c', night: 0.45 },
  night: { sky: ['#0d1230', '#3d3560'], sun: '#f4efd6', sunAt: [0.4, 0.5], lit: '#8f97c8', shade: '#2f315e', ground: ['#3a3d5e', '#2f3552'], road: '#3f3e55', edge: ['#e8dcc0', '#e0503a'], leaf: ['#2f5a5a', '#375f52', '#28505a'], rock: '#4f4d72', water: ['#141c42', '#4a4478'], hill: '#1f2347', night: 1, moon: true },
  autumn: { sky: ['#6fa3b8', '#f2e2c4'], sun: '#fff4d0', sunAt: [-0.4, 0.5], lit: '#fff0d6', shade: '#84789a', ground: ['#9a8a48', '#7a7a44'], road: '#6c6666', edge: ['#f4efe0', '#c9542c'], leaf: ['#d9772b', '#c24f28', '#e0a032'], rock: '#9c9488', water: ['#3b7f90', '#a6c8c0'], hill: '#a0835a', night: 0 },
  alpine: { sky: ['#2566a8', '#d6ecf4'], sun: '#ffffff', sunAt: [0.5, 0.6], lit: '#ffffff', shade: '#7f9cc8', ground: ['#eef4f6', '#cfdfea'], road: '#7c8494', edge: ['#f4efe0', '#d8402f'], leaf: ['#2f6f62', '#3a7d68', '#2a5f66'], rock: '#8f9bb0', water: ['#3a7fae', '#bfe3ee'], hill: '#b4cbe0', night: 0 },
  blizzard: { sky: ['#8fa6b8', '#dfe6e8'], sun: '#ffffff', sunAt: [0.2, 0.4], lit: '#f2f6f8', shade: '#8a9bb4', ground: ['#e4ebee', '#c4d2dc'], road: '#868d9a', edge: ['#f4efe0', '#e8472b'], leaf: ['#50786f', '#5c8576', '#456a70'], rock: '#9aa4b4', water: ['#6f93a8', '#d0dde2'], hill: '#bccad4', night: 0.1, near: 0.62, snowing: true },
  aurora: { sky: ['#0b1a38', '#2f7d7a'], sun: '#eafff0', sunAt: [-0.5, 0.55], lit: '#a8d8cf', shade: '#34508a', ground: ['#8fb0c8', '#6b8cb4'], road: '#4a5470', edge: ['#f0ecd8', '#e8472b'], leaf: ['#1f4f58', '#285a58', '#1a4452'], rock: '#56688c', water: ['#12305a', '#3f8f8a'], hill: '#2a4a74', night: 0.85, moon: true, snowing: true },
  murk: { sky: ['#5f7a6a', '#c9c98a'], sun: '#f7f3c0', sunAt: [0.6, 0.35], lit: '#f0eac0', shade: '#66708a', ground: ['#7d8a58', '#5f7550'], road: '#64645f', edge: ['#f0ead0', '#c9542c'], leaf: ['#4a7048', '#5d7d42', '#3c6050'], rock: '#80806c', water: ['#4a6a5c', '#a8b87e'], hill: '#7d8f68', night: 0.15, near: 0.75 },
  sunrise: { sky: ['#5a86b8', '#ffc9a0'], sun: '#fff0b8', sunAt: [0.0, 0.16], lit: '#ffe2bd', shade: '#8878a8', ground: ['#e0c08a', '#8fa060'], road: '#726a78', edge: ['#fff3dc', '#d8402f'], leaf: ['#4f8f5a', '#6a9f56', '#3f7f66'], rock: '#c4a08a', water: ['#4a8fb0', '#ffcfa8'], hill: '#a88aa0', night: 0.05 },
};

// ---------------------------------------------------------------- tours
export const TOURS = [
  { id: 'coast', name: 'Postcard Run', about: 'Beach to big city in one afternoon. Wide roads, kind bends.', seed: 11, need: 0, legs: [
    ['coast', 'noon', 'straight sweep hop bend sweep forkBeach straight ess'],
    ['farm', 'gold', 'sweep crest traffic bend forkBarn sweep hop tight'],
    ['town', 'siesta', 'bend straight tight forkAlley ess straight tight sweep'],
    ['canyon', 'redrock', 'sweep leap ess forkJump tunnel bend sweep tight'],
    ['coast', 'sunset', 'long esses bridgeBend tight forkDirt hop hairpin sweep'],
    ['city', 'night', 'traffic tight straight forkFly ess tight long bend'],
  ] },
  { id: 'peaks', name: 'High Country', about: 'Up through the timber, over the pass, down the other side.', seed: 27, need: 6, legs: [
    ['farm', 'sunrise', 'crest sweep ess traffic tight forkDirt crest bend'],
    ['forest', 'autumn', 'esses hop climb forkLogs tight sweep climb ess'],
    ['snow', 'alpine', 'climb hairpinUp straight slick hairpinUp forkIce climb tight'],
    ['snow', 'blizzard', 'slick tunnel hairpin pinch crest slick sweep hairpin'],
    ['forest', 'dusk', 'drop leap hairpinDown forkJump dive esses hop tight'],
    ['harbour', 'night', 'bridge tight ess chicane bridgeBend tight pinch hairpin'],
  ] },
  { id: 'diesel', name: 'Dust and Diesel', about: 'Freight country: hot rock, heavy traffic, no manners.', seed: 5, need: 14, legs: [
    ['canyon', 'redrock', 'leap esses forkMine pinch tight tunnel hop hairpin'],
    ['city', 'murk', 'traffic chicane tight traffic forkFly ess tight straight'],
    ['harbour', 'siesta', 'bridge chicane tight pinch bridgeBend ess hairpin traffic'],
    ['farm', 'murk', 'traffic esses forkBarn hairpin crest chicane tight traffic'],
    ['canyon', 'sunset', 'dive hairpin forkJump leap esses tunnel tight climb'],
    ['town', 'dusk', 'tight ess forkAlley chicane hairpin tight forkMarket bend'],
  ] },
  { id: 'night', name: 'The Long Night', about: 'Everything, in the dark, until the sun comes up.', seed: 42, need: 24, legs: [
    ['city', 'night', 'traffic tight esses traffic forkFly chicane hairpin'],
    ['harbour', 'night', 'bridgeBend hairpin chicane bridge pinch tight ess'],
    ['forest', 'night', 'esses forkLogs hairpin leap climb tight hop hairpin'],
    ['snow', 'aurora', 'slick hairpinUp pinch climb slick forkIce hairpin tight'],
    ['canyon', 'dusk', 'dive esses forkMine hairpin tunnel leap tight hairpin'],
    ['coast', 'sunrise', 'esses bridgeBend hairpin forkBeach chicane tight hop hairpin long'],
  ] },
];
const DAY_PAL = { coast: ['noon', 'sunset', 'dusk', 'sunrise'], farm: ['gold', 'sunrise', 'murk', 'autumn'], town: ['siesta', 'dusk', 'sunset'], canyon: ['redrock', 'sunset', 'dusk'], forest: ['autumn', 'gold', 'dusk', 'night'], snow: ['alpine', 'blizzard', 'aurora'], harbour: ['siesta', 'night', 'dusk'], city: ['night', 'murk', 'dusk'] };
const DAY_PHRASES = { any: ['straight', 'sweep', 'bend', 'tight', 'ess', 'esses', 'hairpin', 'hop', 'crest', 'chicane', 'pinch'], coast: ['forkBeach', 'forkDirt', 'bridgeBend', 'long'], farm: ['traffic', 'forkBarn', 'forkDirt', 'crest'], town: ['forkAlley', 'forkMarket', 'tight'], canyon: ['forkJump', 'forkMine', 'leap', 'tunnel', 'dive'], forest: ['forkLogs', 'forkJump', 'climb', 'drop', 'leap'], snow: ['slick', 'climb', 'hairpinUp', 'forkIce', 'tunnel'], harbour: ['bridge', 'bridgeBend', 'pinch'], city: ['traffic', 'forkFly', 'chicane'] };

// A new tour for every date: six different places in a random order.
export function dailyTour(rng, day) {
  const places = rng.pickDistinct(Object.keys(BIOMES), 6);
  const legs = places.map((b) => {
    const own = DAY_PHRASES[b], list = [];
    for (let i = 0; i < 8; i++) { let q; do q = rng.next() < 0.42 ? rng.pick(own) : rng.pick(DAY_PHRASES.any); while (q === list[list.length - 1] || (q.startsWith('fork') && list.filter((x) => x.startsWith('fork')).length >= 1)); list.push(q); }
    if (!list.some((x) => x.startsWith('fork')) && own.some((x) => x.startsWith('fork'))) list[4] = rng.pick(own.filter((x) => x.startsWith('fork')));
    return [b, rng.pick(DAY_PAL[b]), list.join(' ')];
  });
  return { id: 'daily', name: "Today's Road", about: 'A new road every day, the same for everyone.', day, legs };
}
