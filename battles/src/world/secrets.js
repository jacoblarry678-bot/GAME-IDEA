import * as THREE from 'three';
import { LORE, SECRETS } from '../data/lore.js';
import { FLOOR_H } from './layout.js';

/**
 * Collectibles and easter eggs placed around the district: lore pages, the
 * franchise secrets, the hidden pocket dimension, the restoration terminal and
 * the story's Zero Point fragment. Each entry is an interactable the game
 * checks against the player's position.
 */
const LORE_SPOTS = {
  lore1: [16, 1.3, 93], lore2: [40, 1.3, 101], lore3: [66, 29.3, 18], lore4: [-48, 1.3, 30],
  lore5: [80, 1.3, -60], lore6: [-66, 73.3, -66], lore7: [0, 1.3, -32], lore8: [-92, 141.3, 92],
  // Chapter 2: the underground facility, the park and the construction site
  lore9: [11, 1.3, 389], lore10: [62, 1.3, -86], lore11: [-62, 1.3, 70],
  // Chapter 3: the Fractured Multiverse (zone origin x 420, island tops y 20)
  lore12: [413, 21.3, 72], lore13: [446.5, 14.3, 52.5], lore14: [341.5, 24.3, 79.5],
  // Chapter 4: the Forgotten Dimension (zone origin x -420, slab tops y 12)
  lore15: [-438, 13.3, 6], lore16: [-497, 13.3, -47.5], lore17: [-428, 13.3, -98], lore18: [-14, 17.3, -346], lore19: [22, 17.3, -476],
  // Chapter 6: the Spored Universe (zone origin x 420 z 420, floor y 10); page 21 sits on a high shelf fungus
  lore20: [386, 11.3, 450], lore21: [470, 22.3, 398],
  // Chapter 7: the Animated Shorts Universe (zone origin x -420 z 420, floor y 10)
  lore22: [-486, 11.3, 474], lore23: [-390, 11.3, 346],
  // Chapter 8: the Gaming Afterlife (zone origin x -420 z -420, platform tops y 30)
  lore24: [-372, 31.3, -380], lore25: [-437, 31.3, -529],
  // Chapter 9: the Convergence (near the landing; at the edge of the Collision Point)
  lore26: [430, 9.3, -342], lore27: [406, 9.3, -432],
  // Chapter 10: the Lost Save (zone origin x 0 z 470, floor y 0; by the camp; under the lamp on the Last Day plaza)
  lore28: [9, 1.3, 548], lore29: [10, 1.3, 365],
  lore30: [-34, 437.3, 28], lore31: [2.6, 412.3, 89.4],
  // Chapter 12: the Zero Point (zone origin x 0 z -900, floor y 60; at the north edge of the Core; at the Landing)
  lore32: [0, 61.3, -919], lore33: [-8.5, 61.3, -817],
};

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Secrets {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.items = [];
    this.found = new Set();
    this.couchHits = 0;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.build();
  }

  add(def) { this.items.push(def); if (def.mesh) this.group.add(def.mesh); return def; }

  build() {
    const g = this.game;
    // ---------- lore pages
    const pageTex = canvasTex(64, 80, (c, w, h) => {
      c.fillStyle = '#e8e4ff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#9aa0c0'; for (let y = 14; y < h - 8; y += 7) c.fillRect(8, y, w - 16 - (y % 3) * 6, 2);
      c.strokeStyle = '#3b6cff'; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 8, 22); c.lineTo(8, 22); c.closePath(); c.stroke();
    });
    for (const l of LORE) {
      const [x, y, z] = LORE_SPOTS[l.id];
      const m = new THREE.Group();
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.7), new THREE.MeshBasicMaterial({ map: pageTex, side: THREE.DoubleSide }));
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 3), new THREE.MeshBasicMaterial({ color: 0x5a8cff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      m.add(page, glow);
      m.position.set(x, y, z);
      // page 29 names the Forgotten Player: it only appears once the name is remembered
      const gate = l.id === 'lore29' ? { active: () => !!g.lostsave?.revealed, hideInactive: true } : {};
      this.add({ id: l.id, kind: 'lore', pos: m.position.clone(), radius: 1.6, auto: true, mesh: m, bob: true, onUse: () => this.collectLore(l), ...gate });
    }
    // ---------- the original portal (dormant until touched)
    {
      const p = new THREE.Group();
      const stone = new THREE.MeshStandardMaterial({ color: 0x5a5866, roughness: 0.9 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.28, 8, 24), stone);
      ring.position.y = 2.2; ring.scale.set(1, 1.25, 1);
      const base = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 1.2), stone); base.position.y = 0.2;
      const runes = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0x24305a }));
      runes.position.y = 2.2; runes.scale.set(1, 1.25, 1); runes.position.z = 0.29;
      p.add(ring, base, runes);
      p.position.set(64, 0, -80);
      p.rotation.y = Math.PI / 4;
      p.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.runes = runes;
      g.col.add({ minX: 62.6, maxX: 65.4, minZ: -81.4, maxZ: -78.6, minY: 0, maxY: 0.4 });
      this.add({ id: 'oldPortal', kind: 'secret', pos: new THREE.Vector3(64, 0, -80), radius: 3.2, prompt: 'Examine the old portal', mesh: p, onUse: () => this.activateOldPortal() });
    }
    // ---------- Fluffy's memorial
    {
      const m = new THREE.Group();
      const stone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.25), new THREE.MeshStandardMaterial({ color: 0x8a8a94, roughness: 0.7 }));
      stone.position.y = 0.4;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(128, 72, (c) => { c.fillStyle = '#2a2a33'; c.fillRect(0, 0, 128, 72); c.fillStyle = '#f0e6c8'; c.font = 'bold 18px sans-serif'; c.textAlign = 'center'; c.fillText('FLUFFY', 64, 30); c.font = '11px sans-serif'; c.fillText('never forgotten', 64, 52); }) }));
      sign.position.set(0, 0.5, 0.13);
      m.add(stone, sign);
      const flowerMat = [0xff6a9a, 0xffd04a, 0xa070ff, 0xffffff].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.2 }));
      for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), flowerMat[i % 4]); f.position.set(-0.5 + i * 0.12, 0.08, 0.35 + Math.sin(i) * 0.08); m.add(f); }
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xf0f0e0 }));
      candle.position.set(0.45, 0.1, 0.4);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
      flame.position.set(0.45, 0.25, 0.4);
      this.flame = flame;
      m.add(candle, flame);
      const light = new THREE.PointLight(0xffa040, 2, 5, 2); light.position.set(0.45, 0.5, 0.5); m.add(light);
      m.position.set(76, 0, -68); m.rotation.y = -Math.PI / 4;
      this.add({ id: 'memorial', kind: 'secret', pos: m.position.clone(), radius: 2.4, prompt: "Pay respects at Fluffy's memorial", mesh: m });
    }
    // ---------- Mason's couch (indestructible)
    {
      const m = new THREE.Group();
      const fab = new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.95 });
      const add = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fab); b.position.set(x, y, z); b.castShadow = true; m.add(b); };
      add(2.2, 0.45, 0.9, 0, 0.35, 0); add(2.2, 0.6, 0.25, 0, 0.85, -0.35); add(0.25, 0.55, 0.9, -1.1, 0.6, 0); add(0.25, 0.55, 0.9, 1.1, 0.6, 0);
      add(0.95, 0.15, 0.7, -0.5, 0.65, 0.05); add(0.95, 0.15, 0.7, 0.5, 0.65, 0.05);
      m.position.set(-24, 0, 87.4);
      g.col.add({ minX: -25.25, maxX: -22.75, minZ: 86.9, maxZ: 87.9, minY: 0, maxY: 0.8 });
      this.couch = m;
      this.add({ id: 'couch', kind: 'secret', pos: m.position.clone(), radius: 2.6, prompt: 'Examine the couch', mesh: m, noAuto: true });
    }
    // ---------- Brady's flashlight
    {
      const m = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x222226, metalness: 0.6, roughness: 0.4 }));
      body.rotation.z = Math.PI / 2;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
      lens.position.x = 0.205; lens.rotation.y = Math.PI / 2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cone.rotation.z = Math.PI / 2; cone.position.x = 3.2;
      m.add(body, lens, cone);
      m.position.set(-70, 0.12, 62); m.rotation.y = 2.4;
      this.add({ id: 'flashlight', kind: 'secret', pos: m.position.clone(), radius: 2, prompt: "Pick up the flashlight", mesh: m });
    }
    // ---------- Bryar's invoices
    {
      const m = new THREE.Group();
      const pm = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.9 });
      const red = new THREE.MeshStandardMaterial({ color: 0xd03030 });
      for (let i = 0; i < 10; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.4), i === 9 ? red : pm); p.position.set(Math.sin(i) * 0.03, 0.02 + i * 0.022, Math.cos(i * 2) * 0.03); p.rotation.y = i * 0.2; m.add(p); }
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.005, 0.4), pm); p.position.set(Math.cos(i * 1.7) * 1.2, 0.01, Math.sin(i * 2.3) * 1.2); p.rotation.y = i; m.add(p); }
      m.position.set(40, 0, 62);
      this.add({ id: 'invoices', kind: 'secret', pos: m.position.clone(), radius: 2.2, prompt: 'Read the invoices', mesh: m });
    }
    // ---------- Ezra's Cube (tallest tower roof)
    {
      const m = new THREE.Group();
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x14101c, metalness: 0.8, roughness: 0.2, emissive: 0x2a0a40, emissiveIntensity: 0.5 }));
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: 0xc080ff }));
      cube.add(edges);
      cube.position.y = 1.4;
      m.add(cube);
      this.cube = cube;
      m.position.set(-72, 72, -72);
      this.add({ id: 'cube', kind: 'secret', pos: m.position.clone(), radius: 2.6, prompt: 'Look at the cube', mesh: m, requireTop: 'tower' });
    }
    // ---------- Origins S2 archive (west anchor building roof)
    {
      const m = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.6), new THREE.MeshStandardMaterial({ color: 0x1c1f2a, metalness: 0.5, roughness: 0.5 }));
      box.position.y = 0.6;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), new THREE.MeshBasicMaterial({ map: canvasTex(128, 72, (c) => { c.fillStyle = '#05080f'; c.fillRect(0, 0, 128, 72); c.fillStyle = '#5aa8ff'; c.font = 'bold 13px monospace'; c.fillText('ORIGINS S2', 10, 26); c.fillStyle = '#9b6cff'; c.fillText('/CONCEPTS', 10, 46); c.fillStyle = '#ff4f6e'; c.fillText('[LOCKED]', 10, 64); }) }));
      screen.position.set(0, 0.9, 0.31);
      m.add(box, screen);
      const roof = g.city.roofOf('anchorW');
      m.position.set(roof.x - 4, roof.y, roof.z - 4);
      this.add({ id: 'archive', kind: 'secret', pos: m.position.clone(), radius: 2.2, prompt: 'Open the archive', mesh: m, requireTop: 'anchorW' });
    }
    // ---------- Gavin's billboard (allegiance flips when you look away)
    {
      const m = new THREE.Group();
      const post = new THREE.MeshStandardMaterial({ color: 0x2a2d35, metalness: 0.5 });
      for (const x of [-2.2, 2.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 0.2), post); p.position.set(x, 2.5, 0); m.add(p); }
      this.gavinTex = [['GAVIN ♥ HEROES', '#3b82ff'], ['GAVIN ♥ VILLAINS', '#ff3a5a'], ['GAVIN ♥ WHOEVER WINS', '#ffd04a']].map(([t, col]) => canvasTex(512, 160, (c) => { c.fillStyle = '#101218'; c.fillRect(0, 0, 512, 160); c.fillStyle = col; c.font = 'bold 54px sans-serif'; c.textAlign = 'center'; c.fillText(t, 256, 100); c.strokeStyle = col; c.lineWidth = 6; c.strokeRect(10, 10, 492, 140); }));
      this.gavinMat = new THREE.MeshBasicMaterial({ map: this.gavinTex[0] });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.6), this.gavinMat);
      board.position.y = 4.4;
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.7, 0.1), post); back.position.set(0, 4.4, -0.07);
      m.add(board, back);
      m.position.set(-34, 0, 34); m.rotation.y = (3 * Math.PI) / 4;
      this.gavinIdx = 0; this.gavinFlips = 0;
      this.gavin = m;
      g.col.add({ minX: -34.6, maxX: -33.4, minZ: 33.4, maxZ: 34.6, minY: 0, maxY: 3.5 });
      this.add({ id: 'gavin', kind: 'secret', pos: m.position.clone(), radius: 4, prompt: 'Read the billboard', mesh: m });
    }
    // ---------- Gaming Afterlife triangle (construction site roof)
    {
      const m = new THREE.Group();
      const tri = new THREE.Mesh(new THREE.CircleGeometry(0.8, 3), new THREE.MeshBasicMaterial({ color: 0x38b6ff, side: THREE.DoubleSide }));
      tri.rotation.z = Math.PI / 2;
      tri.position.y = 1.4;
      m.add(tri);
      this.afterTri = tri;
      const roof = g.city.roofOf('site2');
      m.position.set(roof.x, roof.y, roof.z);
      this.add({ id: 'afterlife', kind: 'secret', pos: m.position.clone(), radius: 2.2, prompt: 'Touch the triangle', mesh: m, requireTop: 'site2' });
    }
    // ---------- Pocket dimension (Jluws & Chaos) — hidden portal behind the construction site
    {
      const P = new THREE.Vector3(-92, 138, 92);
      const m = new THREE.Group();
      const plat = new THREE.Mesh(new THREE.BoxGeometry(16, 2, 16), new THREE.MeshStandardMaterial({ color: 0x1a1426, roughness: 0.5, emissive: 0x200a3a, emissiveIntensity: 0.6 }));
      plat.position.y = -1;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(512, 512, (c) => {
        c.clearRect(0, 0, 512, 512);
        c.font = 'bold 64px sans-serif'; c.textAlign = 'center';
        for (let i = 0; i < 3; i++) {
          c.fillStyle = 'rgba(80,200,255,0.8)'; c.fillText('JLUWS', 256, 160 + i * 18);
          c.fillStyle = 'rgba(255,80,160,0.8)'; c.fillText('CHAOS', 256, 360 + i * 18);
        }
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 8;
        c.beginPath(); c.moveTo(90, 140); c.lineTo(420, 170); c.moveTo(90, 345); c.lineTo(420, 380); c.stroke();
      }) }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02;
      m.add(plat, floor);
      for (let i = 0; i < 14; i++) {
        const t = new THREE.Mesh(new THREE.CircleGeometry(0.6 + Math.random(), 3), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x50c8ff : 0xff50a0, side: THREE.DoubleSide }));
        const a = (i / 14) * Math.PI * 2;
        t.position.set(Math.cos(a) * 13, Math.sin(i) * 4 + 2, Math.sin(a) * 13);
        t.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        m.add(t);
      }
      m.position.copy(P);
      this.pocket = m;
      g.col.add({ minX: P.x - 8, maxX: P.x + 8, minZ: P.z - 8, maxZ: P.z + 8, minY: P.y - 2, maxY: P.y });
      this.add({ id: 'pocket', kind: 'secret', pos: P.clone(), radius: 6, auto: true, mesh: m, silent: true });
    }
    // ---------- Zero Point restoration terminal (south plaza entrance)
    {
      const m = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x1a1d28, metalness: 0.6, roughness: 0.4 }));
      body.position.y = 0.7;
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: 0x5aa8ff }));
      top.position.y = 1.9;
      this.termTop = top;
      m.add(body, top);
      m.position.set(-5, 0, 46);
      g.col.add({ minX: -5.6, maxX: -4.4, minZ: 45.4, maxZ: 46.6, minY: 0, maxY: 1.4 });
      this.add({ id: 'terminal', kind: 'terminal', pos: m.position.clone(), radius: 2.6, prompt: 'Restore the district (Zero Point terminal)', mesh: m, repeat: true, onUse: () => g.restoreDistrict() });
    }
  }

  // ------------------------------------------------------------------ story fragment
  placeFragment(pos) {
    const m = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0xdff2ff }));
    core.scale.set(0.8, 1.4, 0.8);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 3), new THREE.MeshBasicMaterial({ color: 0x5aa8ff, side: THREE.DoubleSide }));
    m.add(core, halo);
    m.position.copy(pos).setY(pos.y + 1.3);
    const light = new THREE.PointLight(0x7fc8ff, 8, 12, 2); m.add(light);
    this.fragment = this.add({ id: 'fragment', kind: 'story', pos: pos.clone(), radius: 2.2, auto: true, mesh: m, bob: true, bobOff: 1.3, onUse: () => this.game.mission?.event('fragment') });
    return this.fragment;
  }
  removeFragment() {
    if (!this.fragment) return;
    this.group.remove(this.fragment.mesh);
    this.items = this.items.filter((i) => i !== this.fragment);
    this.fragment = null;
  }

  // ------------------------------------------------------------------ interactions
  collectLore(l) {
    const g = this.game;
    g.audio.play('pickup');
    g.profile.addLore(l.id);
    g.ui.toast(`Lore page found: ${l.title}`, 'lore');
    g.ui.showLore(l);
    const all = LORE.every((x) => this.found.has(x.id));
    if (all) g.unlock('secret_lore');
  }

  activateOldPortal() {
    const g = this.game;
    if (this.oldPortalOn) return;
    this.oldPortalOn = true;
    this.runes.material.color.set(0x5aa8ff);
    const a = new THREE.Vector3(64, 0.4, -80), b = new THREE.Vector3(-70, 72, -68);
    g.portals.open(a, Math.PI / 4, b, Math.PI, { life: Infinity, owner: 'world', colA: 0x3a2a10, colB: 0xffc860 });
    g.popup('The old portal wakes up…');
  }

  use(it) {
    const g = this.game;
    const s = SECRETS[it.id];
    // a couple of secrets need more than a look
    if (it.id === 'couch') { g.ui.showSecret(s); if (this.couchHits >= 10) g.unlock(s.ach); return; }
    if (it.id === 'gavin' && this.gavinFlips < 1) { g.popup('GAVIN ♥ ' + ['HEROES', 'VILLAINS', 'WHOEVER WINS'][this.gavinIdx] + '… for now.'); return; }
    if (!it.repeat) this.found.add(it.id);
    if (it.onUse) it.onUse(it);
    if (s) {
      g.ui.showSecret(s);
      g.unlock(s.ach);
      g.audio.play('achievement');
    }
  }

  /** Nearest usable interactable for the HUD prompt; auto items trigger on touch. */
  update(dt) {
    const g = this.game, pl = g.player;
    let best = null, bd = Infinity;
    const t = g.time;
    for (const it of this.items) {
      if (it.hideInactive && it.mesh) it.mesh.visible = it.active() && !this.found.has(it.id);
      if (it.active && !it.active()) continue;
      if (it.requireTop) {
        // rooftop secrets go with their roof if the building is brought down
        const b = g.city.byName[it.requireTop];
        const ok = !b || b.top * FLOOR_H >= it.pos.y - 0.6;
        if (it.mesh) it.mesh.visible = ok;
        if (!ok) continue;
      }
      if (it.kind === 'story') {
        // the fragment drops with the roof if the tower is brought down under it
        const gy = g.col.groundHeight(it.pos.x, it.pos.z, it.pos.y + 0.5, 0.3);
        if (gy < it.pos.y - 0.05) it.pos.y = Math.max(gy, it.pos.y - dt * 14);
      }
      if (it.bob && it.mesh) { it.mesh.position.y = it.pos.y + (it.bobOff || 0) + Math.sin(t * 2 + it.pos.x) * 0.15; it.mesh.rotation.y += dt * 1.5; }
      if (!it.repeat && this.found.has(it.id)) continue;
      if (!pl.alive) continue;
      const d = Math.hypot(pl.pos.x - it.pos.x, pl.pos.z - it.pos.z);
      const dy = Math.abs(pl.pos.y - it.pos.y);
      if (d > it.radius || dy > (it.kind === 'secret' && it.id === 'pocket' ? 4 : 3)) continue;
      if (it.auto) { this.use(it); if (it.mesh && it.kind !== 'secret') it.mesh.visible = false; continue; }
      if (d < bd) { bd = d; best = it; }
    }
    this.prompt = best;
    if (best && g.input.pressed('interact')) this.use(best);
    // animations
    if (this.cube) { this.cube.rotation.x += dt * 0.4; this.cube.rotation.y += dt * 0.6; this.cube.position.y = 1.4 + Math.sin(t * 1.3) * 0.15; }
    if (this.afterTri) this.afterTri.rotation.y += dt;
    if (this.termTop) { this.termTop.rotation.y += dt * 1.4; this.termTop.position.y = 1.9 + Math.sin(t * 2) * 0.1; }
    if (this.flame) this.flame.scale.setScalar(0.85 + Math.sin(t * 13) * 0.15);
    // Gavin's billboard changes whenever it's out of view
    if (this.gavin) {
      const cam = g.engine.camera;
      const toB = this.gavin.position.clone().setY(4).sub(cam.position);
      const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
      const visible = toB.normalize().dot(fwd) > 0.55;
      if (!visible && this._gavinSeen) {
        this._gavinSeen = false;
        this.gavinIdx = (this.gavinIdx + 1 + Math.floor(Math.random() * 2)) % 3;
        this.gavinMat.map = this.gavinTex[this.gavinIdx];
        this.gavinFlips++;
      }
      if (visible && toB.length() < 60) this._gavinSeen = true;
    }
  }

  /** Called on every damage sphere: the couch shrugs it all off. */
  onAreaDamage(p, r) {
    if (!this.couch) return;
    const c = this.couch.position;
    if (Math.hypot(p.x - c.x, p.z - c.z) > r + 1.4 || Math.abs(p.y - c.y) > r + 2) return;
    const g = this.game;
    this.couchHits++;
    g.fx.burst(c.clone().setY(0.8), 6, 0xffffff, { speed: 3, size: 0.2 });
    if (this.couchHits === 3) g.popup('The couch is unharmed.');
    if (this.couchHits === 10) { g.popup('The couch remains. It will always remain.'); g.unlock('secret_couch'); }
  }

  serialize() { return { found: [...this.found], couch: this.couchHits, oldPortal: !!this.oldPortalOn }; }
  deserialize(d) {
    this.found = new Set(d?.found || []);
    this.couchHits = d?.couch || 0;
    for (const it of this.items) if ((it.kind === 'lore' || it.kind === 'memory') && it.mesh) it.mesh.visible = !this.found.has(it.id);
    if (d?.oldPortal) { this.found.delete('oldPortal'); this.activateOldPortal(); this.found.add('oldPortal'); }
  }
  reset() {
    this.found = new Set(); this.couchHits = 0; this.oldPortalOn = false;
    this.runes?.material.color.set(0x24305a);
    for (const it of this.items) if (it.mesh) it.mesh.visible = true;
    this.removeFragment();
  }
}
