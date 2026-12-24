// Keys, pads and thumbs, turned into one set of controls.
const DOWN = new Set(), KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'drift', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyE: 'nitro', KeyX: 'nitro', KeyJ: 'nitro', KeyK: 'drift', KeyC: 'back', KeyQ: 'back',
};
export const touch = { on: matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches, steer: 0, drift: false, nitro: false, brake: false };
export const press = { any: () => {} };
addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (k && !e.ctrlKey && !e.metaKey && !e.altKey) { if (document.body.dataset.screen === 'race') e.preventDefault(); if (!e.repeat) { DOWN.add(e.code); press.any(k); } } });
addEventListener('keyup', (e) => { DOWN.delete(e.code); });
addEventListener('blur', () => DOWN.clear());
export const clear = () => { DOWN.clear(); touch.steer = 0; touch.drift = touch.nitro = touch.brake = false; };
const has = (n) => { for (const c of DOWN) if (KEYS[c] === n) return true; return false; };
let padWas = {};
export const pad = { start: false, a: false, b: false, x: 0, y: 0, on: false };
export function read(autogas) {
  let steer = (has('right') ? 1 : 0) - (has('left') ? 1 : 0) + touch.steer, gas = has('gas') || autogas || touch.on ? 1 : 0, brake = has('brake') || touch.brake ? 1 : 0, drift = has('drift') || touch.drift, nitro = has('nitro') || touch.nitro, back = has('back');
  const p = pads(); if (p) { const x = p.axes[0] || 0, b = (i) => (p.buttons[i] ? p.buttons[i].value : 0); if (Math.abs(x) > 0.14) steer += Math.sign(x) * ((Math.abs(x) - 0.14) / 0.86) ** 1.25; if (b(14)) steer -= 1; if (b(15)) steer += 1; if (b(7) > 0.15 || b(0)) gas = 1; if (b(6) > 0.2) brake = 1; if (b(5) || b(4) || b(1)) drift = true; if (b(2)) nitro = true; if (b(3)) back = true; }
  if (brake) gas = has('gas') && !autogas ? gas : 0;
  return { steer: Math.max(-1, Math.min(1, steer)), gas, brake, drift: !!drift, nitro: !!nitro, back };
}
function pads() { if (!navigator.getGamepads) return null; for (const p of navigator.getGamepads()) if (p && p.connected && p.mapping === 'standard') return p; return null; }
// Buttons that act once per press, for menus and pause
export function padEvents() { const p = pads(), out = []; if (!p) return out; const now = { start: p.buttons[9]?.pressed, ok: p.buttons[0]?.pressed, no: p.buttons[1]?.pressed, left: p.buttons[14]?.pressed || p.axes[0] < -0.6, right: p.buttons[15]?.pressed || p.axes[0] > 0.6, up: p.buttons[12]?.pressed || p.axes[1] < -0.6, down: p.buttons[13]?.pressed || p.axes[1] > 0.6 }; for (const k in now) if (now[k] && !padWas[k]) out.push(k); padWas = now; return out; }
// Thumbs: the left half steers by dragging, the right half has the buttons
export function bindTouch(root) {
  let id = null, x0 = 0; const zone = root.querySelector('#steer');
  zone.addEventListener('pointerdown', (e) => { id = e.pointerId; x0 = e.clientX; zone.setPointerCapture(id); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) touch.steer = Math.max(-1, Math.min(1, (e.clientX - x0) / 55)); });
  for (const n of ['pointerup', 'pointercancel']) zone.addEventListener(n, (e) => { if (e.pointerId === id) { id = null; touch.steer = 0; } });
  for (const k of ['drift', 'nitro', 'brake']) { const b = root.querySelector('#t-' + k); b.addEventListener('pointerdown', (e) => { e.preventDefault(); touch[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { touch[k] = false; }); }
}
