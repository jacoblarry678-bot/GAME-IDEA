import * as THREE from 'three';
import { LANDMARKS } from '../world/layout.js';
import { LINES } from '../data/story.js';
import { Seq } from './cinematics.js';
import { rand } from '../core/util.js';
import { CH2_STEPS, CH2_RESUME } from './chapter2.js';
import { CH3_STEPS, CH3_RESUME } from './chapter3.js';
import { CH4_STEPS, CH4_RESUME } from './chapter4.js';
import { CH5_STEPS, CH5_RESUME } from './chapter5.js';
import { CH6_STEPS, CH6_RESUME } from './chapter6.js';
import { CH7_STEPS, CH7_RESUME } from './chapter7.js';
import { CH8_STEPS, CH8_RESUME } from './chapter8.js';
import { CH9_STEPS, CH9_RESUME } from './chapter9.js';
import { CH10_STEPS, CH10_RESUME } from './chapter10.js';
import { CH11_STEPS, CH11_RESUME } from './chapter11.js';
import { CH12_STEPS, CH12_RESUME } from './chapter12.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const L = LANDMARKS;

/**
 * Chapter 1 — "The First Glitch". A small step machine: each step has an
 * objective, an optional waypoint, a checkpoint and enter/update logic.
 * Saves store the step id; RESUME maps unsafe steps to a safe re-entry point.
 */
const RESUME = { opening: 'basics', fragment: 'breach', bossIntro: 'toPlaza', boss: 'toPlaza' };

export class Mission {
  constructor(game, chapter = 1) {
    this.g = game;
    this.chapter = CHAPTERS[chapter] ? chapter : 1;
    this.C = CHAPTERS[this.chapter];
    this.step = null;
    this.t = 0;
    this.sub = 0;
    this.flags = {};
  }

  get S() { return this.C.steps[this.step]; }
  get title() { return this.C.title; }

  begin(id = this.C.first) { this.go(id); }
  resume(step) {
    const id = this.C.resume[step] || step || this.C.fallback;
    this.go(this.C.steps[id] ? id : this.C.fallback, { resumed: true });
  }

  go(id, opts = {}) {
    this.step = id; this.t = 0; this.sub = 0; this.flags = {};
    const s = this.C.steps[id];
    const g = this.g;
    g.ui.objective(this.C.title, s.obj || '', s.sub || '');
    g.ui.waypoint(s.wp ? s.wp(g) : null);
    s.enter?.(this, g, opts);
    g.events.emit('missionStep', id);
  }

  update(dt) {
    if (!this.step) return;
    this.t += dt;
    this.S.update?.(this, this.g, dt);
  }

  event(name, arg) { this.S.on?.[name]?.(this, this.g, arg); }
  onRespawn() { this.S.respawn?.(this, this.g); }

  checkpoint() {
    const cp = (typeof this.S.cp === 'function' ? this.S.cp(this.g) : this.S.cp) || [L.start.x, 0, L.start.z, Math.PI];
    return { pos: V(cp[0], cp[1], cp[2]), yaw: cp[3] };
  }
  saveStep() { return this.step; }
  locationLabel() { return this.S.loc || 'Battle City'; }

  obj(text, sub = '') { this.g.ui.objective(this.C.title, text, sub); }

  spawnGroup(list, center, spread = 6) {
    for (const t of list) {
      const a = Math.random() * Math.PI * 2, r = rand(2, spread);
      this.g.spawnEnemy(t, V(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r), { fromRift: true });
    }
  }
}

const near = (g, x, z, r) => Math.hypot(g.player.pos.x - x, g.player.pos.z - z) < r;

const STEPS = {
  opening: {
    obj: '…',
    loc: 'Battle City — Main Street',
    cp: [L.start.x, 0, L.start.z, Math.PI],
    enter(m, g) { g.director.run(Seq.opening(g), { onEnd: () => m.go('basics') }); },
  },

  basics: {
    obj: 'Find out what happened — follow the street east',
    sub: 'Isaiah is with you',
    loc: 'Battle City — Main Street',
    cp: [L.start.x, 0, L.start.z, Math.PI],
    wp: () => V(L.fight1.x, 1, L.fight1.z),
    enter(m, g, o) {
      if (!o.resumed) g.talk(LINES.basics);
      g.ui.hint('Move with WASD, look with the mouse (click the game to capture it). Space jumps (press twice for a double jump). Hold Shift to sprint.', 9);
    },
    update(m, g) { if (near(g, L.fight1.x, L.fight1.z, 11)) m.go('firstFight'); },
  },

  firstFight: {
    obj: 'Defeat the Glitchlings',
    loc: 'Battle City — Main Street',
    cp: [22, 0, 97, Math.PI / 2],
    enter(m, g) {
      m.spawnGroup(['glitchling', 'glitchling', 'glitchling'], V(L.fight1.x + 6, 0, L.fight1.z), 5);
      g.talk(LINES.firstFight);
      g.ui.hint('Light attack: Left click / J — chain up to 4 hits. Heavy: Right click / K (hold to charge). Block: Q (tap just before a hit to parry). Dodge: Shift.', 10);
    },
    update(m, g) {
      const left = g.enemiesAlive();
      if (m.sub === 0) m.obj('Defeat the Glitchlings', `${left} remaining`);
      if (m.sub === 0 && left === 0 && m.t > 2) {
        m.sub = 1;
        g.talk(LINES.firstFightDone, () => m.go('signal'));
      }
    },
    respawn(m, g) { if (g.enemiesAlive() === 0 && m.sub === 0) m.spawnGroup(['glitchling', 'glitchling'], V(L.fight1.x + 6, 0, L.fight1.z), 5); },
  },

  signal: {
    obj: 'Head to the Signal Tower',
    loc: 'Battle City — Signal Tower',
    cp: [48, 0, 60, Math.PI],
    wp: () => V(L.signalApproach.x, 1, L.signalApproach.z),
    enter(m, g) { g.ui.hint('Press E for an energy blast. Lock on with Tab or the middle mouse button.', 7); },
    update(m, g) {
      if (m.sub === 0 && near(g, L.signalApproach.x, L.signalApproach.z, 16)) {
        m.sub = 1;
        m.spawnGroup(['glitchling', 'glitchling', 'glitchling', 'sentry', 'sentry'], V(L.signalApproach.x, 0, L.signalApproach.z - 4), 7);
        g.talk(LINES.signal);
        g.ui.hint('Sentries fly. Use energy blasts (E), or jump and attack in the air. A heavy uppercut (hold Right click) launches enemies.', 8);
      }
      if (m.sub === 1) {
        const left = g.enemiesAlive();
        m.obj('Clear the Signal Tower', `${left} remaining`);
        if (left === 0 && m.t > 3) { m.sub = 2; g.talk(LINES.signalDone, () => m.go('portalUp')); }
      }
    },
    respawn(m, g) { if (m.sub === 1 && g.enemiesAlive() === 0) m.spawnGroup(['glitchling', 'sentry'], V(L.signalApproach.x, 0, L.signalApproach.z - 4), 7); },
  },

  portalUp: {
    obj: 'Reach the Signal Tower roof',
    sub: 'Hold F to aim a portal at the roof edge, release to open it',
    loc: 'Battle City — Signal Tower',
    cp: [48, 0, 30, Math.PI / 2],
    wp: (g) => g.city.roofOf('signal').add(V(0, 1.5, 0)),
    enter(m, g, o) {
      const roof = g.city.roofOf('signal');
      g.secrets.removeFragment();
      g.secrets.placeFragment(roof);
      if (!o.resumed) g.talk(LINES.portalHint);
      g.ui.hint('Portals: hold F and aim at the top of a wall or a roof, then release. The exit opens up there — walk through. Tap F to blink forward.', 12);
    },
    update(m, g) {
      const roof = g.city.roofOf('signal');
      if (!m.flags.roof && g.player.pos.y > roof.y - 0.5 && near(g, roof.x, roof.z, 14)) { m.flags.roof = true; g.talk(LINES.roof); }
    },
    on: {
      fragment(m, g) {
        const pos = g.secrets.fragment?.mesh.position.clone() || g.player.center;
        g.secrets.removeFragment();
        m.step = 'fragment';
        g.director.run(Seq.fragment(g, pos), {
          onEnd: () => {
            m.go('breach');
            g.autosave('Zero Point fragment recovered');
            g.ui.hint('Maximum Power: when the charge meter (gold) is full, press T. Faster, stronger, armoured — but it drains energy. Press T again to revert.', 10);
          },
        });
      },
    },
  },

  fragment: { obj: '…', cp: [48, 0, 30, Math.PI / 2] },

  breach: {
    obj: 'Close the breach on Breach Street',
    loc: 'Battle City — Breach Street',
    cp: [60, 0, 62, Math.PI],
    wp: () => V(L.breach.x, 1, L.breach.z),
    enter(m, g) { g.atmo.rainTarget = 0.8; },
    update(m, g, dt) {
      const B = V(L.breach.x, 0, L.breach.z);
      if (m.sub === 0) {
        if (!m.flags.riftFx && near(g, B.x, B.z, 60)) m.flags.riftFx = true;
        if (Math.random() < dt * 8) g.fx.aura(B, 4, 0xb04cff, 2, { h: 6, rise: 3 });
        if (near(g, B.x, B.z, 20)) {
          m.sub = 1; m.wave = 1;
          m.spawnGroup(['glitchling', 'glitchling', 'glitchling', 'glitchling', 'glitchling'], B, 7);
          g.talk(LINES.breach);
        }
        return;
      }
      if (m.sub === 1) {
        const left = g.enemiesAlive();
        m.obj('Close the breach', `Wave ${m.wave}/3 — ${left} remaining`);
        if (Math.random() < dt * 4) g.fx.aura(B, 4, 0xb04cff, 1, { h: 6, rise: 3 });
        if (left === 0 && m.t > 2) {
          m.t = 0;
          if (m.wave === 1) { m.wave = 2; m.spawnGroup(['sentry', 'sentry', 'sentry', 'glitchling', 'glitchling'], B, 8); g.talk(LINES.breachWave2); }
          else if (m.wave === 2) { m.wave = 3; m.spawnGroup(['brute', 'glitchling', 'glitchling', 'glitchling'], B, 8); g.talk(LINES.breachWave3); }
          else {
            m.sub = 2;
            g.fx.flash(B.clone().setY(4), 0x9fd0ff, 1, 10, 0.6);
            g.fx.ring(B.clone().setY(0.3), 0x9fd0ff, 1, 20, 1.2);
            g.audio.play('portalEnter');
            g.atmo.rainTarget = 0.35;
            g.talk(LINES.breachDone, () => { m.go('toPlaza'); g.autosave('Breach Street closed'); });
          }
        }
      }
    },
    respawn(m, g) {
      if (m.sub === 1 && g.enemiesAlive() === 0) {
        const B = V(L.breach.x, 0, L.breach.z);
        m.t = 0;
        m.spawnGroup(m.wave === 3 ? ['brute', 'glitchling'] : ['glitchling', 'glitchling', 'sentry'], B, 7);
      }
    },
  },

  toPlaza: {
    obj: 'Go to Battle City Plaza',
    sub: 'Every crack in the city points there',
    loc: 'Battle City — Plaza',
    cp: [48, 0, 40, -Math.PI / 2],
    wp: () => V(0, 1, 0),
    enter(m, g) { g.atmo.riftTarget = 0; },
    update(m, g) {
      if (near(g, 0, 0, 32) && !g.inCombat) {
        m.step = 'bossIntro';
        g.director.run(Seq.bossIntro(g), { onEnd: () => m.go('boss') });
      }
    },
  },

  bossIntro: { obj: '…', cp: [0, 0, 30, Math.PI] },

  boss: {
    obj: 'Defeat Rift Master Ezra',
    loc: 'Battle City — Plaza',
    cp: [0, 0, 30, Math.PI],
    enter(m, g) {
      g.ui.hint('Ezra telegraphs every attack. Dodge through the red flashes (Shift) — a perfect dodge slows time. His slam wave can be jumped. Lock on with Tab.', 9);
    },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      const sub = b.phase === 1 ? 'Phase I' : b.phase === 2 ? (b.shielded ? `Phase II — destroy the Rift Anchors (${g.actors.filter((a) => a.isAnchor && a.alive).length} left)` : 'Phase II — he\'s vulnerable!') : 'Phase III — enraged';
      m.obj('Defeat Rift Master Ezra', sub);
    },
  },

  complete: {
    obj: 'Chapter 1 complete — explore Battle City',
    sub: 'Close Glitch Rifts, find secrets and lore pages',
    loc: 'Battle City',
    cp: [0, 0, 30, Math.PI],
    enter(m, g) { g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true; },
  },
};

export const CHAPTERS = {
  1: { title: 'Chapter 1 — The First Glitch', steps: STEPS, resume: RESUME, first: 'opening', fallback: 'basics' },
  2: { title: 'Chapter 2 — Return to Battle City', steps: CH2_STEPS, resume: CH2_RESUME, first: 'c2_open', fallback: 'c2_switch' },
  3: { title: 'Chapter 3 — The Broken Timeline', steps: CH3_STEPS, resume: CH3_RESUME, first: 'c3_open', fallback: 'c3_gate' },
  4: { title: 'Chapter 4 — Forgotten Friends', steps: CH4_STEPS, resume: CH4_RESUME, first: 'c4_open', fallback: 'c4_gate' },
  5: { title: 'Chapter 5 — The Devil\'s Hand', steps: CH5_STEPS, resume: CH5_RESUME, first: 'c5_open', fallback: 'c5_gate' },
  6: { title: 'Chapter 6 — The Spored World', steps: CH6_STEPS, resume: CH6_RESUME, first: 'c6_open', fallback: 'c6_gate' },
  7: { title: 'Chapter 7 — Betrayal', steps: CH7_STEPS, resume: CH7_RESUME, first: 'c7_open', fallback: 'c7_gate' },
  8: { title: 'Chapter 8 — The Gaming Afterlife', steps: CH8_STEPS, resume: CH8_RESUME, first: 'c8_open', fallback: 'c8_gate' },
  9: { title: 'Chapter 9 — War of Realities', steps: CH9_STEPS, resume: CH9_RESUME, first: 'c9_open', fallback: 'c9_gate' },
  10: { title: 'Chapter 10 — The Forgotten Player', steps: CH10_STEPS, resume: CH10_RESUME, first: 'c10_open', fallback: 'c10_gate' },
  11: { title: 'Chapter 11 — Beyond Omnipotence', steps: CH11_STEPS, resume: CH11_RESUME, first: 'c11_open', fallback: 'c11_gate' },
  12: { title: 'Chapter 12 — The Final Decision', steps: CH12_STEPS, resume: CH12_RESUME, first: 'c12_open', fallback: 'c12_gate' },
};
