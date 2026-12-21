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
import { Enemy, RiftAnchor, ENEMY_CLASSES } from '../entities/enemy.js';
import { Boss } from '../entities/boss.js';
import { ECHO_CLASSES } from '../entities/echo.js';
import { Raylee, LightBeacon } from '../entities/raylee.js';
import { VARIANT_CLASSES } from '../entities/variants.js';
import { ZeroColton } from '../entities/zero-colton.js';
import { Fractured } from '../world/fractured.js';
import { Forgotten } from '../world/forgotten.js';
import '../entities/forgotten-enemies.js';
import { SandKing } from '../entities/sand-king.js';
import { Temple } from '../world/temple.js';
import { raiseGrasps } from '../entities/temple-enemies.js';
import { CorruptedBrady } from '../entities/corrupted-brady.js';
import { Seq5 } from './cinematics5.js';
import { LINES5 } from '../data/story5.js';
import { Spored } from '../world/spored.js';
import { spawnSpored } from '../entities/spored-enemies.js';
import { FungusQueen } from '../entities/fungus-queen.js';
import { Seq6 } from './cinematics6.js';
import { Shorts } from '../world/shorts.js';
import { spawnShorts } from '../entities/shorts-enemies.js';
import { GavinBoss } from '../entities/gavin-boss.js';
import { Seq7 } from './cinematics7.js';
import { Afterlife } from '../world/afterlife.js';
import { spawnAfterlife } from '../entities/afterlife-enemies.js';
import { OmniColton } from '../entities/omni-colton.js';
import { Seq8, memoryLines } from './cinematics8.js';
import { Convergence } from '../world/convergence.js';
import { spawnWar } from '../entities/war-enemies.js';
import { VariantPrime } from '../entities/variant-prime.js';
import { Seq9 } from './cinematics9.js';
import { ensureChampions } from './chapter9.js';
import { LostSave } from '../world/lostsave.js';
import { spawnLost } from '../entities/lost-enemies.js';
import { ForgottenPlayer } from '../entities/forgotten-player.js';
import { Seq10 } from './cinematics10.js';
import { Ascent } from '../world/ascent.js';
import { spawnAscent } from '../entities/ascent-enemies.js';
import { ZeroPoint } from '../world/zeropoint.js';
import { Collapse } from '../entities/collapse.js';
import { spawnZero } from '../entities/zero-enemies.js';
import { Seq12, dropFigures12 } from './cinematics12.js';
import { friendsOf, wrenCampLines, ensureFriends12, openChoice12 } from './chapter12.js';
import { Limit } from '../entities/limit.js';
import { Seq11, dropWren11 } from './cinematics11.js';
import { raiseFieldPylon } from './chapter11.js';
import { LINES11 } from '../data/story11.js';
import { Forgetting } from './forget.js';
import { LINES10 } from '../data/story10.js';
import { Assists } from './assists.js';
import { Seq4 } from './cinematics4.js';
import { Seq3 } from './cinematics3.js';
import { Hazards } from '../combat/hazards.js';
import { Party } from './party.js';
import { Upgrades } from './upgrades.js';
import { Lab } from '../world/lab.js';
import { Seq2 } from './cinematics2.js';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { CameraRig } from './camera.js';
import { Director, Seq, BARKS, readTime } from './cinematics.js';
import { saves } from '../core/save.js';
import { Mission } from './mission.js';
import { ACHIEVEMENTS } from '../data/lore.js';
import { rand, pick, clamp, screenFov } from '../core/util.js';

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
    this.choices = {};
    this.chapter = 1;
    this.beacons = [];
    this.elite = null;
    this.combo = { n: 0, t: 0 };
    this.inCombat = false; this.combatT = 0;
    this.playtime = 0;
    this.talkQ = []; this.talkCur = null;
    this.buildWorld();
    this.player = new Player(this);
    this.companion = new Companion(this);
    this.hazards = new Hazards(this);
    this.upgrades = new Upgrades(this);
    this.party = new Party(this);
    this.lab = new Lab(this);
    this.fractured = new Fractured(this);
    this.forgotten = new Forgotten(this);
    this.temple = new Temple(this);
    this.templeLines = LINES5;
    this.spored = new Spored(this);
    this.shorts = new Shorts(this);
    this.afterlife = new Afterlife(this);
    this.convergence = new Convergence(this);
    this.lostsave = new LostSave(this);
    this.ascent = new Ascent(this);
    this.zeropoint = new ZeroPoint(this);
    this.zeropoint.onWren = () => this.talk(wrenCampLines(this.mode === 'story' ? { choices: this.choices } : this.profile.data));
    this.forgetting = new Forgetting(this);
    this.spore = null;
    this.assists = new Assists(this);
    this.corruption = null;
    this.camera = new CameraRig(this.engine, this);
    this.director = new Director(this);
    this.boss = null;
    this.mission = null;
    this.wireAchievements();
    this.menuPose();
  }

  wireAchievements() {
    const ev = this.events;
    ev.on('perfectDodge', () => this.unlock('perfect'));
    ev.on('transformed', () => this.unlock('maxpower'));
    ev.on('portalTravel', () => { this.unlock('portal'); this.profile.stat('portalsUsed'); });
    ev.on('ultimate', () => this.unlock('ult'));
    ev.on('teamCombo', () => this.unlock('team'));
    // Chapter 2
    ev.on('transformed', (e) => { if (e?.form === 'atomic') this.unlock('atomic'); });
    ev.on('meltdown', () => this.unlock('meltdown'));
    ev.on('switch', () => { this.unlock('switch'); const n = this.profile.stat('switches'); if (n >= 25) this.unlock('switch25'); });
    ev.on('dome', () => this.unlock('dome'));
    ev.on('guardBreak', () => this.unlock('guardbreak'));
    ev.on('ultimate', (e) => { if (e?.kind === 'nova') this.unlock('nova'); });
    // Chapter 3
    ev.on('zone', (z) => { if (z === 'fractured') this.unlock('fractured'); if (this.mode === 'freeroam' && !this.encounter) this.freeRoamObjective(); });
    ev.on('transformed', (e) => { if (e?.form === 'corrupted') this.unlock('corrupted'); });
    ev.on('lockDone', () => this.unlock('lock'));
    ev.on('voidKill', () => { if (this.profile.stat('voidKills', 0) >= 10) this.unlock('voidkill'); });
    ev.on('clockBroken', () => { if (this.profile.stat('clocksBroken') >= 10) this.unlock('clock'); });
    ev.on('rayleeAssist', () => this.unlock('light_ally'));
    ev.on('darkAnswer', () => this.unlock('dark_answer'));
    // Chapter 4
    ev.on('zone', (z) => {
      if (z === 'forgotten') this.unlock('forgotten');
      // waypoints that point at a gate from outside a zone re-aim once inside it
      const S = this.mission?.S;
      if (S?.wp) this.ui.waypoint(S.wp(this));
    });
    ev.on('render', () => { this.unlock('render'); if (this.profile.stat('rendered', 0) >= 30) this.unlock('render30'); });
    ev.on('nullRendered', () => { if (this.profile.stat('nullsRendered') >= 25) this.unlock('nulls'); });
    ev.on('assist', () => this.unlock('assist'));
    ev.on('assist', (id) => { this.assistKinds = this.assistKinds || new Set(); this.assistKinds.add(id); if (this.assistKinds.size >= 3) this.unlock('assist_all'); });
    ev.on('kingUnearthed', () => this.unlock('unearthed'));
    ev.on('sheltered', () => this.unlock('shelter'));
    ev.on('miragePop', () => { if (this.profile.stat('miragePops') >= 10) this.unlock('mirage_pop'); });
    // Chapter 5
    ev.on('zone', (z) => { if (z === 'temple') this.unlock('temple'); });
    ev.on('guardianCracked', () => { if (this.profile.stat('guardiansCracked') >= 10) this.unlock('cracked'); });
    ev.on('graspBroken', () => { if (this.profile.stat('graspsBroken', 0) >= 25) this.unlock('grasps'); });
    ev.on('handBroken', () => this.unlock('handbreak'));
    ev.on('resistHit', () => this.unlock('resist'));
    ev.on('ultimate', (e) => { if (e?.kind === 'grasp') this.unlock('devilsgrasp'); });
    ev.on('assist', (id) => { if (id === 'brady') this.unlock('sunflare'); });
    // Chapter 6
    ev.on('zone', (z) => { if (z === 'spored') this.unlock('spored'); });
    ev.on('overgrown', () => this.unlock('overgrown'));
    ev.on('springWash', () => this.unlock('springs'));
    ev.on('cloudBurned', () => { if (this.profile.stat('cloudsBurned', 0) >= 25) this.unlock('clouds'); });
    ev.on('bounce', () => this.unlock('boing'));
    ev.on('capBurned', () => { if (this.profile.stat('capsBurned', 0) >= 5) this.unlock('capflank'); });
    ev.on('sporelingBurned', () => { if (this.profile.stat('sporelingsBurned', 0) >= 15) this.unlock('clean_burn'); });
    ev.on('heartsBroken', () => this.unlock('hearts'));
    ev.on('bloomBroken', () => this.unlock('bloombreak'));
    // Chapter 7
    ev.on('zone', (z) => { if (z === 'shorts') this.unlock('shorts'); });
    ev.on('keycard', () => this.unlock('keycard'));
    ev.on('mimicBeaten', () => this.unlock('mimic'));
    ev.on('botUnwound', () => { if (this.profile.stat('botsUnwound', 0) >= 5) this.unlock('unwound'); });
    ev.on('squash', () => this.unlock('squash'));
    ev.on('wheelWin', () => this.unlock('wheel'));
    ev.on('shellWin', () => this.unlock('shellwin'));
    ev.on('anvilBonk', () => this.unlock('anvil_bonk'));
    // Chapter 8
    ev.on('zone', (z) => { if (z === 'afterlife') this.unlock('afterlife'); });
    ev.on('respawnerErased', () => { if (this.profile.stat('respawnersErased', 0) >= 10) this.unlock('erased'); });
    ev.on('triBroken', () => this.unlock('tri_break'));
    ev.on('wispDown', () => { if (this.profile.stat('wispsDown', 0) >= 15) this.unlock('wisps'); });
    ev.on('transformed', (e) => { if (e?.form === 'afterlife') this.unlock('afterlife_form'); });
    ev.on('extraLife', () => this.unlock('extra_life'));
    ev.on('omniMortal', () => this.unlock('mortal'));
    ev.on('rewriteInterrupt', () => this.unlock('interrupt'));
    ev.on('rewriteSheltered', () => this.unlock('sheltered8'));
    // Chapter 9
    ev.on('zone', (z) => { if (z === 'convergence') this.unlock('convergence'); });
    ev.on('frontCaptured', () => { this.unlock('front_first'); if (this.convergence.captured >= 6) this.unlock('fronts_all'); });
    ev.on('transformed', (e) => { if (e?.form === 'omnigod') this.unlock('omnigod'); });
    ev.on('omniLevel', (n) => { const st = this.profile.data.stats; if (n > (st.omniBest || 0)) st.omniBest = n; if (n >= 6) this.unlock('omni6'); if (n >= 12) this.unlock('omni12'); });
    ev.on('realityRewrite', () => this.unlock('rewrite'));
    ev.on('variantDown', () => { if (this.profile.stat('variantsDown', 0) >= 40) this.unlock('variants40'); });
    ev.on('splicerDown', () => this.unlock('splicer'));
    ev.on('factionKill', () => this.unlock('let_them_fight'));
    ev.on('bannerBroken', () => { if (this.boss?.kind === 'prime' && this.boss.standing === 0) this.unlock('banners'); });
    ev.on('engineHit', () => this.unlock('engine_hit'));
    ev.on('convergeInterrupt', () => this.unlock('converge_break'));
    ev.on('overheat', () => this.bark('isaiah', 'engine'));
    ev.on('convergeStart', () => this.bark('isaiah', 'node'));
    ev.on('splice', () => this.bark('prime', 'taunt'));
    ev.on('engineHit', () => { if (Math.random() < 0.3) this.bark('prime', 'hurt'); });
    // Chapter 10
    ev.on('zone', (z) => { if (z === 'lostsave') this.unlock('lostsave'); });
    ev.on('forgot', () => { if (this.boss?.kind === 'player2' && Math.random() < 0.5) this.bark('unknown', 'forget'); });
    ev.on('remembered', () => { if (this.forgetting.taken >= 1) this.unlock('remembered'); });
    ev.on('eraserDown', () => { if (this.profile.stat('erasersDown', 0) >= 25) this.unlock('erasers25'); });
    ev.on('ghostLearned', () => this.unlock('ghost_learned'));
    ev.on('memoryCaught', () => { this.unlock('memory_caught'); this.bark('isaiah', 'memory'); });
    ev.on('memoryStrike', () => this.unlock('memory_strike'));
    ev.on('saveBroken', () => this.unlock('save_broken'));
    ev.on('saveState', () => this.bark('isaiah', 'save'));
    ev.on('nobodyCame', () => this.bark('isaiah', 'channel'));
    ev.on('channelBroken', () => this.unlock('channel_break'));
    ev.on('remix', () => { if (Math.random() < 0.4) this.bark('unknown', 'taunt'); });
    // Chapter 11
    ev.on('zone', (z) => { if (z === 'ascent') this.unlock('ascent'); if (z === 'zeropoint') this.unlock('zeropoint'); });
    // Chapter 12
    ev.on('pullBroken', () => this.unlock('pull_break'));
    ev.on('collapsePullBroken', () => { this.unlock('pull_break'); if (Math.random() < 0.5) this.bark('collapse', 'hurt'); });
    ev.on('collapsePull', () => { if (Math.random() < 0.6) this.bark('isaiah', 'pull'); });
    ev.on('collapsedSplit', () => this.unlock('collapsed_split'));
    ev.on('adaptBroken', () => this.unlock('adapt_break'));
    ev.on('adapted', () => { if (Math.random() < 0.5) this.bark('collapse', 'adapt'); else this.bark('isaiah', 'adapt'); });
    ev.on('gameOverStart', () => { if (Math.random() < 0.6) this.bark('isaiah', 'over'); });
    ev.on('gameOverSafe', () => this.unlock('game_over_safe'));
    ev.on('countdown', () => { if (Math.random() < 0.6) this.bark('isaiah', 'orbs'); });
    ev.on('countdownStopped', () => this.unlock('countdown_stop'));
    ev.on('wrenHeld', () => this.bark('wren', 'hold'));
    ev.on('gateOpened', (k) => this.unlock(['gate3', 'gate6', 'gate9', 'gate12'][k]));
    ev.on('wellUsed', () => this.unlock('well'));
    ev.on('limiterDown', () => this.unlock('limiter'));
    ev.on('crownsBack', () => this.unlock('crowns_back'));
    ev.on('levelStolen', () => this.bark('isaiah', 'crown'));
    ev.on('pylonDown', () => this.unlock('pylon'));
    ev.on('pylonsUp', () => this.bark('isaiah', 'pylon'));
    ev.on('transformed', (e) => { if (e?.form === 'forgottengod') this.unlock('forgotten_god'); });
    ev.on('erase', () => { if ((this.profile.data.stats.erased || 0) >= 10) this.unlock('erase10'); if (this.boss?.kind === 'limit' && Math.random() < 0.3) this.bark('limit', 'erased'); });
    ev.on('forgottenStrike', () => this.unlock('unseen'));
    ev.on('unwrite', () => this.unlock('unwrite'));
    ev.on('erasedKill', (e) => { if (e?.remembered) this.unlock('remember_me'); });
    ev.on('remeasureStart', () => this.bark('isaiah', 'remeasure'));
    ev.on('remeasureBroken', () => this.unlock('remeasure'));
    ev.on('faded', () => { if (Math.random() < 0.35) this.bark('wren', 'fade'); });
    ev.on('ceilingFall', () => { if (Math.random() < 0.3) this.bark('limit', 'taunt'); });
    ev.on('mysteryBox', (r) => {
      const P = this.profile.data;
      if (!(P.boxResults || []).includes(r)) { P.boxResults = [...(P.boxResults || []), r]; this.profile.save(); }
      if (P.boxResults.length >= 5) this.unlock('mysterybox');
    });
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
    // other characters get a preview rig beside the heroes on the roof
    const PREVIEW = { ezra: 'ezra', raylee: 'darkRaylee', zander: 'echoZander', gabe: 'echoGabe', mason: 'echoMason', bryar: 'bryar', zero: 'zeroColton', burnout: 'burnoutColton', hollow: 'hollowColton', riftc: 'riftColton', spencer: 'spencer', paisley: 'paisley', boadie: 'boadie', jluws: 'jluws', chaos: 'chaos', sandking: 'sandKing', brady: 'brady', bradyc: 'corruptedBrady', gavin: 'gavin', fungusqueen: 'fungusQueen', gavinfake: 'gavinFake', gavinunboxed: 'gavinUnboxed', windup: 'windupBot', omnicolton: 'omniColton', respawner: 'respawner', variantprime: 'variantPrime', warvariant: 'warVariant', forgottenplayer: 'forgottenPlayer', lostenemies: 'eraser', limit: 'limit', ascentenemies: 'hollowCrown', collapse: 'collapse', zeroenemies: 'collapsed' };
    this.previews = this.previews || {};
    if (PREVIEW[id] && !this.previews[id]) {
      const r = new Rig(CHARACTER_LOOKS[PREVIEW[id]]);
      const roof = this.city.roofOf('signal');
      r.root.position.set(roof.x - 7, roof.y, roof.z - 1);
      r.root.rotation.y = -2.0;
      if (id === 'raylee') { r.setGlow(2.6, 0xfff0a0); r.setHairGlow(0x000000, 0, 1); }
      else if (id !== 'bryar' && id !== 'ezra') r.setGlow(1.4, CHARACTER_LOOKS[PREVIEW[id]].accent);
      this.scene.add(r.root);
      this.previews[id] = r;
    }
    for (const [k, r] of Object.entries(this.previews)) r.root.visible = k === id;
    this.ezraPreview = this.previews.ezra;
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
    for (const [k, r] of Object.entries(this.previews || {})) if (r.root.visible) { r.pose(k === 'ezra' || k === 'raylee' ? P.float(this.time) : k === 'bryar' ? P.relaxed(this.time) : P.idle(this.time), 4); r.update(dt); }
    this.atmo.update(dt, pl.pos);
    this.portals.update(dt);
    this.fx.update(dt);
    const cam = this.engine.camera;
    const t = this.realTime * 0.05;
    const c = pl.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
    const orbitPos = new THREE.Vector3(c.x + Math.sin(t + 2.1) * 9, c.y + 2.2 + Math.sin(t * 0.7) * 0.6, c.z + Math.cos(t + 2.1) * 9);
    const orbitLook = new THREE.Vector3(c.x - 8, c.y + 5, c.z - 10);
    let pos = orbitPos, look = orbitLook;
    const who = this.menuFocusId === 'colton' ? pl.rig.root : this.menuFocusId === 'isaiah' ? is.rig.root : this.previews?.[this.menuFocusId]?.root;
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
    // lift the ambient fill during the character preview so silhouettes are not lost against the sky
    this.atmo.previewBoost += ((who ? 0.9 : 0) - this.atmo.previewBoost) * Math.min(1, dt * 4);
    const mf = screenFov(55, cam.aspect);
    if (cam.fov !== mf) { cam.fov = mf; cam.updateProjectionMatrix(); }
    if (Math.random() < (pl.transformed ? 0.9 : 0.15)) this.fx.aura(pl.pos, pl.transformed ? 0.55 : 3, pl.transformed ? 0xdff2ff : 0x5a8cff, pl.transformed ? 2 : 1, { h: pl.transformed ? 1.9 : 3, rise: 0.4, size: 0.8 });
  }

  // ------------------------------------------------------------------ session lifecycle
  start(mode, opts = {}) {
    this.mode = mode;
    this.atmo.previewBoost = 0;
    this.menuFocus(null);
    this.party.reset();
    this.clearActors();
    this.hazards.clear();
    this.lab.resetState();
    this.fractured.resetState();
    this.forgotten.resetState();
    this.temple.resetState();
    this.spored.resetState();
    this.shorts.resetState();
    this.afterlife.resetState();
    this.convergence.resetState();
    this.lostsave.resetState();
    this.ascent.resetState();
    this.zeropoint.resetState();
    dropWren11(this);
    dropFigures12(this);
    this.ascent.onWren = () => this.talk(LINES11.wrenCamp[(this.mode === 'story' ? this.choices.ch11 : this.profile.data.choices?.ch11) || 'none'] || LINES11.wrenCamp.none);
    this.forgetting.reset(); this.forgetting.taken = 0;
    this.spore = null;
    this.trust7 = null;
    this.assists.reset();
    this.assistKinds = new Set();
    this.corruption = null;
    this.upgrades.reset();
    this.chapter = mode === 'story' ? (opts.save?.chapter || opts.chapter || 1) : 0;
    this.choices = { ...(opts.save?.choices || opts.choices || {}) };
    this.atmo.veil = this.atmo.veilTarget = 0;
    this.switchLocked = null;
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
    this.unlocks = { maxpower: false, atomic: false, switch: false, lab: false, workshop: false, fractured: false, corrupted: false, forgotten: false, temple: false, grasp: false, spored: false, sporeImmune: false, shorts: false, afterlife: false, afterlifeForm: false, convergence: false, omnigod: false, lostsave: false, ascent: false, forgottenGod: false, zeropoint: false };
    this.shardsOn = mode === 'freeroam' || (mode === 'story' && this.chapter >= 2);
    this.infiniteEnergy = false; this.freeTransform = false;
    this.enraged = false;
    this.sessionBlocks = 0;
    this.playtime = 0;
    this.combo = { n: 0, t: 0 };
    this.encounter = null; this.encounterT = 25;
    this.combatT = 0; this.inCombat = false;
    this.freeRoamEncounters = mode === 'freeroam';
    this.talkQ = []; this.talkCur = null; this.loadedPlaytime = 0;
    this.sandbox = null; this.sandboxSpawn = null; this.bossFight = false; this.anchors = []; this.beacons = []; this.elite = null;
    const pl = this.player;
    pl.level = 1; pl.xp = 0; pl.maxHp = pl.baseHp; pl.recalcStats();
    pl.charge = 0; pl.ult = 0; pl.team2 = 0;
    this.party.syncLevels();
    pl.setForm('base');
    pl.respawn(new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z), LANDMARKS.start.yaw);
    this.companion.reset(new THREE.Vector3(LANDMARKS.isaiahStart.x, 0, LANDMARKS.isaiahStart.z), Math.PI);
    this.companion.enabled = true;
    this.camera.yaw = pl.yaw; this.camera.pitch = 0.2; this.camera.lock = null; this.camera.stopShot(); this.camera.snap();
    this.ui.resetHud();
    this.mission = null;
    if (mode === 'story') {
      this.mission = new Mission(this, this.chapter);
      if (this.chapter === 12) {
        // Chapter 12 picks up after Chapter 11: every friend, level 35, the Forgotten God,
        // every world as the story left it, and whatever the earlier choices left behind
        this.atmo.setTime(0.3);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, lostsave: true, ascent: true, forgottenGod: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!this.choices.ch10) this.choices.ch10 = 'promise';
        if (!this.choices.ch11) this.choices.ch11 = 'raise';
        if (!opts.save) {
          this.shorts.restoreAll(this.choices);
          this.afterlife.restoreAll(this.choices);
          this.convergence.restoreAll();
          this.lostsave.restoreAll();
          this.ascent.restoreAll();
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.ch7 !== 'exile') this.assists.unlock('gavin', { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 35; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(this.choices.ch11 === 'shatter' ? 1500 : 1100, 'Carried over from Chapter 11');
          pl.respawn(new THREE.Vector3(-40, 0, -20), Math.PI * 1.75);
          this.companion.reset(new THREE.Vector3(-38, 0, -18), Math.PI * 1.75);
          this.refreshStats();
        }
      } else if (this.chapter === 11) {
        // Chapter 11 picks up after Chapter 10: every friend, level 32, Omnipotent God,
        // the Lost Save as Chapter 10 left it, and whatever the earlier choices left behind
        this.atmo.setTime(0.36);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, lostsave: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!this.choices.ch10) this.choices.ch10 = 'promise';
        if (!opts.save) {
          this.shorts.restoreAll(this.choices);
          this.afterlife.restoreAll(this.choices);
          this.convergence.restoreAll();
          this.lostsave.restoreAll();
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.ch7 !== 'exile') this.assists.unlock('gavin', { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 32; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(this.choices.ch10 === 'stop' ? 1310 : 960, 'Carried over from Chapter 10');
          pl.respawn(new THREE.Vector3(60, 0, 40), Math.PI / 2);
          this.companion.reset(new THREE.Vector3(58, 0, 42.5), Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 10) {
        // Chapter 10 picks up after Chapter 9: every friend so far, level 29, Omnipotent
        // God, the Convergence as Chapter 9 left it, and whatever the earlier choices left behind
        this.atmo.setTime(0.3);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!opts.save) {
          this.shorts.restoreAll(this.choices);
          this.afterlife.restoreAll(this.choices);
          this.convergence.restoreAll();
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.ch7 !== 'exile') this.assists.unlock('gavin', { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 29; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(this.choices.ch9 === 'break' ? 960 : 660, 'Carried over from Chapter 9');
          pl.respawn(new THREE.Vector3(-40, 0, 84), Math.PI * 1.25);
          this.companion.reset(new THREE.Vector3(-38, 0, 86), Math.PI * 1.25);
          this.refreshStats();
        }
      } else if (this.chapter === 9) {
        // Chapter 9 picks up after Chapter 8: every friend so far, level 26, the Gaming
        // Afterlife form, and whatever the earlier choices left behind
        this.atmo.setTime(0.86);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!opts.save) {
          this.shorts.restoreAll(this.choices);
          this.afterlife.restoreAll(this.choices);
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.ch7 !== 'exile') this.assists.unlock('gavin', { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 26; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(this.choices.ch8 === 'release' ? 720 : 520, 'Carried over from Chapter 8');
          pl.respawn(new THREE.Vector3(86, 0, -40), Math.PI * 0.75);
          this.companion.reset(new THREE.Vector3(84, 0, -38), Math.PI * 0.75);
          this.refreshStats();
        }
      } else if (this.chapter === 8) {
        // Chapter 8 picks up after Chapter 7: every friend so far (Gavin unless he was sent
        // home), level 23, and whatever the earlier choices left behind
        this.atmo.setTime(0.82);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, shorts: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!opts.save) {
          this.afterlife.storyStart();
          this.shorts.restoreAll(this.choices);
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.ch7 !== 'exile') this.assists.unlock('gavin', { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 23; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(this.choices.ch7 === 'exile' ? 670 : this.choices.ch7 === 'smash' ? 620 : 420, 'Carried over from Chapter 7');
          pl.respawn(new THREE.Vector3(-82, 0, 46), -Math.PI / 2);
          this.companion.reset(new THREE.Vector3(-81, 0, 49), -Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 7) {
        // Chapter 7 picks up after Chapter 6: every friend so far (Gavin included), level 20,
        // and whatever the earlier choices left behind
        this.atmo.setTime(0.4);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, spored: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind', sporeImmune: this.choices.queen === 'cure' });
        if (!opts.save) {
          this.shorts.storyStart();
          for (const id of ['spencer', 'paisley', 'boadie', 'gavin']) this.assists.unlock(id, { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 20; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(360, 'Carried over from Chapter 6');
          pl.respawn(new THREE.Vector3(24, 0, 48), Math.PI / 2);
          this.companion.reset(new THREE.Vector3(23, 0, 51), Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 6) {
        // Chapter 6 picks up after Chapter 5: every friend so far, level 17, and whatever
        // happened to the Devil's Hand (Brady's Sunflare, or the Devil's Grasp)
        this.atmo.setTime(0.3);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, temple: true, corrupted: this.choices.fragment === 'keep', grasp: this.choices.hand === 'bind' });
        if (!opts.save) {
          this.spored.storyStart();
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          if (this.choices.hand !== 'bind') this.assists.unlock('brady', { quiet: true });
          pl.level = 17; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(300, 'Carried over from Chapter 5');
          pl.respawn(new THREE.Vector3(24, 0, -48), Math.PI / 2);
          this.companion.reset(new THREE.Vector3(23, 0, -45.5), Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 5) {
        // Chapter 5 picks up after Chapter 4: the rescued friends, level 14, and whatever
        // the earlier choices left behind (the Corrupted form, the King as an ally)
        this.atmo.setTime(0.72);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, forgotten: true, corrupted: this.choices.fragment === 'keep' });
        if (!opts.save) {
          this.temple.storyStart();
          for (const id of ['spencer', 'paisley', 'boadie']) this.assists.unlock(id, { quiet: true });
          if (this.choices.king === 'ally') this.assists.unlock('king', { quiet: true });
          pl.level = 14; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(240, 'Carried over from Chapter 4');
          pl.respawn(new THREE.Vector3(-24, 0, -48), -Math.PI / 2);
          this.companion.reset(new THREE.Vector3(-23, 0, -45.5), -Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 4) {
        // Chapter 4 picks up after Chapter 3: both fragments, the workshop, level 11, and
        // the Corrupted form if Colton kept the fragment
        this.atmo.setTime(0.22);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true, corrupted: this.choices.fragment === 'keep' });
        if (!opts.save) {
          this.forgotten.storyStart();
          pl.level = 11; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(180, 'Carried over from Chapter 3');
          pl.respawn(new THREE.Vector3(-28, 0, 48), -Math.PI / 2);
          this.companion.reset(new THREE.Vector3(-27, 0, 51), -Math.PI / 2);
          this.refreshStats();
        }
      } else if (this.chapter === 3) {
        // Chapter 3 picks up after Chapter 2: both fragments, the workshop, level 8
        this.atmo.setTime(0.97);
        this.atmo.setFracture(1);
        Object.assign(this.unlocks, { maxpower: true, atomic: true, switch: true, lab: true, workshop: true });
        if (!opts.save) {
          pl.level = 8; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          this.upgrades.add(120, 'Carried over from Chapter 2');
          pl.respawn(new THREE.Vector3(0, 0, 34), Math.PI);
          this.companion.reset(new THREE.Vector3(2.5, 0, 36), Math.PI);
          this.refreshStats();
        }
      } else if (this.chapter === 2) {
        // Chapter 2 picks up after Chapter 1: Maximum Power is known and the party is level 5
        this.atmo.setTime(0.76);
        this.atmo.setFracture(1);
        this.unlocks.maxpower = true;
        if (!opts.save) {
          pl.level = 5; pl.recalcStats(); pl.hp = pl.maxHp; this.party.syncLevels();
          pl.respawn(new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z), LANDMARKS.start.yaw);
        }
      } else {
        this.atmo.setTime(0.93);
        this.atmo.setFracture(0);
      }
      if (opts.save) this.applySave(opts.save);
      else this.mission.begin();
    } else if (mode === 'freeroam') {
      this.atmo.setTime(opts.time ?? 0.85);
      this.atmo.setFracture(1);
      const P2 = this.profile.data;
      this.unlocks.maxpower = !!(P2.forms.maxpower || P2.chapter1Complete || P2.chapter2Complete || P2.chapter3Complete);
      this.unlocks.atomic = !!(P2.forms.atomic || P2.chapter2Complete || P2.chapter3Complete);
      this.unlocks.switch = true;
      this.unlocks.lab = this.unlocks.workshop = !!P2.labFound;
      this.unlocks.fractured = !!P2.chapter3Complete;
      this.unlocks.corrupted = !!P2.corruptedForm;
      this.unlocks.forgotten = !!P2.chapter4Complete;
      this.unlocks.temple = !!P2.chapter5Complete;
      this.unlocks.grasp = !!P2.devilsGrasp;
      this.unlocks.spored = !!P2.chapter6Complete;
      this.unlocks.sporeImmune = !!P2.sporeImmune;
      if (this.unlocks.fractured) this.fractured.restoreAll();
      if (this.unlocks.forgotten) this.forgotten.restoreAll();
      if (this.unlocks.temple) this.temple.restoreAll();
      if (this.unlocks.spored) this.spored.restoreAll(P2.choices?.queen || null);
      this.unlocks.shorts = !!P2.chapter7Complete;
      if (this.unlocks.shorts) this.shorts.restoreAll(P2.choices || {});
      this.unlocks.afterlife = !!P2.chapter8Complete;
      this.unlocks.afterlifeForm = !!(P2.afterlifeForm || P2.chapter8Complete);
      if (this.unlocks.afterlife) this.afterlife.restoreAll(P2.choices || {});
      this.unlocks.convergence = !!P2.chapter9Complete;
      this.unlocks.omnigod = !!(P2.omniGodForm || P2.chapter9Complete);
      if (this.unlocks.convergence) this.convergence.restoreAll();
      this.unlocks.lostsave = !!P2.chapter10Complete;
      if (this.unlocks.lostsave) this.lostsave.restoreAll();
      this.unlocks.ascent = !!P2.chapter11Complete;
      this.unlocks.forgottenGod = !!(P2.forgottenGodForm || P2.chapter11Complete);
      if (this.unlocks.ascent) { this.ascent.restoreAll(); raiseFieldPylon(this); }
      this.unlocks.zeropoint = !!P2.chapter12Complete;
      if (this.unlocks.zeropoint) { this.zeropoint.restoreAll(friendsOf(P2.choices || {})); this.zeropoint.hideZero = P2.choices?.ch12 === 'recreate'; }
      for (const id of P2.assists || []) this.assists.unlock(id, { quiet: true });
      if (opts.save) this.applySave(opts.save);
      else if (opts.zone === 'fractured' && this.unlocks.fractured) this.fractured.setZone('fractured', { move: true });
      else if (opts.zone === 'forgotten' && this.unlocks.forgotten) this.forgotten.setZone('forgotten', { move: true });
      else if (opts.zone === 'temple' && this.unlocks.temple) this.temple.setZone('temple', { move: true });
      else if (opts.zone === 'spored' && this.unlocks.spored) this.spored.setZone('spored', { move: true });
      else if (opts.zone === 'shorts' && this.unlocks.shorts) this.shorts.setZone('shorts', { move: true });
      else if (opts.zone === 'afterlife' && this.unlocks.afterlife) this.afterlife.setZone('afterlife', { move: true });
      else if (opts.zone === 'convergence' && this.unlocks.convergence) this.convergence.setZone('convergence', { move: true });
      else if (opts.zone === 'lostsave' && this.unlocks.lostsave) this.lostsave.setZone('lostsave', { move: true });
      else if (opts.zone === 'ascent' && this.unlocks.ascent) this.ascent.setZone('ascent', { move: true });
      else if (opts.zone === 'zeropoint' && this.unlocks.zeropoint) this.zeropoint.setZone('zeropoint', { move: true });
      this.freeRoamObjective();
    } else if (mode === 'sandbox') {
      this.setupSandbox(opts.sandbox || {});
    }
    this.events.emit('start', { mode });
  }

  stop() {
    this.party.forceColton();
    this.hazards.clear();
    this.lab.resetState();
    this.fractured.resetState();
    this.forgotten.resetState();
    this.temple.resetState();
    this.spored.resetState();
    this.shorts.resetState();
    this.afterlife.resetState();
    this.convergence.resetState();
    this.lostsave.resetState();
    this.ascent.resetState();
    this.zeropoint.resetState();
    dropWren11(this);
    dropFigures12(this);
    this.forgetting.reset(); this.forgetting.taken = 0;
    this.spore = null;
    this.trust7 = null;
    this.assists.clearActive();
    this.corruption = null;
    this.atmo.veil = this.atmo.veilTarget = 0;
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
    const keep = new Set([this.player, this.companion, ...Object.values(this.party?.bodies || {}).flatMap((b) => [b.player, b.ai])]);
    for (const a of this.actors) if (!keep.has(a)) a.dispose?.();
    this.actors = [];
    this.beacons = []; this.elite = null;
    this.ui.bossBar(null);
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

    if (this.mode) this.party.update(wallDt);
    this.player.update(rawDt * pScale);
    for (const a of this.actors) if (a !== this.player) a.update(dt);
    this.hazards.update(dt);
    this.lab.update(dt);
    this.fractured.update(dt);
    this.forgotten.update(dt);
    this.temple.update(dt);
    this.spored.update(dt);
    this.shorts.update(dt);
    this.afterlife.update(dt);
    this.convergence.update(dt);
    this.lostsave.update(dt);
    this.ascent.update(dt);
    this.zeropoint.update(dt);
    if (this.mode) this.updateLimits();
    if (this.mode) { this.assists.update(dt); this.forgetting.update(dt); }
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
    const engaged = this.actors.some((a) => a.team === 'enemy' && a.alive && !a.isAnchor && !(a.isPylon && !a.isBossPart) && a.pos.distanceTo(this.player.pos) < 32) || !!(this.boss?.alive && this.bossFight);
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
    else if (this.boss?.alive && this.bossFight) want = ({ raylee: 'raylee', zero: 'zero', sandking: 'king', brady: 'brady', queen: 'queen', gavin: 'gavin', omni: 'omni', prime: 'prime', player2: 'player2_', limit: 'limit', collapse: 'collapse' }[this.boss.kind] || 'boss') + this.boss.phase;
    else if (this.elite?.alive && this.inCombat) want = 'echo';
    else if (this.inCombat) want = 'combat';
    else if (this.lab.inside) want = 'lab';
    else if (this.fractured.inside) want = 'fractured';
    else if (this.forgotten.inside) want = 'forgotten';
    else if (this.temple.inside) want = 'temple';
    else if (this.spored.inside) want = 'spored';
    else if (this.shorts.inside) want = 'shorts';
    else if (this.afterlife.inside) want = 'afterlife';
    else if (this.convergence.inside) want = 'convergence';
    else if (this.lostsave.inside) want = 'lostsave';
    else if (this.ascent.inside) want = 'ascent';
    else if (this.zeropoint.inside) want = this.zeropoint.stilled ? 'zeropointStill' : 'zeropoint';
    else want = this.chapter >= 2 ? 'explore2' : 'explore';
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
      if (attacker?.onLandedHit && attacker.alive) attacker.onLandedHit(target, hit);
      const heavy = hit.type === 'heavy';
      const c = target.center;
      const col = attacker?.team === 'hero' ? (attacker === pl && pl.transformed ? (pl.form === 'corrupted' ? 0xd08aff : pl.form === 'atomic' ? 0x8ffff2 : 0xe0f4ff) : attacker?.hitColor ?? 0x5aa8ff) : 0xff4f8a;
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

  onEnemyKilled(e, hit) {
    const pl = this.player;
    // Chapter 9: allies never count, and a kill between two enemy factions gives nothing
    if (e.team !== 'enemy') return;
    if (hit?.attacker && hit.attacker.team === 'enemy' && hit.attacker !== e) { this.events.emit('enemyKilled', e); if (hit.attacker.faction && e.faction && e.pos.distanceTo(this.player.pos) < 30) this.events.emit('factionKill'); if (this.encounter) this.encounter.left = this.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length; return; }
    this.profile.stat('enemiesDefeated');
    this.unlock('first_blood');
    pl.addXp(e.T?.xp || 20);
    if (this.shardsOn) this.upgrades.add(({ glitchling: 3, sentry: 4, brute: 9, wraith: 5 })[e.type] || 3);
    if (Math.random() < 0.38) this.spawnOrb(e.center, 'hp');
    if (Math.random() < (pl.transformed ? 0.6 : 0.35)) this.spawnOrb(e.center, 'en');
    if (pl.lockTarget === e) { this.camera.lock = null; pl.lockTarget = null; }
    this.events.emit('enemyKilled', e);
    if (this.encounter) this.encounter.left = this.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
  }

  onLevelUp(lv) {
    this.party.syncLevels();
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
    // a checkpoint in a pocket zone (or back in the city) brings its zone with it
    if (!this.lab.inside) this.enterZone(cp.pos.y > 300 ? 'ascent' : cp.pos.z < -700 ? 'zeropoint' : cp.pos.z > 300 && Math.abs(cp.pos.x) < 300 ? 'lostsave' : cp.pos.x > 300 && cp.pos.z < -300 ? 'convergence' : cp.pos.x < -300 && cp.pos.z < -300 ? 'afterlife' : cp.pos.x < -300 && cp.pos.z > 300 ? 'shorts' : cp.pos.x > 300 && cp.pos.z > 300 ? 'spored' : cp.pos.x > 300 ? 'fractured' : cp.pos.x < -300 ? 'forgotten' : cp.pos.z < -300 ? 'temple' : 'city');
    this.player.respawn(cp.pos.clone(), cp.yaw);
    this.player.setForm('base');
    this.forgetting.reset();
    const c = this.companion;
    if (c.enabled) { c.reset(cp.pos.clone().add(new THREE.Vector3(1.5, 0, 1.5)), cp.yaw); c.recalcStats(this.player.level); c.hp = c.maxHp; }
    this.hazards.clear();
    this.camera.yaw = cp.yaw; this.camera.snap();
    this.ui.reload(false);
    this.glitch(0.8);
    this.audio.play('portalEnter');
    this.mission?.onRespawn();
    if (this.boss?.alive) this.resetBossPhase();
  }

  // ------------------------------------------------------------------ spawning
  spawnEnemy(type, pos, opts = {}) {
    const Cls = ENEMY_CLASSES[type] || Enemy;
    const e = new Cls(this, type, opts);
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

  /** Chapter 2 elite: an Echo with its own health bar. */
  spawnEcho(kind, pos, opts = {}) {
    const Cls = ECHO_CLASSES[kind] || VARIANT_CLASSES[kind];
    const e = new Cls(this, opts);
    const p = pos.clone();
    p.y = this.col.groundHeight(p.x, p.z, (pos.y || 0) + 1.5, 0.4);
    e.pos.copy(p);
    e.yaw = Math.atan2(this.player.pos.x - p.x, this.player.pos.z - p.z);
    this.fx.ring(p.clone().setY(p.y + 0.1), e.T.color, 0.4, 4, 0.8);
    this.fx.burst(p.clone().setY(p.y + 1), 40, e.T.color, { speed: 7, size: 0.45, tri: true, up: 1 });
    this.audio.play('glitch', { at: p, vol: 0.7 });
    e.syncRig();
    this.actors.push(e);
    this.elite = e;
    return e;
  }
  beginEliteFight(e) { if (e?.alive) this.ui.bossBar(e); }

  onEchoDefeated(e) {
    this.profile.stat('enemiesDefeated');
    const seen = this.profile.data.echoes = this.profile.data.echoes || {};
    seen[e.kind] = true;
    this.profile.save();
    if (['zander', 'gabe', 'mason'].every((k) => seen[k])) this.unlock('echoes');
    if (['hollow', 'burnout', 'rift'].every((k) => seen[k])) this.unlock('variants');
    this.player.addXp(e.T.xp);
    if (this.shardsOn) this.upgrades.add(e.T.shards, e.name);
    for (let i = 0; i < 3; i++) this.spawnOrb(e.center, i ? 'en' : 'hp');
    this.fx.flash(e.center, e.T.color, 0.6, 5, 0.5);
    this.fx.burst(e.center, 80, e.T.color, { speed: 14, size: 0.5, tri: true });
    this.audio.play('glitch', { at: e.pos }); this.audio.play('explosion', { at: e.pos, size: 0.8, vol: 0.6 });
    this.slowmo(0.3, 0.8);
    this.popup(`${e.name.toUpperCase()} DESTABILISED`, 'perfect');
    if (this.player.lockTarget === e) { this.camera.lock = null; this.player.lockTarget = null; }
    if (this.ui.bossRef === e) setTimeout(() => { if (this.ui.bossRef === e) this.ui.bossBar(null); }, 1500);
    this.events.emit('echoDown', e);
    this.mission?.event('echoDown', e);
    if (this.mode === 'sandbox') this.elite = null;
  }

  spawnRaylee(pos, phase = 1) {
    const b = new Raylee(this, { arena: new THREE.Vector3(72, 0, -72) });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }

  /** Switch between the city and the pocket zones (the Fractured Multiverse, the Forgotten Dimension). */
  enterZone(z) {
    if (z !== 'temple' && this.temple.inside) this.temple.setZone('city');
    if (z !== 'spored' && this.spored.inside) this.spored.setZone('city');
    if (z !== 'shorts' && this.shorts.inside) this.shorts.setZone('city');
    if (z !== 'afterlife' && this.afterlife.inside) this.afterlife.setZone('city');
    if (z !== 'convergence' && this.convergence.inside) this.convergence.setZone('city');
    if (z !== 'lostsave' && this.lostsave.inside) this.lostsave.setZone('city');
    if (z !== 'ascent' && this.ascent.inside) this.ascent.setZone('city');
    if (z !== 'zeropoint' && this.zeropoint.inside) this.zeropoint.setZone('city');
    if (z === 'zeropoint') { if (!this.zeropoint.inside) this.zeropoint.setZone('zeropoint'); return; }
    if (z === 'ascent') { if (!this.ascent.inside) this.ascent.setZone('ascent'); return; }
    if (z === 'lostsave') { if (!this.lostsave.inside) this.lostsave.setZone('lostsave'); return; }
    if (z === 'convergence') { if (!this.convergence.inside) this.convergence.setZone('convergence'); return; }
    if (z === 'afterlife') { if (!this.afterlife.inside) this.afterlife.setZone('afterlife'); return; }
    if (z === 'shorts') { if (!this.shorts.inside) this.shorts.setZone('shorts'); return; }
    if (z === 'spored') { if (!this.spored.inside) this.spored.setZone('spored'); return; }
    if (z === 'temple') { if (!this.temple.inside) this.temple.setZone('temple'); return; }
    if (z === 'fractured') { if (!this.fractured.inside) this.fractured.setZone('fractured'); return; }
    if (z === 'forgotten') { if (!this.forgotten.inside) this.forgotten.setZone('forgotten'); return; }
    if (this.fractured.inside) this.fractured.setZone('city');
    if (this.forgotten.inside) this.forgotten.setZone('city');
  }
  get zoneName() { return this.lab.inside ? 'lab' : this.fractured.inside ? 'fractured' : this.forgotten.inside ? 'forgotten' : this.temple.inside ? 'temple' : this.spored.inside ? 'spored' : this.shorts.inside ? 'shorts' : this.afterlife.inside ? 'afterlife' : this.convergence.inside ? 'convergence' : this.lostsave.inside ? 'lostsave' : this.ascent.inside ? 'ascent' : this.zeropoint.inside ? 'zeropoint' : 'city'; }

  /** Chapter 4 boss in the Deleted Desert. */
  spawnKing(pos, phase = 1) {
    const A = this.forgotten.arena(4);
    const b = new SandKing(this, { arena: new THREE.Vector3(A.x, this.forgotten.slab('desert').y, A.z), arenaR: A.r });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupKingPhase2(b) { b.exposedT = 0; b.startStorm(); }
  setupKingPhase3(b) { b.exposedT = 0; b.startHourglass(); this.popup('THE HOURGLASS TURNS — render a shelter (E) or call Boadie\'s Ward before Sandfall', 'warn'); }

  /** Chapter 5 boss in the Sanctum of the Hand. */
  spawnBrady(pos, phase = 1) {
    const A = this.temple.arena(4);
    const b = new CorruptedBrady(this, { arena: new THREE.Vector3(A.x, this.temple.spot('arena').y, A.z), arenaR: A.r });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupBradyPhase2(b) { b.detachHand(); }
  /** Chapter 6 boss in the Queen's Garden. */
  spawnQueen(pos, phase = 1) {
    const A = this.spored.arena(0);
    const b = new FungusQueen(this, { arena: new THREE.Vector3(A.x, this.spored.spot('arena').y, A.z), arenaR: A.r - 1 });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  /** Chapter 7 boss on the BOX OFFICE soundstage: the counterfeit, or Gavin himself. */
  spawnGavinBoss(pos, variant = 'fake', phase = 1) {
    const A = this.shorts.arena(0);
    const b = new GavinBoss(this, { variant, arena: new THREE.Vector3(A.x, this.shorts.spot('arena').y, A.z), arenaR: A.r - 1 });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  /** Chapter 8 boss on the Throne of Triangles. */
  spawnOmni(pos, phase = 1) {
    const A = this.afterlife.arena(0);
    const b = new OmniColton(this, { arena: new THREE.Vector3(A.x, this.afterlife.spot('arena').y, A.z), arenaR: A.r - 1 });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupOmniPhase2(b) { b.levelSix(); }
  /** Chapter 9 boss at the Collision Point. */
  spawnPrime(pos, phase = 1) {
    const A = this.convergence.arena(0);
    const b = new VariantPrime(this, { arena: new THREE.Vector3(A.x, this.convergence.spot('arena').y, A.z), arenaR: A.r - 1, alliance: this.actors.filter((a) => a.isAlly && a.alive).length });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupPrimePhase2(b) { b.startSplice(); }
  /** Phase III: his army floods in from every front, and every champion you brought arrives. */
  setupPrimePhase3(b) {
    const A = b.arena;
    if (this.mode === 'story') ensureChampions(this);
    const allies = this.actors.filter((a) => a.isAlly && a.alive);
    allies.forEach((a, k) => { const ang = (k / Math.max(1, allies.length)) * Math.PI * 2; a.pos.set(A.x + Math.cos(ang) * 8, A.y, A.z + Math.sin(ang) * 8 + 4); a.vel.set(0, 0, 0); a.koT = 0; a.untargetable = false; a.hp = a.maxHp; this.fx.burst(a.center, 40, a.C.color, { speed: 8, size: 0.4, tri: true, up: 1 }); });
    b.startWar(allies.length);
    for (const type of ['warVariant', 'warVariant', 'warVariant', 'warCaptain', 'splicer']) {
      const ang = Math.random() * Math.PI * 2, r = rand(9, b.arenaR - 2);
      const e = spawnWar(this, type, new THREE.Vector3(A.x + Math.cos(ang) * r, A.y, A.z + Math.sin(ang) * r), { fromRift: true, faction: 'variant' });
      e.summonedBy = b;
    }
    this.unlock('war');
  }
  setupOmniPhase3(b) { b.levelTwelve(); this.unlock('level12'); }
  /** Chapter 10 boss on the Last Day plaza. */
  spawnPlayer2(pos, phase = 1) {
    const L = this.lostsave;
    L.breakArena(0);
    const A = L.arena(0);
    const b = new ForgottenPlayer(this, { arena: new THREE.Vector3(A.x, L.spot('arena').y, A.z), arenaR: A.r - 1 });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupPlayer2Phase2(b) { b.startRemix(); }
  /** Phase III: the outer rings of the plaza fall away. */
  setupPlayer2Phase3(b) {
    const L = this.lostsave;
    L.breakArena(2);
    b.arenaR = L.arena(0).r - 1;
    for (const h of [this.player, this.companion]) {
      if (!h?.alive) continue;
      const dx = h.pos.x - b.arena.x, dz = h.pos.z - b.arena.z, d = Math.hypot(dx, dz);
      if (d > b.arenaR - 2) { const k = (b.arenaR - 3) / d; h.pos.x = b.arena.x + dx * k; h.pos.z = b.arena.z + dz * k; }
    }
    b.startLastDay();
  }
  /** Chapter 11 boss on the Summit of the Ascent. */
  spawnLimit(pos, phase = 1) {
    const A = this.ascent, R = A.arena(0);
    const b = new Limit(this, { arena: new THREE.Vector3(R.x, A.summitY, R.z), arenaR: R.r - 1 });
    b.pos.copy(pos);
    if (pos.y < A.summitY + 2) b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupLimitPhase2(b) { b.phase = 2; b.raisePylons(); b.callCd = 12; b.fallCd = 5; }
  setupLimitPhase3(b) {
    b.phase = 3;
    b.clearPylons();
    b.remeasureCd = 7; b.fallCd = 5; b.callCd = 10;
    this.unlocks.forgottenGod = true;
    this.ascent.setCeiling(30);
  }
  /** Chapter 12 final boss: the Collapse. Each phase is fought in another universe. */
  collapseStage(phase) {
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    if (phase === 2) return { c: V3(0, 0, -4), r: 26, bound: { x: 0, z: 0, r: 40 }, heroes: V3(0, 0, 12), boss: V3(0, 0, -8), yaw: Math.PI };
    if (phase === 3) { const A = this.afterlife.arena(0), y = this.afterlife.spot('arena').y; return { c: V3(A.x, y, A.z), r: A.r - 1, bound: this.afterlife.arena(-1), heroes: V3(A.x, y, A.z + 12), boss: V3(A.x, y, A.z - 6), yaw: Math.PI }; }
    if (phase === 4) { const A = this.convergence.arena(0), y = this.convergence.spot('arena').y; return { c: V3(A.x, y, A.z), r: A.r - 1, bound: this.convergence.arena(-1), heroes: V3(A.x, y, A.z + 12), boss: V3(A.x, y, A.z - 6), yaw: Math.PI }; }
    const Z = this.zeropoint, A = Z.arena(0);
    return { c: V3(A.x, Z.floorY, A.z), r: A.r - 2, bound: Z.arena(-1), heroes: Z.spot('heroes'), boss: Z.spot('boss'), yaw: Math.PI };
  }
  /** Bring phase n's universe in (the Zero Point, Battle City, the Gaming Afterlife, the Convergence). */
  collapseWorld(phase) {
    if (phase === 3) this.afterlife.restoreAll();
    if (phase === 4) this.convergence.restoreAll();
    this.enterZone(phase === 2 ? 'city' : phase === 3 ? 'afterlife' : phase === 4 ? 'convergence' : 'zeropoint');
  }
  spawnCollapse(pos, phase = 1) {
    const S = this.collapseStage(phase);
    const b = new Collapse(this, { arena: S.c, arenaR: S.r, phase, hp: this.mode === 'sandbox' ? 9000 : 12000 });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  /** Move the fight (boss, heroes, friends) into phase n's universe. */
  setupCollapsePhase(b, n, { place = true } = {}) {
    b.phase = n;
    b.clearHazards(true);
    b.adapted = null; b.adapt = {}; b.exposedT = 0;
    for (const a of this.actors) if (a.team === 'enemy' && a.alive && a !== b) { a.alive = false; a.removeMe = true; }
    this.collapseWorld(n);
    const S = this.collapseStage(n);
    b.setArena(S.c, S.r);
    this.col.extraBound = S.bound;
    b.rainCd = 8; b.callCd = 14; b.pullCd = 99; b.debrisCd = 99; b.overCd = 99; b.spliceCd = 99; b.countCd = 99;
    if (n === 1) { b.pullCd = 12; b.rainCd = 7; b.callCd = 16; }
    if (n === 2) { b.debrisCd = 4; b.pullCd = 15; b.callCd = 9; b.rainCd = 12; }
    if (n === 3) { b.overCd = 5; b.rainCd = 10; b.callCd = 12; }
    if (n === 4) { b.countCd = 7; b.spliceCd = 13; b.rainCd = 10; b.pullCd = 18; b.callCd = 99; }
    if (place) {
      b.pos.copy(S.boss); b.pos.y = this.col.groundHeight(S.boss.x, S.boss.z, S.boss.y + 2, 0.4); b.vel.set(0, 0, 0);
      const pl = this.player, c = this.companion;
      pl.pos.copy(S.heroes); pl.vel.set(0, 0, 0); pl.yaw = S.yaw;
      if (c.enabled) { c.pos.copy(S.heroes).add(new THREE.Vector3(2, 0, 1)); c.vel.set(0, 0, 0); c.yaw = S.yaw; }
      for (const a of this.actors) if (a.isAlly && a.alive) { a.pos.copy(S.heroes).add(new THREE.Vector3(rand(-4, 4), 0, rand(-1, 3))); a.vel.set(0, 0, 0); }
      b.yaw = Math.atan2(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z);
      this.camera.yaw = S.yaw; this.camera.snap();
    }
    if (n === 4 && this.mode === 'story') ensureFriends12(this);
  }
  /** Wren holds the save in the last phase (Chapter 10's promise kept): ZERO hits for half. */
  get wrenHolds() { return this.boss?.kind === 'collapse' && this.boss.phase === 4 && !!this._wrenHolds; }
  /** Chapter 11 rules for Omnipotent God and the forms above it. */
  omniDrainMul() { return this.ascent?.inside ? 0.5 : 1; }
  omniGainMul() { return (this.ascent?.inside ? 2 : 1) * (this.mode === 'freeroam' && this.profile.data.choices?.ch11 === 'raise' ? 2 : 1); }
  levelLocked(pl) { return this.actors.some((a) => a.isLimiter && a.alive && a.locks?.(pl.pos)); }
  omniLevelCap(pl) { if (this.levelLocked(pl)) return pl.omniLevel; if (this.ascent?.inField(pl.pos)) return 6; return 12; }
  /** The Limit's second phase: nothing above Maximum Power while a Cap Pylon stands. */
  formCapped() { const b = this.boss; return !!(b?.kind === 'limit' && b.alive && this.bossFight && b.phase === 2 && !b.transitioning && b.pylonsUp > 0); }
  /** The Limit's last phase: holding T from Base Form lets go into the Forgotten God. */
  forgetAnywhere() { const b = this.boss; return !!(b?.kind === 'limit' && b.alive && this.bossFight && b.phase === 3 && !b.transitioning && this.unlocks.forgottenGod && this.player.kit !== 'isaiah'); }
  updateLimits() {
    const pl = this.player;
    if (this.formCapped() && !pl.locked) pl.capForm?.();
  }
  /** Who decided what happens to the memories: this story, or the profile in free roam. */
  get afterlifeChoice() { return this.mode === 'story' ? this.choices.ch8 : this.profile.data.choices?.ch8; }
  /** Free roam: a memory fragment plays a line or two. */
  replayMemory(i) { this.talk(memoryLines(i)); }
  setupGavinPhase2(b) { b.startShellPhase(); }
  setupGavinPhase3(b) { b.finale(); }
  setupQueenPhase2(b) { b.uproot(); }
  setupQueenPhase3(b) { b.reroot(); }
  setupBradyPhase3(b) { b.fightBack(); }

  /** Chapter 3 boss on the Zero Point island. */
  spawnZero(pos, phase = 1) {
    const A = this.fractured.arena('zero', 3);
    const b = new ZeroColton(this, { arena: new THREE.Vector3(A.x, this.fractured.island('zero').y, A.z), arenaR: A.r });
    b.pos.copy(pos);
    b.pos.y = this.col.groundHeight(pos.x, pos.z, pos.y + 2, 0.4);
    b.yaw = Math.atan2(this.player.pos.x - pos.x, this.player.pos.z - pos.z);
    b.phase = phase;
    b.syncRig();
    this.boss = b;
    this.actors.push(b);
    return b;
  }
  setupZeroPhase2(b) {
    b.phase = 2;
    b.split();
  }
  setupZeroPhase3(b) {
    b.phase = 3;
    for (const gh of b.ghosts) if (gh.alive) { gh.alive = false; gh.removeMe = true; }
    b.ghosts = [];
    b.setLook('atomic');
    this.corruption = 0;
    b.summonAlly();
  }

  /** Enemies remaining (excluding anchors). */
  enemiesAlive(filter = null) { return this.actors.filter((a) => a.team === 'enemy' && a.alive && !a.isAnchor && !a.isBoss && !a.isElite && !a.isBossPart && (!filter || filter(a))).length; }

  // ------------------------------------------------------------------ boss flow
  beginBossFight() {
    this.bossFight = true;
    this.forgotAtBoss = this.forgetting.taken;
    this.ui.bossBar(this.boss);
    this.col.extraBound = this.boss?.kind === 'raylee' ? { x: 72, z: -72, r: 30 } : this.boss?.kind === 'zero' ? this.fractured.arena('zero', 1) : this.boss?.kind === 'sandking' ? this.forgotten.arena(0) : this.boss?.kind === 'brady' ? this.temple.arena(0) : this.boss?.kind === 'queen' ? this.spored.arena(-1) : this.boss?.kind === 'gavin' ? this.shorts.arena(-1) : this.boss?.kind === 'omni' ? this.afterlife.arena(-1) : this.boss?.kind === 'prime' ? this.convergence.arena(-1) : this.boss?.kind === 'player2' ? this.lostsave.arena(0) : this.boss?.kind === 'limit' ? this.ascent.arena(-1) : this.boss?.kind === 'collapse' ? this.collapseStage(this.boss.phase).bound : { x: 0, z: 0, r: 62 };
  }

  onBossPhase(boss, n) {
    if (boss.transitioning) return;
    boss.transitioning = true;
    boss.move = null;
    boss.clearHazards(true);
    if (boss.kind === 'raylee') this.director.run(n === 2 ? Seq2.rayleePhase2(this, boss) : Seq2.rayleePhase3(this, boss));
    else if (boss.kind === 'zero') this.director.run(n === 2 ? Seq3.zeroPhase2(this, boss) : Seq3.zeroPhase3(this, boss));
    else if (boss.kind === 'sandking') this.director.run(n === 2 ? Seq4.kingPhase2(this, boss) : Seq4.kingPhase3(this, boss));
    else if (boss.kind === 'brady') this.director.run(n === 2 ? Seq5.bradyPhase2(this, boss) : Seq5.bradyPhase3(this, boss));
    else if (boss.kind === 'queen') this.director.run(n === 2 ? Seq6.queenPhase2(this, boss) : Seq6.queenPhase3(this, boss));
    else if (boss.kind === 'gavin') this.director.run(n === 2 ? Seq7.gavinPhase2(this, boss) : Seq7.gavinPhase3(this, boss));
    else if (boss.kind === 'omni') this.director.run(n === 2 ? Seq8.omniPhase2(this, boss) : Seq8.omniPhase3(this, boss));
    else if (boss.kind === 'prime') this.director.run(n === 2 ? Seq9.primePhase2(this, boss) : Seq9.primePhase3(this, boss));
    else if (boss.kind === 'player2') this.director.run(n === 2 ? Seq10.phase2(this, boss) : Seq10.phase3(this, boss));
    else if (boss.kind === 'limit') this.director.run(n === 2 ? Seq11.phase2(this, boss) : Seq11.phase3(this, boss));
    else if (boss.kind === 'collapse') this.director.run(Seq12.phase(this, boss, n));
    else this.director.run(n === 2 ? Seq.bossPhase2(this, boss) : Seq.bossPhase3(this, boss));
  }

  // ------------------------------------------------------------------ Darth Raylee
  beaconSpots() {
    return [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6].map((a) => {
      const p = new THREE.Vector3(72 + Math.cos(a) * 13, 0, -72 + Math.sin(a) * 13);
      p.y = this.col.groundHeight(p.x, p.z, 1, 0.4);
      return p;
    });
  }
  setupRayleePhase2(b) {
    b.phase = 2;
    this.atmo.veilTarget = 1;
    this.beacons = this.beaconSpots().map((p, i) => { const bc = new LightBeacon(this, p, i); this.actors.push(bc); return bc; });
    b.raiseShroud();
  }
  onBeaconLit() {
    const lit = this.beacons.filter((x) => x.lit).length;
    this.atmo.veilTarget = 1 - lit * 0.28;
    if (lit < this.beacons.length) { this.popup(`Light Beacon ignited — ${this.beacons.length - lit} left`, 'perfect'); return; }
    this.unlock('beacons');
    this.talk([['isaiah', 'That\'s all three — she\'s exposed!']]);
    if (this.boss?.kind === 'raylee' && this.boss.shrouded) this.boss.dropShroud();
  }
  setupRayleePhase3(b) {
    b.phase = 3;
    b.shrouded = false; b.flying = false; b.shroud.visible = false;
    b.stance = 'light'; b.stanceT = 9;
    for (const bc of this.beacons) { bc.alive = false; bc.removeMe = true; }
    this.beacons = [];
    this.atmo.veilTarget = 0.45;
    this.col.extraBound = { x: 72, z: -72, r: 24 };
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
    const start = b.kind === 'collapse' ? [1, 0.75, 0.5, 0.25][b.phase - 1] : b.phase === 1 ? 1 : b.phase === 2 ? 0.66 : 0.33;
    b.hp = Math.max(b.hp, Math.ceil(b.maxHp * start));
    b.move = null; b.clearHazards(true);
    if (b.kind === 'raylee' && b.rig) b.rig.root.visible = true;
    for (const a of this.actors) if (a.team === 'enemy' && !a.isBoss && !a.isAnchor && a.alive) { a.alive = false; a.removeMe = true; }
    if (b.kind === 'zero') {
      b.clearPools();
      if (b.phase === 2) b.split();
      if (b.phase === 3) this.corruption = 0;
      b.overheatT = 0;
    }
    if (b.kind === 'brady') {
      b.clearHazards(true);
      b.exposedT = 0; b.resistT = 0; b.yank = null;
      if (b.phase === 2 && !b.handOut) b.spawnHandPart();
      if (b.phase === 3) { b.resistCd = 9; b.stoneT = 3; }
    }
    if (b.kind === 'player2') {
      b.clearHazards(true);
      b.state = 'idle'; b.move = null; b.empowered = 0; b.channel = null;
      this.forgetting.reset();
      if (b.phase === 1) b.forgetCd = 7;
      if (b.phase === 2) { b.saveCd = 6; b.remixCd = 3; b.erasersCd = 12; }
      if (b.phase === 3) { b.lastDayCd = 8; b.erasersCd = 14; }
      this.lostsave.breakArena(b.phase === 3 ? 2 : 0);
      b.arenaR = this.lostsave.arena(0).r - 1;
      this.col.extraBound = this.lostsave.arena(0);
      b.pos.set(b.arena.x, b.arena.y, b.arena.z - 6);
    }
    if (b.kind === 'collapse') {
      b.state = 'idle'; b.move = null; b.channel = null;
      b.hp = Math.min(b.hp, Math.ceil(b.maxHp * [1, 0.75, 0.5, 0.25][b.phase - 1]) + 1);
      this.setupCollapsePhase(b, b.phase);
    }
    if (b.kind === 'limit') {
      b.clearHazards(true);
      b.state = 'idle'; b.move = null; b.ceilingOff = 0;
      this.forgetting.reset();
      if (b.phase === 1) { b.fallCd = 6; b.lockCd = 9; b.callCd = 14; }
      if (b.phase === 2) { b.raisePylons(); b.callCd = 12; b.fallCd = 5; }
      if (b.phase === 3) { b.remeasureCd = 7; b.fallCd = 5; b.callCd = 10; this.ascent.setCeiling(30); }
      this.col.extraBound = this.ascent.arena(-1);
      b.pos.copy(this.ascent.spot('boss'));
    }
    if (b.kind === 'prime') {
      b.clearHazards(true);
      b.clearParts();
      b.overheatT = 0; b.state = 'idle'; b.move = null; b.splice = null;
      if (b.phase === 1) b.plantBanners(3);
      if (b.phase === 2) b.spliceCd = 4;
      if (b.phase === 3) { b.convergeCd = 10; if (this.mode === 'story') ensureChampions(this); for (const a of this.actors) if (a.isAlly) { a.koT = 0; a.untargetable = false; a.hp = a.maxHp; } b.alliance = this.actors.filter((a) => a.isAlly && a.alive).length; }
      b.squadCd = 8;
      b.pos.set(b.arena.x, b.arena.y, b.arena.z - 6);
    }
    if (b.kind === 'omni') {
      b.clearHazards(true);
      b.mortalT = 0; b.state = 'idle'; b.move = null;
      b.clearCrown();
      b.growTri(b.phase === 3 ? 12 : b.phase === 2 ? 4 : 3, true);
      if (b.phase === 3) b.rewriteCd = 10;
      b.pos.set(b.arena.x, b.arena.y, b.arena.z - 6);
    }
    if (b.kind === 'gavin') {
      b.endShell(true);
      b.clearHazards(true);
      b.dizzyT = 0; b.move = null; b.state = 'idle';
      const W = this.shorts.wheel; W.spinning = false; W.vel = 0; W.onStop = null;
      b.wheelCd = 8;
      if (b.phase === 2) b.shellCd = 4;
      if (b.phase === 3) b.anvilT = 4;
      b.pos.set(b.arena.x, b.arena.y, b.arena.z - 4);
    }
    if (b.kind === 'queen') {
      b.clearHazards(true);
      b.wiltT = 0; b.bloom = null; b.bloomStunT = 0; b.scorch = 0;
      b.removeParts();
      if (b.phase === 1) b.growHearts();
      if (b.phase === 3) { b.bloomCd = 8; b.pos.set(b.arena.x, b.arena.y, b.arena.z - 4); }
    }
    if (b.kind === 'sandking') {
      b.clearHazards(true);
      b.exposedT = 0;
      if (b.phase === 2) b.startStorm();
      if (b.phase === 3) b.sandfallT = 18;
    }
  }

  onBossDefeated(boss) {
    this.bossFight = false;
    this.profile.stat('bossesDefeated');
    for (const a of this.actors) if (a.team === 'enemy' && a !== boss && a.alive) { a.alive = false; a.removeMe = true; this.fx.burst(a.center, 20, 0xb04cff, { speed: 6, tri: true }); }
    this.hazards.clear();
    if (boss.kind === 'collapse') {
      this.unlock('collapse_boss');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('THE COLLAPSE DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c12_decision';
      this.director.run(Seq12.defeat(this, boss), { skippable: true, onEnd: () => openChoice12(this, boss) });
      return;
    }
    if (boss.kind === 'limit') {
      this.unlock('limit_boss');
      this.ascent.setCeiling(30);
      if (this.mode === 'sandbox') { this.forgetting.rememberAll({ quiet: true }); this.ui.bossBar(null); this.popup('THE LIMIT DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c11_choice';
      this.director.run(Seq11.defeat(this, boss), { skippable: true, onEnd: () => this.openChoice11(boss) });
      return;
    }
    if (boss.kind === 'player2') {
      this.unlock('player2_boss');
      if (this.forgetting.taken === (this.forgotAtBoss ?? 0) && this.mode !== 'sandbox') this.unlock('never_forget');
      this.forgetting.rememberAll({ quiet: true });
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('THE FORGOTTEN PLAYER DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c10_choice';
      this.director.run(Seq10.defeat(this, boss), { skippable: true, onEnd: () => this.openChoice10(boss) });
      return;
    }
    if (boss.kind === 'prime') {
      this.unlock('prime_boss');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('VARIANT PRIME DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c9_choice';
      this.director.run(Seq9.primeDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice9(boss) });
      return;
    }
    if (boss.kind === 'omni') {
      this.unlock('omni_boss');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('ALTERNATE OMNIPOTENT COLTON DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c8_choice';
      this.director.run(Seq8.omniDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice8(boss) });
      return;
    }
    if (boss.kind === 'gavin') {
      this.unlock('gavin_boss');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup(boss.variant === 'real' ? 'GAVIN, UNBOXED DEFEATED' : 'GAVIN™ DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c7_choice';
      this.director.run(Seq7.gavinDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice7(boss) });
      return;
    }
    if (boss.kind === 'queen') {
      this.unlock('queen');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('THE FUNGUS QUEEN DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c6_choice';
      this.director.run(Seq6.queenDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice6(boss) });
      return;
    }
    if (boss.kind === 'brady') {
      this.unlock('brady');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('CORRUPTED BRADY DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c5_choice';
      this.director.run(Seq5.bradyDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice5(boss) });
      return;
    }
    if (boss.kind === 'sandking') {
      this.unlock('sandking');
      this.forgotten.setStorm(0);
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('THE STORM SAND KING DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c4_choice';
      this.director.run(Seq4.kingDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice4(boss) });
      return;
    }
    if (boss.kind === 'zero') {
      this.unlock('zero');
      this.corruption = null;
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('CORRUPTED ZERO COLTON DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c3_choice';
      this.director.run(Seq3.zeroDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice3(boss) });
      return;
    }
    if (boss.kind === 'raylee') {
      this.unlock('raylee');
      if (this.mode === 'sandbox') { this.ui.bossBar(null); this.popup('DARTH RAYLEE DEFEATED', 'perfect'); setTimeout(() => this.removeBoss(), 2500); return; }
      if (this.player.lockTarget === boss) { this.camera.lock = null; this.player.lockTarget = null; }
      if (this.mission) this.mission.step = 'c2_choice';
      this.director.run(Seq2.rayleeDefeat(this, boss), { skippable: true, onEnd: () => this.openChoice(boss) });
      return;
    }
    this.unlock('boss');
    this.director.run(Seq.bossDefeat(this, boss), { skippable: true });
  }

  /** The end-of-chapter decision. Saved in the file and the profile. */
  openChoice(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'Raylee\'s fate',
      text: 'The second fragment can seal her split for good, or absorb her dark half into Colton. Either way she leaves this world. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'restore', label: 'Restore her', desc: 'Seal the split. Ally bond: health orbs heal 50% more and the team meter fills 25% faster.' },
        { id: 'absorb', label: 'Take her power', desc: 'Absorb the dark half. +10% damage for both heroes; transformations drain 10% slower. Something in Colton changes.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.raylee = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), raylee: id };
      g.profile.save();
      g.unlock(id === 'restore' ? 'restore_raylee' : 'absorb_raylee');
      g.refreshStats();
      g.director.run(Seq2.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 3: what happens to the corrupted fragment. */
  openChoice3(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The corrupted fragment',
      text: 'What is left of Zero Colton is a fragment of the Zero Point, corrupted all the way through. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'keep', label: 'Keep it', desc: 'Colton keeps the fragment. Unlocks the Corrupted Colton form: hold T while in Atomic Zero. Strong, but it feeds on his health.' },
        { id: 'give', label: 'Give it to Bryar', desc: 'Bryar seals it in the workshop. +150 Glitch Shards and a new workshop upgrade, the Zero Anchor (+damage for both heroes, slower transformation drain).' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.fragment = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), fragment: id };
      if (id === 'keep') { g.unlocks.corrupted = true; g.profile.data.corruptedForm = true; }
      g.profile.save();
      if (id === 'give') g.upgrades.add(150, 'Bryar paid for the fragment');
      g.unlock(id === 'keep' ? 'keep_fragment' : 'give_fragment');
      g.refreshStats();
      g.director.run(Seq3.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 4: what happens to the Storm Sand King. */
  openChoice4(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Storm Sand King',
      text: 'The King is beaten, not destroyed: the sand of every deleted world still answers to him. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'ally', label: 'Offer an alliance', desc: 'He joins as a friend assist: Sandstorm (key 4), a storm around you that grinds and slows enemies.' },
        { id: 'seal', label: 'Seal him away', desc: 'Spencer seals him in an old save file. +200 Glitch Shards and a new workshop upgrade, the Friendship Weave (faster friend assists).' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.king = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), king: id };
      g.profile.save();
      if (id === 'ally') g.assists.unlock('king', { quiet: true });
      else g.upgrades.add(200, 'The King\'s storm, bottled');
      g.unlock(id === 'ally' ? 'ally_king' : 'seal_king');
      g.refreshStats();
      g.director.run(Seq4.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 5: what happens to the Devil's Hand. */
  openChoice5(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Devil\'s Hand',
      text: 'The fragments tore the Hand away from Brady. It is weak, but it is not dead. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'destroy', label: 'Destroy it', desc: 'Nobody carries it. +100 Glitch Shards, and Brady joins as a friend assist: Sunflare (key 5), a blinding flash that stuns enemies in front of you and cracks stone skin.' },
        { id: 'bind', label: 'Bind it to the fragments', desc: 'The Zero Point fragments hold it. Colton\'s base-form ultimate (R) becomes Devil\'s Grasp: a giant hand that drags enemies together, pins them and slams down.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.hand = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), hand: id };
      if (id === 'bind') { g.unlocks.grasp = true; g.profile.data.devilsGrasp = true; }
      g.profile.save();
      if (id === 'destroy') { g.upgrades.add(100, 'The Hand, broken'); g.assists.unlock('brady', { quiet: true }); }
      g.unlock(id === 'destroy' ? 'destroy_hand' : 'bind_hand');
      g.refreshStats();
      g.director.run(Seq5.aftermath(g, boss, id), { skippable: true });
    });
  }

  openChoice6(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Spore Heart',
      text: 'The Queen is beaten. Her heart still hangs over the throne, and the whole world grows from it. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'burn', label: 'Burn the heart (Gavin\'s plan)', desc: 'The Queen is gone and the clouds thin out. +150 Glitch Shards. Gavin remembers that you trusted him.' },
        { id: 'cure', label: 'Cure the Queen', desc: 'Spring-light heals her. Spore immunity: the Spored Universe can no longer overgrow you, its world starts to heal, and the Queen stays at her throne. Gavin is not happy about it.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.queen = id;
      g.choices.gavinTrust = id === 'burn' ? 'trusted' : 'doubted';
      g.profile.data.choices = { ...(g.profile.data.choices || {}), queen: id, gavinTrust: g.choices.gavinTrust };
      if (id === 'cure') { g.unlocks.sporeImmune = true; g.profile.data.sporeImmune = true; g.spored.clearSpore(); }
      g.profile.save();
      if (id === 'burn') g.upgrades.add(150, 'The Spore Heart, burned');
      g.unlock(id === 'burn' ? 'burn_heart' : 'cure_queen');
      g.refreshStats();
      g.director.run(Seq6.aftermath(g, boss, id), { skippable: true });
    });
  }

  openChoice7(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    const loyal = boss.variant === 'fake';
    g.unlock(loyal ? 'loyal' : 'betrayed');
    g.app.menus.choiceModal(loyal ? {
      title: 'The Box Press',
      text: 'The counterfeit is beaten and Gavin is still on your side. The machine that made the copy is still running. This choice carries into Chapter 8; its immediate effect is listed below.',
      options: [
        { id: 'rig', label: 'Let Gavin re-tool it', desc: 'Rigged Mystery Box: Gavin\'s assist never rolls a rubber chicken and recharges 30% faster (story and free roam).' },
        { id: 'smash', label: 'Smash the press', desc: 'Nobody gets copied again. +200 Glitch Shards.' },
      ],
    } : {
      title: 'Gavin',
      text: 'Gavin took PLAYER_UNKNOWN\'s offer, hosted the show and lost. He has given the fragment back. This choice decides whether Gavin is with you in Chapter 8; its immediate effect is listed below.',
      options: [
        { id: 'forgive', label: 'Forgive him', desc: 'Gavin stays on the team. His Mystery Box assist comes back.' },
        { id: 'exile', label: 'Send him home', desc: 'Gavin leaves. His Mystery Box assist is gone from this save and from free roam. +250 Glitch Shards.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.ch7 = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), gavin: g.choices.gavin, ch7: id };
      if (id === 'smash') g.upgrades.add(200, 'The Box Press, smashed');
      if (id === 'exile') { g.upgrades.add(250, 'The prize vault'); g.assists.lock('gavin', { profile: true }); }
      if (id === 'forgive' || id === 'rig') g.assists.unlock('gavin', { quiet: true });
      g.profile.save();
      g.unlock({ rig: 'rig_box', smash: 'smash_press', forgive: 'forgive', exile: 'exile' }[id]);
      g.refreshStats();
      g.director.run(Seq7.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 8: what happens to the erased memories. */
  openChoice8(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The erased memories',
      text: 'The Memory Core is open and the memories are Colton\'s again, if he wants them. Some of them hurt. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'remember', label: 'Take them back', desc: 'Colton remembers everything the Afterlife kept. The Gaming Afterlife form gets two Extra Lives per transformation instead of one.' },
        { id: 'release', label: 'Leave them here', desc: 'The memories stay archived in the Afterlife. The Gaming Afterlife form drains 25% less energy, and +200 Glitch Shards.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.ch8 = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), ch8: id };
      g.profile.data.afterlifeForm = true;
      if (id === 'release') g.upgrades.add(200, 'The Afterlife\'s thanks');
      g.profile.save();
      g.unlock(id === 'remember' ? 'remember' : 'release');
      g.refreshStats();
      g.director.run(Seq8.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 9: what happens to the Reality Engine (and Variant Prime). */
  openChoice9(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Reality Engine',
      text: 'Variant Prime is beaten, and the engine on his back is the only thing holding the colliding worlds steady. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'recruit', label: 'Spare him — keep the engine running', desc: 'Variant Prime holds the worlds steady and his army stands down. In free roam, two War Variants fight beside you in every Convergence skirmish.' },
        { id: 'break', label: 'Break the Reality Engine', desc: 'No more engines, no more splicing. +300 Glitch Shards, and Reality Splicers no longer appear in free roam.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.ch9 = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), ch9: id };
      g.profile.data.omniGodForm = true;
      if (id === 'break') g.upgrades.add(300, 'The Reality Engine, broken');
      g.profile.save();
      g.unlock(id === 'recruit' ? 'recruit' : 'break_engine');
      g.refreshStats();
      g.director.run(Seq9.aftermath(g, boss, id), { skippable: true });
    });
  }

  /** End of Chapter 10: what happens to the fragments (and the Lost Save). */
  openChoice10(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Fragments',
      text: 'Wren is remembered — and is holding every fragment of the Zero Point. Put back, they load the Lost Save; taken, they keep the worlds Colton saved standing. This choice is saved, and the finale (Chapter 12) remembers it; its immediate effect is listed below.',
      options: [
        { id: 'promise', label: 'Keep your promise — find another way', desc: 'Wren keeps the fragments and waits, and this time someone is coming back. In free roam, forgotten abilities come back twice as fast.' },
        { id: 'stop', label: 'Take the fragments back', desc: 'The worlds you saved stay saved; the Lost Save slowly unloads. +350 Glitch Shards.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.ch10 = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), ch10: id };
      if (id === 'stop') g.upgrades.add(350, 'The fragments, taken back');
      g.profile.save();
      g.unlock(id === 'promise' ? 'promise' : 'take_back');
      g.refreshStats();
      g.director.run(Seq10.aftermath(g, boss, id), { skippable: true });
    });
  }

  openChoice11(boss) {
    const g = this;
    g.switchLocked = 'Not now';
    g.player.locked = true;
    g.app.menus.choiceModal({
      title: 'The Ceiling',
      text: 'The Limit is beaten, but it is still holding the sky up: every power in every world stops at Twelve because it stops it. This choice is saved, and Chapter 12 remembers it; its immediate effect is listed below.',
      options: [
        { id: 'raise', label: 'Raise the ceiling — let it stand, one level higher', desc: 'The Limit stays, as a ceiling to stand on. In free roam, Omnipotent God levels up twice as fast.' },
        { id: 'shatter', label: 'Shatter the ceiling', desc: 'Nothing is above anyone. +400 Glitch Shards; in free roam the Forgotten God fades slower (every 12 s), and the Summit\'s ceiling is gone.' },
      ],
    }, (id) => {
      g.player.locked = false;
      g.switchLocked = null;
      g.choices.ch11 = id;
      g.profile.data.choices = { ...(g.profile.data.choices || {}), ch11: id };
      if (id === 'shatter') g.upgrades.add(400, 'The ceiling, shattered');
      g.profile.save();
      g.unlock(id);
      g.refreshStats();
      g.director.run(Seq11.aftermath(g, boss, id), { skippable: true });
    });
  }

  removeBoss() {
    const b = this.boss;
    if (!b) return;
    this.actors = this.actors.filter((a) => a !== b);
    b.dispose();
    this.boss = null;
    this.bossFight = false;
    this.ui.bossBar(null);
    this.col.extraBound = this.fractured.inside ? this.fractured.zoneBound() : this.forgotten.inside ? this.forgotten.zoneBound() : this.temple.inside ? this.temple.zoneBound() : this.spored.inside ? this.spored.zoneBound() : this.shorts.inside ? this.shorts.zoneBound() : this.afterlife.inside ? this.afterlife.zoneBound() : this.convergence.inside ? this.convergence.zoneBound() : this.lostsave.inside ? this.lostsave.zoneBound() : this.ascent.inside ? this.ascent.zoneBound() : this.zeropoint.inside ? this.zeropoint.zoneBound() : null;
  }

  onChapterComplete(ch = 1) {
    const p = this.profile;
    if (ch === 12) { p.data.chapter12Complete = true; p.data.chapter11Complete = true; p.data.labFound = true; p.data.afterlifeForm = true; p.data.omniGodForm = true; p.data.forgottenGodForm = true; } else if (ch === 11) { p.data.chapter11Complete = true; p.data.labFound = true; p.data.afterlifeForm = true; p.data.omniGodForm = true; p.data.forgottenGodForm = true; } else if (ch === 10) { p.data.chapter10Complete = true; p.data.labFound = true; p.data.afterlifeForm = true; p.data.omniGodForm = true; } else if (ch === 9) { p.data.chapter9Complete = true; p.data.labFound = true; p.data.afterlifeForm = true; p.data.omniGodForm = true; } else if (ch === 8) { p.data.chapter8Complete = true; p.data.labFound = true; p.data.afterlifeForm = true; } else if (ch === 7) { p.data.chapter7Complete = true; p.data.labFound = true; } else if (ch === 6) { p.data.chapter6Complete = true; p.data.labFound = true; } else if (ch === 5) { p.data.chapter5Complete = true; p.data.labFound = true; } else if (ch === 4) { p.data.chapter4Complete = true; p.data.labFound = true; } else if (ch === 3) { p.data.chapter3Complete = true; p.data.labFound = true; } else if (ch === 2) { p.data.chapter2Complete = true; p.data.labFound = true; } else p.data.chapter1Complete = true;
    p.save();
    this.unlock(`chapter${ch}`);
    this.mission?.go('complete');
    this.autosave(`Chapter ${ch} complete`, true);
    this.ui.endCard(ch);
  }

  // ------------------------------------------------------------------ Bryar's workshop
  openWorkshop() {
    if (this.inCombat) { this.popup('Not while fighting', 'warn'); this.audio.play('ui_deny'); return; }
    this.app.menus.workshop();
  }
  refreshStats() {
    for (const b of Object.values(this.party.bodies)) b.player.recalcStats();
    this.companion.recalcStats(this.player.level);
  }
  onUpgradeBought(id) {
    this.refreshStats();
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);
    this.audio.play('levelup', { pitch: 1.2 });
    this.unlock('upgrade');
    if (this.upgrades.maxed(id)) this.unlock('upgrade_max');
  }
  freeRoamObjective() {
    if (this.zeropoint.inside) { const Z = this.zeropoint; this.ui.objective('The Zero Point — Free Roam', 'ZERO is still now; the rifts are closed and the fire is lit at the Landing', `Keepsakes ${Z.keepsFound}/6 · something is saved below the Landing · the white door leads home`); return; }
    if (this.ascent.inside) { this.ui.objective('The Ascent — Free Roam', 'Limiters and Hollow Crowns still guard the tiers; Wren keeps the fire going at the Threshold', `Halo Fragments ${this.ascent.halosFound}/6 · the Summit is open · the beam at the Threshold leads home`); return; }
    if (this.lostsave.inside) { this.ui.objective('The Lost Save — Free Roam', 'Erasers and Attract Ghosts still haunt the town; Wren waits on the plaza bench', `Lost Tokens ${this.lostsave.tokensFound}/6 · the high score is in the arcade · the pixel door at the landing leads home`); return; }
    if (this.convergence.inside) { this.ui.objective('The Convergence — Free Roam', 'The fronts still skirmish: natives and War Variants fight each other (and you)', `Reality Shards ${this.convergence.shardsFound}/6 · a quiet seam nobody fights over · the gate at the landing leads home`); return; }
    if (this.afterlife.inside) { this.ui.objective('Gaming Afterlife — Free Roam', 'Cross the Phase Bridge, press CONTINUE, find what is hidden under the platforms', `Memory fragments ${this.afterlife.memsFound}/5 · Lost Lives ${this.afterlife.livesFound}/6 · the triangle gate at the Respawn Point leads home`); return; }
    if (this.shorts.inside) { this.ui.objective('Animated Shorts — Free Roam', 'Open boxes, buzz the wheel, hit the couch (it is fine)', `Overdue Notices ${this.shorts.noticesFound}/6 · the painted door by the title card leads home`); return; }
    if (this.spored.inside) { this.ui.objective('Spored Universe — Free Roam', 'Burn the clouds, ride the bounce caps, find the Lumen Seeds', `Lumen Seeds ${this.spored.seedsFound}/6 · Husks burned ${this.spored.husksBurned}/3 · the spore gate at the Landing leads home`); return; }
    if (this.temple.inside) { this.ui.objective('Ancient Temple — Free Roam', 'Find the hidden chambers and the Temple Relics', `Temple Relics ${this.temple.relicsFound}/6 · Hidden chambers ${this.temple.chambersFound}/4 · the gate in the Sun Court leads home`); return; }
    if (this.forgotten.inside) this.ui.objective('Forgotten Dimension — Free Roam', 'Render the drafts, replay abandoned memories, find Lost Save Files', `Lost Save Files ${this.forgotten.savesFound}/6 · Memories ${this.forgotten.memoriesViewed}/5 · the gate on the Loading Edge leads home`);
    else if (this.fractured.inside) this.ui.objective('Fractured Multiverse — Free Roam', 'Explore the islands, find Memory Shards, survive the Rewind Wraiths', `Memory Shards ${this.fractured.memoriesFound}/6 · the gate on the first island leads home`);
    else this.ui.objective('Battle City — Free Roam', 'Explore, find secrets, close Glitch Rifts', this.freeRoamNote());
  }
  freeRoamNote() {
    const n = [];
    if (!this.unlocks.maxpower) n.push('Maximum Power unlocks in Chapter 1');
    if (!this.unlocks.lab) n.push('Bryar\'s workshop opens in Chapter 2');
    if (!this.unlocks.fractured) n.push('The rift gate to the Fractured Multiverse opens after Chapter 3');
    if (!this.unlocks.forgotten) n.push('The draft gate to the Forgotten Dimension opens after Chapter 4');
    if (!this.unlocks.temple) n.push('The temple gate to the Ancient Temple opens after Chapter 5');
    if (!this.unlocks.spored) n.push('The spore gate to the Spored Universe opens after Chapter 6');
    if (!this.unlocks.shorts) n.push('The painted door to the Animated Shorts Universe opens after Chapter 7');
    if (!this.unlocks.afterlife) n.push('The triangle gate to the Gaming Afterlife opens after Chapter 8');
    if (!this.unlocks.convergence) n.push('The convergence gate on the east road opens after Chapter 9');
    if (!this.unlocks.lostsave) n.push('The pixel door on the south-west road opens after Chapter 10');
    if (!this.unlocks.ascent) n.push('The beam of light on the east road opens after Chapter 11');
    if (!this.unlocks.zeropoint) n.push('The white door on the far north-west road opens after Chapter 12');
    return n.join(' · ') || 'Press C to switch between Colton and Isaiah';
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
    this.talkCur = { t: n.dur + 0.25, who: n.who };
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
          if (o.kind === 'hp') pl.hp = Math.min(pl.maxHp, pl.hp + 30 * (this.choices.raylee === 'restore' ? 1.5 : 1));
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
        this.freeRoamObjective();
      }
      return;
    }
    if (this.inCombat || this.director.active || this.lab.inside) return;
    this.encounterT -= dt;
    if (this.encounterT > 0) return;
    if (this.zeropoint.inside) {
      // what fell into ZERO still climbs out on the rift islands (never at the Landing or on the Core)
      const Z = this.zeropoint, i = Z.islandAt(pl.pos);
      if (i < 0) { this.encounterT = 6; return; }
      const list = ['singularity', 'collapsed', 'glitchling', pl.level >= 36 ? 'collapsed' : 'glitchling'];
      for (const t of list) spawnZero(this, t, Z.spotOn(i, pl.pos, 4, 9), { encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something climbs out of the rift', 'warn');
      return;
    }
    if (this.ascent.inside) {
      // the tiers are still measured: Limiters and Hollow Crowns (never at the Threshold, on the stairs or the Summit)
      const A = this.ascent, ti = A.tierAt(pl.pos);
      if (ti < 1) { this.encounterT = 6; return; }
      const list = ['limiter', 'hollowCrown', 'glitchling', pl.level >= 34 ? 'hollowCrown' : 'glitchling'];
      for (const t of list) spawnAscent(this, t, A.spotOn(ti, pl.pos, 6, 14), { encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something is measuring you', 'warn');
      return;
    }
    if (this.lostsave.inside) {
      // the save still forgets: Erasers and Attract Ghosts (never at the landing, on the bridge or the plaza)
      const L = this.lostsave, ar = L.areaAt(pl.pos.x, pl.pos.z);
      if (!ar || ar.id === 'title' || ar.id === 'lastday' || ar.id === 'bridge' || pl.pos.y > 2) { this.encounterT = 6; return; }
      const list = ['eraser', 'eraser', 'attractGhost', pl.level >= 30 ? 'attractGhost' : 'eraser'];
      for (const t of list) spawnLost(this, t, L.spotNear(pl.pos, 6, 14), { encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something is erasing the street', 'warn');
      return;
    }
    if (this.convergence.inside) {
      // the war goes on: a front's natives and a Variant squad (and, if Prime was recruited, two friendly Variants)
      const C = this.convergence, f = C.frontAt(pl.pos.x, pl.pos.z);
      if (!f || Math.hypot(pl.pos.x - C.spot('landing').x, pl.pos.z - C.spot('landing').z) < 14) { this.encounterT = 6; return; }
      const ch9 = this.profile.data.choices?.ch9;
      for (const t of f.natives.slice(0, 2)) spawnWar(this, t, C.spotOn(f.i, pl.pos, 6, 14), { fromRift: true, encounter: true, faction: f.id });
      const squad = ch9 === 'recruit' ? ['warCaptain', 'warVariant'] : ['warVariant', 'warVariant', ch9 === 'break' ? 'warVariant' : 'splicer'];
      if (ch9 !== 'recruit') for (const t of squad) spawnWar(this, t, C.spotOn(f.i, pl.pos, 7, 16), { fromRift: true, encounter: true, faction: 'variant' });
      else for (const t of squad) { const e = spawnWar(this, t, C.spotOn(f.i, pl.pos, 3, 8), { fromRift: true }); e.team = 'hero'; e.faction = null; e.isAlly = true; e.ttl = 60; }
      this.encounter = { pos: pl.pos.clone() };
      this.popup(ch9 === 'recruit' ? 'A skirmish — your Variants are with you' : 'A skirmish breaks out', 'warn');
      return;
    }
    if (this.afterlife.inside) {
      // save data that would not stay deleted (never at the Respawn Point or on the bridges)
      const p = this.afterlife.platAt(pl.pos.x, pl.pos.z);
      if (!p || p.id === 'spawn' || p.walk || p.step || p.hidden) { this.encounterT = 6; return; }
      const list = ['respawner', 'respawner', pl.level >= 23 ? 'wisp' : 'respawner', 'wisp'];
      for (const t of list) spawnAfterlife(this, t, this.afterlife.spotOn(p.id, pl.pos, 5, 13), { fromRift: true, encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something is respawning', 'warn');
      this.audio.play('portalEnter', { pitch: 0.7 });
      return;
    }
    if (this.shorts.inside) {
      // the factory sends out wind-up bots (never on the title card); now and then a box was breathing
      const A = this.shorts.areaAt(pl.pos.x, pl.pos.z);
      if (!A || A.id === 'title') { this.encounterT = 6; return; }
      const list = ['windupBot', 'windupBot', pl.level >= 20 ? 'windupBot' : 'mimic', 'mimic'];
      for (const t of list) spawnShorts(this, t, this.shorts.spotIn(A.id, pl.pos, 6, 14), { fromRift: true, encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something is winding up', 'warn');
      this.audio.play('charge', { pitch: 1.6 });
      return;
    }
    if (this.spored.inside) {
      // things crawl out from under the caps (never in the camp or the garden once it is quiet)
      const A = this.spored.areaAt(pl.pos.x, pl.pos.z);
      if (!A || A.id === 'landing') { this.encounterT = 6; return; }
      const list = ['sporeling', 'sporeling', pl.level >= 17 ? 'capKnight' : 'sporeling', 'spitter'];
      for (const t of list) spawnSpored(this, t, this.spored.spotIn(A.id, pl.pos, 6, 14), { fromRift: true, encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Something stirs under the caps', 'warn');
      this.audio.play('rumble', { pitch: 1.3 });
      return;
    }
    if (this.temple.inside) {
      // the guardians wake again (and the floor grows hands) in the big rooms
      const R = this.temple.roomAt(pl.pos.x, pl.pos.z);
      if (!R || R.small || R.id === 'court') { this.encounterT = 6; return; }
      const list = ['guardian'];
      if (pl.level >= 14 || R.id === 'guard' || R.id === 'sanctum') list.push('guardian');
      for (const t of list) this.spawnEnemy(t, this.temple.spotIn(R.id, pl.pos, 6, 14), { fromRift: true, encounter: true });
      for (const gr of raiseGrasps(this, pl.pos.clone(), 2, { dmg: 14, life: 5, delay: 2.4 })) gr.encounter = true;
      this.encounter = { pos: pl.pos.clone() };
      this.popup('The Hand\'s last guardians stir — crack their stone!', 'warn');
      this.audio.play('rumble');
      return;
    }
    if (this.forgotten.inside) {
      // unrendered things wander in (and, in the desert, the King's old guard)
      const S = this.forgotten.slabAt(pl.pos.x, pl.pos.z);
      if (!S || S.small || S.id === 'edge' || S.id === 'camp') { this.encounterT = 6; return; }
      const list = S.id === 'desert' ? ['sandsoldier', 'sandsoldier', 'null', 'null'] : ['null', 'null', 'null', 'glitchling'];
      if (pl.level >= 10) list.push(S.id === 'desert' ? 'sandsoldier' : 'null');
      for (const t of list) this.spawnEnemy(t, this.forgotten.spotOn(S.id, pl.pos, 5, 14), { fromRift: true, encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('Unrendered things are loading in — use energy!', 'warn');
      this.audio.play('glitch');
      return;
    }
    if (this.fractured.inside) {
      // a timeline shudders: Rewind Wraiths on the island you are standing on
      const I = this.fractured.islandAt(pl.pos.x, pl.pos.z);
      if (!I || I.small || I.id === 'landing') { this.encounterT = 6; return; }
      const list = ['wraith', 'wraith', 'glitchling', 'glitchling'];
      if (pl.level >= 6) list.push('wraith', 'sentry');
      for (const t of list) this.spawnEnemy(t, this.fractured.spotOn(I.id, pl.pos, 5, 14), { fromRift: true, encounter: true });
      this.encounter = { pos: pl.pos.clone() };
      this.popup('A broken timeline shudders — Rewind Wraiths!', 'warn');
      this.audio.play('glitch');
      return;
    }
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
    this.unlocks.atomic = o.atomic !== false;
    this.unlocks.switch = o.companion !== false;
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
    this.unlocks.corrupted = !!(this.profile.data.corruptedForm || this.profile.data.chapter3Complete);
    this.unlocks.afterlifeForm = !!(this.profile.data.afterlifeForm || this.profile.data.chapter8Complete);
    this.unlocks.omnigod = !!(this.profile.data.omniGodForm || this.profile.data.chapter9Complete);
    if (o.startMax === 'omnigod' && !this.unlocks.omnigod) o.startMax = this.unlocks.afterlifeForm ? 'afterlife' : 'atomic';
    if (o.startMax === 'corrupted' && !this.unlocks.corrupted) o.startMax = 'atomic';
    if (o.startMax === 'afterlife' && !this.unlocks.afterlifeForm) o.startMax = 'atomic';
    this.unlocks.forgottenGod = !!(this.profile.data.forgottenGodForm || this.profile.data.chapter11Complete);
    if (o.startMax === 'forgottengod' && !this.unlocks.forgottenGod) o.startMax = this.unlocks.omnigod ? 'omnigod' : 'atomic';
    if (o.startMax) { pl.setForm(['maxpower', 'atomic', 'corrupted', 'afterlife', 'omnigod', 'forgottengod'].includes(o.startMax) ? o.startMax : 'maxpower'); if (pl.form === 'afterlife') pl.extraLives = this.afterlifeChoice === 'remember' ? 2 : 1; }
    this.spawnSandboxWave();
    const boss = o.boss === true ? 'ezra' : o.boss;
    if (boss === 'ezra') {
      const b = this.spawnBoss(new THREE.Vector3(0, 0, -10), 1);
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupPhase3(b); }
    } else if (boss === 'raylee') {
      // the park is Raylee's arena
      const start2 = new THREE.Vector3(72, 0, -46);
      pl.respawn(start2, Math.PI);
      this.sandboxSpawn = { pos: start2, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start2.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      const b = this.spawnRaylee(new THREE.Vector3(72, 0, -62));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupRayleePhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupRayleePhase3(b); b.setLook('light'); }
    } else if (boss === 'zero') {
      // the Zero Point island in the Fractured Multiverse
      this.fractured.restoreAll();
      this.fractured.setZone('fractured');
      this.atmo.rift = 1;
      const Z = this.fractured.centre('zero');
      const start3 = Z.clone().add(new THREE.Vector3(0, 0, 14));
      pl.respawn(start3, Math.PI);
      this.sandboxSpawn = { pos: start3, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start3.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnZero(Z.clone().add(new THREE.Vector3(0, 0, -6)));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupZeroPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupZeroPhase3(b); }
    } else if (boss === 'queen') {
      // the Queen's Garden in the Spored Universe
      this.spored.restoreAll(null);
      this.spored.setZone('spored');
      this.spored.placeNpc('gavin', 'hidden');
      const A = this.spored.arena(0);
      const start6 = new THREE.Vector3(A.x, this.spored.spot('arena').y, A.z + 15);
      pl.respawn(start6, Math.PI);
      this.sandboxSpawn = { pos: start6, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start6.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnQueen(new THREE.Vector3(A.x, start6.y, A.z - 4));
      b.startPhase1();
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupQueenPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupQueenPhase3(b); }
    } else if (boss === 'omni') {
      // the Throne of Triangles in the Gaming Afterlife
      this.afterlife.restoreAll({});
      this.afterlife.setZone('afterlife');
      const A = this.afterlife.arena(0);
      const start8 = new THREE.Vector3(A.x, this.afterlife.spot('arena').y, A.z + 14);
      pl.respawn(start8, Math.PI);
      this.sandboxSpawn = { pos: start8, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start8.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnOmni(new THREE.Vector3(A.x, start8.y, A.z - 6));
      b.startPhase1();
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupOmniPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupOmniPhase3(b); }
    } else if (boss === 'collapse') {
      // the Core of the Zero Point (the fight still moves through every universe)
      const Z = this.zeropoint;
      Z.resetState();
      Z.coreAwake = true;
      const ph = Math.max(1, Math.min(4, o.bossPhase || 1));
      const S = this.collapseStage(ph);
      this.collapseWorld(ph);
      pl.respawn(S.heroes.clone(), Math.PI);
      this.sandboxSpawn = { pos: S.heroes.clone(), yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(S.heroes.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnCollapse(S.boss.clone(), ph);
      this.beginBossFight();
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * [1, 0.75, 0.5, 0.25][ph - 1]); this.setupCollapsePhase(b, ph, { place: false }); }
      else this.setupCollapsePhase(b, 1, { place: false });
    } else if (boss === 'limit') {
      // the Summit of the Ascent
      const A = this.ascent;
      A.restoreAll();
      A.setZone('ascent');
      const R = A.arena(0);
      const start11 = new THREE.Vector3(R.x, A.summitY, R.z + 13);
      pl.respawn(start11, Math.PI);
      this.sandboxSpawn = { pos: start11, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start11.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnLimit(new THREE.Vector3(R.x, A.summitY, R.z - 6));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupLimitPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupLimitPhase3(b); }
    } else if (boss === 'player2') {
      // the Last Day plaza at the end of the Lost Save
      const L = this.lostsave;
      L.restoreAll();
      L.setZone('lostsave');
      const A = L.arena(0);
      const start10 = new THREE.Vector3(A.x, L.spot('arena').y, A.z + 13);
      pl.respawn(start10, Math.PI);
      this.sandboxSpawn = { pos: start10, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start10.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnPlayer2(new THREE.Vector3(A.x, start10.y, A.z - 6));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupPlayer2Phase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupPlayer2Phase3(b); }
    } else if (boss === 'prime') {
      // the Collision Point in the Convergence
      this.convergence.restoreAll();
      this.convergence.setZone('convergence');
      const A = this.convergence.arena(0);
      const start9 = new THREE.Vector3(A.x, this.convergence.spot('arena').y, A.z + 14);
      pl.respawn(start9, Math.PI);
      this.sandboxSpawn = { pos: start9, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start9.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnPrime(new THREE.Vector3(A.x, start9.y, A.z - 6));
      b.startPhase1();
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupPrimePhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupPrimePhase3(b); }
    } else if (boss === 'gavin' || boss === 'gavinreal') {
      // the BOX OFFICE soundstage in the Animated Shorts Universe
      this.shorts.restoreAll({ ch7: 'exile' });
      this.shorts.setZone('shorts');
      const A = this.shorts.arena(0);
      const start7 = new THREE.Vector3(A.x, this.shorts.spot('arena').y, A.z + 14);
      pl.respawn(start7, Math.PI);
      this.sandboxSpawn = { pos: start7, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start7.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnGavinBoss(new THREE.Vector3(A.x, start7.y, A.z - 6), boss === 'gavinreal' ? 'real' : 'fake');
      b.wheelCd = 6;
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupGavinPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupGavinPhase3(b); }
    } else if (boss === 'brady') {
      // the Sanctum of the Hand in the Ancient Temple
      this.temple.restoreAll();
      this.temple.setZone('temple');
      this.temple.placeNpc('brady', 'hidden');
      const A = this.temple.arena(0);
      const start5 = new THREE.Vector3(A.x, this.temple.spot('arena').y, A.z + 14);
      pl.respawn(start5, Math.PI);
      this.sandboxSpawn = { pos: start5, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start5.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnBrady(new THREE.Vector3(A.x, start5.y, A.z - 6));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupBradyPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupBradyPhase3(b); }
    } else if (boss === 'king') {
      // the Deleted Desert in the Forgotten Dimension
      this.forgotten.restoreAll();
      this.forgotten.setZone('forgotten');
      const A = this.forgotten.arena(0);
      const start4 = new THREE.Vector3(A.x, this.forgotten.slab('desert').y, A.z + 14);
      pl.respawn(start4, Math.PI);
      this.sandboxSpawn = { pos: start4, yaw: Math.PI };
      if (this.companion.enabled) this.companion.reset(start4.clone().add(new THREE.Vector3(2, 0, 1)), Math.PI);
      this.camera.yaw = Math.PI; this.camera.snap();
      this.clearActors();
      this.spawnSandboxWave();
      const b = this.spawnKing(new THREE.Vector3(A.x, start4.y, A.z - 6));
      this.beginBossFight();
      const ph = o.bossPhase || 1;
      if (ph >= 2) { b.hp = Math.ceil(b.maxHp * 0.66); this.setupKingPhase2(b); }
      if (ph >= 3) { b.hp = Math.ceil(b.maxHp * 0.33); this.setupKingPhase3(b); }
    }
    // friends earned in the story can be called in the sandbox too
    if (o.assists !== false) for (const id of this.profile.data.assists || []) this.assists.unlock(id, { quiet: true });
    if (o.echo && (ECHO_CLASSES[o.echo] || VARIANT_CLASSES[o.echo])) {
      const e = this.spawnEcho(o.echo, this.fractured.inside ? this.fractured.spotOn('zero', this.player.pos, 6, 14) : this.forgotten.inside ? this.forgotten.spotOn('desert', this.player.pos, 6, 14) : this.temple.inside ? this.temple.spotIn('sanctum', this.player.pos, 6, 14) : this.spored.inside ? this.spored.spotIn('garden', this.player.pos, 6, 14) : this.shorts.inside ? this.shorts.spotIn('stage', this.player.pos, 6, 14) : this.afterlife.inside ? this.afterlife.spotOn('throne', this.player.pos, 6, 14) : this.convergence.inside ? this.convergence.spotCore(this.player.pos, 6, 14) : this.lostsave.inside ? this.lostsave.spotArena(this.player.pos, 6, 14) : this.ascent.inside ? this.ascent.spotArena(this.player.pos, 6, 14) : this.zeropoint.inside ? this.zeropoint.spotCore(this.player.pos, 6, 14) : new THREE.Vector3(0, 0, 22));
      this.beginEliteFight(e);
    }
    if (o.playAs === 'isaiah' && this.companion.enabled) this.party.switchTo('isaiah', { quiet: true });
    this.ui.objective('Sandbox', this.fractured.inside ? 'Custom battle at the Zero Point' : this.forgotten.inside ? 'Custom battle in the Deleted Desert' : this.temple.inside ? 'Custom battle in the Sanctum of the Hand' : this.spored.inside ? 'Custom battle in the Queen\'s Garden' : this.shorts.inside ? 'Custom battle on the BOX OFFICE soundstage' : this.convergence.inside ? 'Custom battle at the Collision Point' : this.lostsave.inside ? 'Custom battle on the Last Day plaza' : this.ascent.inside ? 'Custom battle on the Summit of the Ascent' : this.zeropoint.inside ? 'Custom battle on the Core of the Zero Point' : this.afterlife.inside ? 'Custom battle on the Throne of Triangles' : 'Custom battle in Battle City Plaza', o.waves ? 'Waves repeat when cleared' : '');
  }
  spawnSandboxWave() {
    const o = this.sandbox;
    const counts = { glitchling: o.glitchling ?? 4, sentry: o.sentry ?? 1, brute: o.brute ?? 0, wraith: o.wraith ?? 0, null: o.null ?? 0, sandsoldier: o.sandsoldier ?? 0, guardian: o.guardian ?? 0, sporeling: o.sporeling ?? 0, capKnight: o.capKnight ?? 0, spitter: o.spitter ?? 0, windupBot: o.windupBot ?? 0, mimic: o.mimic ?? 0, respawner: o.respawner ?? 0, wisp: o.wisp ?? 0, warVariant: o.warVariant ?? 0, splicer: o.splicer ?? 0, eraser: o.eraser ?? 0, attractGhost: o.attractGhost ?? 0, limiter: o.limiter ?? 0, hollowCrown: o.hollowCrown ?? 0, singularity: o.singularity ?? 0, collapsed: o.collapsed ?? 0 };
    const fr = this.fractured.inside, fd = this.forgotten.inside, tp = this.temple.inside, sp = this.spored.inside, so = this.shorts.inside, af = this.afterlife.inside, cv = this.convergence.inside, ls = this.lostsave.inside, as = this.ascent.inside, zp = this.zeropoint.inside;
    for (const [type, n] of Object.entries(counts)) for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(8, 22);
      const p = fr ? this.fractured.spotOn('zero', this.player.pos, 6, 18) : fd ? this.forgotten.spotOn('desert', this.player.pos, 6, 18) : tp ? this.temple.spotIn('sanctum', this.player.pos, 6, 18) : sp ? this.spored.spotIn('garden', this.player.pos, 6, 18) : so ? this.shorts.spotIn('stage', this.player.pos, 6, 18) : af ? this.afterlife.spotOn('throne', this.player.pos, 6, 18) : cv ? this.convergence.spotCore(this.player.pos, 6, 18) : ls ? this.lostsave.spotArena(this.player.pos, 6, 18) : as ? this.ascent.spotArena(this.player.pos, 6, 18) : zp ? this.zeropoint.spotCore(this.player.pos, 6, 18) : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r - 5);
      if (type === 'spitter') spawnSpored(this, type, p, { encounter: true });
      else if (type === 'mimic') spawnShorts(this, type, p, { encounter: true });
      else if (type === 'eraser' || type === 'attractGhost') spawnLost(this, type, p, { encounter: true });
      else if (type === 'limiter' || type === 'hollowCrown') spawnAscent(this, type, p, { encounter: true });
      else if (type === 'singularity' || type === 'collapsed') spawnZero(this, type, p, { encounter: true });
      else this.spawnEnemy(type, p, { fromRift: true, encounter: true });
    }
    // Grasping Hands are not enemies that wander in: they rise under you
    if (o.grasp > 0) for (const gr of raiseGrasps(this, this.player.pos.clone(), o.grasp, { dmg: 14, life: 6, delay: 1.6 })) gr.encounter = true;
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
    if (this.inCombat || this.bossFight || this.elite?.alive) return { ok: false, why: 'Not during combat' };
    if (['c2_choice', 'c3_choice', 'c4_choice', 'c5_choice', 'c6_choice', 'c7_choice', 'c7_trust1', 'c7_footage', 'c8_choice', 'c8_mem', 'c9_choice', 'c9_capture', 'c9_barrier', 'c10_choice', 'c10_loaded'].includes(this.mission?.step)) return { ok: false, why: 'Make your choice first' };
    if (!this.player.alive) return { ok: false, why: 'Not right now' };
    return { ok: true };
  }

  snapshot() {
    const pl = this.player;
    return {
      mode: this.mode,
      chapter: this.mission?.chapter || this.chapter || 1,
      party: this.party.serialize(),
      upgrades: this.upgrades.serialize(),
      lab: this.lab.serialize(),
      fractured: this.fractured.serialize(),
      forgotten: this.forgotten.serialize(),
      temple: this.temple.serialize(),
      spored: this.spored.serialize(),
      shorts: this.shorts.serialize(),
      afterlife: this.afterlife.serialize(),
      convergence: this.convergence.serialize(),
      lostsave: this.lostsave.serialize(),
      ascent: this.ascent.serialize(),
      zeropoint: this.zeropoint.serialize(),
      assists: this.assists.serialize(),
      choices: { ...this.choices },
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
    this.choices = { ...(s.choices || {}) };
    this.upgrades.deserialize(s.upgrades);
    this.lab.deserialize(s.lab);
    if (s.lab?.zone === 'lab') this.lab.setZone('lab');
    this.fractured.deserialize(s.fractured);
    if (s.fractured?.zone === 'fractured') this.fractured.setZone('fractured');
    this.forgotten.deserialize(s.forgotten);
    if (s.forgotten?.zone === 'forgotten') this.forgotten.setZone('forgotten');
    this.temple.deserialize(s.temple);
    if (s.temple?.zone === 'temple') this.temple.setZone('temple');
    this.spored.deserialize(s.spored);
    if (s.spored?.zone === 'spored') this.spored.setZone('spored');
    this.shorts.deserialize(s.shorts);
    if (s.shorts?.zone === 'shorts') this.shorts.setZone('shorts');
    this.afterlife.deserialize(s.afterlife);
    if (s.afterlife?.zone === 'afterlife') this.afterlife.setZone('afterlife');
    this.convergence.deserialize(s.convergence);
    if (s.convergence?.zone === 'convergence') this.convergence.setZone('convergence');
    this.lostsave.deserialize(s.lostsave);
    if (s.lostsave?.zone === 'lostsave') this.lostsave.setZone('lostsave');
    this.ascent.deserialize(s.ascent);
    if (s.ascent?.zone === 'ascent') this.ascent.setZone('ascent');
    this.zeropoint.deserialize(s.zeropoint);
    if (s.zeropoint?.zone === 'zeropoint') this.zeropoint.setZone('zeropoint');
    for (const id of s.assists?.unlocked || []) this.assists.unlock(id, { quiet: true });
    if (s.assists?.sel != null) this.assists.sel = s.assists.sel;
    pl.level = s.player?.level || 1; pl.xp = s.player?.xp || 0;
    pl.recalcStats();
    this.party.syncLevels();
    this.city.deserialize(s.city);
    this.props.deserialize(s.props);
    this.secrets.deserialize(s.secrets);
    this.atmo.setTime(s.time ?? 0.93);
    this.atmo.rainTarget = this.atmo.rain = s.rain || 0;
    this.loadedPlaytime = s.playtime || 0;
    const pos = s.player?.pos ? new THREE.Vector3(...s.player.pos) : new THREE.Vector3(LANDMARKS.start.x, 0, LANDMARKS.start.z);
    pl.respawn(pos, s.player?.yaw ?? Math.PI);
    pl.hp = Math.min(pl.maxHp, s.player?.hp ?? pl.maxHp);
    pl.energy = Math.min(pl.maxEnergy, s.player?.energy ?? 100);
    pl.charge = s.player?.charge || 0; pl.ult = s.player?.ult || 0; pl.team2 = s.player?.team2 || 0;
    this.companion.reset(pos.clone().add(new THREE.Vector3(2, 0, 2)), pl.yaw);
    this.companion.recalcStats(pl.level); this.companion.hp = this.companion.maxHp;
    this.party.deserialize(s.party);
    this.camera.yaw = this.player.yaw; this.camera.snap();
    if (this.mission) this.mission.resume(s.step);
  }
}
