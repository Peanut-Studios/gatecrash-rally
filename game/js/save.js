// What the player has earned. itch.io games share one storage, so every key starts with the game's name.
const KEY = 'gatecrash-rally-v1';
const fresh = () => ({ gates: 0, races: 0, wins: 0, best: {}, car: 'hatchbackSports', tour: 'coast', level: 0, seen: {}, opt: { music: 0.6, sfx: 0.8, shake: true, sharp: false, autogas: false }, daily: null });
export class Save {
  constructor() { this.d = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) this.d = { ...this.d, ...s, opt: { ...this.d.opt, ...s.opt } }; } catch { /* private window */ } }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* private window */ } }
  wipe() { const opt = this.d.opt; this.d = fresh(); this.d.opt = opt; this.store(); }
  // best[tour][level] = best place, 1 is a win
  place(tour, level) { return this.d.best[tour]?.[level] || 0; }
  // A race left early: the gates still count, the place does not.
  leave(gates) { this.d.races++; this.d.gates += gates; this.store(); }
  finish(tour, level, rank, gates, day) {
    const d = this.d; d.races++; d.gates += gates; if (rank === 1) d.wins++;
    if (tour === 'daily') { if (!d.daily || d.daily.day !== day || rank < d.daily.rank) d.daily = { day, rank, level }; } else { const b = d.best[tour] = d.best[tour] || {}; if (!b[level] || rank < b[level]) b[level] = rank; }
    this.store();
  }
}
