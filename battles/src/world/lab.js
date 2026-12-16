import * as THREE from 'three';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';

/**
 * The underground facility beneath the construction site (Chapter 2). It is a
 * sealed pocket level built away from the district and reached by a freight
 * elevator: while you are down here the district boundary is widened, the city
 * is hidden and the sky lighting is swapped for dim indoor fill. Bryar runs his
 * workshop here; the Zero Point scanner needs three power switches.
 */
export const LAB = { x: 0, z: 400, w: 30, d: 34, h: 8 };
export const ELEVATOR_TOP = new THREE.Vector3(-62, 0, 62);
export const LAB_SPAWN = new THREE.Vector3(0, 0, 412);
const SWITCHES = [[12.5, 396, -Math.PI / 2], [-12.5, 404, Math.PI / 2], [9, 414.5, Math.PI]];

export class Lab {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.switches = SWITCHES.map(() => ({ on: false }));
    this.switchesActive = false;
    this.locked = false;
    this.build();
    this.buildElevatorTop();
    this.addItems();
  }

  get inside() { return this.zone === 'lab'; }
  get poweredCount() { return this.switches.filter((s) => s.on).length; }

  build() {
    const g = this.g, L = LAB, grp = this.group;
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.55, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: 0.8, metalness: 0.3 });
    const strip = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x5affc8, emissiveIntensity: 1.6 });
    const warm = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xffc070, emissiveIntensity: 1.2 });
    this.stripMat = strip;
    const box = (w, h, d, x, y, z, mat, col = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      m.castShadow = false; m.receiveShadow = true;
      grp.add(m);
      if (col) g.col.add({ minX: x - w / 2, maxX: x + w / 2, minY: y, maxY: y + h, minZ: z - d / 2, maxZ: z + d / 2, lab: true });
      return m;
    };
    const x0 = L.x, z0 = L.z, hw = L.w / 2, hd = L.d / 2;
    // floor plate with grid lines
    const floorTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#1e2126'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#2f343c'; x.lineWidth = 2; x.strokeRect(1, 1, 126, 126);
      x.fillStyle = '#262a31'; x.fillRect(8, 8, 52, 52); x.fillRect(68, 68, 52, 52);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(L.w / 4, L.d / 4); t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.w + 2, L.d + 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(x0, 0.02, z0); floor.receiveShadow = true;
    grp.add(floor);
    // walls + ceiling
    box(L.w + 2, L.h, 1, x0, 0, z0 - hd - 0.5, metal);
    box(L.w + 2, L.h, 1, x0, 0, z0 + hd + 0.5, metal);
    box(1, L.h, L.d, x0 - hw - 0.5, 0, z0, metal);
    box(1, L.h, L.d, x0 + hw + 0.5, 0, z0, metal);
    box(L.w + 2, 1, L.d + 2, x0, L.h, z0, dark);
    // pillars and ceiling light strips
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(1.4, L.h, 1.4, x0 + sx * 7, 0, z0 + sz * 6, dark);
    for (const sx of [-9, 0, 9]) box(0.4, 0.12, L.d - 4, x0 + sx, L.h - 0.12, z0, strip, false);
    for (const sz of [-hd + 0.6, hd - 0.6]) box(L.w - 2, 0.25, 0.12, x0, 1.0, z0 + sz, strip, false);
    // Bryar's workshop corner (north-west)
    this.bench = box(5, 1.0, 1.6, x0 - 9, 0, z0 - 13, metal);
    box(5, 0.08, 1.6, x0 - 9, 1.0, z0 - 13, warm, false);
    box(1.2, 2.6, 1.2, x0 - 12.5, 0, z0 - 14.2, dark); // tool rack
    box(2.6, 1.6, 0.4, x0 - 6, 1.1, z0 - 15.9, strip, false); // monitor wall
    for (let i = 0; i < 6; i++) box(0.5, 0.5, 0.5, x0 - 13 + (i % 3) * 0.6, 1.0 + Math.floor(i / 3) * 0.55, z0 - 11.6, i % 2 ? dark : metal, false);
    // crates
    box(2, 2, 2, x0 + 11, 0, z0 - 12, dark); box(1.4, 1.4, 1.4, x0 + 12.5, 0, z0 - 9.8, metal);
    box(2, 1.2, 3, x0 - 12, 0, z0 + 6, dark);
    // Zero Point scanner (north centre)
    const scan = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x14161a, emissive: 0x2a6aff, emissiveIntensity: 0.15, roughness: 0.3, metalness: 0.7 });
    this.scanMat = ringMat;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.28, 10, 40), ringMat);
    ring.position.y = 3.2;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 40), ringMat);
    ring2.position.y = 3.2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 0.8, 16), dark); base.position.y = 0.4;
    this.scanCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x2a3a6a }));
    this.scanCore.position.y = 3.2;
    scan.add(ring, ring2, base, this.scanCore);
    scan.position.set(x0, 0, z0 - 12);
    this.scanRings = [ring, ring2];
    grp.add(scan);
    g.col.add({ minX: x0 - 2, maxX: x0 + 2, minY: 0, maxY: 0.8, minZ: z0 - 14, maxZ: z0 - 10, lab: true });
    // power switches
    this.switchMeshes = SWITCHES.map(([x, z, yaw]) => {
      const s = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.3), metal); plate.position.y = 1.4;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.12), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xff3a3a, emissiveIntensity: 1.6 }));
      lamp.position.set(0, 1.7, 0.18);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.16), warm); lever.position.set(0, 1.1, 0.25); lever.rotation.x = 0.6;
      s.add(plate, lamp, lever);
      s.position.set(x0 + x, 0, z);
      s.rotation.y = yaw;
      grp.add(s);
      return { s, lamp, lever };
    });
    // elevator platform (south)
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0x3a3d44, emissive: 0x5affc8, emissiveIntensity: 0.2, metalness: 0.6, roughness: 0.4 }));
    pad.position.set(x0, 0.1, z0 + 14.5);
    grp.add(pad);
    // Bryar
    this.bryar = new Rig(CHARACTER_LOOKS.bryar);
    this.bryar.root.position.set(x0 - 9, 0, z0 - 11.4);
    this.bryar.root.rotation.y = 0.3;
    this.bryar.setGlow(1, 0x5affc8);
    grp.add(this.bryar.root);
    this.bryar.root.visible = false;
  }

  buildElevatorTop() {
    const g = this.g, p = ELEVATOR_TOP;
    const grp = new THREE.Group();
    const frame = new THREE.MeshStandardMaterial({ color: 0xc8a020, roughness: 0.6, metalness: 0.4 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.6, roughness: 0.5 }));
    deck.position.y = 0.15;
    grp.add(deck);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.5, 0.25), frame); post.position.set(sx * 1.9, 2.25, sz * 1.9); grp.add(post); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 4.2), frame); top.position.y = 4.5; grp.add(top);
    this.topLamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xff3a3a, emissiveIntensity: 1.5 }));
    this.topLamp.position.set(1.9, 3.4, 1.9);
    grp.add(this.topLamp);
    grp.position.copy(p);
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.scene.add(grp);
    this.topGroup = grp;
  }

  addItems() {
    const g = this.g, L = LAB, s = g.secrets;
    s.add({ id: 'elevatorTop', kind: 'terminal', pos: ELEVATOR_TOP.clone(), radius: 2.6, repeat: true, prompt: 'Take the freight elevator down',
      active: () => !!g.unlocks.lab && !this.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('lab') });
    s.add({ id: 'elevatorLab', kind: 'terminal', pos: new THREE.Vector3(L.x, 0, L.z + 14.5), radius: 2.4, repeat: true, prompt: 'Ride the elevator up',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'workbench', kind: 'terminal', pos: new THREE.Vector3(L.x - 9, 0, L.z - 11.6), radius: 2.8, repeat: true, prompt: 'Bryar\'s workshop — upgrades',
      active: () => this.inside && !!g.unlocks.workshop, onUse: () => g.openWorkshop() });
    SWITCHES.forEach(([x, z], i) => {
      s.add({ id: 'labSwitch' + i, kind: 'terminal', pos: new THREE.Vector3(L.x + x, 0, z), radius: 2.4, repeat: true, prompt: 'Restore power',
        active: () => this.inside && this.switchesActive && !this.switches[i].on, onUse: () => this.flip(i) });
    });
  }

  /** Fade, move both heroes, swap the zone. */
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
    g.audio.play('rumble', { dur: 1.2, vol: 0.5 });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    this.zone = to;
    const inside = to === 'lab';
    this.group.visible = inside;
    this.bryar.root.visible = inside && !!g.unlocks.workshop;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.atmo.indoor = inside ? 1 : 0;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? { x: LAB.x, z: LAB.z, r: 24 } : null;
    g.portals.closeAll?.('player');
    if (move) {
      const pl = g.player, c = g.companion;
      const p = inside ? LAB_SPAWN.clone() : ELEVATOR_TOP.clone().add(new THREE.Vector3(0, 0, 3));
      const yaw = inside ? Math.PI : Math.PI * 0.25;
      pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
      if (c.enabled) { c.pos.copy(p).add(new THREE.Vector3(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
      g.camera.yaw = yaw; g.camera.snap();
    }
    g.events.emit('zone', to);
  }

  flip(i, { silent = false } = {}) {
    const g = this.g;
    const sw = this.switches[i];
    if (sw.on) return;
    sw.on = true;
    const m = this.switchMeshes[i];
    m.lamp.material.emissive.set(0x5affc8);
    m.lever.rotation.x = -0.6;
    this.scanMat.emissiveIntensity = 0.15 + this.poweredCount * 0.6;
    if (silent) return;
    g.audio.play('portalOpen', { vol: 0.5, pitch: 1.4 });
    g.fx.burst(m.s.position.clone().setY(1.6), 20, 0x5affc8, { speed: 5, size: 0.3 });
    g.mission?.event('labSwitch');
  }

  resetState() {
    this.switches.forEach((s, i) => { s.on = false; const m = this.switchMeshes[i]; m.lamp.material.emissive.set(0xff3a3a); m.lever.rotation.x = 0.6; });
    this.switchesActive = false;
    this.scanMat.emissiveIntensity = 0.15;
    this.scanCore.material.color.set(0x2a3a6a);
    this.locked = false;
    if (this.zone !== 'city') this.setZone('city');
  }

  setPowered(on) {
    this.switches.forEach((s, i) => { s.on = on; const m = this.switchMeshes[i]; m.lamp.material.emissive.set(on ? 0x5affc8 : 0xff3a3a); m.lever.rotation.x = on ? -0.6 : 0.6; });
    this.scanMat.emissiveIntensity = on ? 2 : 0.15;
    this.scanCore.material.color.set(on ? 0xdff2ff : 0x2a3a6a);
  }

  serialize() { return { zone: this.zone, switches: this.switches.map((s) => s.on) }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    d.switches?.forEach((on, i) => { if (on && this.switches[i]) this.flip(i, { silent: true }); });
  }

  update(dt) {
    const g = this.g, t = g.time;
    this.topLamp.material.emissive.set(g.unlocks.lab ? 0x5affc8 : 0xff3a3a);
    if (!this.inside) return;
    for (const [i, r] of this.scanRings.entries()) { r.rotation.y += dt * (0.3 + this.poweredCount * 0.5) * (i ? -1 : 1); r.rotation.x = Math.sin(t * 0.3 + i) * 0.3; }
    this.scanCore.rotation.y += dt * 2;
    this.stripMat.emissiveIntensity = 1.4 + Math.sin(t * 2) * 0.2;
    this.bryar.root.visible = !!g.unlocks.workshop;
    if (this.bryar.root.visible) {
      // Bryar tinkers, and looks up when you come close
      const pl = g.player;
      const near = Math.hypot(pl.pos.x - this.bryar.root.position.x, pl.pos.z - this.bryar.root.position.z) < 6;
      this.bryar.pose(near ? P.idle(t) : P.cast(), 4);
      const want = near ? Math.atan2(pl.pos.x - this.bryar.root.position.x, pl.pos.z - this.bryar.root.position.z) : Math.PI + 0.3;
      this.bryar.root.rotation.y += Math.atan2(Math.sin(want - this.bryar.root.rotation.y), Math.cos(want - this.bryar.root.rotation.y)) * Math.min(1, dt * 4);
      this.bryar.update(dt);
    }
  }
}
