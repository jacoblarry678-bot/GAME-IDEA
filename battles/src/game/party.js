import { IsaiahPlayer } from '../entities/isaiah-player.js';
import { ColtonAI } from '../entities/colton-ai.js';

/**
 * Character switching. Each hero has two bodies: one the player drives and
 * one the AI drives. Switching swaps which pair is live: the newly controlled
 * hero takes over the AI body's position and health, and the other hero's AI
 * body takes over the old player position. Only the live pair is in the actor
 * list and visible. Level and XP are shared by the party; energy, charge and
 * the ultimate meter stay with each hero; the team meter is shared.
 *
 * Cutscenes always run with Colton in control (scripts address g.player as
 * Colton and g.companion as Isaiah), so Director.run calls forceColton().
 */
export class Party {
  constructor(game) {
    this.g = game;
    this.bodies = {
      colton: { player: game.player, ai: new ColtonAI(game) },
      isaiah: { player: new IsaiahPlayer(game), ai: game.companion },
    };
    this.active = 'colton';
    this.switches = 0;
    this.cd = 0;
    for (const b of [this.bodies.isaiah.player, this.bodies.colton.ai]) { b.rig.root.visible = false; b.enabled = false; }
    this.bodies.colton.ai.enabled = false;
  }

  get other() { return this.active === 'colton' ? 'isaiah' : 'colton'; }

  /** Why a switch can't happen right now, or null. */
  blocked() {
    const g = this.g;
    if (!g.unlocks.switch) return 'Character switching unlocks in Chapter 2';
    if (g.switchLocked) return g.switchLocked;
    if (g.director.active) return 'Not during a cutscene';
    const pl = g.player, ai = g.companion;
    if (!ai.enabled) return 'No partner with you';
    if (!pl.alive) return 'Not right now';
    if (ai.downed || !ai.alive) return `${ai.name} is down`;
    if (pl.action && pl.action.kind !== 'cast') return 'Finish your move first';
    if (pl.state !== 'idle') return 'Not while staggered';
    if (this.cd > 0) return 'Switch recharging';
    return null;
  }

  update(dt) {
    this.cd -= dt;
    const g = this.g;
    if (g.input.pressed('switch') && g.mode) {
      const why = this.blocked();
      if (why) { g.popup(why, 'warn'); g.audio.play('ui_deny'); }
      else this.switchTo(this.other);
    }
  }

  /** Swap control to `id`. quiet: no effects (used on load/reset). */
  switchTo(id, { quiet = false } = {}) {
    const g = this.g;
    if (id === this.active) return;
    const outP = g.player, outAI = g.companion;
    const inP = this.bodies[id].player, inAI = this.bodies[this.active].ai;
    // the outgoing player character leaves any transformation quietly
    if (outP.transformed) outP.setForm('base', false);
    outP.removeDome?.();
    if (outP.aiming) { outP.aiming = false; g.camera.setAim(false); }
    const fracP = outP.alive ? outP.hp / outP.maxHp : 1;
    const fracAI = outAI.alive && !outAI.downed ? outAI.hp / outAI.maxHp : 0.5;
    // shared progression
    inP.level = outP.level; inP.xp = outP.xp;
    inP.team2 = outP.team2;
    inP.recalcStats();
    inAI.recalcStats(outP.level);
    // bodies trade places
    inP.pos.copy(outAI.pos); inP.yaw = outAI.yaw; inP.vel.set(0, 0, 0);
    inP.alive = true; inP.setState('idle'); inP.action = null; inP.locked = false; inP.invuln = false;
    inP.hp = Math.max(1, Math.round(inP.maxHp * fracAI));
    inP.buffer = {}; inP.dodging = false; inP.blocking = false; inP.portalHold = -1;
    inP.iframes = 0.4;
    inP.lockTarget = outP.lockTarget;
    inAI.reset(outP.pos.clone(), outP.yaw);
    inAI.hp = Math.max(1, Math.round(inAI.maxHp * fracP));
    inAI.enabled = true;
    outAI.enabled = false; outAI.action = null; outAI.scripted = null; outAI.combo = false;
    // retarget anything that was chasing the old bodies
    const map = new Map([[outP, inAI], [outAI, inP]]);
    for (const a of g.actors) {
      if (a.target && map.has(a.target)) a.target = map.get(a.target);
    }
    // swap the live actors
    g.actors = g.actors.filter((a) => a !== outP && a !== outAI);
    g.player = inP; g.companion = inAI;
    outP.rig.root.visible = false; outAI.rig.root.visible = false;
    inP.rig.root.visible = true; inAI.rig.root.visible = true;
    outP.aura.intensity = 0;
    inP.syncRig(); inAI.syncRig();
    g.refreshActorList();
    this.active = id;
    if (quiet) { g.camera.snap(); return; }
    this.cd = 0.8;
    this.switches++;
    if (inP.pos.distanceTo(outP.pos) > 14) g.camera.snap();
    const col = id === 'isaiah' ? 0xffa23a : 0x5aa8ff;
    g.fx.burst(inP.center, 24, col, { speed: 6, size: 0.4, tri: true });
    g.fx.ring(inP.pos.clone().setY(inP.pos.y + 0.1), col, 0.4, 3, 0.4);
    g.audio.play('blip', { pitch: id === 'isaiah' ? 0.8 : 1.1 });
    g.audio.play('dodge', { at: inP.pos, vol: 0.5 });
    g.popup(`Now playing: ${inP.name}`, 'perfect');
    g.events.emit('switch', { to: id });
  }

  /** Back to Colton in control (cutscenes, chapter starts, menus). */
  forceColton() { if (this.active !== 'colton') this.switchTo('colton', { quiet: true }); }

  /** Reset both heroes for a new session. */
  reset() {
    this.forceColton();
    this.cd = 0;
    const iz = this.bodies.isaiah.player, co = this.bodies.colton.ai;
    iz.overT = 0; iz.charge = 0; iz.ult = 0; iz.energy = iz.maxEnergy; iz.removeDome();
    iz.rig.root.visible = false; co.rig.root.visible = false; co.enabled = false;
  }

  /** Keep both bodies of the inactive hero in step after a level change. */
  syncLevels() {
    const g = this.g;
    for (const id of ['colton', 'isaiah']) {
      const p = this.bodies[id].player;
      if (p !== g.player) { p.level = g.player.level; p.xp = g.player.xp; p.recalcStats(); }
    }
    g.companion.recalcStats(g.player.level);
  }

  serialize() {
    const m = (p) => ({ energy: Math.round(p.energy), charge: Math.round(p.charge), ult: Math.round(p.ult) });
    const pl = this.g.player;
    return { active: this.active, hpFrac: pl.alive ? +(pl.hp / pl.maxHp).toFixed(3) : 1, colton: m(this.bodies.colton.player), isaiah: m(this.bodies.isaiah.player) };
  }
  /** Restores both heroes' meters, then who was in control. Call after the player's own stats are applied. */
  deserialize(d) {
    if (!d) return;
    for (const id of ['colton', 'isaiah']) {
      const p = this.bodies[id].player, m = d[id];
      if (!m) continue;
      p.energy = Math.min(p.maxEnergy, m.energy ?? p.energy); p.charge = m.charge || 0; p.ult = m.ult || 0;
    }
    const g = this.g;
    if (d.active === 'isaiah' && g.unlocks.switch && g.companion.enabled) {
      // the saved health belongs to Isaiah: hand it to him through the swap
      const pl = g.player, c = g.companion, f = d.hpFrac ?? pl.hp / pl.maxHp;
      pl.hp = pl.maxHp; c.hp = Math.max(1, Math.round(c.maxHp * f));
      this.switchTo('isaiah', { quiet: true });
    }
  }
}
