// Match rules: actors, weapons, loot, the rising tide and the bots.
import { World, rng, clamp, lerp, DIRS, LV, CELL, HALF, PIECE_HP, PIECE_COST, BODY_H, STEP_UP, cellOf, cellMin } from './world.js';

export const GUNS = {
  carbine: { name: 'Rivet Carbine', pool: 'light', dmg: 23, rate: .165, mag: 28, reload: 2, hip: .026, ads: .007, range: 220, auto: true, struct: 1, kick: .011, want: 32 },
  chatter: { name: 'Chatterbox', pool: 'light', dmg: 14, rate: .08, mag: 34, reload: 1.8, hip: .042, ads: .024, range: 110, auto: true, struct: .9, kick: .007, want: 14 },
  foghorn: { name: 'Foghorn', pool: 'heavy', dmg: 11, pellets: 9, rate: .85, mag: 5, reload: 2.6, hip: .06, ads: .048, range: 45, struct: .6, kick: .035, want: 7 },
  longglass: { name: 'Longglass', pool: 'heavy', dmg: 88, rate: 1.4, mag: 3, reload: 2.8, hip: .055, ads: .0006, range: 420, struct: .5, kick: .05, scope: true, want: 75 },
  mortar: { name: 'Bilge Mortar', pool: 'charge', dmg: 78, rate: 1.1, mag: 3, reload: 3, hip: .02, ads: .008, range: 150, struct: 2.2, kick: .04, blast: 5.5, speed: 38, want: 28 },
};
export const TIERS = [{ name: 'Worn', mul: 1 }, { name: 'Tuned', mul: 1.12 }, { name: 'Storied', mul: 1.26 }];
export const POOL_CAP = { light: 240, heavy: 40, charge: 12 };
export const HOOK = { rate: .45, dmg: 20, struct: 48, range: 3.1 };
export const WOOD_CAP = 500, WOOD_COLOR = 0xc79a63;
export const SEA_START = 0;
export const LEVELS = { calm: { err: 1.9, react: .95, dmg: .65 }, choppy: { err: 1.25, react: .6, dmg: .85 }, gale: { err: .75, react: .32, dmg: 1 } };
const STAGES = [ // to: fraction of the summit's height
  { wait: 60, rise: 30, to: .16, cold: 2 }, { wait: 32, rise: 28, to: .36, cold: 3 }, { wait: 28, rise: 25, to: .56, cold: 4 },
  { wait: 24, rise: 22, to: .74, cold: 6 }, { wait: 20, rise: 20, to: .9, cold: 8 }, { wait: 20, rise: 70, to: 1.35, cold: 10 },
];
const NAMES = ['Pim', 'Odo', 'Marrow', 'Tansy', 'Bosun Bea', 'Fitch', 'Lark', 'Old Tolly', 'Quill', 'Hester', 'Rook', 'Dunnock', 'Sable', 'Wim', 'Juniper', 'Cobb', 'Nettle', 'Agda', 'Pike', 'Moss', 'Teasel', 'Brill', 'Garnet', 'Ivo', 'Swift', 'Perrin', 'Dab', 'Ottoline', 'Haddock', 'Clem', 'Yarrow', 'Skerry'];

export class Sim {
  constructor(seed, { bots = 29, level = 'choppy', world = null } = {}) {
    this.world = world || new World(seed); this.R = rng(seed ^ 0x5bd1e995);
    this.level = LEVELS[level]; this.time = 0; this.sea = SEA_START; this.stage = 0; this.phase = 'wait'; this.left = STAGES[0].wait;
    this.actors = []; this.items = []; this.shells = []; this.events = this.world.events; this.over = false; this.rot = 0;
    const names = [...NAMES].sort(() => this.R() - .5);
    for (let i = 0; i < bots; i++) this.addActor(names[i % names.length], true);
    for (const s of this.world.lootSpots) this.spawnLoot(s.x, s.y, s.z, this.R() < .5 ? 1 : 2, 0);
  }
  get alive() { return this.actors.reduce((n, a) => n + !a.dead, 0); }
  get seaNext() { return this.stage < STAGES.length ? this.world.summit.y * STAGES[this.stage].to : this.sea + 3; }

  addActor(name, bot, x, z) {
    const R = this.R;
    if (bot && x === undefined) { const near = R() < .7 ? this.world.places[R() * this.world.places.length | 0] : this.world.highs[R() * this.world.highs.length | 0]; const a = R() * 6.28, d = R() * 35; x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    x = clamp(x, -225, 225); z = clamp(z, -225, 225);
    const a = { id: this.actors.length, name, bot, x, z, y: Math.max(0, this.world.height(x, z)) + 75 + R() * (bot ? 30 : 0), vx: 0, vy: 0, vz: 0, yaw: R() * 6.28, pitch: 0, hp: 100, armor: 0, wood: 40,
      slots: [null, null, null], cur: 0, ammo: { light: 0, heavy: 0, charge: 0 }, chowder: 0, patch: 0, glide: true, onGround: false, swim: false, cool: 0, reload: 0, using: null, fallY: 0,
      in: { mx: 0, mz: 0, jump: false, sprint: false, fire: false, aim: false, dive: false }, dir: null, kills: 0, dead: false, place: 0, lastHit: -99, lastBy: null, buildCool: 0, bloom: 0, stepT: 0, swing: 0 };
    if (bot) a.ai = { t: R(), goal: null, foe: null, see: 0, stuck: 0, px: x, pz: z, chk: 0, side: 0, sideT: 0, strafe: 1, ex: 0, ey: 0, wallT: 0, ban: new Set(), nerve: .7 + R() * .6, swingT: 0 };
    this.actors.push(a); return a;
  }

  // ---------- loot ----------
  spawnItem(o, x, y, z) { const it = { id: this.world.nextId++, x, y, z, ...o }; this.items.push(it); this.events.push({ t: 'item', item: it }); return it; }
  rollGun(luck) { const r = this.R(), k = r < .32 ? 'carbine' : r < .57 ? 'chatter' : r < .8 ? 'foghorn' : r < .92 ? 'longglass' : 'mortar'; const q = this.R() + luck * .22; return { kind: 'gun', gun: k, tier: q > .97 ? 2 : q > .66 ? 1 : 0, mag: GUNS[k].mag }; }
  ammoFor(gun, m = 1) { const p = GUNS[gun].pool; return { kind: 'ammo', pool: p, n: Math.round({ light: 48, heavy: 8, charge: 3 }[p] * m) }; }
  spawnLoot(x, y, z, n, luck) {
    const put = o => { let px = x, pz = z; for (let i = 0; i < 6; i++) { const a = this.R() * 6.28, d = n > 1 ? .8 + this.R() * .5 : .2, qx = x + Math.cos(a) * d, qz = z + Math.sin(a) * d; if (!this.world.blocked(qx, y, qz, .3)) { px = qx; pz = qz; break; } } this.spawnItem(o, px, this.world.ground(px, pz, y + .3), pz); };
    if (n <= 2 && this.R() < .35) { put(this.R() < .5 ? { kind: 'chowder', n: 1 } : { kind: 'patch', n: 1 }); return; }
    const g = this.rollGun(luck); put(g); put(this.ammoFor(g.gun));
    if (n > 2) { put(this.R() < .5 ? { kind: 'chowder', n: 1 } : { kind: 'patch', n: 1 }); if (this.R() < .7) put({ kind: 'wood', n: 40 }); }
    if (luck > 2) { put({ kind: 'patch', n: 2 }); put(this.ammoFor(g.gun, 2)); put({ kind: 'wood', n: 100 }); }
  }
  openChest(a, c) { if (c.open || c.fall > 0) return; c.open = true; this.spawnLoot(c.x, c.y, c.z, 4, c.special ? 4 : 1); this.events.push({ t: 'chest', chest: c, actor: a }); }
  removeItem(it) { const i = this.items.indexOf(it); if (i >= 0) { this.items.splice(i, 1); this.events.push({ t: 'itemgone', item: it }); } }
  autoTake(a, it) {
    if (it.kind === 'ammo') { const cap = POOL_CAP[it.pool]; if (a.ammo[it.pool] >= cap) return false; a.ammo[it.pool] = Math.min(cap, a.ammo[it.pool] + it.n); }
    else if (it.kind === 'wood') { if (a.wood >= WOOD_CAP) return false; a.wood = Math.min(WOOD_CAP, a.wood + it.n); }
    else if (it.kind === 'gun') { const i = a.slots.indexOf(null); if (i < 0 || it.dropped > this.time) return false; a.slots[i] = { gun: it.gun, tier: it.tier, mag: it.mag }; if (a.cur === 0 && !a.build) this.equip(a, i + 1); }
    else { if (a[it.kind] >= 5) return false; a[it.kind] = Math.min(5, a[it.kind] + it.n); }
    this.removeItem(it); this.events.push({ t: 'pickup', actor: a, item: it }); return true;
  }
  swapGun(a, it) {
    if (it.kind !== 'gun') return this.autoTake(a, it);
    if (a.slots.includes(null)) { it.dropped = 0; return this.autoTake(a, it); }
    const i = Math.max(0, a.cur - 1), old = a.slots[i]; a.slots[i] = { gun: it.gun, tier: it.tier, mag: it.mag };
    this.removeItem(it); this.spawnItem({ kind: 'gun', ...old, dropped: this.time + 1.5 }, a.x, this.world.ground(a.x, a.z, a.y), a.z);
    this.equip(a, i + 1, true); this.events.push({ t: 'pickup', actor: a, item: it });
  }
  nearest(a, r = 2.3) {
    let best = null, bd = r;
    for (const c of this.world.chests) if (!c.open && !c.fall && Math.abs(c.y - a.y) < 2) { const d = Math.hypot(c.x - a.x, c.z - a.z) - .3; if (d < bd) { bd = d; best = { chest: c }; } }
    if (!best) for (const it of this.items) if (it.kind === 'gun' && Math.abs(it.y - a.y) < 2) { const d = Math.hypot(it.x - a.x, it.z - a.z); if (d < bd) { bd = d; best = { item: it }; } }
    return best;
  }
  interact(a) { const n = this.nearest(a); if (!n) return false; n.chest ? this.openChest(a, n.chest) : this.swapGun(a, n.item); return true; }
  equip(a, i, force) { if (i === a.cur && !force || i > 0 && !a.slots[i - 1]) return; a.cur = i; a.reload = 0; a.using = null; a.cool = Math.max(a.cool, .22); }
  startReload(a) { const s = a.slots[a.cur - 1]; if (!s || a.reload > 0 || a.using) return; const g = GUNS[s.gun]; if (s.mag >= g.mag || !a.ammo[g.pool]) return; a.reload = g.reload; this.events.push({ t: 'reload', actor: a }); }
  use(a, kind) { if (a.using || !a[kind] || a.glide || a.swim || (kind === 'chowder' ? a.hp >= 100 : a.armor >= 100)) return false; a.using = { kind, t: kind === 'chowder' ? 2.6 : 2.2 }; a.reload = 0; return true; }

  // ---------- fighting ----------
  aimDir(a) { if (a.dir) return a.dir; const c = Math.cos(a.pitch); return [-Math.sin(a.yaw) * c, Math.sin(a.pitch), -Math.cos(a.yaw) * c]; }
  castAll(o, d, max, self) {
    const h = this.world.ray(o[0], o[1], o[2], d[0], d[1], d[2], max); let t = h.t, obj = h.obj, actor = null, head = false;
    for (const b of this.actors) {
      if (b === self || b.dead) continue;
      const ex = o[0] - b.x, ez = o[2] - b.z, along = -(ex * d[0] + ez * d[2]); if (along < -1) continue;
      const hy = o[1] - (b.y + 1.52), B = ex * d[0] + hy * d[1] + ez * d[2], C = ex * ex + hy * hy + ez * ez - .33 * .33, D = B * B - C;
      if (D > 0) { const q = -B - Math.sqrt(D); if (q > 0 && q < t) { t = q; actor = b; head = true; } }
      const A = d[0] * d[0] + d[2] * d[2], b2 = ex * d[0] + ez * d[2], c2 = ex * ex + ez * ez - .47 * .47, D2 = b2 * b2 - A * c2;
      if (D2 > 0 && A > 1e-6) { const q = (-b2 - Math.sqrt(D2)) / A, y = o[1] + d[1] * q; if (q > 0 && q < t && y > b.y && y < b.y + 1.28) { t = q; actor = b; head = false; } }
    }
    return { t, obj, actor, head };
  }
  hurt(b, dmg, by, how, head = false) {
    if (b.dead || this.over) return; if (by?.bot && !b.bot) dmg *= this.level.dmg;
    if (by?.bot && b.bot && how !== 'tide') dmg *= .1 + .06 * this.stage; // bots thin each other out slowly, so the tide matters
    const pure = how === 'tide' || how === 'fall';
    if (!pure && b.armor > 0) { const s = Math.min(b.armor, dmg); b.armor -= s; dmg -= s; this.events.push({ t: 'hit', actor: b, by, dmg: s, head, armor: true }); if (dmg <= 0) { b.lastHit = this.time; b.lastBy = by; return; } }
    b.hp -= dmg; if (!pure) { b.lastHit = this.time; if (by) b.lastBy = by; }
    this.events.push({ t: 'hit', actor: b, by, dmg, head, how });
    if (b.hp <= 0) this.kill(b, by || (this.time - b.lastHit < 12 ? b.lastBy : null), how);
  }
  kill(b, by, how) {
    if (by === b) by = null;
    b.place = this.alive; b.dead = true; b.hp = 0; if (by) by.kills++;
    const y = this.world.ground(b.x, b.z, b.y), put = o => { const a = this.R() * 6.28; this.spawnItem(o, b.x + Math.cos(a) * .9, y, b.z + Math.sin(a) * .9); };
    for (const s of b.slots) if (s) put({ kind: 'gun', ...s });
    for (const p in b.ammo) if (b.ammo[p]) put({ kind: 'ammo', pool: p, n: b.ammo[p] });
    if (b.wood > 10) put({ kind: 'wood', n: Math.min(150, Math.round(b.wood)) }); if (b.chowder) put({ kind: 'chowder', n: b.chowder }); if (b.patch) put({ kind: 'patch', n: b.patch });
    this.events.push({ t: 'kill', actor: b, by, how, left: this.alive });
    if (this.alive <= 1) { this.over = true; const w = this.actors.find(a => !a.dead); if (w) w.place = 1; this.events.push({ t: 'over', winner: w }); }
  }
  strike(a) { // boathook: gather, break things, bonk people
    a.cool = HOOK.rate; a.swing = 1; const o = [a.x, a.y + 1.45, a.z], d = this.aimDir(a), h = this.castAll(o, d, HOOK.range + (a.bot ? 0 : .4), a);
    this.events.push({ t: 'swing', actor: a });
    if (h.actor) return this.hurt(h.actor, HOOK.dmg, a, 'Boathook', false);
    if (!h.obj || h.obj === 'ground') return; const p = h.obj; let got = 0;
    if (p.kind) { p.hp -= 25; got = p.kind === 'tree' ? 14 : 11; if (p.hp <= 0) this.world.removeProp(p); }
    else { got = p.owner !== null ? 0 : 7; this.world.damagePiece(p, HOOK.struct); }
    a.wood = Math.min(WOOD_CAP, a.wood + got);
    this.events.push({ t: 'chop', actor: a, x: o[0] + d[0] * h.t, y: o[1] + d[1] * h.t, z: o[2] + d[2] * h.t, got, obj: p });
  }
  fire(a) {
    const s = a.slots[a.cur - 1]; if (!s) return this.strike(a);
    const g = GUNS[s.gun]; if (a.reload > 0) return; if (s.mag <= 0) return this.startReload(a);
    s.mag--; a.cool = g.rate; const mul = TIERS[s.tier].mul, o = [a.x, a.y + 1.45, a.z], base = this.aimDir(a);
    let sp = (a.in.aim ? g.ads : g.hip) * (1 + a.bloom) * (a.onGround ? 1 : 1.6) * (Math.hypot(a.vx, a.vz) > 6 ? 1.25 : 1); a.bloom = Math.min(1.2, a.bloom + .16);
    if (a.bot) sp *= .6;
    const ends = [], acc = new Map();
    for (let i = 0; i < (g.pellets || 1); i++) {
      const u = () => (this.R() + this.R() - 1) * sp, d = [base[0] + u(), base[1] + u(), base[2] + u()], n = Math.hypot(...d); d[0] /= n; d[1] /= n; d[2] /= n;
      if (g.blast) { this.shells.push({ id: this.world.nextId++, x: o[0] + d[0], y: o[1] + d[1], z: o[2] + d[2], vx: d[0] * g.speed, vy: d[1] * g.speed + 3, vz: d[2] * g.speed, by: a, mul, life: 6 }); continue; }
      const h = this.castAll(o, d, g.range, a); ends.push([o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t, h.actor ? 2 : h.obj ? 1 : 0]);
      const fall = g.pellets ? clamp(1.25 - h.t / 32, .25, 1) : s.gun === 'longglass' ? 1 : clamp(1.35 - h.t / (g.range * .75), .5, 1);
      if (h.actor) { const e = acc.get(h.actor) || { d: 0, head: false }; e.d += g.dmg * mul * fall * (h.head ? (g.pellets ? 1.3 : 1.75) : 1); e.head ||= h.head; acc.set(h.actor, e); }
      else if (h.obj && h.obj !== 'ground') { if (h.obj.kind) { h.obj.hp -= g.dmg * .25; if (h.obj.hp <= 0) this.world.removeProp(h.obj); } else this.world.damagePiece(h.obj, g.dmg * mul * g.struct); }
    }
    this.events.push({ t: 'shot', actor: a, gun: s.gun, ends });
    for (const [b, e] of acc) this.hurt(b, e.d, a, g.name, e.head);
    if (s.mag <= 0) this.startReload(a);
  }
  explode(s, x, y, z) {
    const g = GUNS.mortar; this.events.push({ t: 'boom', x, y, z });
    for (const p of [...this.world.pieces.values()]) { const d = Math.hypot(cellMin(p.cx) + (p.type === 'floor' || p.type === 'ramp' || !p.rot ? 2 : 0) - x, p.lv * LV + (p.type === 'floor' ? 0 : 1.5) - y, cellMin(p.cz) + (p.type === 'floor' || p.type === 'ramp' || p.rot ? 2 : 0) - z); if (d < g.blast) this.world.damagePiece(p, g.dmg * g.struct * s.mul * (1.1 - d / g.blast)); }
    for (const b of this.actors) if (!b.dead) { const d = Math.hypot(b.x - x, b.y + .9 - y, b.z - z); if (d < g.blast) { this.hurt(b, g.dmg * s.mul * (1.15 - d / g.blast) * (b === s.by ? .45 : 1), s.by, g.name); const k = 9 * (1 - d / g.blast) / (d || 1); b.vx += (b.x - x) * k; b.vz += (b.z - z) * k; b.vy += 5 * (1 - d / g.blast); } }
  }

  // ---------- building ----------
  planBuild(a, type) {
    const W = this.world, cx = cellOf(a.x), cz = cellOf(a.z), f = ((Math.round(-a.yaw / (Math.PI / 2)) % 4) + 4) % 4, [dx, dz] = DIRS[f];
    W.ground(a.x, a.z, a.y + .1); const on = a.onGround ? W.lastRamp : null; const lv = Math.floor((a.y + 1.2) / LV); let tries;
    const climbing = on && on.rot === f;
    if (type === 'ramp') tries = climbing ? [[cx + dx, cz + dz, on.lv + 1]] : [[cx + dx, cz + dz, lv], [cx + dx, cz + dz, lv - 1], [cx, cz, lv], [cx, cz, lv - 1]];
    else if (type === 'floor') tries = climbing ? [[cx + dx, cz + dz, on.lv + 1]] : a.pitch > .4 ? [[cx, cz, lv + 1]] : a.pitch < -.75 ? [[cx, cz, lv], [cx, cz, lv - 1]] : [[cx + dx, cz + dz, lv], [cx + dx, cz + dz, lv - 1], [cx, cz, lv]];
    else { const ex = cx + (f === 1 ? 1 : 0), ez = cz + (f === 2 ? 1 : 0), l = climbing ? on.lv + 1 : lv, s = climbing ? [dx, dz] : [0, 0]; tries = a.pitch > .4 ? [[ex, ez, l + 1]] : [[ex + s[0], ez + s[1], l], [ex, ez, l - (climbing ? 1 : 0)], [ex, ez, l - 1], [ex, ez, l + 1]]; }
    const rot = type === 'ramp' ? f : type === 'floor' ? 0 : f % 2;
    for (const [x, z, l] of tries) if (W.canPlace(type, x, z, l, rot)) return { type, cx: x, cz: z, lv: l, rot, ok: a.wood >= PIECE_COST };
    const [x, z, l] = tries[0]; return { type, cx: x, cz: z, lv: l, rot, ok: false };
  }
  build(a, type) {
    if (a.dead || a.glide || a.buildCool > 0 || a.wood < PIECE_COST) return null; const p = this.planBuild(a, type); if (!p.ok) return null;
    const n = this.world.addPiece(type, p.cx, p.cz, p.lv, p.rot, WOOD_COLOR, PIECE_HP, a.id); if (!n) return null; n.grow = true;
    (this.growing ||= new Set()).add(n); a.wood -= PIECE_COST; a.buildCool = .13; a.using = null;
    for (const b of this.actors) if (!b.dead && cellOf(b.x) === p.cx && cellOf(b.z) === p.cz && (type === 'ramp' || type === 'floor')) { const s = type === 'floor' ? p.lv * LV : this.world.rampY(n, b.x, b.z); if (s > b.y && s < b.y + 1.6) { b.y = s; b.vy = Math.max(0, b.vy); b.fallY = s; } }
    return n;
  }

  // ---------- step ----------
  update(dt) {
    this.time += dt; this.tide(dt);
    for (const a of this.actors) if (!a.dead) { if (a.bot) this.think(a, dt); this.move(a, dt); }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]; s.vy -= 14 * dt; const l = Math.hypot(s.vx, s.vy, s.vz), h = this.castAll([s.x, s.y, s.z], [s.vx / l, s.vy / l, s.vz / l], l * dt + .1, s.by);
      s.life -= dt; if (h.actor || h.obj || s.life < 0 || s.y < this.sea) { const k = Math.max(0, h.t - .15) / l; this.shells.splice(i, 1); s.gone = true; this.explode(s, s.x + s.vx * k, s.y + s.vy * k, s.z + s.vz * k); } else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
    }
    for (const c of this.world.chests) if (c.fall > 0) { c.fall = Math.max(0, c.fall - 9 * dt); }
    if (this.growing) for (const p of this.growing) { p.hp = Math.min(p.max, p.hp + 45 * dt); if (p.hp >= p.max || !this.world.pieces.has(p.key)) this.growing.delete(p); }
  }
  tide(dt) {
    const S = STAGES[this.stage];
    if (!S) { this.sea += .45 * dt; } else if ((this.left -= dt) <= 0) {
      if (this.phase === 'wait') { this.phase = 'rise'; this.left = S.rise; this.from = this.sea; this.events.push({ t: 'bell', stage: this.stage }); }
      else { this.sea = this.seaNext; this.stage++; this.phase = 'wait'; this.left = STAGES[this.stage]?.wait ?? 0; this.buoy(); }
    } else if (this.phase === 'rise') this.sea = lerp(this.seaNext, this.from, this.left / S.rise);
    this.rot += dt;
    if (this.rot > 1) { this.rot = 0; // salt rots drowned timber, so the last towers cannot stand for ever
      if (this.stage >= 4) for (const p of [...this.world.pieces.values()]) if (p.lv * LV + 1.5 < this.sea) this.world.damagePiece(p, 9); }
  }
  buoy() { // a bell buoy drops with better gear on ground that will stay dry a while
    if (this.stage > 4) return; const ok = this.world.highs.filter(h => h.y > this.seaNext + 1 && !this.world.blocked(h.x, h.y, h.z, 1.2)); const h = ok[this.R() * ok.length | 0]; if (!h) return;
    const c = this.world.addChest(h.x, h.y, h.z, true); c.fall = 90; this.events.push({ t: 'buoy', chest: c });
  }
  move(a, dt) {
    const W = this.world, I = a.in; a.cool -= dt; a.buildCool -= dt; a.bloom = Math.max(0, a.bloom - dt * .9); a.swing = Math.max(0, a.swing - dt * 3);
    if (a.reload > 0 && (a.reload -= dt) <= 0) { const s = a.slots[a.cur - 1]; if (s) { const g = GUNS[s.gun], n = Math.min(g.mag - s.mag, a.ammo[g.pool]); s.mag += n; a.ammo[g.pool] -= n; } }
    if (a.using && (a.using.t -= dt) <= 0) { const k = a.using.kind; a[k]--; if (k === 'chowder') a.hp = Math.min(100, a.hp + 50); else a.armor = Math.min(100, a.armor + 50); a.using = null; this.events.push({ t: 'used', actor: a, kind: k }); }
    const len = Math.hypot(I.mx, I.mz) || 1; let mx = I.mx / Math.max(1, len), mz = I.mz / Math.max(1, len);
    if (a.glide) {
      const sp = I.dive ? 11 : 15, k = 1 - Math.exp(-2.5 * dt); a.vx += (mx * sp - a.vx) * k; a.vz += (mz * sp - a.vz) * k; a.vy = I.dive ? -26 : -9;
      a.x = clamp(a.x + a.vx * dt, -235, 235); a.z = clamp(a.z + a.vz * dt, -235, 235); a.y += a.vy * dt;
      const g = Math.max(W.ground(a.x, a.z, a.y + 1), this.sea - 1.2); if (a.y <= g) { a.y = g; a.glide = false; a.vy = 0; a.fallY = g; this.events.push({ t: 'land', actor: a }); }
      return;
    }
    a.swim = this.sea > a.y + 1.15 && a.y < this.sea;
    let sp = a.swim ? 3.6 : I.aim ? 3.4 : I.sprint ? 7.6 : 5.4; if (a.using) sp = Math.min(sp, 2.6);
    if (!a.swim && this.sea > a.y + .35) sp *= .7;
    const k = 1 - Math.exp(-(a.onGround ? 13 : 4) * dt); a.vx += (mx * sp - a.vx) * k; a.vz += (mz * sp - a.vz) * k;
    const step = a.swim ? 1.5 : STEP_UP, stuck = W.blocked(a.x, a.y, a.z); a.bump = null;
    const tryMove = (nx, nz) => { if (Math.abs(nx) > HALF - 4 || Math.abs(nz) > HALF - 4) return false; const ny = Math.max(a.y, Math.min(W.ground(nx, nz, a.y, step), a.y + step)), h = W.height(nx, nz); if (h > a.y + 1 && !a.swim) return false; const b = W.blocked(nx, ny, nz); if (b && !stuck) { a.bump = b; return false; } a.x = nx; a.z = nz; return true; };
    if (!tryMove(a.x + a.vx * dt, a.z + a.vz * dt)) { if (!tryMove(a.x + a.vx * dt, a.z)) a.vx *= .2; if (!tryMove(a.x, a.z + a.vz * dt)) a.vz *= .2; }
    const g = W.ground(a.x, a.z, a.y, step);
    if (a.swim && g < this.sea - 1.2) { a.y += clamp(this.sea - 1.2 - a.y, -4 * dt, 4 * dt); a.y = Math.max(a.y, g); a.vy = 0; a.fallY = a.y; a.onGround = false; if (I.jump && this.world.ground(a.x, a.z, a.y, 1.5) > a.y) a.y += .5; }
    else {
      if (a.onGround && I.jump && a.y <= g + .1) { a.vy = 8.7; a.onGround = false; this.events.push({ t: 'jump', actor: a }); }
      a.vy -= 23 * dt; let ny = a.y + a.vy * dt;
      if (a.vy > 0) { const c = W.ceiling(a.x, a.z, a.y); if (ny + BODY_H > c - .1) { ny = Math.min(ny, Math.max(a.y, c - .1 - BODY_H)); a.vy = 0; } }
      const snap = a.onGround && a.vy <= 0 ? .55 : 0;
      if (ny <= g + snap) { const fell = a.fallY - g; if (!a.onGround && fell > 8 && this.sea < g + .5) this.hurt(a, (fell - 8) * 7, null, 'fall'); a.y = a.y < g ? Math.min(g, a.y + 9 * dt + .02) : g; if (a.y < g - .4) a.y = g; a.vy = 0; a.onGround = true; a.fallY = a.y; }
      else { a.y = ny; a.onGround = false; a.fallY = Math.max(a.fallY, a.y); }
    }
    if (a.swim) { a.cold = (a.cold || 0) + dt; if (a.cold > 1) { a.cold = 0; this.hurt(a, STAGES[Math.min(this.stage, 5)].cold, null, 'tide'); if (a.dead) return; } } else a.cold = 0;
    for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i]; if (it && Math.abs(it.x - a.x) < 1.3 && Math.abs(it.z - a.z) < 1.3 && Math.abs(it.y - a.y) < 1.8) this.autoTake(a, it); }
    if (I.fire && a.cool <= 0 && !a.build) { a.using = null; this.fire(a); }
  }

  // ---------- bots ----------
  think(a, dt) {
    const A = a.ai, I = a.in, W = this.world, R = this.R; I.jump = false; I.fire = false; I.aim = false; I.sprint = true;
    A.t -= dt; A.wallT -= dt; A.sideT -= dt;
    if (a.glide) { if (!A.goal) A.goal = this.lootGoal(a, 90) || W.summit; this.steer(a, A.goal.x, A.goal.z); if (Math.hypot(A.goal.x - a.x, A.goal.z - a.z) < 3) I.mx = I.mz = 0; I.dive = a.y - W.height(a.x, a.z) > 45; return; }
    const armed = a.slots.some(s => s && (s.mag || a.ammo[GUNS[s.gun].pool]));
    if (A.t <= 0) { A.t = .22 + R() * .15; this.look(a, armed); this.choose(a, armed); }
    if (this.time - a.lastHit < .4 && a.lastBy && !a.lastBy.dead && !A.foe) { A.foe = a.lastBy; A.see = 0; }
    const f = A.foe && !A.foe.dead ? A.foe : null, wet = a.y < this.sea + 1.5;
    // The last stand: when nothing on the island will stay dry, stairs go up.
    if (this.stage >= 5 && this.sea > W.summit.y - 7 && Math.hypot(a.x - W.summit.x, a.z - W.summit.z) < 26 && a.y < this.sea + 8 && a.wood >= PIECE_COST) {
      if (A.up === undefined || (a.bump && R() < .05)) A.up = R() * 4 | 0;
      a.yaw = -A.up * Math.PI / 2; a.pitch = 0; this.build(a, 'ramp'); I.mx = DIRS[A.up][0]; I.mz = DIRS[A.up][1];
      const c = A.up % 2 ? cellMin(cellOf(a.z)) + 2 - a.z : cellMin(cellOf(a.x)) + 2 - a.x; if (A.up % 2) I.mz += clamp(c, -.4, .4); else I.mx += clamp(c, -.4, .4);
      return;
    }
    if (f && A.vis && armed) {
      const dx = f.x - a.x, dz = f.z - a.z, d = Math.hypot(dx, dz) || 1, s = a.slots[a.cur - 1], g = s && GUNS[s.gun]; A.see += dt;
      const e = this.level.err * A.nerve * clamp(1.7 - A.see * .45, .55, 1.7) * (Math.hypot(f.vx, f.vz) > 4 ? 1.35 : .9); A.ex += (R() - .5 - A.ex * .5) * dt * 9; A.ey += (R() - .5 - A.ey * .5) * dt * 9;
      const lead = g?.blast ? d / g.speed : 0, ty = f.y + (g?.blast ? .2 : 1) + (g?.blast ? 7 * lead * lead - 3 * lead : 0);
      a.yaw = Math.atan2(-(dx + f.vx * lead), -(dz + f.vz * lead)) + A.ex * .075 * e; a.pitch = Math.atan2(ty - a.y - 1.45, d) + A.ey * .055 * e;
      I.aim = d > 18; I.sprint = false; if (R() < dt * .7) A.strafe *= -1;
      const want = g ? g.want : 2, fw = d > want * 1.3 ? 1 : d < want * .6 ? -.7 : 0; I.mx = dx / d * fw - dz / d * A.strafe * .8; I.mz = dz / d * fw + dx / d * A.strafe * .8;
      if (wet) { this.steer(a, A.goal?.x ?? W.summit.x, A.goal?.z ?? W.summit.z); } else if (W.height(a.x + I.mx * 3, a.z + I.mz * 3) < this.sea) A.strafe *= -1, I.mx = I.mz = 0;
      if (R() < dt * .35) I.jump = true;
      I.fire = A.see > this.level.react && (!g?.blast || d > 9) && d < (g?.range ?? 3); if (g && !g.auto && a.cool > -.12) I.fire = false;
      if (this.time - a.lastHit < .3 && A.wallT <= 0 && a.wood >= PIECE_COST && d > 7) { A.wallT = 5 + R() * 6; if (R() < .6) this.build(a, 'wall'); }
      return;
    }
    A.see = 0; if (a.cur) { const s = a.slots[a.cur - 1]; if (s && s.mag < GUNS[s.gun].mag * .6) this.startReload(a); }
    if (!wet && !f && (a.hp < 65 && a.chowder && this.use(a, 'chowder') || a.armor < 50 && a.patch && this.use(a, 'patch'))) A.goalHold = 1;
    if (a.using) { I.mx = I.mz = 0; return; }
    if (A.goal) {
      const d = Math.hypot(A.goal.x - a.x, A.goal.z - a.z);
      if (d < 1.4) { if (A.goal.chest && !A.goal.chest.open && Math.abs(A.goal.chest.y - a.y) < 2) this.openChest(a, A.goal.chest); else if (A.goal.item && Math.abs(A.goal.item.y - a.y) < 2 && this.items.includes(A.goal.item)) this.swapGun(a, A.goal.item); else if (A.goal.ref) A.ban.add(A.goal.ref); A.goal = null; I.mx = I.mz = 0; }
      else this.steer(a, A.goal.x, A.goal.z);
    }
    // Unstick: hop, sidestep, then break through.
    A.chk += dt;
    if (A.chk > .7) { const moved = Math.hypot(a.x - A.px, a.z - A.pz); A.px = a.x; A.pz = a.z; A.chk = 0; if (A.goal && moved < 1.1) { A.stuck++; if (A.stuck % 3 === 1) I.jump = true; else if (A.stuck % 3 === 2) { A.side = R() < .5 ? 1.3 : -1.3; A.sideT = .9; } else { A.breakT = 2; A.sideT = 0; } if (A.stuck > 11 && A.goal.ref) { A.ban.add(A.goal.ref); A.goal = null; A.stuck = 0; } } else A.stuck = Math.max(0, A.stuck - .5); }
    if (A.breakT > 0) { A.breakT -= dt; const b = a.bump; if (b) { A.last = a.cur || A.last; this.equip(a, 0); const p = b; const tx = p.kind ? p.x : a.x + I.mx * 2, tz = p.kind ? p.z : a.z + I.mz * 2; a.yaw = Math.atan2(-(tx - a.x), -(tz - a.z)); a.pitch = p.type === 'floor' || p.type === 'ramp' ? .5 : -.05; I.fire = true; } }
    else if (a.wood < 120 && armed && this.stage < 5 && !A.foe) { const p = W.near(W.propCells, a.x, a.z).find(p => Math.hypot(p.x - a.x, p.z - a.z) < p.r + 1.9); if (p) { this.equip(a, 0); a.yaw = Math.atan2(a.x - p.x, a.z - p.z); a.pitch = -.05; I.mx *= .1; I.mz *= .1; A.chk = 0; I.fire = true; } else if (!a.cur) this.bestGun(a, 25); }
    else if (!a.cur && armed) this.bestGun(a, 25);
  }
  steer(a, x, z) {
    let dx = x - a.x, dz = z - a.z; const d = Math.hypot(dx, dz) || 1, A = a.ai; dx /= d; dz /= d;
    if (A.sideT > 0) { const c = Math.cos(A.side), s = Math.sin(A.side); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
    a.in.mx = dx; a.in.mz = dz; const w = Math.atan2(-dx, -dz); a.yaw += Math.atan2(Math.sin(w - a.yaw), Math.cos(w - a.yaw)) * .15; a.pitch *= .9;
  }
  bestGun(a, d) { let b = 0, bs = -1; a.slots.forEach((s, i) => { if (!s) return; const g = GUNS[s.gun]; if (!s.mag && !a.ammo[g.pool]) return; const q = 1 / (1 + Math.abs(Math.log(d / g.want))) + s.tier * .1 + (s.mag ? .25 : 0); if (q > bs) { bs = q; b = i + 1; } }); if (b !== a.cur) this.equip(a, b); }
  look(a, armed) {
    const A = a.ai, c = []; A.vis = false;
    for (const b of this.actors) if (b !== a && !b.dead && !b.glide) { const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (d < (b.bot ? 17 + this.stage * 9 : 55 + this.stage * 8) || b === a.lastBy && this.time - a.lastHit < 5 && d < 110) { const front = -(Math.sin(a.yaw) * (b.x - a.x) + Math.cos(a.yaw) * (b.z - a.z)) / (d || 1); if (front > .1 || d < 14 || b === A.foe || b === a.lastBy) c.push([b === A.foe ? d * .6 : d, b, d]); } }
    c.sort((p, q) => p[0] - q[0]); let found = null;
    for (const [, b, d] of c.slice(0, 3)) { const o = [a.x, a.y + 1.45, a.z], v = [(b.x - a.x) / d, (b.y - .35 - a.y) / d, (b.z - a.z) / d]; if (W_clear(this.world, o, v, d)) { found = b; A.vis = true; if (armed) this.bestGun(a, d); break; } }
    if (found !== A.foe) A.see = 0; A.foe = found;
  }
  lootGoal(a, r) {
    const A = a.ai, W = this.world; let best = null, bs = r; const low = this.sea + 1, need = !a.slots.some(Boolean);
    const dist = o => Math.hypot(o.x - a.x, o.z - a.z) + Math.abs(o.y - (a.glide ? o.y : a.y)) * 4;
    for (const c of W.chests) if (!c.open && !c.fall && c.y > low && !A.ban.has(c.id)) { const d = dist(c) * (c.special ? .5 : 1) * (.8 + this.R() * .4); if (d < bs) { bs = d; best = { x: c.x, z: c.z, chest: c, ref: c.id }; } }
    for (const it of this.items) if (it.y > low && !A.ban.has(it.id)) {
      if (it.kind === 'gun' ? !(need || a.slots.includes(null) && !a.slots.some(s => s?.gun === it.gun)) : it.kind === 'ammo' ? !a.slots.some(s => s && GUNS[s.gun].pool === it.pool) || a.ammo[it.pool] > POOL_CAP[it.pool] * .5 : it.kind === 'wood' ? a.wood > 150 : a[it.kind] > 2) continue;
      const d = dist(it) * (it.kind === 'gun' && need ? .6 : 1.2); if (d < bs) { bs = d; best = { x: it.x, z: it.z, item: it, ref: it.id }; } }
    return best;
  }
  choose(a, armed) {
    const A = a.ai, W = this.world, R = this.R, soon = this.phase === 'rise' || this.left < 28, need = soon ? this.seaNext + 1.2 : this.sea + 1.2;
    if (this.stage >= 5 || need > W.summit.y - 2) { if (Math.hypot(a.x - W.summit.x, a.z - W.summit.z) > 9) A.goal = { x: W.summit.x + Math.sin(a.id * 2.4) * 7, z: W.summit.z + Math.cos(a.id * 2.4) * 7, high: true }; return; }
    if (a.y < need) { if (A.goal?.high && W.height(A.goal.x, A.goal.z) > need) return; let b = null, bs = 1e9; for (let i = 0; i < 40; i++) { const h = W.highs[R() * W.highs.length | 0]; if (h.y <= need + .5) continue; const d = Math.hypot(h.x - a.x, h.z - a.z); if (d < bs) { bs = d; b = h; } } b ||= W.summit; A.goal = { x: b.x, z: b.z, high: true }; return; }
    if (A.goal && (!A.goal.chest || !A.goal.chest.open) && (!A.goal.item || this.items.includes(A.goal.item)) && !(A.goal.roam && R() < .04)) return;
    A.goal = this.lootGoal(a, armed ? 45 : 140);
    if (!A.goal) { let b = W.summit; for (let i = 0; i < 12; i++) { const h = W.highs[R() * W.highs.length | 0], d = Math.hypot(h.x - a.x, h.z - a.z); if (h.y > this.seaNext && d > 20 && d < 95) { b = h; break; } } A.goal = { x: b.x, z: b.z, roam: true }; }
  }
}
const W_clear = (w, o, v, d) => w.ray(o[0], o[1], o[2], v[0], v[1], v[2], d).t >= d - .5;
