import { LINES8 } from '../data/story8.js';
import { Seq8 } from './cinematics8.js';
import { AF, GATE_CITY_AF, afPos as W } from '../world/afterlife.js';
import { spawnAfterlife } from '../entities/afterlife-enemies.js';

const T = AF.top;
const toGate = () => GATE_CITY_AF.clone().setY(2.5);
/** Waypoint inside the Afterlife; in the city it points back to the triangle gate. */
const zwp = (x, z, y = T + 1.5) => (g) => (g.afterlife.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [AF.x + x, y, AF.z + z, yaw];
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { if (!g.afterlife.inside) g.afterlife.setZone('afterlife'); g.unlocks.afterlife = true; }
const found = (g, i) => g.secrets.found.has('afMem' + i);
/** The Core and the form, as they are once the fragments are in. */
function prepCore(g) {
  g.afterlife.openCore({ quiet: true });
  g.unlocks.afterlifeForm = true;
  g.profile.data.afterlifeForm = true;
}
function wave(g, plat, list) {
  const A = g.afterlife, pl = g.player.pos;
  for (const t of list) spawnAfterlife(g, t, A.spotOn(plat, pl, 5, 14), { fromRift: true, encounter: true });
}
// the guarded areas: where, what guards it, and which fragment it holds
const GUARDS = [
  { plat: 'saves', mem: 0, list: ['respawner', 'respawner', 'respawner', 'wisp'], line: LINES8.guardians },
  { plat: 'cont', mem: 1, list: ['wisp', 'wisp', 'wisp', 'respawner', 'respawner'], line: LINES8.guardians, tip: LINES8.wispTip },
  { plat: 'lost', mem: 2, list: ['wisp', 'wisp', 'respawner', 'respawner'], line: LINES8.guardians },
];
const MEM_SPOT = [[-62, 22, 'saves'], [62, 22, 'cont'], [0, -16, 'lost']];

/**
 * Chapter 8 — "The Gaming Afterlife". A triangle gate on the far west road
 * leads into the Afterlife. Three memory fragments (any order) open the Memory
 * Core, which gives Colton the Gaming Afterlife transformation; behind it waits
 * the Colton who took the memories. Same step format as the earlier chapters.
 */
export const CH8_RESUME = {
  c8_open: 'c8_gate', c8_arrive: 'c8_explore', c8_mem: 'c8_explore', c8_coreScene: 'c8_toCore',
  c8_bossIntro: 'c8_toThrone', c8_boss: 'c8_toThrone', c8_choice: 'c8_toThrone',
};

export const CH8_STEPS = {
  c8_open: {
    obj: '…',
    loc: 'Battle City — The West Road',
    cp: [-82, 0, 46, -Math.PI / 2],
    enter(m, g) { g.director.run(Seq8.open(g), { onEnd: () => m.go('c8_gate') }); },
  },

  c8_gate: {
    obj: 'Step through the triangle gate',
    sub: 'On the far west road, beside the construction site — walk up to it and press G',
    loc: 'Battle City — The West Road',
    cp: [-82, 0, 46, -Math.PI / 2],
    wp: (g) => (g.afterlife.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.afterlife = true;
      if (!opts.resumed) g.ui.hint(LINES8.gateTip, 8);
    },
    update(m, g) {
      if (!g.afterlife.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c8_arrive';
      g.director.run(Seq8.arrive(g), { onEnd: () => { m.go('c8_explore'); g.ui.hint(LINES8.bridgeTip, 11); g.autosave('The Gaming Afterlife'); } });
    },
  },
  c8_arrive: { obj: '…', cp: cp(0, 98, Math.PI) },

  c8_explore: {
    obj: 'Find the three memory fragments',
    loc: 'The Gaming Afterlife',
    cp: cp(0, 98, Math.PI),
    wp: (g) => {
      if (!g.afterlife.inside) return toGate();
      const pl = g.player.pos;
      let best = null, bd = 1e9;
      MEM_SPOT.forEach(([x, z, plat], i) => {
        if (found(g, i)) return;
        const p = W(x, g.afterlife.plat(plat).top + 1.5, z);
        const d = p.distanceTo(pl);
        if (d < bd) { bd = d; best = p; }
      });
      return best;
    },
    enter(m, g) { ensureZone(g); m.flags.waves = {}; },
    update(m, g) {
      const A = g.afterlife;
      if (!A.inside || g.director.active) return;
      const n = A.storyMems;
      if (n >= 3 && !m.flags.done) { m.flags.done = true; m.go('c8_toCore'); return; }
      const p = A.platAt(g.player.pos.x, g.player.pos.z);
      // the Menu: a first ambush, and the lay of the land
      if (p?.id === 'hub' && !m.flags.hub) {
        m.flags.hub = true;
        if (n === 0) {
          g.talk([...LINES8.hub, ...LINES8.ambush]);
          wave(g, 'hub', ['respawner', 'respawner', 'respawner']);
          g.ui.hint(LINES8.hubTip, 12);
        }
      }
      for (const G of GUARDS) {
        if (p?.id !== G.plat || m.flags.waves[G.plat] || found(g, G.mem)) continue;
        m.flags.waves[G.plat] = true;
        g.talk(G.line);
        wave(g, G.plat, G.list);
        if (G.tip) g.ui.hint(G.tip, 10);
        else g.ui.hint(LINES8.memTip, 8);
      }
      const left = foesLeft(g);
      m.obj('Find the three memory fragments', left > 0 ? `Clear the area — ${left} left · Memory fragments ${n}/3` : `Memory fragments ${n}/3 · the Hall of Saves (west), the Continue Screen (east), the Lost Level (north)`);
    },
    on: {
      memory(m, g, i) {
        if (g.director.active) return;
        const A = g.afterlife;
        m.step = 'c8_mem';
        g.ui.waypoint?.(null);
        g.director.run(Seq8.memory(g, i), { skippable: true, onEnd: () => {
          m.step = 'c8_explore';
          if (A.storyMems >= 3) { m.flags.done = true; m.go('c8_toCore'); g.talk(LINES8.allThree); g.autosave('Three memory fragments'); }
          else if (i < 3) g.autosave(`Memory fragment ${A.storyMems}/3`);
        } });
      },
    },
  },
  c8_mem: { obj: '…', cp: cp(0, 30, Math.PI) },

  c8_toCore: {
    obj: 'Take the fragments to the Memory Core',
    sub: 'North of the Lost Level — walk up to the Core and press G',
    loc: 'The Gaming Afterlife — The Memory Core',
    cp: cp(0, 26, Math.PI),
    wp: zwp(0, -41),
    enter(m, g, opts) {
      ensureZone(g);
      if (!opts.resumed) g.ui.hint(LINES8.coreTip, 9);
    },
    on: {
      coreUse(m, g) {
        if (g.director.active) return;
        m.step = 'c8_coreScene';
        g.ui.waypoint?.(null);
        g.director.run(Seq8.core(g), { skippable: true, onEnd: () => { m.go('c8_trial'); } });
      },
      memory(m, g, i) { if (!g.director.active) g.director.run(Seq8.memory(g, i), { skippable: true }); },
    },
  },
  c8_coreScene: { obj: '…', cp: cp(0, -36, Math.PI) },

  c8_trial: {
    obj: 'Try the Gaming Afterlife form',
    loc: 'The Gaming Afterlife — The Memory Core',
    cp: cp(0, -36, Math.PI),
    enter(m, g) {
      ensureZone(g); prepCore(g);
      g.ui.hint(LINES8.formTip, 14);
      g.talk(LINES8.trial);
      wave(g, 'core', ['respawner', 'respawner', 'respawner', 'wisp', 'wisp']);
      m.flags.t = 0;
    },
    update(m, g, dt) {
      if (g.director.active) return;
      m.flags.t += dt;
      const left = foesLeft(g);
      m.obj('Try the Gaming Afterlife form', left > 0 ? `${left} left · hold T for about a second to transform` : '');
      if (left === 0 && m.flags.t > 1 && !m.flags.go) {
        m.flags.go = true;
        g.talk(LINES8.toThrone);
        g.ui.hint(LINES8.throneTip, 8);
        m.go('c8_toThrone');
        g.autosave('The Gaming Afterlife form');
      }
    },
    respawn(m, g) { clearEncounter(g); m.flags.t = 0; wave(g, 'core', ['respawner', 'respawner', 'wisp']); },
  },

  c8_toThrone: {
    obj: 'Go to the Throne of Triangles',
    sub: 'South through the open door behind the Core',
    loc: 'The Gaming Afterlife — The Throne of Triangles',
    cp: cp(0, -44, Math.PI),
    wp: zwp(0, -80),
    enter(m, g) {
      ensureZone(g); prepCore(g);
      g.afterlife.locked = false;
    },
    update(m, g) {
      const A = g.afterlife;
      if (!A.inside || g.inCombat || g.director.active || m.flags.go) return;
      const Ar = A.arena(0);
      if (Math.hypot(g.player.pos.x - Ar.x, g.player.pos.z - Ar.z) > 17 || g.player.pos.y < T - 1) return;
      m.flags.go = true;
      m.step = 'c8_bossIntro';
      g.director.run(Seq8.throne(g), { onEnd: () => { m.go('c8_boss'); g.beginBossFight(); } });
    },
  },
  c8_bossIntro: { obj: '…', cp: cp(0, -72, Math.PI) },

  c8_boss: {
    obj: 'Defeat Alternate Omnipotent Colton',
    loc: 'The Gaming Afterlife — The Throne of Triangles',
    cp: cp(0, -72, Math.PI),
    enter(m, g) { g.ui.hint(LINES8.bossTip, 13); },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.rewrite) sub = `REALITY REWRITE — break ${Math.max(0, 4 - b.rewrite.broken)} more triangles, or stand on a blue floor triangle`;
      else if (b.mortalT > 0) sub = 'LEVEL 0 — MORTAL: hit him now!';
      else sub = `Level ${b.level} — break the white triangles (${b.phase === 1 ? 'Phase I' : b.phase === 2 ? 'Phase II' : 'Phase III — LEVEL TWELVE'})`;
      m.obj('Defeat Alternate Omnipotent Colton', sub);
    },
  },
  c8_choice: { obj: 'Decide what happens to the memories', loc: 'The Gaming Afterlife — The Throne of Triangles', cp: cp(0, -72, Math.PI) },

  complete: {
    obj: 'Chapter 8 complete — explore',
    sub: 'The triangle gate at the Respawn Point leads home · 1UPs and two hidden memories are still out there',
    loc: 'The Gaming Afterlife',
    cp: cp(4, 96, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true });
      const A = g.afterlife;
      A.locked = false;
      A.restoreAll(g.choices);
      if (A.inside) g.col.extraBound = A.zoneBound();
    },
  },
};
