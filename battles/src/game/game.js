import * as THREE from 'three';
import { Emitter } from '../core/events.js';
import { CollisionWorld } from '../world/collision.js';
import { City, makeGround, makeBarrier } from '../world/city.js';
import { Props } from '../world/props.js';
import { Atmosphere } from '../world/sky.js';
import { Portals } from '../world/portals.js';
import { Secrets } from '../world/secrets.js';
import { BOUND, LANDMARKS, FLOOR_H } from '../world/layout.js';
import { FX } from '../combat/fx.js';
import { Projectiles } from '../combat/projectiles.js';
import { blast, applyHit } from '../combat/combat.js';
import { Player } from '../entities/player.js';
import { Companion } from '../entities/companion.js';
import { Enemy, RiftAnchor } from '../entities/enemy.js';
import { Boss } from '../entities/boss.js';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { CameraRig } from './camera.js';
import { Director, Seq, BARKS, readTime } from './cinematics.js';
import { saves } from '../core/save.js';
import { Mission } from './mission.js';
import { ACHIEVEMENTS } from '../data/lore.js';
import { rand, pick, clamp } from '../core/util.js';

/**
 * One play session in Battle City. Owns the world, every actor and system,
 * routes combat results to meters/HUD/achievements, runs the story mission,
 * free-roam encounters or sandbox battles, and produces save snapshots.
 */
export class Game {
  constructor(app) {
    this.app = app;
    this.engine = app.engine;
    this.scene = app.engine.scene;
    this.settings = app.settings;
    this.audio = app.audio;
    this.music = app.music;
    this.voice = app.voice;
    this.input = app.input;
    this.profile = app.profile;
    this.ui = app.ui;
    this.events = new Emitter();
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 1 } };
    this.time = 0; this.realTime = 0; this.timeScale = 1; this.slow = null;
    this.mode = null;
    this.actors = [];
    this.orbs = [];
    this.tasks = [];
    this.unlocks = { maxpower: false };
    this.combo = { n: 0, t: 0 };
    this.inCombat = false; this.combatT = 0;
    this.playtime = 0;
    this.talkQ = []; this.talkCur = null;
    this.buildWorld();
    this.player = new Player(this);
    this.companion = new Companion(this);
    this.camera = new CameraRig(this.engine, this);
    this.director = new Director(this);
    this.boss = null;
    this.mission = null;
    this.wireAchievements();
    this.previewLight = new THREE.PointLight(0xc8d6ff, 0, 14, 1.6); // menu character key light
    this.scene.add(this.previewLight);
    this.menuPose();
  }

  wireAchievements() {
    const ev = this.events;
    ev.on('perfectDodge', () => this.unlock('perfect'));
    ev.on('transformed', () => this.unlock('maxpower'));
    ev.on('portalTravel', () => { this.unlock('portal'); this.profile.stat('portalsUsed'); });
    ev.on('ultimate', () => this.unlock('ult'));
    ev.on('teamCombo', () => this.unlock('team'));
  }

  buildWorld() {
    const s = this.scene;
    this.col = new CollisionWorld(BOUND);
    this.city = new City(s, this.col, this.uniforms);
    this.ground = makeGround(this.settings.gfx); s.add(this.ground);
    this.barrier = makeBarrier(this.uniforms); s.add(this.barrier);
    this.props = new Props(s, this.col);
    this.atmo = new Atmosphere(this.engine, this.uniforms, this.settings);
    this.portals = new Portals(s, this.uniforms);
    this.fx = new FX(s, this.col, this.settings);
    this.projectiles = new Projectiles(this);
    this.city.fx = this.fx; this.props.fx = this.fx; this.portals.fx = this.fx;
    this.fx.audio = this.audio; this.props.audio = this.audio; this.portals.audio = this.audio;
    this.fx.shake = (a, at) => this.shake(a, at);
    this.props.onExplode = (p, r, dmg) => blast(this, null, 'neutral', p, r, { dmg, knock: 10, poise: 40, propPower: 0, type: 'heavy' });
    this.city.onImpact = (p, r) => blast(this, null, 'neutral', p, r, { dmg: 18, knock: 6, poise: 30, propPower: 30, type: 'heavy' });
    this.city.onBlockDestroyed = () => {
      this.profile.stat('blocksDestroyed');
      if (this.mode) { this.sessionBlocks = (this.sessionBlocks || 0) + 1; if (this.sessionBlocks >= 150) this.unlock('destruction'); }
    };
    this.secrets = new Secrets(this);
    this.props.onSphere = (p, r) => this.secrets.onAreaDamage(p, r);
    this.atmo.barrierNear = this.barrier.userData.mat.uniforms.uNear.value;
    this.atmo.onLightning = () => { this.audio.play('rumble', { vol: 0.8, dur: 3 }); };
    this.openWorldPortals();
  }

  openWorldPortals() {
    // hidden link between the construction site and the pocket dimension
    this.portals.open(new THREE.Vector3(-85, 0, 85), Math.PI / 4 + Math.PI, new THREE.Vector3(-92, 138, 97), Math.PI, { life: Infinity, owner: 'world', colA: 0x30103a, colB: 0xff50a0 });
  }

  // ------------------------------------------------------------------ menu backdrop
  menuPose() {
    const roof = this.city.roofOf('signal');
    this.player.pos.set(roof.x - 4, roof.y, roof.z - 3);
    this.player.yaw = -2.4;
    this.companion.pos.set(roof.x - 2.5, roof.y, roof.z - 5);
    this.companion.yaw = -2.2;
    this.player.setState('idle');
    this.atmo.setTime(0.93);
    this.atmo.setFracture(1);
    this.atmo.cycle = false;
    this.player.syncRig(); this.companion.syncRig();
  }

  /** Main-menu camera focus for the Character Collection / Transformation Archive. */
  menuFocus(id, form) {
    this.menuFocusId = id;
    if (id === 'ezra' && !this.ezraPreview) {
      this.ezraPreview = new Rig(CHARACTER_LOOKS.ezra);
      const roof = this.city.roofOf('signal');
      this.ezraPreview.root.position.set(roof.x - 7, roof.y, roof.z - 1);
      this.ezraPreview.root.rotation.y = -2.0;
      this.scene.add(this.ezraPreview.root);
    }
    if (this.ezraPreview) this.ezraPreview.root.visible = id === 'ezra';
    const f = id === 'colton' && form ? form : 'base';
    if (this.player.form !== f) {
      this.player.setForm(f, true);
      if (f !== 'base') { this.audio.play('transform'); this.fx.flash(this.player.center, 0xbfe6ff, 0.8, 4, 0.4); }
    }
    this.menuCamBlend = 0;
  }

  updateMenu(dt) {
    this.time += dt; this.realTime += dt;
    this.uniforms.uTime.value = this.time;
    const pl = this.player, is = this.companion;
    pl.rig.pose(pl.transformed ? P.power(this.time) : P.relaxed(this.time), 4); is.rig.pose(P.relaxed(this.time + 2), 4);
    pl.rig.update(dt); is.rig.update(dt); pl.syncRig(); is.syncRig();
    if (this.ezraPreview?.root.visible) { this.ezraPreview.pose(P.float(this.time), 4); this.ezraPreview.update(dt); }
    this.atmo.update(dt, pl.pos);
    this.portals.update(dt);
    this.fx.update(dt);
    const cam = this.engine.camera;
    const t = this.realTime * 0.05;
    const c = pl.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
    const orbitPos = new THREE.Vector3(c.x + Math.sin(t + 2.1) * 9, c.y + 2.2 + Math.sin(t * 0.7) * 0.6, c.z + Math.cos(t + 2.1) * 9);
    const orbitLook = new THREE.Vector3(c.x - 8, c.y + 5, c.z - 10);
    let pos = orbitPos, look = orbitLook;
    const who = { colton: pl.rig.root, isaiah: is.rig.root, ezra: this.ezraPreview?.root }[this.menuFocusId];
    if (who) {
      // frame the character on the left third of the screen (the panel covers the right)
      const p = who.position.clone().add(new THREE.Vector3(0, 1.15 * (who.scale.y || 1), 0));
      const yaw = who.rotation.y;
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const sc = who.scale.y || 1;
      pos = p.clone().addScaledVector(fwd, 3.6 * sc).addScaledVector(right, -1.6 * sc).add(new THREE.Vector3(0, 0.2, 0));
      look = p.clone().addScaledVector(right, -2.0 * sc);
    }
    this.menuCamBlend = Math.min(1, (this.menuCamBlend ?? 1) + dt * 1.5);
    const k = this.menuCamBlend * this.menuCamBlend * (3 - 2 * this.menuCamBlend);
    this._mcPos = this._mcPos || orbitPos.clone();
    this._mcLook = this._mcLook || orbitLook.clone();
    this._mcPos.lerp(pos, k * 0.25 + 0.02); this._mcLook.lerp(look, k * 0.25 + 0.02);
    cam.position.copy(this._mcPos);
    cam.lookAt(this._mcLook);
    // soft key light for the character preview so silhouettes are not lost against the sky
    this.previewLight.intensity += ((who ? 26 : 0) - this.previewLight.intensity) * Math.min(1, dt * 4);
    this.previewLight.position.copy(this._mcPos).add(new THREE.Vector3(0, 1.2, 0));
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    if (Math.random() < (pl.transformed ? 0.9 : 0.15)) this.fx.aura(pl.pos, pl.transformed ? 0.55 : 3, pl.transformed ? 0xdff2ff : 0x5a8cff, pl.transformed ? 2 : 1, { h: pl.transformed ? 1.9 : 3, rise: 0.4, size: 0.8 });
  }

  // ------------------------------------------------------------------ session lifecycle
  start(mode, opts = {}) {
    this.mode = mode;
    this.previewLight.intensity = 0;
    this.menuFocus(null);
    this.clearActors();
    this.director.stop();
    this.tasks = [];
    this.portals.clear(); this.openWorldPortals();
    this.projectiles.clear(); this.fx.clear();
    this.city.resetInstant();
    this.props.restore();
    this.secrets.reset();
    this.col.extraBound = null;
    this.atmo.rift = this.atmo.riftTarget = 0;
    this.atmo.rainTarget = 0; this.atmo.rain = 0;
    this.atmo.cycle = mode !== 'story';
    this.musicOverride = null;
    this.unlocks = { maxpower: false };
    this.infiniteEnergy = false; this.freeTransform = false;
    this.enraged = false;
    this.sessionBlocks = 0;
    this.playtime = 0;
    this.combo = { n: 0, t: 0 };
    this.encounter = null; this.encounterT = 25;
    this.freeRoamEncounters = mode === 'freeroam';
    this.talkQ = []; this.talkCur = null; this.loadedPlaytime = 0;
    this.sandbox = null; this.sandboxSpawn = null; this.bossFight = false; this.anchors = [];
    const pl = this.player;
    pl.level = 1; pl.xp = 0; pl.maxHp = pl.baseHp; pl.dmgMul = 1;
    pl.charge = 0; pl.ult = 0; pl.team2 = 0;
    pl.setForm('base');
    pl.respawn(new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z), LANDMARKS.start.yaw);
    this.companion.reset(new THREE.Vector3(LANDMARKS.isaiahStart.x, 0, LANDMARKS.isaiahStart.z), Math.PI);
    this.companion.enabled = true;
    this.camera.yaw = pl.yaw; this.camera.pitch = 0.2; this.camera.lock = null; this.camera.stopShot(); this.camera.snap();
    this.ui.resetHud();
    this.mission = null;
    if (mode === 'story') {
      this.atmo.setTime(0.93);
      this.atmo.setFracture(0);
      this.mission = new Mission(this);
      if (opts.save) this.applySave(opts.save);
      else this.mission.begin('opening');
    } else if (mode === 'freeroam') {
      this.atmo.setTime(opts.time ?? 0.85);
      this.atmo.setFracture(1);
      this.unlocks.maxpower = !!this.profile.data.forms.maxpower;
      if (opts.save) this.applySave(opts.save);
      this.ui.objective('Battle City — Free Roam', 'Explore, find secrets, close Glitch Rifts', this.unlocks.maxpower ? '' : 'Maximum Power unlocks in Chapter 1');
    } else if (mode === 'sandbox') {
      this.setupSandbox(opts.sandbox || {});
    }
    this.events.emit('start', { mode });
  }

  stop() {
    this.clearActors();
    this.director.stop();
    this.portals.clear(); this.openWorldPortals();
    this.projectiles.clear();
    this.fx.clear();
    this.mode = null;
    this.mission = null;
    this.talkQ = []; this.talkCur = null;
    this.bossFight = false;
    this.col.extraBound = null;
    this.atmo.rift = this.atmo.riftTarget = 0;
    this.atmo.rainTarget = 0;
    this.slow = null;
    this.player.setForm('base');
    this.player.locked = false; this.player.invuln = false;
    this.companion.scripted = null;
    this.camera.stopShot();
    this.ui.resetHud();
    this.menuPose();
  }

  clearActors() {
    for (const a of this.actors) a.dispose?.();
    this.actors = [];
    if (this.boss) { this.boss.dispose(); this.boss = null; }
    for (const o of this.orbs) this.scene.remove(o.mesh);
    this.orbs = [];
  }

  get allActors() { return this.actors; }

  // the player and companion are in the actors list for targeting
  refreshActorList() {
    if (!this.actors.includes(this.player)) this.actors.unshift(this.player);
    const c = this.companion;
    if (c.enabled && !this.actors.includes(c)) this.actors.splice(1, 0, c);
    if (!c.enabled && this.actors.includes(c)) this.actors = this.actors.filter((a) => a !== c);
    c.rig.root.visible = c.enabled;
  }

  // ------------------------------------------------------------------ main loop
  update(rawDt, wallDt = rawDt) {
    this.refreshActorList();
    this.realTime += rawDt;
    let scale = 1, pScale = 1;
    if (this.slow) {
      this.slow.t -= rawDt;
      scale = this.slow.scale; pScale = this.slow.player ?? scale;
      if (this.slow.t <= 0) this.slow = null;
    }
    const dt = rawDt * scale;
    this.time += dt;
    if (!this.director.active) this.playtime += wallDt;
    this.uniforms.uTime.value = this.time;
    this.engine.grade.uniforms.uSat.value += ((this.slow ? 0.45 : 1) - this.engine.grade.uniforms.uSat.value) * Math.min(1, rawDt * 8);
    this.engine.grade.uniforms.uAberration.value *= Math.exp(-rawDt * 6);
    this.engine.grade.uniforms.uGlitch.value *= Math.exp(-rawDt * 3);
    this.engine.grade.uniforms.uFlash.value *= Math.exp(-rawDt * 5);

    if (this.director.active && this.input.rawPressed('skip')) this.director.skip();
    if (this.input.pressed('lock') && !this.director.active) this.camera.toggleLock();

    this.director.update(wallDt);
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const t = this.tasks[i];
      t.t += wallDt;
      const k = Math.min(1, t.t / t.dur);
      t.fn(k);
      if (k >= 1) this.tasks.splice(i, 1);
    }

    this.player.update(rawDt * pScale);
    for (const a of this.actors) if (a !== this.player) a.update(dt);
    for (let i = this.actors.length - 1; i >= 0; i--) if (this.actors[i].removeMe) { this.actors[i].dispose?.(); this.actors.splice(i, 1); }

    this.projectiles.update(dt);
    this.portals.update(dt);
    this.city.update(dt);
    this.props.update(dt);
    this.fx.update(dt);
    this.atmo.update(dt, this.player.pos);
    this.secrets.update(dt);
    this.updateOrbs(dt);
    this.mission?.update(dt);
    this.updateTalk(wallDt);
    if (this.freeRoamEncounters) this.updateEncounters(dt);
    if (this.mode === 'sandbox') this.updateSandbox(dt);

    if (this.combo.n > 0) { this.combo.t -= dt; if (this.combo.t <= 0) this.combo.n = 0; }
    // combat state with a little hysteresis
    const engaged = this.actors.some((a) => a.team === 'enemy' && a.alive && !a.isAnchor && a.pos.distanceTo(this.player.pos) < 32) || !!(this.boss?.alive && this.bossFight);
    if (engaged) this.combatT = 4; else this.combatT -= dt;
    this.inCombat = this.combatT > 0;
    this.updateMusic();

    this.camera.update(dt, wallDt);
    this.audio.setListener(this.engine.camera.position, this.camera.yaw + Math.PI); // listener right = (-cos yaw, sin yaw)
  }

  updateMusic() {
    let want;
    if (this.musicOverride === 'silence') { if (this.music.trackId) this.music.stop(1.5); return; }
    if (this.musicOverride) want = this.musicOverride;
    else if (this.boss?.alive && this.bossFight) want = 'boss' + this.boss.phase;
    else if (this.inCombat) want = 'combat';
    else want = 'explore';
    const inten = Math.round(this.atmo.rain * 10) / 10;
    if (inten !== this._musInt) { this._musInt = inten; this.music.setFlags({ intensity: inten }); }
    this.music.play(want);
  }

  /** Run fn(k) for k 0→1 over dur seconds (real time). */
  tween(dur, fn) { this.tasks.push({ t: 0, dur, fn }); }
  finishTasks() { for (const t of this.tasks) t.fn(1); this.tasks = []; }

  // ------------------------------------------------------------------ feedback helpers
  slowmo(scale, dur, player = null) { this.slow = { scale, t: dur, player }; }
  shake(amount, at) {
    let k = 1;
    if (at) k = clamp(1 - this.player.pos.distanceTo(at) / 60, 0.1, 1);
    this.camera.shake(amount * k);
  }
  flash(color = 0xffffff, amount = 0.5) { const u = this.engine.grade.uniforms; u.uFlashColor.value.set(color); u.uFlash.value = Math.max(u.uFlash.value, amount); }
  glitch(amount = 1) { this.engine.grade.uniforms.uGlitch.value = Math.max(this.engine.grade.uniforms.uGlitch.value, amount); }
  popup(text, kind = 'info') { this.ui.popup(text, kind); }
  bark(who, key) {
    const lines = BARKS[who]?.[key];
    if (!lines || this.director.active || this.talkCur) return;
    const now = this.realTime;
    if (this._lastBark && now - this._lastBark < 3 && key !== 'downed') return;
    this._lastBark = now;
    this.ui.subtitle({ who, text: pick(lines) }, 2.8);
    this.audio.play('blip', { pitch: who === 'isaiah' ? 0.8 : who === 'ezra' ? 0.6 : 1 });
  }
  unlock(id) {
    const a = this.profile.data.achievements;
    if (a[id]) return;
    const def = ACHIEVEMENTS.find((x) => x.id === id);
    if (!def) return;
    a[id] = Date.now();
    this.profile.save();
    this.ui.achievement(def);
    this.audio.play('achievement');
  }

  // ------------------------------------------------------------------ combat routing
  onHitResult(attacker, target, res, hit, spec = {}) {
    const pl = this.player;
    if (res === 'hit') {
      const heavy = hit.type === 'heavy';
      const c = target.center;
      const col = attacker?.team === 'hero' ? (attacker === this.companion ? 0xffa23a : pl.transformed ? 0xe0f4ff : 0x5aa8ff) : 0xff4f8a;
      this.fx.burst(c, heavy ? 22 : 10, col, { speed: heavy ? 10 : 7, size: heavy ? 0.45 : 0.32 });
      if (heavy) this.fx.flash(c, col, 0.2, 1.3, 0.15, 0.8);
      this.audio.play(heavy ? 'heavyHit' : 'hit', { at: c, pitch: rand(0.9, 1.15) * (target.isBoss ? 0.8 : 1), minGap: 15 });
      this.ui.damageNumber(c, hit.dmg, target.team === 'hero' ? 'hurt' : heavy ? 'heavy' : 'normal');
      if (attacker === pl) {
        pl.onDealtHit(target, hit, spec);
        target.hitstop = Math.max(target.hitstop, pl.hitstop);
        this.combo.n++; this.combo.t = 2.4;
        if (this.combo.n >= 25) this.unlock('combo25');
        if (this.combo.n >= 60) this.unlock('combo60');
        this.shake(heavy ? 0.22 : 0.08);
        if (heavy) this.engine.grade.uniforms.uAberration.value = 0.6;
      } else if (attacker === this.companion) {
        pl.team2 = Math.min(100, pl.team2 + 1.5);
      }
      if (target === pl) {
        this.shake(0.3);
        this.engine.grade.uniforms.uAberration.value = 1;
        this.ui.hurt();
        this.combo.n = 0;
      }
    } else if (res === 'blocked' && target === pl) {
      this.shake(0.12);
    } else if (res === 'parried') {
      this.unlock('parry');
    }
  }

  onParry(t, p) {
    if (t === this.player) { this.audio.play('parry', { at: t.pos }); this.popup('REFLECTED!', 'perfect'); this.unlock('reflect'); this.player.counterT = 0; }
  }

  onEnemyKilled(e) {
    const pl = this.player;
    this.profile.stat('enemiesDefeated');
    this.unlock('first_blood');
    pl.addXp(e.T?.xp || 20);
    if (Math.random() < 0.38) this.spawnOrb(e.center, 'hp');
    if (Math.random() < (pl.transformed ? 0.6 : 0.35)) this.spawnOrb(e.center, 'en');
    if (pl.lockTarget === e) { this.camera.lock = null; pl.lockTarget = null; }
    this.events.emit('enemyKilled', e);
    if (this.encounter) this.encounter.left = this.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
  }

  onLevelUp(lv) {
    this.audio.play('levelup');
    this.popup(`LEVEL ${lv} — Health and damage increased`, 'perfect');
    if (lv >= 5) this.unlock('level5');
  }

  onPlayerDown() {
    this.events.emit('playerDown');
    this.ui.reload(true);
    this.audio.play('glitch');
    this.glitch(1.2);
    this.combo.n = 0;
    setTimeout(() => this.respawnPlayer(), 2600);
  }

  respawnPlayer() {
    if (!this.mode) return;
    const cp = this.mission?.checkpoint() || this.sandboxSpawn || { pos: new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z), yaw: Math.PI };
    this.player.respawn(cp.pos.clone(), cp.yaw);
    this.player.setForm('base');
    this.camera.yaw = cp.yaw; this.camera.snap();
    this.ui.reload(false);
    this.glitch(0.8);
    this.audio.play('portalEnter');
    this.mission?.onRespawn();
    if (this.boss?.alive) this.resetBossPhase();
  }

  // ------------------------------------------------------------------ spawning
  spawnEnemy(type, pos, opts = {}) {
    const e = new Enemy(this, type, opts);
    const p = pos.clone();
    p.y = this.col.groundHeight(p.x, p.z, (pos.y || 0) + 1.5, 0.4);
    e.pos.copy(p);
    if (e.flying) e.pos.y += 3;
    e.yaw = Math.atan2(this.player.pos.x - p.x, this.player.pos.z - p.z);
    if (opts.fromRift) {
      this.fx.ring(p.clone().setY(p.y + 0.1), 0xb04cff, 0.3, 2.6, 0.8);
      this.fx.flash(p.clone().setY(p.y + 1), 0xb04cff, 0.3, 1.6, 0.5, 0.7);
      this.fx.burst(p.clone().setY(p.y + 1), 20, 0xb04cff, { speed: 5, size: 0.4, tri: true, up: 1 });
      this.audio.play('glitch', { at: p, vol: 0.4 });
    }
    e.encounter = opts.encounter;
    e.syncRig();
    this.actors.push(e);
    return e;
  }

  spawnBoss(pos, phase = 1) {
    const b = new Boss(this, { phase });
    b.pos.copy(pos);
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }

  /** Enemies remaining (excluding anchors). */
  enemiesAlive(filter = null) { return this.actors.filter((a) => a.team === 'enemy' && a.alive && !a.isAnchor && !a.isBoss && (!filter || filter(a))).length; }

  // ------------------------------------------------------------------ boss flow
  beginBossFight() {
    this.bossFight = true;
    this.ui.bossBar(this.boss);
    this.col.extraBound = { x: 0, z: 0, r: 62 };
  }

  onBossPhase(boss, n) {
    if (boss.transitioning) return;
    boss.transitioning = true;
    boss.move = null;
    boss.clearHazards(true);
    this.director.run(n === 2 ? Seq.bossPhase2(this, boss) : Seq.bossPhase3(this, boss));
  }

  anchorSpots() {
    const out = [];
    for (const tag of ['anchorW', 'anchorN', 'anchorS']) {
      const r = this.city.roofOf(tag);
      if (!r) continue;
      const toC = new THREE.Vector3(-r.x, 0, -r.z).normalize();
      const p = r.clone().addScaledVector(toC, 4.5);
      p.y = this.col.groundHeight(p.x, p.z, 200, 0.5, 300);
      out.push(p);
    }
    return out;
  }

  setupPhase2(boss) {
    boss.phase = 2;
    const anchors = this.anchorSpots().map((p) => { const a = new RiftAnchor(this, p); this.actors.push(a); return a; });
    boss.raiseShield(anchors);
    this.anchors = anchors;
  }

  setupPhase3(boss) {
    boss.phase = 3;
    boss.enraged = true; this.enraged = true;
    boss.shielded = false; boss.flying = false; boss.shieldMesh.visible = false;
    for (const a of this.actors) if (a.isAnchor && a.alive) { a.alive = false; a.removeMe = true; }
    this.atmo.riftTarget = 1;
    this.col.extraBound = { x: 0, z: 0, r: 46 };
  }

  onAnchorDestroyed(a) {
    this.boss?.anchorLost(a);
    const left = this.actors.filter((x) => x.isAnchor && x.alive).length;
    if (left > 0) this.popup(`Rift Anchor destroyed — ${left} left`, 'perfect');
    else this.unlock('anchors');
    if (left === 1) this.bark('isaiah', 'anchor');
  }

  resetBossPhase() {
    const b = this.boss;
    const start = b.phase === 1 ? 1 : b.phase === 2 ? 0.66 : 0.33;
    b.hp = Math.max(b.hp, Math.ceil(b.maxHp * start));
    b.move = null; b.clearHazards(true);
    for (const a of this.actors) if (a.team === 'enemy' && !a.isBoss && !a.isAnchor && a.alive) { a.alive = false; a.removeMe = true; }
    if (b.phase === 2 && b.state === 'fallen') { /* keep the opening */ }
  }

  onBossDefeated(boss) {
    this.bossFight = false;
    this.profile.stat('bossesDefeated');
    this.unlock('boss');
    for (const a of this.actors) if (a.team === 'enemy' && a !== boss && a.alive) { a.alive = false; a.removeMe = true; this.fx.burst(a.center, 20, 0xb04cff, { speed: 6, tri: true }); }
    this.director.run(Seq.bossDefeat(this, boss), { skippable: true });
  }

  removeBoss() {
    const b = this.boss;
    if (!b) return;
    this.actors = this.actors.filter((a) => a !== b);
    b.dispose();
    this.boss = null;
    this.bossFight = false;
    this.ui.bossBar(null);
    this.col.extraBound = null;
  }

  onChapterComplete() {
    const p = this.profile;
    p.data.chapter1Complete = true;
    p.save();
    this.unlock('chapter1');
    this.mission?.go('complete');
    this.autosave('Chapter 1 complete', true);
    this.ui.endCard();
  }

  // ------------------------------------------------------------------ dialogue (non-blocking)
  /** Queue lines [who, text, dur?]; `then` runs after the last one. */
  talk(lines, then) {
    for (const l of lines) this.talkQ.push({ who: l[0], text: l[1], dur: l[2] || readTime(l[1]) });
    if (then) this.talkQ.push({ fn: then });
  }
  flushTalk() {
    const q = this.talkQ;
    this.talkQ = []; this.talkCur = null;
    for (const n of q) if (n.fn) n.fn();
  }
  updateTalk(dt) {
    if (this.director.active) return;
    if (this.talkCur) { this.talkCur.t -= dt; if (this.talkCur.t > 0) return; this.talkCur = null; }
    const n = this.talkQ.shift();
    if (!n) return;
    if (n.fn) { n.fn(); return; }
    this.ui.subtitle(n, n.dur);
    if (n.who === 'game') this.voice.say(n.text);
    else this.audio.play('blip', { vol: 0.3, pitch: n.who === 'isaiah' ? 0.8 : 1 });
    this.talkCur = { t: n.dur + 0.25 };
  }

  autosave(reason = '', force = false) {
    if (!this.mode || this.mode === 'sandbox') return;
    if (!force && !this.player.alive) return;
    const ok = saves.write('auto', this.snapshot());
    this.ui.toast(ok ? `Autosaved${reason ? ' — ' + reason : ''}` : 'Autosave failed (storage unavailable)', ok ? 'save' : 'warn');
  }

  // ------------------------------------------------------------------ orbs
  spawnOrb(pos, kind) {
    const col = kind === 'hp' ? 0x4cff8a : 0x4aa8ff;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: col }));
    m.position.copy(pos);
    this.scene.add(m);
    this.orbs.push({ mesh: m, kind, vel: new THREE.Vector3(rand(-3, 3), rand(4, 7), rand(-3, 3)), t: 0, col });
  }
  updateOrbs(dt) {
    const pl = this.player;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt;
      const p = o.mesh.position;
      const to = pl.center.sub(p);
      const d = to.length();
      if (o.t > 0.5 && d < 8 && pl.alive) o.vel.lerp(to.normalize().multiplyScalar(16), Math.min(1, dt * 6));
      else { o.vel.y -= 15 * dt; o.vel.multiplyScalar(Math.exp(-1.5 * dt)); }
      p.addScaledVector(o.vel, dt);
      const g = this.col.groundHeight(p.x, p.z, p.y + 0.3, 0.1) + 0.4;
      if (p.y < g) { p.y = g; o.vel.y = Math.abs(o.vel.y) * 0.4; }
      o.mesh.rotation.y += dt * 4;
      if (Math.random() < 0.3) this.fx.trail(p, o.col, 0.25, 0.3);
      if ((d < 1.3 && o.t > 0.4 && pl.alive) || o.t > 20) {
        if (o.t <= 20) {
          if (o.kind === 'hp') pl.hp = Math.min(pl.maxHp, pl.hp + 30);
          else pl.energy = Math.min(pl.maxEnergy, pl.energy + 22);
          this.audio.play('pickup', { vol: 0.4 });
        }
        this.scene.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose();
        this.orbs.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------------ free roam encounters
  findStreetSpot(center, rMin, rMax) {
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2, r = rand(rMin, rMax);
      const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
      if (Math.abs(x) > BOUND - 6 || Math.abs(z) > BOUND - 6) continue;
      const g = this.col.groundHeight(x, z, 1, 1.2);
      if (g < 0.5) return new THREE.Vector3(x, 0, z);
    }
    return center.clone().setY(0);
  }

  updateEncounters(dt) {
    const pl = this.player;
    if (this.encounter) {
      const left = this.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
      this.ui.objective('Glitch Rift', `Defeat the echoes — ${left} left`, '');
      if (left === 0) {
        this.encounter = null; this.encounterT = rand(50, 80);
        pl.addXp(60);
        this.popup('Glitch Rift closed  +60 XP', 'perfect');
        this.ui.objective('Battle City — Free Roam', 'Explore, find secrets, close Glitch Rifts', '');
      }
      return;
    }
    if (this.inCombat || this.director.active) return;
    this.encounterT -= dt;
    if (this.encounterT > 0) return;
    const spot = this.findStreetSpot(pl.pos, 16, 26);
    const lv = pl.level;
    const list = ['glitchling', 'glitchling', 'glitchling'];
    if (lv >= 2) list.push('sentry');
    if (lv >= 3) list.push('brute');
    if (lv >= 4) list.push('glitchling', 'sentry');
    for (const t of list) this.spawnEnemy(t, spot.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-4, 4))), { fromRift: true, encounter: true });
    this.encounter = { pos: spot };
    this.popup('A Glitch Rift tore open nearby!', 'warn');
    this.audio.play('glitch');
  }

  // ------------------------------------------------------------------ sandbox
  setupSandbox(o) {
    this.sandbox = { ...o };
    this.atmo.setTime(o.time ?? 0.92);
    this.atmo.setFracture(1);
    this.atmo.cycle = false;
    this.atmo.rainTarget = this.atmo.rain = o.weather === 'rain' ? 1 : 0;
    this.unlocks.maxpower = true;
    this.infiniteEnergy = !!o.infiniteEnergy;
    this.freeTransform = true;
    const pl = this.player;
    const start = new THREE.Vector3(0, 0, 40);
    pl.respawn(start, Math.PI);
    this.sandboxSpawn = { pos: start, yaw: Math.PI };
    this.companion.reset(new THREE.Vector3(3, 0, 42), Math.PI);
    this.companion.enabled = o.companion !== false;
    if (!this.companion.enabled) { this.companion.pos.set(0, -100, 0); this.companion.alive = false; this.companion.downed = true; this.companion.downTimer = 1e9; }
    this.camera.yaw = Math.PI; this.camera.snap();
    if (o.startMax) pl.setForm('maxpower');
    this.spawnSandboxWave();
    if (o.boss) {
      const b = this.spawnBoss(new THREE.Vector3(0, 0, -10), 1);
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupPhase3(b); }
    }
    this.ui.objective('Sandbox', 'Custom battle in Battle City Plaza', o.waves ? 'Waves repeat when cleared' : '');
  }
  spawnSandboxWave() {
    const o = this.sandbox;
    const counts = { glitchling: o.glitchling ?? 4, sentry: o.sentry ?? 1, brute: o.brute ?? 0 };
    for (const [type, n] of Object.entries(counts)) for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(8, 22);
      this.spawnEnemy(type, new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r - 5), { fromRift: true, encounter: true });
    }
  }
  updateSandbox(dt) {
    if (!this.sandbox?.waves) return;
    if (this.enemiesAlive() === 0) {
      this.sandboxWaveT = (this.sandboxWaveT ?? 3) - dt;
      if (this.sandboxWaveT <= 0) { this.sandboxWaveT = 3; this.spawnSandboxWave(); }
    }
  }

  // ------------------------------------------------------------------ district restoration
  restoreDistrict() {
    if (this.inCombat || this.boss?.alive) { this.popup('Not while fighting', 'warn'); this.audio.play('ui_deny'); return; }
    this.city.restore(this.player.pos);
    this.props.restore();
    this.fx.ring(this.player.pos.clone().setY(0.2), 0x5aa8ff, 1, 120, 3, null, 0.8, true);
    this.audio.play('fragment');
    this.audio.play('portalOpen');
    this.popup('Zero Point restoration: the district has been rebuilt', 'perfect');
    this.unlock('restore');
    this.sessionBlocks = 0;
  }

  // ------------------------------------------------------------------ test hooks
  debugDamage(target, dmg) {
    const dir = target.pos.clone().sub(this.player.pos).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    return applyHit(this, this.player, target, { dmg, poise: dmg, knock: 2 }, dir.normalize());
  }
  debugTeleport(x, y, z, yaw) {
    const pl = this.player;
    pl.pos.set(x, y ?? this.col.groundHeight(x, z, 300, 0.4, 400), z); pl.vel.set(0, 0, 0);
    if (yaw != null) { pl.yaw = yaw; this.camera.yaw = yaw; }
    this.camera.snap();
    this.companion.pos.copy(pl.pos).add(new THREE.Vector3(1.5, 0, 1.5));
  }

  // ------------------------------------------------------------------ save / load
  canSave() {
    if (!this.mode || this.mode === 'sandbox') return { ok: false, why: 'Sandbox battles are not saved' };
    if (this.director.active) return { ok: false, why: 'Not during a cutscene' };
    if (this.inCombat || this.bossFight) return { ok: false, why: 'Not during combat' };
    if (!this.player.alive) return { ok: false, why: 'Not right now' };
    return { ok: true };
  }

  snapshot() {
    const pl = this.player;
    return {
      mode: this.mode,
      chapter: 1,
      step: this.mission?.saveStep() ?? null,
      location: this.mission?.locationLabel() || 'Battle City',
      player: { pos: [pl.pos.x, pl.pos.y, pl.pos.z], yaw: pl.yaw, hp: pl.hp, energy: pl.energy, level: pl.level, xp: pl.xp, charge: pl.charge, ult: pl.ult, team2: pl.team2 },
      unlocks: { ...this.unlocks },
      city: this.city.serialize(),
      props: this.props.serialize(),
      secrets: this.secrets.serialize(),
      time: this.atmo.time,
      rain: this.atmo.rainTarget,
      playtime: (this.loadedPlaytime || 0) + this.playtime,
    };
  }

  applySave(s) {
    const pl = this.player;
    this.unlocks = { ...this.unlocks, ...(s.unlocks || {}) };
    pl.level = s.player?.level || 1; pl.xp = s.player?.xp || 0;
    pl.maxHp = pl.baseHp + (pl.level - 1) * 20; pl.dmgMul = 1 + (pl.level - 1) * 0.03;
    this.city.deserialize(s.city);
    this.props.deserialize(s.props);
    this.secrets.deserialize(s.secrets);
    this.atmo.setTime(s.time ?? 0.93);
    this.atmo.rainTarget = this.atmo.rain = s.rain || 0;
    this.loadedPlaytime = s.playtime || 0;
    const pos = s.player?.pos ? new THREE.Vector3(...s.player.pos) : new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z);
    pl.respawn(pos, s.player?.yaw ?? Math.PI);
    pl.hp = Math.min(pl.maxHp, s.player?.hp ?? pl.maxHp);
    pl.energy = s.player?.energy ?? 100;
    pl.charge = s.player?.charge || 0; pl.ult = s.player?.ult || 0; pl.team2 = s.player?.team2 || 0;
    this.companion.reset(pos.clone().add(new THREE.Vector3(2, 0, 2)), pl.yaw);
    this.camera.yaw = pl.yaw; this.camera.snap();
    if (this.mission) this.mission.resume(s.step);
  }
}
