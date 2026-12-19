import * as THREE from 'three';
import { Actor } from '../entities/actor.js';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { applyHit, blast, hostiles } from '../combat/combat.js';
import { rand } from '../core/util.js';

/**
 * Friend assists (Chapter 4): the friends rescued from deleted timelines can be
 * called into a fight for a few seconds, each on its own cooldown. They are
 * earned in the story (and kept in the save and the profile for free roam and
 * the sandbox); nothing here can be bought.
 *   1 Spencer — Gadget Drone: a turret drone that follows you and fires energy
 *     bolts (energy renders Nulls and draft objects).
 *   2 Paisley — Mirage: three copies of you that enemies prefer to attack; a
 *     copy that is hit bursts and stuns everything around it.
 *   3 Boadie — Ward: a dome where you are; inside it damage is cut by 80%, you
 *     heal, the King's storm cannot reach you, and it shelters from Sandfall.
 *   4 The Storm Sand King — Sandstorm (only after the alliance ending): a storm
 *     around you that grinds and slows enemies.
 *   5 Brady — Sunflare (Chapter 5, only if the Devil's Hand is destroyed): his
 *     lantern flares in a cone in front of you, stunning enemies and cracking
 *     the stone skin of temple guardians.
 *   6 Gavin — Mystery Box (Chapter 6): he lobs one of his boxes in front of
 *     you and nobody, Gavin included, knows what is inside: confetti that
 *     blasts and stuns, snacks that heal and wash off spores, a spring that
 *     throws enemies into the air, a cardboard Gavin that enemies chase, or a
 *     rubber chicken (which gives half the cooldown back).
 * Keys: 1–6 call a friend directly; X calls the selected one and Z cycles it
 * (gamepad: View calls, left-stick click cycles).
 */
export const ASSISTS = [
  { id: 'spencer', key: '1', name: 'Gadget Drone', who: 'Spencer', cd: 28, color: '#5affe0', desc: 'A turret drone follows you for 10 s and fires energy bolts (renders Nulls and drafts).' },
  { id: 'paisley', key: '2', name: 'Mirage', who: 'Paisley', cd: 35, color: '#ff9ae8', desc: 'Three copies of you draw enemy attacks for 6 s; a copy that is hit bursts and stuns.' },
  { id: 'boadie', key: '3', name: 'Ward', who: 'Boadie', cd: 40, color: '#8affb0', desc: 'A dome for 6 s: 80% less damage and healing inside; shelters from Sandfall.' },
  { id: 'king', key: '4', name: 'Sandstorm', who: 'The Storm Sand King', cd: 45, color: '#ffc860', desc: 'A sandstorm around you for 8 s that grinds and slows enemies. Alliance ending only.' },
  { id: 'brady', key: '5', name: 'Sunflare', who: 'Brady', cd: 32, color: '#ffd070', desc: 'A blinding flash in front of you: stuns enemies for 3 s and cracks guardians\' stone skin. Chapter 5, "destroy the Hand" ending only.' },
  { id: 'gavin', key: '6', name: 'Mystery Box', who: 'Gavin', cd: 30, color: '#b88aff', desc: 'A box lands in front of you. Confetti blast, snacks (heal + clear spores), a spring that launches enemies, a cardboard decoy, or… a rubber chicken (half the cooldown back).' },
];
const BY_ID = Object.fromEntries(ASSISTS.map((a) => [a.id, a]));

/** Damage from assists is credited to the friend, scaled like the heroes' own. */
class AssistSource {
  constructor(game, id, color) { this.game = game; this.id = -100 - ASSISTS.findIndex((a) => a.id === id); this.team = 'hero'; this.alive = true; this.name = BY_ID[id].who; this.hitColor = color; this.forward = new THREE.Vector3(0, 0, 1); this.pos = new THREE.Vector3(); }
  get dmgMul() { return this.game.player.dmgMul || 1; }
  get energyMul() { return 1; }
  get meleeMul() { return 1; }
}

/** One of Paisley's copies: a hero-team decoy that enemies prefer to attack. */
class Decoy extends Actor {
  constructor(game, pos, yaw, look) {
    super(game, { team: 'hero', name: 'Mirage', hp: 1, radius: 0.45, height: 1.75, poise: 1 });
    this.isDecoy = true;
    this.rig = new Rig(CHARACTER_LOOKS[look] || CHARACTER_LOOKS.colton);
    this.rig.ghostify(0xff9ae8, 0.5);
    game.scene.add(this.rig.root);
    this.pos.copy(pos); this.yaw = yaw;
    this.life = 6;
    this.src = new AssistSource(game, 'paisley', 0xff9ae8);
    this.syncRig();
  }
  receive(hit) {
    if (!this.alive) return 'immune';
    this.pop(hit?.attacker);
    return 'hit';
  }
  pop() {
    const g = this.game;
    if (!this.alive) return;
    this.alive = false;
    const c = this.center;
    this.src.pos.copy(this.pos);
    blast(g, this.src, 'hero', c, 3.6, { dmg: 22, knock: 5, poise: 60, stun: 1.6, type: 'energy', propPower: 0 });
    g.fx.burst(c, 40, 0xff9ae8, { speed: 9, size: 0.4, tri: true });
    g.fx.flash(c, 0xff9ae8, 0.6, 5, 0.3);
    g.audio.play('glitch', { at: c, pitch: 1.4, vol: 0.6 });
    g.events.emit('miragePop');
    this.removeMe = true;
  }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    this.life -= dt;
    if (this.life <= 0 && this.alive) {
      this.alive = false; this.removeMe = true;
      g.fx.burst(this.center, 14, 0xff9ae8, { speed: 4, size: 0.3, tri: true });
      return;
    }
    // copies face the nearest enemy and shimmer
    const e = hostiles(g, 'hero').reduce((best, a) => (!best || a.pos.distanceToSquared(this.pos) < best.pos.distanceToSquared(this.pos) ? a : best), null);
    if (e) this.faceTowards(e.pos.x, e.pos.z, Math.min(1, dt * 6));
    this.rig.pose(P.block(), 8);
    this.rig.update(dt);
    this.rig.ghostMat.opacity = 0.35 + 0.15 * Math.sin(g.time * 11 + this.id);
    this.syncRig();
  }
  dispose() { this.rig.dispose(); }
}

export class Assists {
  constructor(game) {
    this.g = game;
    this.unlocked = new Set();
    this.cd = {};
    this.sel = 0;
    this.drone = null;
    this.ward = null;
    this.storm = null;
    this.decoys = [];
    this.box = null;
    this.lastBox = null;
    this.uses = 0;
  }

  reset() {
    this.clearActive();
    this.unlocked = new Set();
    this.cd = {};
    this.sel = 0;
  }
  clearActive() {
    const g = this.g;
    if (this.drone) { this.drone.grp.removeFromParent(); this.drone = null; }
    if (this.ward) { this.ward.grp.removeFromParent(); this.ward.rig?.dispose(); this.ward = null; }
    if (this.storm) { this.storm.grp.removeFromParent(); this.storm = null; }
    if (this.box) { this.box.mesh.removeFromParent(); this.box = null; }
    for (const d of this.decoys) if (d.alive) { d.alive = false; d.removeMe = true; }
    this.decoys = [];
    for (const h of [g.player, g.companion]) if (h) h.wardMul = 1;
  }

  has(id) { return this.unlocked.has(id); }
  get any() { return this.unlocked.size > 0; }
  list() { return ASSISTS.filter((a) => this.unlocked.has(a.id)); }
  unlock(id, { quiet = false } = {}) {
    if (!BY_ID[id] || this.unlocked.has(id)) return;
    this.unlocked.add(id);
    this.cd[id] = 0;
    // friends stay friends: free roam (and the sandbox) offer every assist earned in a story run
    const g = this.g;
    if (g.mode && g.mode !== 'sandbox' && g.profile) {
      const P = g.profile.data;
      if (!(P.assists || []).includes(id)) { P.assists = [...(P.assists || []), id]; g.profile.save(); }
    }
    const L = this.list();
    this.sel = Math.max(0, L.findIndex((a) => a.id === id));
    if (!quiet) { this.g.popup(`Friend assist: ${BY_ID[id].who} — ${BY_ID[id].name}  [${BY_ID[id].key}]`, 'perfect'); this.g.audio.play('achievement'); }
  }
  /** Take a friend away (Chapter 7 exile, or Gavin while he is the boss). Free roam keeps its own list in the profile. */
  lock(id, { profile = false } = {}) {
    if (profile && this.g.profile) {
      const P = this.g.profile.data;
      P.assists = (P.assists || []).filter((a) => a !== id);
      this.g.profile.save();
    }
    if (!this.unlocked.has(id)) return;
    this.unlocked.delete(id);
    if (id === 'gavin' && this.box) { this.box.mesh?.parent?.remove(this.box.mesh); this.box = null; }
    const L = this.list();
    this.sel = Math.max(0, Math.min(this.sel, L.length - 1));
  }
  /** Chapter 7's re-tooled Box Press: no rubber chickens, faster recharge (in the story save that chose it, and in free roam after). */
  get rigged() {
    const g = this.g;
    if (!g.mode || g.mode === 'sandbox') return false;
    return (g.mode === 'story' ? g.choices?.ch7 : g.profile?.data?.choices?.ch7) === 'rig';
  }
  cooldown(id) {
    const rig = id === 'gavin' && this.rigged ? 0.7 : 1;
    return BY_ID[id].cd * rig * (1 - 0.12 * (this.g.upgrades?.tier('weave') || 0));
  }

  /** Why an assist cannot be called right now (or null). */
  blocked(id) {
    const g = this.g;
    if (!this.unlocked.has(id)) return 'Not unlocked';
    if (!g.mode || g.director.active || !g.player.alive || g.player.locked) return 'Not now';
    if ((this.cd[id] || 0) > 0) return 'Recharging';
    if ((id === 'spencer' && this.drone) || (id === 'boadie' && this.ward) || (id === 'king' && this.storm) || (id === 'paisley' && this.decoys.some((d) => d.alive && !d.cardboard)) || (id === 'gavin' && this.box)) return 'Already here';
    return null;
  }

  call(id) {
    const g = this.g;
    if (g.forgetting?.has('assist')) { g.popup(`You can't remember your friends' signals — ${Math.ceil(g.forgetting.t.assist)}s`, 'warn'); g.audio.play('ui_deny'); return false; }
    const why = this.blocked(id);
    if (why) { if (why === 'Recharging') { g.popup(`${BY_ID[id].who} is recharging — ${Math.ceil(this.cd[id])}s`, 'warn'); g.audio.play('ui_deny'); } return false; }
    this.cd[id] = this.cooldown(id);
    this.uses++;
    g.profile.stat('assistsCalled');
    g.events.emit('assist', id);
    if (id === 'spencer') this.spawnDrone();
    else if (id === 'paisley') this.spawnMirages();
    else if (id === 'boadie') this.spawnWard();
    else if (id === 'king') this.spawnStorm();
    else if (id === 'brady') this.sunflare();
    else if (id === 'gavin') this.throwBox();
    return true;
  }

  // ---------------------------------------------------------------- 1 · Spencer's drone
  spawnDrone() {
    const g = this.g, pl = g.player;
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x1a2a30, metalness: 0.6, roughness: 0.3, emissive: 0x3affd8, emissiveIntensity: 0.4, flatShading: true }));
    body.scale.set(1.3, 0.7, 1.3);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 20), new THREE.MeshBasicMaterial({ color: 0x5affe0 }));
    ring.rotation.x = Math.PI / 2;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.z = 0.3;
    grp.add(body, ring, eye);
    grp.position.copy(pl.pos).add(new THREE.Vector3(0, 2.6, 0));
    g.scene.add(grp);
    this.drone = { grp, ring, t: 10, fireT: 0.4, src: new AssistSource(g, 'spencer', 0x5affe0) };
    g.fx.burst(grp.position, 20, 0x5affe0, { speed: 6, size: 0.3, tri: true });
    g.audio.play('portalOpen', { pitch: 1.8, vol: 0.5 });
    g.talk([['spencer', pickLine(['Drone\'s up!', 'Covering you!', 'Turret online. Mostly.'])]]);
  }
  updateDrone(dt) {
    const g = this.g, D = this.drone, pl = g.player;
    D.t -= dt;
    const want = pl.pos.clone().add(new THREE.Vector3(Math.sin(g.time * 0.8) * 1.6, 2.6 + Math.sin(g.time * 2) * 0.2, Math.cos(g.time * 0.8) * 1.6));
    D.grp.position.lerp(want, Math.min(1, dt * 4));
    D.ring.rotation.z += dt * 8;
    const foes = hostiles(g, 'hero').filter((a) => a.pos.distanceTo(D.grp.position) < 24 && !a.isDecoy);
    const tgt = foes.sort((a, b) => a.pos.distanceToSquared(pl.pos) - b.pos.distanceToSquared(pl.pos))[0];
    if (tgt) D.grp.lookAt(tgt.center);
    D.fireT -= dt;
    if (tgt && D.fireT <= 0) {
      D.fireT = 0.55;
      const from = D.grp.position.clone();
      const dir = tgt.center.add(tgt.vel.clone().multiplyScalar(0.15)).sub(from).normalize();
      D.src.pos.copy(from);
      g.projectiles.spawn({ pos: from.addScaledVector(dir, 0.5), vel: dir.multiplyScalar(34), team: 'hero', owner: D.src, dmg: 11, radius: 0.3, size: 0.28, life: 1.5, color: 0x5affe0, knock: 1.5, parryable: false });
      g.audio.play('bolt', { at: from, pitch: 1.8, vol: 0.35, minGap: 60 });
    }
    if (D.t <= 0) { g.fx.burst(D.grp.position, 14, 0x5affe0, { speed: 4, size: 0.25, tri: true }); D.grp.removeFromParent(); this.drone = null; }
  }

  // ---------------------------------------------------------------- 2 · Paisley's mirages
  spawnMirages() {
    const g = this.g, pl = g.player;
    const look = pl.kit === 'isaiah' ? 'isaiah' : 'colton';
    for (let i = 0; i < 3; i++) {
      const a = pl.yaw + (i - 1) * 1.1 + Math.PI * 0.5 * (i - 1);
      const p = pl.pos.clone().add(new THREE.Vector3(Math.sin(a) * 3, 0, Math.cos(a) * 3));
      p.y = g.col.groundHeight(p.x, p.z, pl.pos.y + 1, 0.4);
      if (Math.abs(p.y - pl.pos.y) > 1.2) p.copy(pl.pos).add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)));
      const d = new Decoy(g, p, pl.yaw, look);
      g.actors.push(d);
      this.decoys.push(d);
      g.fx.burst(d.center, 16, 0xff9ae8, { speed: 5, size: 0.3, tri: true });
    }
    // everyone nearby looks again
    for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && a.pickTarget) a.target = null;
    g.audio.play('portalEnter', { pitch: 1.7, vol: 0.5 });
    g.talk([['paisley', pickLine(['Which one\'s you? Good question.', 'Copies out. Don\'t look at them directly.', 'They\'ll never guess.'])]]);
  }
  /** Enemies prefer a nearby copy over a hero. */
  decoyFor(pos, range = 30) {
    let best = null, bd = range * range;
    for (const d of this.decoys) { if (!d.alive) continue; const q = d.pos.distanceToSquared(pos); if (q < bd) { bd = q; best = d; } }
    return best;
  }

  // ---------------------------------------------------------------- 3 · Boadie's ward
  spawnWard() {
    const g = this.g, pl = g.player;
    const grp = new THREE.Group();
    const r = 5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7affa0, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const edge = new THREE.Mesh(new THREE.RingGeometry(r - 0.15, r, 48), new THREE.MeshBasicMaterial({ color: 0x9affc0, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.06;
    grp.add(dome, edge);
    grp.position.copy(pl.pos);
    g.scene.add(grp);
    const rig = new Rig(CHARACTER_LOOKS.boadie);
    rig.root.position.copy(pl.pos).add(new THREE.Vector3(-Math.sin(pl.yaw) * 1.4, 0, -Math.cos(pl.yaw) * 1.4));
    rig.root.rotation.y = pl.yaw;
    g.scene.add(rig.root);
    this.ward = { grp, dome, rig, pos: pl.pos.clone(), r, t: 6 };
    g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.2), 0x7affa0, 0.5, r, 0.5);
    g.audio.play('shield', { at: pl.pos });
    g.talk([['boadie', pickLine(['Ward\'s up. Stay inside.', 'Nothing gets through this.', 'Behind me. Well — inside.'])]]);
  }
  /** Is this point inside an active ward? */
  wardCovers(p) { const W = this.ward; return !!W && Math.hypot(p.x - W.pos.x, p.z - W.pos.z) < W.r && p.y - W.pos.y < W.r && p.y - W.pos.y > -2; }
  updateWard(dt) {
    const g = this.g, W = this.ward;
    W.t -= dt;
    W.dome.material.opacity = Math.min(0.18, W.t * 0.2) * (0.85 + 0.15 * Math.sin(g.time * 5));
    W.rig.pose(P.cast(), 8); W.rig.update(dt);
    for (const h of [g.player, g.companion]) {
      if (!h?.alive) continue;
      const inside = this.wardCovers(h.pos);
      h.wardMul = inside ? 0.2 : 1;
      if (inside) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.04 * dt);
    }
    if (W.t <= 0) {
      W.grp.removeFromParent(); W.rig.dispose();
      this.ward = null;
      for (const h of [g.player, g.companion]) if (h) h.wardMul = 1;
    }
  }

  // ---------------------------------------------------------------- 4 · the King's sandstorm
  spawnStorm() {
    const g = this.g, pl = g.player;
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.5, 3.5, 32, 1, true), mat);
    wall.position.y = 1.75;
    grp.add(wall);
    grp.position.copy(pl.pos);
    g.scene.add(grp);
    this.storm = { grp, wall, mat, t: 8, tick: 0, r: 7, src: new AssistSource(g, 'king', 0xffc860) };
    g.audio.play('roar', { pitch: 0.8, vol: 0.5 });
    g.talk([['king', pickLine(['The storm answers.', 'Kneel, little things.', 'Sand to sand.'])]]);
  }
  updateStorm(dt) {
    const g = this.g, S = this.storm, pl = g.player;
    S.t -= dt;
    S.grp.position.lerp(pl.pos, Math.min(1, dt * 5));
    S.wall.rotation.y += dt * 3;
    S.mat.opacity = Math.min(0.22, S.t * 0.2);
    if (Math.random() < dt * 30) { const a = Math.random() * Math.PI * 2; g.fx.trail(S.grp.position.clone().add(new THREE.Vector3(Math.cos(a) * S.r * Math.random(), rand(0.3, 3), Math.sin(a) * S.r * Math.random())), 0xd8b070, 0.5, 0.5); }
    S.tick -= dt;
    const inRange = hostiles(g, 'hero').filter((a) => !a.isDecoy && Math.hypot(a.pos.x - S.grp.position.x, a.pos.z - S.grp.position.z) < S.r);
    for (const e of inRange) { e.vel.x *= Math.exp(-5 * dt); e.vel.z *= Math.exp(-5 * dt); }
    if (S.tick <= 0) {
      S.tick = 0.5;
      S.src.pos.copy(S.grp.position);
      for (const e of inRange) applyHit(g, S.src, e, { dmg: 9, knock: 1, poise: 8, type: 'energy', flash: 0xffc860 }, new THREE.Vector3(e.pos.x - S.grp.position.x, 0, e.pos.z - S.grp.position.z).normalize());
    }
    if (S.t <= 0) { S.grp.removeFromParent(); S.wall.geometry.dispose(); S.mat.dispose(); this.storm = null; }
  }

  // ---------------------------------------------------------------- 5 · Brady's Sunflare
  sunflare() {
    const g = this.g, pl = g.player;
    const src = new AssistSource(g, 'brady', 0xffd070);
    // towards the lock target, else where the camera looks
    const yaw = pl.lockTarget?.alive ? Math.atan2(pl.lockTarget.pos.x - pl.pos.x, pl.lockTarget.pos.z - pl.pos.z) : g.camera.yaw;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    src.pos.copy(pl.pos);
    const at = pl.center.clone().addScaledVector(fwd, 1.2);
    // the cone: 14 m, about 70°
    let n = 0;
    for (const e of hostiles(g, 'hero')) {
      if (e.isDecoy) continue;
      const dx = e.pos.x - pl.pos.x, dz = e.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d > 14 + (e.radius || 0.5) || (d > 1.5 && (dx * fwd.x + dz * fwd.z) / d < 0.57)) continue;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      applyHit(g, src, e, { dmg: 18, knock: 2, poise: 200, stun: e.isBoss ? 0.6 : 3, type: 'energy', flash: 0xffd070 }, dir);
      if (e.crack && !e.cracked) e.crack('flare');
      n++;
    }
    g.fx.flash(at, 0xfff0b0, 1.4, 16, 0.35);
    for (let i = 0; i < 4; i++) g.fx.ring(at.clone().addScaledVector(fwd, i * 3), 0xffd070, 0.4, 2 + i * 1.6, 0.4 + i * 0.05, true, 0.7);
    g.fx.burst(at, 50, 0xffe090, { speed: 14, size: 0.35, dir: fwd, spread: 0.5 });
    g.audio.play('beam', { pitch: 1.4, vol: 0.7 });
    g.audio.play('perfect', { vol: 0.4 });
    g.talk([['brady', pickLine(['Eyes shut!', 'Light\'s up!', 'Hey — over here!', 'Sun\'s out.'])]]);
    if (n >= 3) g.profile.stat('sunflareMulti');
  }

  // ---------------------------------------------------------------- 6 · Gavin's Mystery Box
  throwBox() {
    const g = this.g, pl = g.player;
    const yaw = pl.lockTarget?.alive ? Math.atan2(pl.lockTarget.pos.x - pl.pos.x, pl.lockTarget.pos.z - pl.pos.z) : g.camera.yaw;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let to = pl.pos.clone().addScaledVector(fwd, 4.5);
    to.y = g.col.groundHeight(to.x, to.z, pl.pos.y + 1.5, 0.4);
    if (Math.abs(to.y - pl.pos.y) > 2) to = pl.pos.clone().addScaledVector(fwd, 1.5);
    this.boxTex ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#5a2a8a'; x.fillRect(0, 0, 32, 32); x.strokeStyle = '#9aff3a'; x.lineWidth = 3; x.strokeRect(2, 2, 28, 28); x.fillStyle = '#9aff3a'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText('?', 16, 24); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ map: this.boxTex, roughness: 0.6, emissive: 0x2a0a4a, emissiveIntensity: 0.5 }));
    const from = pl.pos.clone().add(new THREE.Vector3(0, 6, 0)).addScaledVector(fwd, -3);
    mesh.position.copy(from);
    g.scene.add(mesh);
    this.box = { mesh, from, to, t: 0, dur: 0.7, src: new AssistSource(g, 'gavin', 0xb88aff) };
    g.audio.play('dodge', { at: from, pitch: 1.5, vol: 0.5 });
    g.talk([['gavin', pickLine(['Catch!', 'Ooh, which one did I grab?', 'Mystery box! Mystery to me, too.', 'Stand back. Or don\'t. I really don\'t know.'])]]);
  }
  updateBox(dt) {
    const g = this.g, B = this.box;
    B.t += dt;
    const k = Math.min(1, B.t / B.dur);
    B.mesh.position.lerpVectors(B.from, B.to, k);
    B.mesh.position.y = B.from.y + (B.to.y + 0.4 - B.from.y) * k + Math.sin(k * Math.PI) * 2;
    B.mesh.rotation.x += dt * 9; B.mesh.rotation.z += dt * 6;
    if (k < 1) return;
    if (!B.landed) { B.landed = true; B.mesh.rotation.set(0, 0, 0); g.audio.play('land', { at: B.to, pitch: 1.6 }); g.fx.dust(B.to, 0.4); }
    // it rattles for a moment, then opens
    B.mesh.position.x = B.to.x + Math.sin(g.time * 50) * 0.04;
    if (B.t < B.dur + 0.45) return;
    this.openBox(B);
    B.mesh.removeFromParent(); B.mesh.geometry.dispose(); B.mesh.material.dispose();
    this.box = null;
  }
  openBox(B) {
    const g = this.g, pl = g.player, at = B.to.clone().setY(B.to.y + 0.6), src = B.src;
    src.pos.copy(at);
    const rigged = this.rigged;
    const opts = rigged ? ['confetti', 'confetti', 'snacks', 'spring', 'spring', 'decoy'] : ['confetti', 'confetti', 'snacks', 'spring', 'spring', 'decoy', 'chicken'];
    if (pl.hp < pl.maxHp * 0.5 || (g.spore || 0) > 50) opts.push('snacks', 'snacks');
    let r = opts[Math.floor(Math.random() * opts.length)];
    if (r === this.lastBox) r = opts[Math.floor(Math.random() * opts.length)];
    this.lastBox = r;
    g.fx.burst(at, 20, 0xb88aff, { speed: 6, size: 0.3, tri: true });
    g.audio.play('pickup', { at, pitch: 0.8 });
    const near = (rad) => hostiles(g, 'hero').filter((e) => !e.isDecoy && e.pos.distanceTo(at) < rad + (e.radius || 0.5));
    if (r === 'confetti') {
      for (const e of near(6)) applyHit(g, src, e, { dmg: 34, knock: 7, launch: 3, poise: 120, stun: e.isBoss ? 0.4 : 1.5, type: 'energy', flash: 0xff9ae8 }, new THREE.Vector3(e.pos.x - at.x, 0, e.pos.z - at.z).normalize());
      for (const c of [0xff5a8a, 0x5affe0, 0xffd04a, 0x9aff3a, 0xb88aff]) g.fx.burst(at, 22, c, { speed: 12, size: 0.3, up: 1.2, tri: true });
      g.fx.flash(at, 0xffffff, 0.6, 6, 0.3);
      g.audio.play('explosion', { at, pitch: 1.6, size: 0.5 });
      g.popup('Mystery Box: CONFETTI BOMB', 'perfect');
    } else if (r === 'snacks') {
      for (const h of [pl, g.companion]) if (h?.alive && (h === pl || h.enabled)) { h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.3); g.fx.aura(h.pos, 0.7, 0x9aff3a, 4, { h: 1.8, rise: 1.2 }); }
      pl.energy = Math.min(pl.maxEnergy ?? 100, (pl.energy ?? 0) + 25);
      g.spored?.clearSpore();
      g.audio.play('levelup', { pitch: 1.4, vol: 0.5 });
      g.popup('Mystery Box: SNACKS — healed and spores cleared', 'perfect');
    } else if (r === 'spring') {
      for (const e of near(6)) applyHit(g, src, e, { dmg: 14, knock: 2, launch: e.isBoss ? 0 : 13, poise: 200, type: 'heavy', flash: 0xb88aff }, new THREE.Vector3(e.pos.x - at.x, 0, e.pos.z - at.z).normalize());
      g.fx.ring(at.clone().setY(B.to.y + 0.1), 0xb88aff, 0.5, 6.5, 0.4);
      g.audio.play('dodge', { at, pitch: 0.4 });
      g.audio.play('land', { at, pitch: 2 });
      g.popup('Mystery Box: SPRING — boing', 'perfect');
    } else if (r === 'decoy') {
      const d = new Decoy(g, B.to.clone(), pl.yaw, 'gavin');
      d.cardboard = true; d.life = 7; d.src = src;
      d.rig.ghostMat?.color?.set(0xd8b070);
      g.actors.push(d);
      this.decoys.push(d);
      for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && a.pickTarget) a.target = null;
      g.popup('Mystery Box: CARDBOARD GAVIN — they are going for it', 'perfect');
    } else {
      this.cd.gavin = this.cooldown('gavin') * 0.5;
      g.audio.play('ui_deny', { pitch: 1.8 });
      g.fx.burst(at, 10, 0xffd04a, { speed: 3, size: 0.4 });
      g.popup('Mystery Box: …a rubber chicken (half the cooldown back)', 'info');
      g.profile.stat('rubberChickens');
    }
    g.events.emit('mysteryBox', r);
  }

  // ---------------------------------------------------------------- per frame
  update(dt, wallDt) {
    const g = this.g, inp = g.input;
    for (const id of Object.keys(this.cd)) if (this.cd[id] > 0) this.cd[id] = Math.max(0, this.cd[id] - dt);
    if (g.mode && !g.director.active && this.any) {
      ASSISTS.forEach((a, i) => { if (inp.pressed('assist' + (i + 1)) && this.has(a.id)) this.call(a.id); });
      const L = this.list();
      if (L.length) {
        this.sel = Math.min(this.sel, L.length - 1);
        if (inp.pressed('assistNext')) { this.sel = (this.sel + 1) % L.length; g.audio.play('blip', { pitch: 1.5, vol: 0.3 }); }
        if (inp.pressed('assistCall')) this.call(L[this.sel].id);
      }
    }
    if (this.drone) this.updateDrone(dt);
    if (this.ward) this.updateWard(dt);
    if (this.storm) this.updateStorm(dt);
    if (this.box) this.updateBox(dt);
    this.decoys = this.decoys.filter((d) => d.alive);
  }

  /** HUD rows. */
  rows() {
    const L = this.list();
    return L.map((a, i) => ({ id: a.id, key: a.key, name: a.name, who: a.who, color: a.color, sel: i === this.sel, cd: this.cd[a.id] || 0, max: this.cooldown(a.id), active: this.blocked(a.id) === 'Already here' }));
  }

  serialize() { return { unlocked: [...this.unlocked], sel: this.sel }; }
  deserialize(d) {
    this.reset();
    for (const id of d?.unlocked || []) this.unlock(id, { quiet: true });
    this.sel = d?.sel || 0;
  }
}

function pickLine(a) { return a[Math.floor(Math.random() * a.length)]; }
