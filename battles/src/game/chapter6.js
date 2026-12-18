import { LINES6 } from '../data/story6.js';
import { Seq6 } from './cinematics6.js';
import { SP, GATE_CITY_SP, spPos as W } from '../world/spored.js';
import { spawnSpored, FeederRoot } from '../entities/spored-enemies.js';

const T = SP.top;
const areaIs = (g, id) => g.spored.inside && g.spored.areaAt(g.player.pos.x, g.player.pos.z)?.id === id;
const near = (g, x, z, r) => Math.hypot(g.player.pos.x - (SP.x + x), g.player.pos.z - (SP.z + z)) < r;
const toGate = () => GATE_CITY_SP.clone().setY(2.5);
/** Waypoint inside the Spored Universe; in the city it points back to the spore gate. */
const zwp = (x, z, y = T + 1.5) => (g) => (g.spored.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [SP.x + x, y, SP.z + z, yaw];
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;

/**
 * Chapter 6 — "The Spored World". Gavin went after PLAYER_UNKNOWN alone and
 * ended up in a cocoon. Through a spore gate at the north-east intersection:
 * the Landing, the Sporewood (a mycelium wall only fire burns), the Cocoon
 * Hollow (three feeder roots), the Canopy (bounce caps up to the Root Locks)
 * and the Fungus Queen in her garden. Same step format as the earlier chapters.
 */
export const CH6_RESUME = {
  c6_open: 'c6_gate', c6_arrive: 'c6_wood', c6_ambushed: 'c6_wood',
  c6_cocoonIntro: 'c6_toHollow', c6_cocoon: 'c6_toHollow', c6_freed: 'c6_climb',
  c6_gateOpen: 'c6_toGarden', c6_bossIntro: 'c6_toGarden', c6_boss: 'c6_toGarden', c6_choice: 'c6_toGarden',
};

function ensureZone(g) {
  if (!g.spored.inside) g.spored.setZone('spored');
}
/** Story state that must hold past each beat (also used when a save is resumed). */
function prepWall(g) { const S = g.spored; if (!S.burn.w1.burned) S.burnDone(S.burn.w1, { quiet: true }); }
function prepCocoon(g) { g.spored.openCocoon({ quiet: true }); g.assists.unlock('gavin', { quiet: true }); }
function prepGate(g) { const S = g.spored; for (const id of ['r1', 'r2', 'r3']) if (!S.burn[id].burned) S.burnDone(S.burn[id], { quiet: true }); S.openGate({ quiet: true }); }
function wpEvery(m, g, dt, fn) {
  m.flags.wpT = (m.flags.wpT ?? 0) - dt;
  if (m.flags.wpT > 0) return;
  m.flags.wpT = 0.5;
  g.ui.waypoint(g.spored.inside ? fn() : toGate());
}
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; } }

export const CH6_STEPS = {
  c6_open: {
    obj: '…',
    loc: 'Battle City — North-East Intersection',
    cp: [24, 0, -48, Math.PI / 2],
    enter(m, g) { g.director.run(Seq6.open(g), { onEnd: () => m.go('c6_gate') }); },
  },

  c6_gate: {
    obj: 'Step through the spore gate',
    sub: 'At the north-east intersection — walk up to it and press G',
    loc: 'Battle City — North-East Intersection',
    cp: [24, 0, -48, Math.PI / 2],
    wp: (g) => (g.spored.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.spored = true;
      if (!opts.resumed) g.ui.hint(LINES6.gateTip, 8);
    },
    update(m, g) {
      if (!g.spored.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c6_arrive';
      g.director.run(Seq6.arrive(g), { onEnd: () => { m.go('c6_wood'); g.ui.hint(LINES6.sporeTip, 13); g.autosave('The Spored Universe'); } });
    },
  },
  c6_arrive: { obj: '…', cp: cp(0, 88, Math.PI) },

  c6_wood: {
    obj: 'Cross the Sporewood',
    sub: 'North, following Gavin\'s trail — stay out of the green clouds',
    loc: 'Spored Universe — The Sporewood',
    cp: cp(0, 88, Math.PI),
    wp: zwp(0, 26),
    enter(m, g, opts) {
      ensureZone(g); g.unlocks.spored = true;
      g.spored.placeNpc('gavin', 'cocoon');
      if (opts.resumed) g.ui.hint(LINES6.sporeTip, 10);
    },
    update(m, g) {
      const S = g.spored;
      if (!S.inside || g.director.active) return;
      // an ambush in the middle of the wood
      if (!m.flags.amb && g.player.pos.z < SP.z + 58) {
        m.flags.amb = true;
        g.talk(LINES6.ambush);
        const pl = g.player.pos;
        for (let i = 0; i < 4; i++) spawnSpored(g, 'sporeling', S.spotIn('wood', pl, 6, 12), { fromRift: true, encounter: true });
        spawnSpored(g, 'spitter', S.spotIn('wood', pl, 10, 16), { encounter: true });
        g.ui.hint(LINES6.ambushTip, 10);
      }
      if (m.flags.amb && foesLeft(g) > 0) { m.obj('Cross the Sporewood', `Fight off the sporelings — ${foesLeft(g)} left`); return; }
      if (m.flags.amb && !m.flags.cleared) { m.flags.cleared = true; m.obj('Cross the Sporewood', 'North, to the wall across the path'); }
      if (near(g, 0, 24, 9) && !m.flags.go) {
        m.flags.go = true;
        g.talk(LINES6.wall);
        g.ui.hint(LINES6.wallTip, 9);
        m.go('c6_burn');
      }
    },
    respawn(m, g) { if (m.flags.amb && !m.flags.cleared) { clearEncounter(g); m.flags.amb = false; } },
  },

  c6_burn: {
    obj: 'Burn the mycelium wall',
    sub: 'Energy blasts (E) — it takes a few hits',
    loc: 'Spored Universe — The Sporewood',
    cp: cp(0, 30, Math.PI),
    wp: zwp(0, 18, T + 3),
    enter(m, g) { ensureZone(g); g.spored.placeNpc('gavin', 'cocoon'); },
    update(m, g) {
      const B = g.spored.burn.w1;
      if (!B.burned) { m.obj('Burn the mycelium wall', B.burn > 0 ? `Burning — ${Math.round(B.burn * 100)}%` : 'Energy blasts (E) — it takes a few hits'); return; }
      if (m.flags.done || g.director.active) return;
      m.flags.done = true;
      g.unlock('firestarter');
      g.talk(LINES6.wallDone);
      g.ui.hint(LINES6.toHollowTip, 7);
      m.go('c6_toHollow');
      g.autosave('The Mycelium Wall');
    },
  },

  c6_toHollow: {
    obj: 'Find Gavin',
    sub: 'Follow his voice west, into the Cocoon Hollow',
    loc: 'Spored Universe — The Cocoon Hollow',
    cp: cp(0, 10, Math.PI),
    wp: zwp(-40, -12),
    enter(m, g) {
      ensureZone(g); prepWall(g);
      const S = g.spored;
      S.placeNpc('gavin', 'cocoon');
      // a fresh start for the cocoon fight if this is a resume
      if (!S.cocoon.open) { S.rootsCut = 0; for (const f of S.feeders) f.visible = true; }
      for (const a of g.actors) if (a.isFeeder && a.alive) { a.alive = false; a.removeMe = true; }
    },
    update(m, g) {
      if (!areaIs(g, 'hollow') || !near(g, -44, -16, 15) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c6_cocoonIntro';
      g.director.run(Seq6.cocoon(g), { onEnd: () => m.go('c6_cocoon') });
    },
  },
  c6_cocoonIntro: { obj: '…', cp: cp(-30, -10, -Math.PI / 2) },

  c6_cocoon: {
    obj: 'Cut the three Feeder Roots',
    loc: 'Spored Universe — The Cocoon Hollow',
    cp: cp(-30, -10, -Math.PI / 2),
    enter(m, g) {
      ensureZone(g);
      g.ui.hint(LINES6.cocoonTip, 12);
      const S = g.spored, pl = g.player.pos;
      spawnSpored(g, 'capKnight', S.spotIn('hollow', pl, 6, 12), { fromRift: true, encounter: true });
      for (let i = 0; i < 2; i++) spawnSpored(g, 'sporeling', S.spotIn('hollow', pl, 6, 12), { fromRift: true, encounter: true });
      m.flags.waveT = 14;
    },
    update(m, g, dt) {
      const S = g.spored;
      m.obj('Cut the three Feeder Roots', `${S.rootsCut}/3 — get close and hit them; watch for the pink rings`);
      if (!g.director.active && S.rootsCut < 3) {
        m.flags.waveT -= dt;
        if (m.flags.waveT <= 0 && foesLeft(g) < 3) {
          m.flags.waveT = 16;
          const pl = g.player.pos;
          spawnSpored(g, (m.flags.n = (m.flags.n || 0) + 1) % 2 ? 'capKnight' : 'sporeling', S.spotIn('hollow', pl, 7, 13), { fromRift: true, encounter: true });
          spawnSpored(g, 'sporeling', S.spotIn('hollow', pl, 7, 13), { fromRift: true, encounter: true });
          g.bark('gavin', 'root');
        }
      }
      if (S.cocoon.open && !m.flags.done && !g.director.active && m.t > 1) {
        m.flags.done = true;
        clearEncounter(g);
        m.step = 'c6_freed';
        g.director.run(Seq6.freed(g), { onEnd: () => { m.go('c6_climb'); g.ui.hint(LINES6.climbTip, 13); g.unlock('unwrapped'); g.autosave('The Cocoon Hollow'); } });
      }
    },
    respawn(m, g) {
      // back from a knock-out: the roots that are left grow back to full, and the guards reset
      if (m.flags.done) return;
      clearEncounter(g);
      const S = g.spored;
      for (const a of g.actors) if (a.isFeeder && a.alive) { a.alive = false; a.removeMe = true; }
      const spots = S.rootSpots();
      for (let i = S.rootsCut; i < 3; i++) g.actors.push(new FeederRoot(g, spots[i]));
      spawnSpored(g, 'sporeling', S.spotIn('hollow', g.player.pos, 7, 13), { fromRift: true, encounter: true });
      m.flags.waveT = 14;
    },
  },
  c6_freed: { obj: '…', cp: cp(-30, -10, -Math.PI / 2) },

  c6_climb: {
    obj: 'Burn the three Root Locks',
    loc: 'Spored Universe — The Canopy',
    cp: cp(14, 4, Math.PI / 2),
    enter(m, g) {
      ensureZone(g); prepWall(g); prepCocoon(g);
      const S = g.spored;
      S.placeNpc('gavin', 'canopy');
      if (!m.flags.foes) {
        m.flags.foes = true;
        spawnSpored(g, 'spitter', W(38, T, 6), { encounter: true });
        spawnSpored(g, 'spitter', W(60, T, -12), { encounter: true });
        spawnSpored(g, 'capKnight', W(36, T, -14), { fromRift: true, encounter: true });
      }
    },
    update(m, g, dt) {
      const S = g.spored, n = S.locksBurned;
      wpEvery(m, g, dt, () => {
        const next = ['r1', 'r2', 'r3'].find((id) => !S.burn[id].burned);
        if (!next) return W(0, T + 1.5, -40);
        const sh = S.shelf(S.burn[next].shelf);
        const pl = g.player.pos;
        if (pl.y > T + sh.h - 1 && Math.hypot(pl.x - sh.top.x, pl.z - sh.top.z) < sh.r + 2) return S.burn[next].pos.clone();
        const cap = [[22, 1, 's1'], [44, -12, 's2'], [26, -22, 's3']].find((c) => c[2] === S.burn[next].shelf);
        return W(cap[0], T + 1, cap[1]);
      });
      m.obj('Burn the three Root Locks', `${n}/3 — red bounce caps throw you up to the shelves; burn the locks with energy`);
      if (S.gateOpen && !m.flags.done && !g.director.active) {
        m.flags.done = true;
        m.step = 'c6_gateOpen';
        g.director.run(Seq6.gateOpen(g), { onEnd: () => { m.go('c6_toGarden'); g.autosave('The Root Gate'); } });
      }
    },
  },
  c6_gateOpen: { obj: '…', cp: cp(0, -34, Math.PI) },

  c6_toGarden: {
    obj: 'Enter the Queen\'s Garden',
    sub: 'Through the Root Gate, south of the Rotfield',
    loc: 'Spored Universe — The Queen\'s Garden',
    cp: cp(0, -34, Math.PI),
    wp: zwp(0, -60),
    enter(m, g) {
      ensureZone(g); prepWall(g); prepCocoon(g); prepGate(g);
      const S = g.spored;
      S.locked = false;
      S.placeNpc('gavin', 'gate');
      S.placeNpc('queen', 'hidden');
    },
    update(m, g) {
      if (!areaIs(g, 'garden') || !near(g, 0, -70, 16) || g.inCombat || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c6_bossIntro';
      g.spored.locked = true;
      g.director.run(Seq6.garden(g), { onEnd: () => { m.go('c6_boss'); g.beginBossFight(); } });
    },
  },
  c6_bossIntro: { obj: '…', cp: cp(0, -58, Math.PI) },

  c6_boss: {
    obj: 'Stop the Fungus Queen',
    loc: 'Spored Universe — The Queen\'s Garden',
    cp: cp(0, -58, Math.PI),
    enter(m, g) { g.ui.hint(LINES6.bossTip, 12); },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.phase === 1) sub = b.wiltT > 0 ? 'Phase I — SHE IS WILTING: hit her now!' : `Phase I — break the Spore Hearts (${b.hearts.length} left)`;
      else if (b.phase === 2) sub = `Phase II — scorch her with energy (${b.scorch}/4), or get behind her`;
      else sub = b.bloomStunT > 0 ? 'Phase III — the Bloom broke: double damage!' : b.bloom ? `Phase III — GREAT BLOOM: break the buds (${b.buds.length}) or get into a spring!` : 'Phase III — watch for the Great Bloom';
      m.obj('Stop the Fungus Queen', sub);
    },
  },
  c6_choice: { obj: 'Decide what happens to the Spore Heart', loc: 'Spored Universe — The Queen\'s Garden', cp: cp(0, -58, Math.PI) },

  complete: {
    obj: 'Chapter 6 complete — explore',
    sub: 'The spore gate at the Landing leads home · Lumen Seeds wait in the Sporewood and beyond',
    loc: 'Spored Universe',
    cp: cp(-6, 84, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true });
      const S = g.spored;
      S.locked = false;
      S.restoreAll(g.choices.queen || null);
      if (S.inside) g.col.extraBound = S.zoneBound();
    },
  },
};
