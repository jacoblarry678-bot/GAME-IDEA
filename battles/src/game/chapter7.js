import { LINES7 } from '../data/story7.js';
import { Seq7, trust7, trustOf, TRUST_PAST } from './cinematics7.js';
import { SH, GATE_CITY_SH, shPos as W } from '../world/shorts.js';
import { spawnShorts } from '../entities/shorts-enemies.js';

export { trust7, trustOf, TRUST_PAST };

const T = SH.top;
const near = (g, x, z, r) => Math.hypot(g.player.pos.x - (SH.x + x), g.player.pos.z - (SH.z + z)) < r;
const toGate = () => GATE_CITY_SH.clone().setY(2.5);
/** Waypoint inside the Shorts; in the city it points back to the painted door. */
const zwp = (x, z, y = T + 1.5) => (g) => (g.shorts.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [SH.x + x, y, SH.z + z, yaw];
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { if (!g.shorts.inside) g.shorts.setZone('shorts'); g.unlocks.shorts = true; }
const showTrust = (g) => { g.trust7 = trust7(g); };

/**
 * Chapter 7 — "Betrayal". A painted door at the south-east intersection leads
 * into the Animated Shorts Universe. Gavin's trust is the sum of the earlier
 * chapters' decisions and three moments here (the fragment, the footage, the
 * belt); it decides whether the counterfeit Gavin™ or Gavin himself hosts the
 * final show. Same step format as the earlier chapters.
 */
export const CH7_RESUME = {
  c7_open: 'c7_gate', c7_arrive: 'c7_trust1', c7_lobbyIntro: 'c7_footage', c7_factoryIntro: 'c7_factory',
  c7_reveal: 'c7_toStage', c7_bossIntro: 'c7_toStage', c7_boss: 'c7_toStage', c7_choice: 'c7_toStage',
};

/** A decision in the middle of the chapter: the game waits while it is open. */
function ask(g, spec, cb) {
  g.switchLocked = 'Not now';
  g.player.locked = true;
  g.app.menus.choiceModal(spec, (id) => {
    g.player.locked = false;
    g.switchLocked = null;
    cb(id);
    showTrust(g);
    g.audio.play(trustLine(g, id) > 0 ? 'pickup' : 'ui_deny', { pitch: 1.2 });
  });
}
const UP = { give: 1, defend: 1, saved: 1, keep: -1, accuse: -1, squashed: -1 };
const trustLine = (g, id) => UP[id] || 0;
function noteTrust(g, id) {
  const d = UP[id] || 0;
  if (d) g.popup(d > 0 ? 'Gavin will remember that (trust +1)' : 'Gavin will remember that (trust −1)', d > 0 ? 'perfect' : 'warn');
}
/** Story state that must hold past each beat (also used when a save is resumed). */
function prepKeycard(g) { g.shorts.keycard = true; }
function prepFront(g) { prepKeycard(g); g.shorts.openDoor('front', { quiet: true }); }

export const CH7_STEPS = {
  c7_open: {
    obj: '…',
    loc: 'Battle City — South-East Intersection',
    cp: [24, 0, 48, Math.PI / 2],
    enter(m, g) { g.director.run(Seq7.open(g), { onEnd: () => m.go('c7_gate') }); },
  },

  c7_gate: {
    obj: 'Step through the painted door',
    sub: 'At the south-east intersection — walk up to it and press G',
    loc: 'Battle City — South-East Intersection',
    cp: [24, 0, 48, Math.PI / 2],
    wp: (g) => (g.shorts.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.shorts = true;
      if (!opts.resumed) g.ui.hint(LINES7.gateTip, 8);
    },
    update(m, g) {
      if (!g.shorts.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c7_arrive';
      g.director.run(Seq7.arrive(g), { onEnd: () => { m.go('c7_trust1'); g.autosave('The Animated Shorts Universe'); } });
    },
  },
  c7_arrive: { obj: '…', cp: cp(0, 104, Math.PI) },

  c7_trust1: {
    obj: 'Gavin wants to carry a fragment',
    loc: 'Animated Shorts — The Title Card',
    cp: cp(0, 104, Math.PI),
    enter(m, g) {
      ensureZone(g);
      g.shorts.placeNpc('gavin', 'title');
      if (g.choices.c7fragment) { m.flags.skip = true; return; }
      g.talk(LINES7.askFragment);
      m.flags.askT = 0;
    },
    update(m, g, dt) {
      if (m.flags.skip) { m.go('c7_street'); return; }
      if (m.flags.asked || g.director.active) return;
      m.flags.askT += dt;
      if (m.flags.askT < 1.2 && !g.talkCur) return;
      if (g.talkCur && m.flags.askT < 12) return;
      m.flags.asked = true;
      ask(g, {
        title: 'One of the fragments',
        text: 'Gavin wants to carry one of the fragments, so they are not all in one place. This counts toward Gavin\'s trust (shown on the HUD), together with how earlier chapters went. Both choices play the same from here.',
        options: [
          { id: 'give', label: 'Give him a fragment', desc: 'Gavin carries one. Trust +1.' },
          { id: 'keep', label: 'Keep them all', desc: 'You hold on to every fragment. Trust −1.' },
        ],
      }, (id) => {
        g.choices.c7fragment = id;
        noteTrust(g, id);
        g.talk(id === 'give' ? LINES7.giveFragment : LINES7.keepFragment);
        if (id === 'give') g.unlock('trust_fragment');
        m.go('c7_street');
      });
    },
  },

  c7_street: {
    obj: 'Head up Main Street',
    sub: 'North, to the Ezra Industries factory',
    loc: 'Animated Shorts — Main Street',
    cp: cp(0, 98, Math.PI),
    wp: zwp(0, 16),
    enter(m, g) {
      ensureZone(g); showTrust(g);
      g.shorts.placeNpc('gavin', 'street');
    },
    update(m, g) {
      const S = g.shorts;
      if (!S.inside || g.director.active) return;
      if (!m.flags.amb && g.player.pos.z < SH.z + 64) {
        m.flags.amb = true;
        g.talk(LINES7.ambush);
        const pl = g.player.pos;
        for (let i = 0; i < 3; i++) spawnShorts(g, 'windupBot', S.spotIn('street', pl, 7, 13), { fromRift: true, encounter: true });
        g.ui.hint(LINES7.ambushTip, 10);
      }
      if (m.flags.amb && foesLeft(g) > 0) { m.obj('Head up Main Street', `Wind-up Bots — ${foesLeft(g)} left`); return; }
      if (m.flags.amb && !m.flags.cleared) { m.flags.cleared = true; m.obj('Head up Main Street', 'North, to the Ezra Industries factory'); }
      if (near(g, 0, 16, 8) && !m.flags.go) {
        m.flags.go = true;
        g.talk(LINES7.toLot);
        g.ui.hint(LINES7.lotTip, 10);
        m.go('c7_lot');
      }
    },
    respawn(m, g) { if (m.flags.amb && !m.flags.cleared) { clearEncounter(g); m.flags.amb = false; } },
  },

  c7_lot: {
    obj: 'Find the keycard',
    loc: 'Animated Shorts — The Box Lot',
    cp: cp(0, 22, Math.PI),
    wp: zwp(-40, 34),
    enter(m, g) {
      ensureZone(g); showTrust(g);
      g.shorts.placeNpc('gavin', 'lot');
      if (g.shorts.keycard) m.flags.skip = true;
    },
    update(m, g) {
      if (m.flags.skip) { m.go('c7_door'); return; }
      const S = g.shorts;
      m.obj('Find the keycard', `Open the mystery boxes in the Box Lot (G) — ${S.boxesOpened}/8 opened`);
    },
    on: {
      mimic(m, g) { if (!m.flags.mimic) { m.flags.mimic = true; g.talk(LINES7.mimic); } },
      keycard(m, g) {
        g.talk(LINES7.keycard);
        g.ui.hint(LINES7.doorTip, 8);
        m.go('c7_door');
      },
    },
  },

  c7_door: {
    obj: 'Open the factory',
    sub: 'Swipe the keycard at the front door (north end of Main Street)',
    loc: 'Animated Shorts — Ezra Industries',
    cp: cp(0, 22, Math.PI),
    wp: zwp(0, 12),
    enter(m, g) {
      ensureZone(g); showTrust(g); prepKeycard(g);
      g.shorts.placeNpc('gavin', 'door');
      if (g.shorts.doors.front.open) m.flags.open = true;
    },
    update(m, g) {
      if (!m.flags.open) return;
      m.obj('Enter the factory', 'Through the front door, into the lobby');
      g.ui.waypoint(g.shorts.inside ? W(0, T + 1.5, -4) : toGate());
      if (!near(g, 0, -4, 6) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c7_lobbyIntro';
      g.director.run(Seq7.lobby(g), { onEnd: () => m.go('c7_footage') });
    },
    on: { frontDoor(m) { m.flags.open = true; } },
  },
  c7_lobbyIntro: { obj: '…', cp: cp(0, 4, Math.PI) },

  c7_footage: {
    obj: 'The security footage',
    loc: 'Animated Shorts — The Lobby',
    cp: cp(0, 4, Math.PI),
    enter(m, g) {
      ensureZone(g); prepFront(g); showTrust(g);
      g.shorts.placeNpc('gavin', 'lobby');
      if (g.choices.c7footage) { m.flags.skip = true; return; }
      g.shorts.drawScreen('footage', 0);
      m.flags.t = 0;
    },
    update(m, g, dt) {
      if (m.flags.skip) { m.go('c7_factory'); return; }
      if (m.flags.asked || g.director.active) return;
      m.flags.t += dt;
      if (m.flags.t < 0.4) return;
      m.flags.asked = true;
      ask(g, {
        title: 'The footage',
        text: 'Every screen in the lobby shows "Gavin" loading fragments into a box at the vault last night. Gavin says it was not him. This counts toward Gavin\'s trust.',
        options: [
          { id: 'defend', label: 'Believe him', desc: '"It\'s not him." Trust +1.' },
          { id: 'accuse', label: 'Make him explain', desc: '"Then explain the footage." Trust −1.' },
        ],
      }, (id) => {
        g.choices.c7footage = id;
        noteTrust(g, id);
        g.talk(id === 'defend' ? LINES7.defend : LINES7.accuse);
        if (id === 'defend') g.unlock('trust_defend');
        g.shorts.drawScreen('idle');
        m.go('c7_factory');
      });
    },
  },

  c7_factory: {
    obj: 'Find the factory floor',
    sub: 'Through the gap at the back of the lobby',
    loc: 'Animated Shorts — Ezra Industries',
    cp: cp(0, 4, Math.PI),
    wp: zwp(0, -28),
    enter(m, g) {
      ensureZone(g); prepFront(g); showTrust(g);
      g.shorts.placeNpc('gavin', 'lobby');
      g.shorts.drawScreen('idle');
    },
    update(m, g) {
      if (g.player.pos.z > SH.z - 26 || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c7_factoryIntro';
      g.director.run(Seq7.factory(g), { onEnd: () => { m.go('c7_belt'); g.ui.hint(LINES7.beltTip, 11); } });
    },
  },
  c7_factoryIntro: { obj: '…', cp: cp(0, -26, Math.PI) },

  c7_belt: {
    obj: 'Stop the belt',
    loc: 'Animated Shorts — The Factory Floor',
    cp: cp(0, -28, Math.PI),
    wp: (g) => {
      if (!g.shorts.inside) return toGate();
      const s = g.shorts.stops.find((x) => !x.hit);
      return s ? s.pos.clone().setY(T + 2.4) : null;
    },
    enter(m, g) {
      ensureZone(g); prepFront(g); showTrust(g);
      const S = g.shorts;
      if (!S.belt || S.belt.done) S.startBelt();
      S.belt.running = true;
      m.flags.waveT = 4;
    },
    update(m, g, dt) {
      const S = g.shorts, B = S.belt;
      if (!B) return;
      if (B.running) {
        m.obj('Stop the belt', `Hit the three red STOP buttons — ${S.stopsHit}/3 · the box is ${Math.round(B.k * 100)}% of the way to the press`);
        const s = S.stops.find((x) => !x.hit);
        if (s) { m.flags.wpT = (m.flags.wpT ?? 0) - dt; if (m.flags.wpT <= 0) { m.flags.wpT = 0.5; g.ui.waypoint(s.pos.clone().setY(T + 2.4)); } }
        m.flags.waveT -= dt;
        if (m.flags.waveT <= 0 && foesLeft(g) < 3 && !g.director.active) {
          m.flags.waveT = 12;
          const pl = g.player.pos;
          spawnShorts(g, 'windupBot', S.spotIn('factory', pl, 6, 12), { fromRift: true, encounter: true });
          if ((m.flags.n = (m.flags.n || 0) + 1) % 2 === 0) spawnShorts(g, 'windupBot', S.spotIn('factory', pl, 6, 12), { fromRift: true, encounter: true });
        }
      }
    },
    on: {
      beltSaved(m, g) { CH7_STEPS.c7_belt.done(m, g, 'saved'); },
      beltSquashed(m, g) { CH7_STEPS.c7_belt.done(m, g, 'squashed'); },
    },
    done(m, g, result) {
      if (m.flags.done) return;
      m.flags.done = true;
      clearEncounter(g);
      g.choices.c7belt = result;
      if (result === 'saved') g.unlock('belt_saved');
      noteTrust(g, result);
      const loyal = trust7(g) >= 1;
      g.choices.gavin = loyal ? 'loyal' : 'betrayed';
      g.profile.data.choices = { ...(g.profile.data.choices || {}), gavin: g.choices.gavin };
      g.profile.save();
      g.trust7 = null;
      m.step = 'c7_reveal';
      g.ui.waypoint(null);
      g.director.run(Seq7.reveal(g, result, loyal), { onEnd: () => { m.go('c7_toStage'); g.ui.hint(LINES7.stageTip, 8); g.autosave(loyal ? 'Gavin stays' : 'Gavin goes'); } });
    },
    respawn(m, g) {
      // back from a knock-out: the belt starts over from the top
      if (m.flags.done) return;
      clearEncounter(g);
      g.shorts.startBelt();
      m.flags.waveT = 4;
    },
  },
  c7_reveal: { obj: '…', cp: cp(-28, -34, -Math.PI / 2) },

  c7_toStage: {
    obj: 'Go to the soundstage',
    sub: 'Through the red doors at the back of the factory floor',
    loc: 'Animated Shorts — The Soundstage',
    cp: cp(0, -50, Math.PI),
    wp: zwp(0, -66),
    enter(m, g) {
      ensureZone(g); prepFront(g);
      const S = g.shorts;
      g.trust7 = null;
      S.belt = null;
      S.gavinBox && (S.gavinBox.visible = false);
      S.openDoor('stage', { quiet: true });
      S.locked = false;
      S.placeNpc('fake', 'hidden');
      if (!g.choices.gavin) g.choices.gavin = trust7(g) >= 1 ? 'loyal' : 'betrayed';
      const loyal = g.choices.gavin !== 'betrayed';
      S.placeNpc('gavin', loyal ? 'stage' : 'hidden');
      if (!loyal) g.assists.lock('gavin');
    },
    update(m, g) {
      if (!near(g, 0, -88, 16) || g.inCombat || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c7_bossIntro';
      g.director.run(Seq7.stage(g), { onEnd: () => { m.go('c7_boss'); g.beginBossFight(); } });
    },
  },
  c7_bossIntro: { obj: '…', cp: cp(0, -70, Math.PI) },

  c7_boss: {
    obj: 'Win BOX OFFICE',
    loc: 'Animated Shorts — The Soundstage',
    cp: cp(0, -70, Math.PI),
    enter(m, g) { g.ui.hint(LINES7.bossTip, 13); },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      const who = b.variant === 'fake' ? 'Beat the counterfeit Gavin™' : 'Stop Gavin';
      let sub;
      if (b.dizzyT > 0) sub = 'DIZZY — double damage, hit now!';
      else if (b.shell) sub = b.shell.state === 'pick' ? 'The shell game — hit the box the host is in' : 'The shell game — keep your eye on the right box';
      else if (g.shorts.wheel.spinning) sub = 'The wheel is spinning — hit the red BUZZER on STUN! or OOPS!';
      else sub = b.phase === 1 ? 'Phase I — the show' : b.phase === 2 ? 'Phase II — the shell game' : 'Phase III — anvils and the wheel';
      m.obj(who, sub);
    },
  },
  c7_choice: { obj: 'Decide what happens next', loc: 'Animated Shorts — The Soundstage', cp: cp(0, -70, Math.PI) },

  complete: {
    obj: 'Chapter 7 complete — explore',
    sub: 'The painted door by the title card leads home · Overdue Notices are hidden all over the cartoon',
    loc: 'Animated Shorts Universe',
    cp: cp(-6, 98, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true });
      const S = g.shorts;
      S.locked = false;
      g.trust7 = null;
      S.restoreAll(g.choices);
      if (S.inside) g.col.extraBound = S.zoneBound();
    },
  },
};
