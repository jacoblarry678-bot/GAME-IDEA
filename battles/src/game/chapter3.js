import * as THREE from 'three';
import { LINES3 } from '../data/story3.js';
import { Seq3 } from './cinematics3.js';
import { FR, GATE_CITY, frPos as W } from '../world/fractured.js';

const T = FR.top;
const on = (g, id) => g.fractured.inside && g.fractured.islandAt(g.player.pos.x, g.player.pos.z)?.id === id && Math.abs(g.player.pos.y - g.fractured.island(id).y) < 2.5;
const toGate = () => GATE_CITY.clone().setY(2.5);
/** Waypoint inside the zone; in the city it points back to the rift gate. */
const zwp = (x, z, y = T + 1) => (g) => (g.fractured.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [FR.x + x, y, FR.z + z, yaw];

/**
 * Chapter 3 — "The Broken Timeline". Through a rift gate in the plaza into the
 * Fractured Multiverse: floating pieces of broken timelines, Timeline Locks
 * that rewind bridges into place, three corrupted Coltons and Corrupted Zero
 * Colton at the Zero Point. Same step format as Chapters 1 and 2.
 */
export const CH3_RESUME = {
  c3_open: 'c3_gate', c3_arrive: 'c3_frozen',
  c3_burnoutIntro: 'c3_toBurnt', c3_burnout: 'c3_toBurnt',
  c3_hollowIntro: 'c3_toHollow', c3_hollow: 'c3_toHollow',
  c3_riftIntro: 'c3_toRift', c3_rift: 'c3_toRift',
  c3_zeroIntro: 'c3_toZero', c3_boss: 'c3_toZero', c3_choice: 'c3_toZero',
};

/** Spawn a list of enemy types on an island. */
function spawnOn(g, id, list, near = null) {
  for (const t of list) g.spawnEnemy(t, g.fractured.spotOn(id, near, 4, 12), { fromRift: true });
}

/** Make sure the zone is loaded (used when a step is resumed from a save). */
function ensureZone(g) {
  if (!g.fractured.inside) g.fractured.setZone('fractured');
}

function arrival(id, kind, introLines, sub, fight, cpos) {
  return {
    update(m, g) {
      if (!on(g, id) || g.inCombat || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = fight + 'Intro';
      const c = g.fractured.centre(id);
      const toC = new THREE.Vector3(c.x - g.player.pos.x, 0, c.z - g.player.pos.z);
      const spot = toC.length() > 3 ? c.clone().addScaledVector(toC.normalize(), 3) : c.clone();
      const e = g.spawnEcho(kind, spot);
      g.fractured.locked = true;
      g.director.run(Seq3.variantIntro(g, e, introLines, sub), { onEnd: () => { m.go(fight); g.beginEliteFight(e); } });
    },
    cp: cpos,
  };
}

function variantFight(id, hint, next, cpos, loc) {
  return {
    obj: 'Defeat the corrupted Colton',
    loc, cp: cpos,
    enter(m, g) {
      ensureZone(g);
      g.fractured.locked = true;
      g.col.extraBound = g.fractured.arena(id, 1);
      const e = g.elite;
      if (e) g.ui.hint(e.T.tip, 10);
    },
    update(m, g) {
      const e = g.elite;
      if (!e) return;
      m.obj(`Defeat ${e.name}`, e.alive ? `${Math.ceil((e.hp / e.maxHp) * 100)}% — ${hint(e)}` : '');
    },
    on: {
      echoDown(m, g) {
        g.fractured.locked = false;
        g.col.extraBound = g.fractured.zoneBound();
        next(m, g);
      },
    },
    respawn(m, g) {
      const e = g.elite;
      if (e?.alive) { e.hp = e.maxHp; e.move = null; e.setState('idle'); if ('heat' in e) e.heat = 0; if ('blinks' in e) e.blinks = 0; }
    },
  };
}

function lockStep(lockId, island, waves, title, cpos, done) {
  return {
    obj: title,
    loc: 'Fractured Multiverse',
    cp: cpos,
    enter(m, g, opts) {
      ensureZone(g);
      g.fractured.activateLock(lockId, true);
      if (!opts.resumed) g.ui.hint(LINES3.lockTip, 9);
      m.flags.wave = 0;
    },
    wp: (g) => (g.fractured.inside ? g.fractured.locks[lockId].pos.clone().setY(T + 1) : toGate()),
    update(m, g) {
      const L = g.fractured.locks[lockId];
      if (L.done) return;
      const pct = Math.round(L.progress * 100);
      m.obj(title, `${pct}%${L.inside ? (L.contested ? ' — enemies in the circle slow it down' : '') : ' — stand inside the circle'}`);
      if (!g.fractured.inside) return;
      // waves arrive as the lock fills
      const w = waves[m.flags.wave];
      if (w && L.progress >= w.at) {
        m.flags.wave++;
        spawnOn(g, island, w.list, L.pos);
        if (m.flags.wave === 1) g.bark('isaiah', 'lock');
      }
    },
    on: {
      lockDone(m, g) {
        if (!g.fractured.locks[lockId].done || m.flags.done) return;
        m.flags.done = true;
        done(m, g);
      },
    },
    respawn(m, g) { g.fractured.activateLock(lockId, true); },
  };
}

export const CH3_STEPS = {
  c3_open: {
    obj: '…',
    loc: 'Battle City — Plaza',
    cp: [0, 0, 34, Math.PI],
    enter(m, g) { g.director.run(Seq3.open(g), { onEnd: () => m.go('c3_gate') }); },
  },

  c3_gate: {
    obj: 'Step through the rift gate in the plaza',
    sub: 'Walk up to it and press G',
    loc: 'Battle City — Plaza',
    cp: [0, 0, 34, Math.PI],
    wp: (g) => (g.fractured.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.fractured = true;
      if (!opts.resumed) g.ui.hint(LINES3.gateTip, 8);
    },
    update(m, g) {
      if (!g.fractured.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c3_arrive';
      g.director.run(Seq3.arrive(g), { onEnd: () => { m.go('c3_frozen'); g.ui.hint(LINES3.fallTip, 9); g.autosave('The Fractured Multiverse'); } });
    },
  },
  c3_arrive: { obj: '…', cp: cp(0, 76, Math.PI) },

  c3_frozen: {
    obj: 'Cross to the frozen island',
    sub: 'Follow the bridge north',
    loc: 'Fractured Multiverse — The Frozen Second',
    cp: cp(0, 72, Math.PI),
    wp: zwp(0, 46),
    enter(m, g) { g.unlocks.fractured = true; },
    update(m, g) {
      if (!m.flags.spawned) {
        if (!on(g, 'frozen') || g.director.active) return;
        m.flags.spawned = true;
        g.ui.waypoint(null);
        g.talk(LINES3.frozenArrive);
        spawnOn(g, 'frozen', ['wraith', 'wraith', 'glitchling', 'glitchling'], g.player.pos);
        g.ui.hint(LINES3.wraithTip, 11);
        return;
      }
      const left = g.enemiesAlive();
      m.obj('Defeat the Rewind Wraiths', `${left} left`);
      if (left === 0 && m.t > 2 && !m.flags.done) {
        m.flags.done = true;
        g.talk(LINES3.frozenClear, () => { m.go('c3_lock1'); });
      }
    },
    respawn(m, g) { if (m.flags.spawned && !m.flags.done && g.enemiesAlive() === 0) spawnOn(g, 'frozen', ['wraith', 'glitchling', 'glitchling']); },
  },

  c3_lock1: lockStep('lock1', 'frozen', [
    { at: 0.12, list: ['glitchling', 'glitchling', 'wraith'] },
    { at: 0.5, list: ['wraith', 'wraith', 'glitchling'] },
    { at: 0.8, list: ['brute', 'wraith'] },
  ], 'Stabilise the Timeline Lock', cp(0, 50, Math.PI), (m, g) => {
    g.fractured.setBridge('fb', true);
    g.talk(LINES3.lock1Done, () => g.ui.hint(LINES3.bridgeTip, 9));
    m.go('c3_toBurnt');
    g.autosave('First Timeline Lock');
  }),

  c3_toBurnt: {
    obj: 'Cross the phasing bridge to the burning island',
    sub: 'West of the frozen island',
    loc: 'Fractured Multiverse — The Endless Fire',
    cp: cp(0, 40, -Math.PI / 2),
    wp: zwp(-40, 44),
    enter(m, g) { ensureZone(g); g.fractured.completeLock('lock1', { quiet: true }); g.fractured.setBridge('fb', true, { quiet: true }); },
    ...arrival('burnt', 'burnout', LINES3.burnoutIntro, 'A Colton who never powered down', 'c3_burnout', cp(0, 40, -Math.PI / 2)),
  },
  c3_burnoutIntro: { obj: '…', cp: cp(-34, 44, -Math.PI / 2) },
  c3_burnout: variantFight('burnt', (e) => (e.overheatT > 0 ? 'OVERHEATED — hit him now!' : `heat ${Math.round(e.heat || 0)}% — dodge his attacks until he burns out`), (m, g) => {
    g.talk(LINES3.burnoutDown, () => { g.fractured.setBridge('bh', true); m.go('c3_toHollow'); g.autosave('Burnout Colton'); });
  }, cp(-34, 44, -Math.PI / 2), 'Fractured Multiverse — The Endless Fire'),

  c3_toHollow: {
    obj: 'Head south to the grey island',
    sub: 'A bridge has formed off the burning island',
    loc: 'Fractured Multiverse — The Hollow Street',
    cp: cp(-40, 36, Math.PI),
    wp: zwp(-40, 4),
    enter(m, g) { ensureZone(g); g.fractured.setBridge('bh', true, { quiet: true }); },
    ...arrival('hollow', 'hollow', LINES3.hollowIntro, 'A Colton with nothing left but the fight', 'c3_hollow', cp(-40, 36, Math.PI)),
  },
  c3_hollowIntro: { obj: '…', cp: cp(-40, 8, Math.PI) },
  c3_hollow: variantFight('hollow', (e) => `copying your ${e.mimic} — he blocks a kind of attack you repeat three times`, (m, g) => {
    g.talk(LINES3.hollowDown, () => { g.fractured.setBridge('hs', true); g.fractured.setBridge('sr', true); m.go('c3_toRift'); g.autosave('Hollow Colton'); });
  }, cp(-40, 8, Math.PI), 'Fractured Multiverse — The Hollow Street'),

  c3_toRift: {
    obj: 'Cross the centre to the rift island',
    sub: 'East, over the second phasing bridge',
    loc: 'Fractured Multiverse — The Door Graveyard',
    cp: cp(-32, 0, Math.PI / 2),
    wp: zwp(36, 0),
    enter(m, g) { ensureZone(g); g.fractured.setBridge('hs', true, { quiet: true }); g.fractured.setBridge('sr', true, { quiet: true }); },
    ...arrival('rift', 'rift', LINES3.riftIntro, 'A Colton lost between doors', 'c3_rift', cp(-32, 0, Math.PI / 2)),
  },
  c3_riftIntro: { obj: '…', cp: cp(28, 0, Math.PI / 2) },
  c3_rift: variantFight('rift', (e) => (e.sickT > 0 ? 'RIFT-SICK — punish him!' : `${3 - (e.blinks || 0)} blinks until he is rift-sick — watch for the purple ring`), (m, g) => {
    g.talk(LINES3.riftDown, () => { m.go('c3_lock2'); });
  }, cp(28, 0, Math.PI / 2), 'Fractured Multiverse — The Door Graveyard'),

  c3_lock2: lockStep('lock2', 'rift', [
    { at: 0.1, list: ['wraith', 'wraith', 'glitchling'] },
    { at: 0.45, list: ['wraith', 'sentry', 'glitchling', 'glitchling'] },
    { at: 0.75, list: ['brute', 'wraith', 'wraith'] },
    ], 'Stabilise the last Timeline Lock', cp(30, 0, Math.PI / 2), (m, g) => {
    g.fractured.setBridge('sz', true);
    g.talk(LINES3.lock2Done);
    m.go('c3_toZero');
    g.autosave('Second Timeline Lock');
  }),

  c3_toZero: {
    obj: 'Reach the Zero Point',
    sub: 'South of the centre island',
    loc: 'Fractured Multiverse — The Zero Point',
    cp: cp(0, 2, Math.PI),
    wp: zwp(0, -40),
    enter(m, g) {
      ensureZone(g);
      g.fractured.completeLock('lock2', { quiet: true });
      for (const id of ['fb', 'bh', 'hs', 'sr', 'sz']) g.fractured.setBridge(id, true, { quiet: true });
      g.fractured.locked = false;
    },
    update(m, g) {
      if (!on(g, 'zero') || g.inCombat || g.director.active || m.flags.go) return;
      const c = g.fractured.centre('zero');
      if (Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.z) > 19) return;
      m.flags.go = true;
      m.step = 'c3_zeroIntro';
      g.fractured.locked = true;
      g.spawnZero(W(0, T, -56));
      g.director.run(Seq3.zeroIntro(g), { onEnd: () => { m.go('c3_boss'); g.beginBossFight(); } });
    },
  },
  c3_zeroIntro: { obj: '…', cp: cp(0, -34, Math.PI) },

  c3_boss: {
    obj: 'Defeat Corrupted Zero Colton',
    loc: 'Fractured Multiverse — The Zero Point',
    cp: cp(0, -34, Math.PI),
    enter(m, g) {
      g.ui.hint('Corrupted Zero Colton learns: if you keep using the same kind of attack (light, heavy or energy), his shell adapts and blocks most of it. Switch it up.', 10);
    },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.phase === 1) sub = `Phase I — ${b.adapt.type ? `shell adapted to ${b.adapt.type.toUpperCase()} attacks: switch it up` : 'mix light, heavy and energy attacks'}`;
      else if (b.phase === 2) { const n = b.ghosts.filter((x) => x.alive).length; sub = n ? `Phase II — shatter the copies (${n} left); he takes half damage while one stands` : 'Phase II — no copies: hit the real one!'; }
      else sub = `Phase III — Corruption ${Math.round(g.corruption || 0)}% · ${b.overheatT > 0 ? 'OVERHEATED — punish him!' : 'stay out of the purple pools'}`;
      m.obj('Defeat Corrupted Zero Colton', sub);
    },
  },
  c3_choice: { obj: 'Decide what happens to the corrupted fragment', loc: 'Fractured Multiverse — The Zero Point', cp: cp(0, -34, Math.PI) },

  complete: {
    obj: 'Chapter 3 complete — explore',
    sub: 'The rift gate in the plaza leads back to the Fractured Multiverse · Memory Shards hide on the islands',
    loc: 'Fractured Multiverse',
    cp: cp(0, -34, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true });
      g.fractured.locked = false;
      g.fractured.restoreAll();
      if (g.fractured.inside) g.col.extraBound = g.fractured.zoneBound();
    },
  },
};
