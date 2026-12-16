import * as THREE from 'three';
import { LINES4 } from '../data/story4.js';
import { Seq4 } from './cinematics4.js';
import { FD, GATE_CITY_FD, fdPos as W } from '../world/forgotten.js';
import { WardPost } from '../entities/forgotten-enemies.js';

const T = FD.top;
const onSlab = (g, id) => g.forgotten.inside && g.forgotten.slabAt(g.player.pos.x, g.player.pos.z)?.id === id && Math.abs(g.player.pos.y - T) < 3;
const near = (g, x, z, r) => Math.hypot(g.player.pos.x - (FD.x + x), g.player.pos.z - (FD.z + z)) < r;
const toGate = () => GATE_CITY_FD.clone().setY(2.5);
/** Waypoint inside the zone; in the city it points back to the draft gate. */
const zwp = (x, z, y = T + 1) => (g) => (g.forgotten.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [FD.x + x, y, FD.z + z, yaw];

/**
 * Chapter 4 — "Forgotten Friends". Through a draft gate at the west
 * intersection into the Forgotten Dimension: render the unfinished world with
 * energy, restore Spencer's save, find the real Paisley among her backups, meet
 * Jluws and Chaos at their camp, hold Boadie's ward, and face the Storm Sand
 * King in the Deleted Desert. Same step format as the earlier chapters.
 */
export const CH4_RESUME = {
  c4_open: 'c4_gate', c4_arrive: 'c4_render',
  c4_cageIntro: 'c4_cage', c4_spencerFree: 'c4_nodes',
  c4_paisleyIntro: 'c4_toArchive', c4_paisleyFound: 'c4_paisley',
  c4_campTalk: 'c4_toCamp',
  c4_boadieIntro: 'c4_toWard', c4_ward: 'c4_toWard', c4_boadieDone: 'c4_toKing',
  c4_kingIntro: 'c4_toKing', c4_boss: 'c4_toKing', c4_choice: 'c4_toKing',
};

function ensureZone(g) {
  if (!g.forgotten.inside) g.forgotten.setZone('forgotten');
}
function spawnOn(g, id, list, nearP = null, rMin = 4, rMax = 12) {
  for (const t of list) g.spawnEnemy(t, g.forgotten.spotOn(id, nearP, rMin, rMax), { fromRift: true });
}
/** Story state that must hold once a friend has been rescued (also used when a save is resumed). */
function prepSpencer(g) {
  const F = g.forgotten;
  F.cageClosed = false;
  if (F.npcState.spencer !== 'camp') F.placeNpc('spencer', 'camp');
  g.assists.unlock('spencer', { quiet: true });
}
function prepPaisley(g) {
  const F = g.forgotten;
  F.mirage.solved = true; F.mirage.on = false;
  if (F.npcState.paisley !== 'camp') F.placeNpc('paisley', 'camp');
  g.assists.unlock('paisley', { quiet: true });
}
function prepBoadie(g) {
  const F = g.forgotten;
  F.setWard(false);
  if (F.npcState.boadie !== 'camp') F.placeNpc('boadie', 'camp');
  g.assists.unlock('boadie', { quiet: true });
}
/** Throttled waypoint refresh for steps whose target moves. */
function wpEvery(m, g, dt, fn) {
  m.flags.wpT = (m.flags.wpT ?? 0) - dt;
  if (m.flags.wpT > 0) return;
  m.flags.wpT = 0.5;
  g.ui.waypoint(g.forgotten.inside ? fn() : toGate());
}

// Boadie's ward: waves (by seconds held) and how long it must hold
const WARD_WAVES = [
  { at: 0, list: ['sandsoldier', 'null', 'null'] },
  { at: 13, list: ['sandsoldier', 'sandsoldier', 'null'] },
  { at: 27, list: ['sandsoldier', 'sandsoldier', 'null', 'glitchling'] },
];
const WARD_TIME = 42;

export const CH4_STEPS = {
  c4_open: {
    obj: '…',
    loc: 'Battle City — West Intersection',
    cp: [-28, 0, 48, -Math.PI / 2],
    enter(m, g) { g.director.run(Seq4.open(g), { onEnd: () => m.go('c4_gate') }); },
  },

  c4_gate: {
    obj: 'Step through the draft gate',
    sub: 'At the west intersection — walk up to it and press G',
    loc: 'Battle City — West Intersection',
    cp: [-28, 0, 48, -Math.PI / 2],
    wp: (g) => (g.forgotten.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.forgotten = true;
      if (!opts.resumed) g.ui.hint(LINES4.gateTip, 8);
    },
    update(m, g) {
      if (!g.forgotten.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c4_arrive';
      g.director.run(Seq4.arrive(g), { onEnd: () => { m.go('c4_render'); g.ui.hint(LINES4.renderTip, 10); g.autosave('The Forgotten Dimension'); } });
    },
  },
  c4_arrive: { obj: '…', cp: cp(0, 88, Math.PI) },

  c4_render: {
    obj: 'Render the wireframe bridge',
    sub: 'Shoot the outline with an energy blast (E)',
    loc: 'Forgotten Dimension — The Loading Edge',
    cp: cp(0, 88, Math.PI),
    wp: zwp(0, 72),
    enter(m, g, opts) { ensureZone(g); g.unlocks.forgotten = true; if (opts.resumed) g.ui.hint(LINES4.renderTip, 10); },
    update(m, g) {
      const D = g.forgotten.draft('b1');
      if (D.on && !m.flags.said) {
        m.flags.said = true;
        g.talk(LINES4.rendered);
        m.obj('Cross the bridge', 'Before it fades back into a wireframe — shoot it again if it does');
        g.ui.waypoint(W(0, T + 1, 50));
      }
      if (onSlab(g, 'draft') && g.player.grounded && !m.flags.go) { m.flags.go = true; m.go('c4_nulls'); }
    },
  },

  c4_nulls: {
    obj: 'Defeat the Nulls',
    loc: 'Forgotten Dimension — The Draft District',
    cp: cp(0, 54, Math.PI),
    enter(m, g) { ensureZone(g); },
    update(m, g) {
      if (!m.flags.spawned) {
        if (g.director.active) return;
        m.flags.spawned = true;
        spawnOn(g, 'draft', ['null', 'null', 'null'], g.player.pos, 6, 14);
        g.talk(LINES4.nulls);
        g.ui.hint('Nulls are unrendered: punches and kicks pass straight through. Hit one with an energy blast (E) to render it for a few seconds — then anything hurts it.', 11);
        return;
      }
      const left = g.enemiesAlive();
      m.obj('Defeat the Nulls', `${left} left — energy first, then hit them`);
      if (left === 0 && m.t > 2 && !m.flags.done) { m.flags.done = true; m.go('c4_cage'); }
    },
    respawn(m, g) { if (m.flags.spawned && !m.flags.done && g.enemiesAlive() === 0) spawnOn(g, 'draft', ['null', 'null'], g.player.pos, 6, 14); },
  },

  c4_cage: {
    obj: 'Find who is calling for help',
    sub: 'Somewhere in the Draft District',
    loc: 'Forgotten Dimension — The Draft District',
    cp: cp(0, 50, Math.PI),
    wp: zwp(0, 28),
    enter(m, g, opts) { ensureZone(g); if (!opts.resumed) g.talk([['spencer', 'Hello? Is somebody out there? A real somebody?']]); },
    update(m, g) {
      if (!near(g, 0, 28, 10) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c4_cageIntro';
      g.director.run(Seq4.cage(g), { onEnd: () => m.go('c4_nodes') });
    },
  },
  c4_cageIntro: { obj: '…', cp: cp(0, 40, Math.PI) },

  c4_nodes: {
    obj: 'Restore Spencer\'s save',
    loc: 'Forgotten Dimension — The Draft District',
    cp: cp(0, 36, Math.PI),
    enter(m, g, opts) { ensureZone(g); if (!opts.resumed) g.ui.hint(LINES4.nodeTip, 9); },
    update(m, g, dt) {
      const F = g.forgotten, n = F.nodesDone;
      wpEvery(m, g, dt, () => {
        const pl = g.player.pos;
        const open = ['n1', 'n2', 'n3'].map((id) => F.draft(id)).filter((D) => !D.on);
        if (!open.length) return null;
        const D = open.reduce((a, b) => (Math.hypot(a.cx - pl.x, a.cz - pl.z) < Math.hypot(b.cx - pl.x, b.cz - pl.z) ? a : b));
        return new THREE.Vector3(D.cx, T + 3.5, D.cz);
      });
      const left = g.enemiesAlive();
      if (n < 3) m.obj('Restore Spencer\'s save', `${n}/3 save nodes rendered — shoot the wireframe pillars with energy`);
      else m.obj('Restore Spencer\'s save', left ? `All nodes restored — clear the Nulls (${left} left)` : 'All nodes restored');
      if (n >= 3 && left === 0 && !m.flags.done && !g.director.active) {
        m.flags.done = true;
        m.step = 'c4_spencerFree';
        g.director.run(Seq4.spencerFree(g), { onEnd: () => { m.go('c4_toArchive'); g.autosave('Spencer\'s save restored'); } });
      }
    },
    on: {
      node(m, g) {
        const n = g.forgotten.nodesDone;
        g.popup(LINES4.node[Math.max(0, Math.min(2, n - 1))], 'perfect');
        if (n === 1) spawnOn(g, 'draft', ['null', 'null', 'glitchling'], g.player.pos, 6, 14);
        else if (n === 2) { spawnOn(g, 'draft', ['null', 'null', 'brute'], g.player.pos, 7, 15); g.bark('isaiah', 'render'); }
      },
    },
  },

  c4_spencerFree: { obj: '…', cp: cp(0, 36, Math.PI) },

  c4_toArchive: {
    obj: 'Find Paisley in the Memory Archive',
    sub: 'West, over a draft bridge — render it first',
    loc: 'Forgotten Dimension — The Memory Archive',
    cp: cp(-30, 24, -Math.PI / 2),
    wp: zwp(-47, 25),
    enter(m, g, opts) {
      ensureZone(g);
      prepSpencer(g);
      if (!opts.resumed) g.ui.hint('Friend assists: press 1 to call Spencer\'s drone (X calls the selected friend, Z switches). Each friend recharges after a call.', 10);
    },
    update(m, g) {
      if (onSlab(g, 'archive') && !m.flags.wp2) { m.flags.wp2 = true; g.ui.waypoint(W(-75, T + 1, 24)); }
      if (!onSlab(g, 'archive') || !near(g, -75, 24, 17) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c4_paisleyIntro';
      g.forgotten.setMirage(true);
      g.director.run(Seq4.paisleyIntro(g), { onEnd: () => m.go('c4_paisley') });
    },
  },
  c4_paisleyIntro: { obj: '…', cp: cp(-58, 24, -Math.PI / 2) },

  c4_paisley: {
    obj: 'Find the real Paisley',
    sub: 'Read the names over their heads — talk to (G) or shoot the real one',
    loc: 'Forgotten Dimension — The Memory Archive',
    cp: cp(-60, 24, -Math.PI / 2),
    enter(m, g, opts) {
      ensureZone(g);
      prepSpencer(g);
      const F = g.forgotten;
      if (!F.mirage.solved) { F.setMirage(true); if (!opts.resumed) g.ui.hint(LINES4.paisleyTip, 10); }
      else if (F.npcState.paisley !== 'archive') F.placeNpc('paisley', 'archive');
    },
    update(m, g) {
      const F = g.forgotten;
      if (!F.mirage.solved || m.flags.done) return;
      const left = g.enemiesAlive();
      if (left > 0) { m.obj('Defeat the Nulls', `${left} left — then talk to Paisley`); return; }
      if (g.director.active) return;
      m.flags.done = true;
      m.step = 'c4_paisleyFound';
      g.director.run(Seq4.paisleyFound(g), { onEnd: () => { m.go('c4_toCamp'); g.autosave('Paisley found'); } });
    },
    on: {
      mirageBroken(m, g) {
        m.flags.wrong = (m.flags.wrong || 0) + 1;
        if (m.flags.wrong === 1) g.talk(LINES4.mirageWrong);
        const p = g.forgotten.lastMirage;
        spawnOn(g, 'archive', m.flags.wrong > 1 ? ['null', 'null', 'glitchling'] : ['null', 'null'], p, 2, 7);
      },
    },
  },
  c4_paisleyFound: { obj: '…', cp: cp(-60, 24, -Math.PI / 2) },

  c4_toCamp: {
    obj: 'Go to Jluws and Chaos\'s camp',
    sub: 'South of the archive, over the next draft bridge',
    loc: 'Forgotten Dimension — Jluws and Chaos\'s Camp',
    cp: cp(-75, 8, Math.PI),
    wp: zwp(-77, 4),
    enter(m, g) { ensureZone(g); prepSpencer(g); prepPaisley(g); },
    update(m, g) {
      // something tries to stop them at the bridge
      if (!m.flags.amb && onSlab(g, 'archive') && near(g, -77, 6, 11)) {
        m.flags.amb = true;
        spawnOn(g, 'archive', ['null', 'null', 'glitchling'], g.player.pos, 5, 12);
        g.bark('isaiah', 'render');
      }
      if (onSlab(g, 'camp') && !m.flags.wp2) { m.flags.wp2 = true; g.ui.waypoint(g.forgotten.spot('fire').setY(T + 1)); }
      if (!onSlab(g, 'camp') || !near(g, -77, -33, 12) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c4_campTalk';
      g.director.run(Seq4.camp(g), { onEnd: () => { m.go('c4_toWard'); g.autosave('The camp'); } });
    },
  },
  c4_campTalk: { obj: '…', cp: cp(-77, -22, Math.PI) },

  c4_toWard: {
    obj: 'Find Boadie on the edge of the Deleted Desert',
    sub: 'East of the camp, over the draft bridge',
    loc: 'Forgotten Dimension — The Deleted Desert',
    cp: cp(-66, -31, Math.PI / 2),
    wp: zwp(-51, -31),
    enter(m, g, opts) {
      ensureZone(g); prepSpencer(g); prepPaisley(g);
      const F = g.forgotten;
      F.placeNpc('boadie', 'ward');
      F.setWard(true);
      if (!opts.resumed) g.ui.hint(LINES4.campTip, 8);
    },
    update(m, g) {
      if (onSlab(g, 'desert') && !m.flags.wp2) { m.flags.wp2 = true; g.ui.waypoint(g.forgotten.spot('ward').setY(T + 1)); }
      if (!onSlab(g, 'desert') || !near(g, -34, -28, 13) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c4_boadieIntro';
      g.director.run(Seq4.boadie(g), { onEnd: () => m.go('c4_ward') });
    },
  },
  c4_boadieIntro: { obj: '…', cp: cp(-42, -28, Math.PI / 2) },

  c4_ward: {
    obj: 'Defend Boadie\'s ward',
    loc: 'Forgotten Dimension — The Deleted Desert',
    cp: cp(-42, -28, Math.PI / 2),
    enter(m, g) {
      ensureZone(g);
      const F = g.forgotten;
      F.placeNpc('boadie', 'ward');
      F.setWard(true);
      if (F.post) { F.post.alive = false; F.post.removeMe = true; }
      F.post = new WardPost(g, F.spot('ward'));
      g.actors.push(F.post);
      m.flags.el = 0; m.flags.wave = 0; m.flags.extraT = 6; m.flags.failT = 0;
      g.ui.hint(`${LINES4.boadieTip} Sand Soldiers burrow — when the ground bulges and a ring appears, step out of it.`, 10);
    },
    update(m, g, dt) {
      const F = g.forgotten, P = F.post;
      if (!P || m.flags.done) return;
      if (!g.director.active) m.flags.el += dt;
      const el = m.flags.el;
      const w = WARD_WAVES[m.flags.wave];
      const wardP = F.spot('ward');
      if (w && el >= w.at) { m.flags.wave++; spawnOn(g, 'desert', w.list, wardP, 13, 22); if (m.flags.wave === 2) g.bark('isaiah', 'render'); }
      const left = g.enemiesAlive();
      // if the waves are cleared early, the King keeps sending soldiers until time is up
      if (!w && left === 0 && el < WARD_TIME - 4) {
        m.flags.extraT -= dt;
        if (m.flags.extraT <= 0) { m.flags.extraT = 7; spawnOn(g, 'desert', ['sandsoldier', 'null'], wardP, 13, 22); }
      }
      if (el < WARD_TIME) m.obj('Defend Boadie\'s ward', `Ward ${Math.ceil(P.hp)}% · hold for ${Math.ceil(WARD_TIME - el)}s`);
      else m.obj('Defend Boadie\'s ward', left ? `Clear the last attackers — ${left} left` : 'The line holds');
      // the ward breaks: Boadie rebuilds it and the clock slips back
      m.flags.failT = Math.max(0, m.flags.failT - dt);
      if (P.hp <= 0 && m.flags.failT <= 0) {
        m.flags.failT = 3;
        P.hp = 70;
        m.flags.el = Math.max(0, el - 12);
        g.popup('THE WARD BROKE — Boadie is rebuilding it (−12s)', 'warn');
        g.audio.play('ui_deny');
        g.talk(LINES4.wardFail);
      }
      if (el >= WARD_TIME && !w && left === 0 && !g.director.active) {
        m.flags.done = true;
        P.alive = false; P.removeMe = true; F.post = null;
        m.step = 'c4_boadieDone';
        g.director.run(Seq4.boadieDone(g), { onEnd: () => { m.go('c4_toKing'); g.autosave('Boadie\'s ward held'); } });
      }
    },
    respawn(m, g) {
      const P = g.forgotten.post;
      if (P) P.hp = Math.max(P.hp, 60);
      m.flags.el = Math.max(0, (m.flags.el || 0) - 8);
    },
  },
  c4_boadieDone: { obj: '…', cp: cp(-42, -28, Math.PI / 2) },

  c4_toKing: {
    obj: 'Face the Storm Sand King',
    sub: 'The hourglass at the centre of the Deleted Desert',
    loc: 'Forgotten Dimension — The Deleted Desert',
    cp: cp(-30, -36, Math.PI / 2),
    wp: zwp(0, -44),
    enter(m, g, opts) {
      ensureZone(g); prepSpencer(g); prepPaisley(g); prepBoadie(g);
      g.forgotten.locked = false;
      if (!opts.resumed) g.talk(LINES4.toKing);
      g.ui.hint(LINES4.toKingTip, 8);
    },
    update(m, g) {
      if (!onSlab(g, 'desert') || g.inCombat || g.director.active || m.flags.go) return;
      if (!near(g, 0, -58, 23)) return;
      m.flags.go = true;
      m.step = 'c4_kingIntro';
      g.forgotten.locked = true;
      const A = g.forgotten.arena(0);
      g.spawnKing(new THREE.Vector3(A.x, T, A.z - 4));
      g.director.run(Seq4.kingIntro(g), { onEnd: () => { m.go('c4_boss'); g.beginBossFight(); } });
    },
  },
  c4_kingIntro: { obj: '…', cp: cp(0, -36, Math.PI) },

  c4_boss: {
    obj: 'Defeat the Storm Sand King',
    loc: 'Forgotten Dimension — The Deleted Desert',
    cp: cp(0, -36, Math.PI),
    enter(m, g) {
      g.ui.hint('The Storm Sand King: dodge the sand spears (gold lines) and stay out of the quicksand. When he burrows, a heavy attack on the mound drags him out and stuns him. Your friends can help: keys 1–3.', 11);
    },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.phase === 1) sub = b.burrowed ? 'Phase I — he is under the sand: a heavy hit on the mound drags him out' : 'Phase I — dodge the spears, mind the quicksand';
      else if (b.phase === 2) sub = b.exposedT > 0 ? 'Phase II — EXPOSED: hit him now!' : 'Phase II — stay inside the Eye of the storm; he is shielded while in the storm';
      else sub = b.exposedT > 0 ? 'Phase III — EXHAUSTED: punish him!' : `Phase III — Sandfall in ${Math.max(0, Math.ceil(b.sandfallT ?? 0))}s: render a shelter (E) or call Boadie's Ward (3)`;
      m.obj('Defeat the Storm Sand King', sub);
    },
  },
  c4_choice: { obj: 'Decide what happens to the Storm Sand King', loc: 'Forgotten Dimension — The Deleted Desert', cp: cp(0, -36, Math.PI) },

  complete: {
    obj: 'Chapter 4 complete — explore',
    sub: 'The draft gate at the west intersection leads back to the Forgotten Dimension · Lost Save Files and Abandoned Memories hide there',
    loc: 'Forgotten Dimension',
    cp: cp(-77, -26, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true });
      const F = g.forgotten;
      F.locked = false;
      F.restoreAll();
      F.render('b5', { quiet: true, perm: true });
      F.setStorm(0);
      if (F.inside) g.col.extraBound = F.zoneBound();
    },
  },
};
