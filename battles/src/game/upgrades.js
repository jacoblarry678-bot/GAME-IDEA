/**
 * Bryar's workshop. Upgrades are bought with Glitch Shards, which drop from
 * defeated enemies, Echoes and bosses and from optional finds. There is no
 * other currency and nothing to buy with real money: every upgrade is earned
 * by playing. Upgrades belong to a save file and apply to both heroes.
 */
export const UPGRADES = [
  { id: 'suit', name: 'Reinforced Weave', costs: [40, 90, 160], desc: '+10% max health per tier for both heroes.', note: 'Bryar: "It is a hoodie with plates in it. Do not wash it."' },
  { id: 'cell', name: 'Deep Cell', costs: [40, 90, 160], desc: '+12 max energy per tier.', note: 'Bryar: "More battery. Same bad decisions, for longer."' },
  { id: 'lens', name: 'Focus Lens', costs: [50, 100, 170], desc: '+12% energy damage per tier: blasts, volleys, beams and shockwaves.', note: 'Bryar: "Point it away from your face."' },
  { id: 'gauntlets', name: 'Impact Gauntlets', costs: [50, 100, 170], desc: '+8% melee damage per tier.', note: 'Bryar: "Punch the thing. Harder. That is the whole manual."' },
  { id: 'stabilizer', name: 'Rift Stabilizer', costs: [60, 130], desc: '-15% energy cost per tier for Blink, portals and Barrier Dome.', note: 'Bryar: "Portals are cheaper when they don\'t have to argue with physics."' },
  { id: 'capacitor', name: 'Charge Capacitor', costs: [60, 130], desc: '+20% transformation / Overcharge meter gain per tier.', note: 'Bryar: "Faster to power up. Not faster to calm down."' },
  // Chapter 3: only if Colton gives the corrupted fragment to Bryar
  { id: 'anchor', name: 'Zero Anchor', costs: [80, 160], requires: 'give', desc: '+8% damage per tier for both heroes; Colton\'s transformations drain 10% slower per tier.', note: 'Bryar: "Your corrupted twin\'s rock, sealed in a box. It hums. Ignore the humming."' },
  // Chapter 4: only if the Storm Sand King is sealed
  { id: 'weave', name: 'Friendship Weave', costs: [70, 140], requires: 'seal', desc: '-12% friend assist cooldowns per tier.', note: 'Spencer: "I wired the King\'s leftover storm into everyone\'s gear. It\'s fine. It\'s probably fine."' },
  { id: 'matrix', name: 'Barrier Matrix', costs: [70, 140], desc: '+25% shield strength per tier; Barrier Dome lasts 1.5 s longer per tier.', note: 'Bryar: "Isaiah\'s idea. I just made it not explode."' },
];

export class Upgrades {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() { this.shards = 0; this.tiers = {}; this.earned = 0; }

  tier(id) { return this.tiers[id] || 0; }
  def(id) { return UPGRADES.find((u) => u.id === id); }
  /** Choice-gated upgrades: `requires` names a choice outcome (Chapter 3 fragment, Chapter 4 King). */
  available(u) { return !u.requires || Object.values(this.g.choices || {}).includes(u.requires); }
  get list() { return UPGRADES.filter((u) => this.available(u)); }
  nextCost(id) { const d = this.def(id); return d.costs[this.tier(id)] ?? null; }
  maxed(id) { return this.nextCost(id) == null; }

  add(n, reason = '') {
    if (n <= 0) return;
    this.shards += n; this.earned += n;
    this.g.ui?.shards?.(this.shards, n, reason);
    this.g.events.emit('shards', { total: this.shards, n });
  }

  /** Returns { ok, why }. */
  buy(id) {
    const cost = this.nextCost(id);
    if (!this.available(this.def(id))) return { ok: false, why: 'Not available' };
    if (cost == null) return { ok: false, why: 'Already at the highest tier' };
    if (this.shards < cost) return { ok: false, why: `Needs ${cost} shards — you have ${this.shards}` };
    this.shards -= cost;
    this.tiers[id] = this.tier(id) + 1;
    this.g.onUpgradeBought?.(id, this.tiers[id]);
    return { ok: true };
  }

  serialize() { return { shards: this.shards, tiers: { ...this.tiers }, earned: this.earned }; }
  deserialize(d) {
    this.reset();
    if (!d) return;
    this.shards = d.shards || 0; this.earned = d.earned || 0;
    for (const u of UPGRADES) if (d.tiers?.[u.id]) this.tiers[u.id] = Math.min(u.costs.length, d.tiers[u.id]);
  }
}
