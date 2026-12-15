import { storage } from './storage.js';

/**
 * Save slots: one autosave (written at mission checkpoints) and three manual
 * slots. A save is a plain JSON snapshot produced by Game.snapshot(); the
 * format is versioned so older saves can be migrated rather than discarded.
 */
export const SAVE_VERSION = 1;
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'];
const key = (slot) => `battles.save.${slot}`;

export const saves = {
  write(slot, snapshot) {
    const data = { v: SAVE_VERSION, slot, savedAt: Date.now(), ...snapshot };
    return storage.set(key(slot), data) ? data : null;
  },
  read(slot) {
    const d = storage.get(key(slot), null);
    if (!d || typeof d !== 'object') return null;
    return migrate(d);
  },
  remove(slot) { storage.remove(key(slot)); },
  list() { return SLOTS.map((slot) => ({ slot, data: this.read(slot) })); },
  latest() {
    let best = null;
    for (const { data } of this.list()) if (data && (!best || data.savedAt > best.savedAt)) best = data;
    return best;
  },
};

function migrate(d) {
  // v1 is the first format. Future versions add steps here.
  if (!d.v) d.v = 1;
  return d;
}

/** Profile = progress that belongs to the player, not to one playthrough. */
const PKEY = 'battles.profile.v1';
export class Profile {
  constructor() {
    const d = storage.get(PKEY, {}) || {};
    this.data = {
      achievements: d.achievements || {},
      tracks: d.tracks || { menu: true },
      lore: d.lore || {},
      forms: d.forms || { base: true },
      chapter1Complete: !!d.chapter1Complete,
      stats: d.stats || { enemiesDefeated: 0, bossesDefeated: 0, blocksDestroyed: 0, portalsOpened: 0, transformations: 0 },
      sandbox: d.sandbox || null,
    };
  }
  save() { storage.set(PKEY, this.data); }
  unlockTrack(id) { if (!this.data.tracks[id]) { this.data.tracks[id] = true; this.save(); return true; } return false; }
  addLore(id) { if (!this.data.lore[id]) { this.data.lore[id] = Date.now(); this.save(); return true; } return false; }
  unlockForm(id) { if (!this.data.forms[id]) { this.data.forms[id] = true; this.save(); return true; } return false; }
  stat(k, n = 1) { this.data.stats[k] = (this.data.stats[k] || 0) + n; }
}
