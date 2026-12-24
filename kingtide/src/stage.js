// Turns the simulated world into a scene.
import * as THREE from '../vendor/three.module.min.js';
import { GN, STEP, HALF, SIZE, clamp } from './world.js';
import * as art from './art.js';
const HORIZON = 0xf6c79a, SUN = new THREE.Vector3(-.62, .5, .45).normalize(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const TIER_COLORS = [0xcdbb95, 0x3fb8a8, 0xff5a36];

export class Stage {
  constructor(canvas, low) {
    this.low = low; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    this.camera = new THREE.PerspectiveCamera(70, 1, .1, 1500); this.quality = 1; this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1.25 : 1.75) * this.quality); this.r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  load(sim) {
    this.unload(); const sc = this.scene = new THREE.Scene(), W = sim.world; this.sim = sim; sc.fog = new THREE.Fog(HORIZON, 90, 560);
    sc.add(new THREE.HemisphereLight(0xffe9cf, 0x5d8a86, 1.75)); const L = this.sun = new THREE.DirectionalLight(0xffdca8, 2.5); L.castShadow = true; L.shadow.mapSize.set(this.low ? 1024 : 2048, this.low ? 1024 : 2048);
    const c = L.shadow.camera; c.left = c.bottom = -58; c.right = c.top = 58; c.near = 10; c.far = 320; L.shadow.bias = -.0006; L.shadow.normalBias = .06; sc.add(L, L.target);
    this.sky(); this.terrain(W); this.water(W); this.props(W); this.piecesInit(W);
    this.figures = sim.actors.map(a => { const f = new art.Figure(a.id, !a.bot); sc.add(f.g); return f; });
    this.items = new Map(); this.chests = new Map(); this.shells = new Map(); this.bits = []; this.lines = [];
    for (const it of sim.items) this.addItem(it); for (const k of W.chests) this.addChest(k);
    this.ghost = new THREE.Mesh(art.PIECES.wall, new THREE.MeshBasicMaterial({ transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide })); this.ghost.matrixAutoUpdate = false; this.ghost.visible = false; sc.add(this.ghost);
    this.bitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 400); this.bitMesh.frustumCulled = false; this.bitMesh.count = 0; this.bitMesh.setColorAt(0, C.set(0xffffff)); sc.add(this.bitMesh);
    this.lineMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, .035, 1).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: .8 }), 120); this.lineMesh.frustumCulled = false; this.lineMesh.count = 0; sc.add(this.lineMesh);
    this.flash = new THREE.PointLight(0xffc46a, 0, 14); sc.add(this.flash);
  }
  unload() { if (!this.scene) return; for (const f of this.figures) f.dispose(); this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }); this.heightTex.dispose(); }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, hz: { value: new THREE.Color(HORIZON) } },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun,hz;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);
        vec3 c=mix(hz,vec3(.72,.36,.28),smoothstep(.02,.24,h));c=mix(c,vec3(.09,.30,.36),smoothstep(.14,.62,h));
        float s=dot(n,sun);c+=vec3(1.,.55,.2)*pow(max(s,0.),18.)*.45;c=mix(c,vec3(1.,.93,.7),smoothstep(.9965,.9972,s));
        gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), m); this.dome.userData.own = 1; this.scene.add(this.dome);
    const cl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffe6cc, flatShading: true, fog: false, emissive: 0xc0705a, emissiveIntensity: .45 }), 60);
    for (let i = 0; i < 60; i++) { const g = i / 5 | 0, a = g * 2.4, d = 330 + (g % 4) * 75; M.compose(P.set(Math.cos(a) * d + (i % 5) * 20 - 40, 125 + (g % 3) * 28 + (i % 2) * 4, Math.sin(a) * d + (i % 3) * 9), Q.identity(), S.set(24 - Math.abs(i % 5 - 2) * 5, 6 + (i % 3) * 2, 14)); cl.setMatrixAt(i, M); }
    cl.frustumCulled = false; this.scene.add(cl);
  }
  terrain(W) {
    const pos = new Float32Array(GN * GN * 3), col = new Float32Array(GN * GN * 3), idx = [];
    const sand = new THREE.Color(0xeed29a), low = new THREE.Color(0x8fae5d), mid = new THREE.Color(0xc2b254), high = new THREE.Color(0xb98a6a), chalk = new THREE.Color(0xf3e9d6), dirt = new THREE.Color(0xc9a873);
    for (let j = 0, k = 0; j < GN; j++) for (let i = 0; i < GN; i++, k++) {
      const x = i * STEP - HALF, z = j * STEP - HALF, y = W.h[k]; pos.set([x, y, z], k * 3);
      const e = Math.max(Math.abs(W.h[k + 1] - y) || 0, Math.abs(W.h[k + GN] - y) || 0, Math.abs(W.h[k - 1] - y) || 0, Math.abs(W.h[k - GN] - y) || 0), n = Math.sin(x * .21) * Math.cos(z * .17) * .5 + .5;
      if (y < 1.6) C.copy(sand); else { C.copy(low).lerp(mid, clamp((y - 5) / 16 + n * .35 - .1, 0, 1)).lerp(high, clamp((y - 24) / 16, 0, 1)); for (const p of W.places) if (Math.hypot(p.x - x, p.z - z) < 22 + n * 4) C.lerp(dirt, .7); }
      if (e > .85 && y > .5) C.lerp(chalk, clamp((e - .7) * 1.4, 0, 1)); C.multiplyScalar(.93 + ((i * 7 + j * 13) % 5) * .025); col.set([C.r, C.g, C.b], k * 3);
      if (i < GN - 1 && j < GN - 1) idx.push(k, k + GN, k + 1, k + 1, k + GN, k + GN + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); m.receiveShadow = true; m.castShadow = true; m.userData.own = 1; this.scene.add(m);
    if (this.low) return; // grass tufts
    const spots = []; for (let t = 0; t < 14000 && spots.length < 5000; t++) { const x = (Math.random() - .5) * 420, z = (Math.random() - .5) * 420, y = W.height(x, z); if (y > 1.9 && Math.abs(W.height(x + .8, z) - y) < .15 && !W.places.some(p => Math.hypot(p.x - x, p.z - z) < 22)) spots.push([x, y, z]); }
    const t = new THREE.InstancedMesh(art.TUFT, art.CLOTH, spots.length); spots.forEach(([x, y, z], i) => { const s = .7 + Math.random() * .9; t.setMatrixAt(i, M.compose(P.set(x, y - .05, z), Q.setFromEuler(E.set(0, Math.random() * 6, 0)), S.set(s * 1.4, s, s * 1.4))); t.setColorAt(i, C.setHSL(.14 + Math.random() * .06, .5, .42 + Math.random() * .15)); }); t.frustumCulled = false; this.scene.add(t);
  }
  water(W) {
    const d = new Uint16Array(GN * GN); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(W.h[i]);
    const tex = this.heightTex = new THREE.DataTexture(d, GN, GN, THREE.RedFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    this.waterMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, sea: { value: 0 }, hm: { value: tex }, sun: { value: SUN }, hz: { value: new THREE.Color(HORIZON) }, eye: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 w;uniform float t,sea;uniform sampler2D hm;uniform vec3 sun,hz,eye;
        void main(){vec2 u=(w.xz+${HALF}.)/${SIZE}.;float inb=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
        float dep=mix(9.,sea-texture2D(hm,(u*${GN - 1}.+.5)/${GN}.).r,inb);
        float wv=sin(w.x*.31+t*1.1)+sin(w.z*.27-t*.9+w.x*.12)+sin((w.x+w.z)*.55+t*1.7)*.5;
        vec3 c=mix(vec3(.16,.62,.56),vec3(.02,.21,.26),smoothstep(0.,7.,dep+wv*.3));
        vec3 n=normalize(vec3(cos(w.x*.31+t*1.1)*.08+cos(w.x*1.9+w.z*.8+t*2.)*.05,1.,cos(w.z*.27-t*.9)*.08+cos(w.z*2.1-w.x*.6-t*2.3)*.05));
        vec3 v=normalize(eye-w);float fr=pow(1.-max(dot(n,v),0.),3.);c=mix(c,hz*.8,fr*.5);c+=vec3(1.,.75,.45)*pow(max(dot(reflect(-sun,n),v),0.),90.)*.9;
        float ed=dep+wv*.12;float foam=smoothstep(.55,.1,ed)+smoothstep(.12,0.,abs(fract(ed*.55-t*.16)-.5))*smoothstep(2.6,.6,ed)*.55;c=mix(c,vec3(1.,.96,.88),clamp(foam,0.,.92));
        float f=smoothstep(90.,560.,distance(eye,w));gl_FragColor=vec4(mix(c,hz,f),mix(.8,1.,max(f,smoothstep(1.,6.,dep))));\n#include <colorspace_fragment>\n}` });
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), this.waterMat); this.sea.userData.own = 1; this.scene.add(this.sea);
  }
  props(W) {
    this.propAt = new Map();
    for (const kind of ['tree', 'rock']) {
      const l = W.props.filter(p => p.kind === kind), m = new THREE.InstancedMesh(kind === 'tree' ? art.TREE : art.ROCK, art.CLOTH, l.length); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      l.forEach((p, i) => { m.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(0, p.rot, 0)), S.setScalar(p.s))); m.setColorAt(i, kind === 'rock' ? C.set(0xfff4e0) : C.set([0xd9563a, 0xe98a3e, 0xc7444c, 0xeeb04a][p.tint * 4 | 0])); this.propAt.set(p, [m, i]); if (p.dead) m.setMatrixAt(i, ZERO); }); this.scene.add(m);
    }
  }
  piecesInit(W) {
    this.pm = {}; const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    for (const t in art.PIECES) { const m = this.pm[t] = new THREE.InstancedMesh(art.PIECES[t], mat, t === 'floor' || t === 'ramp' ? 2600 : 2000); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.list = []; m.setColorAt(0, C); this.scene.add(m); }
    for (const p of W.pieces.values()) this.addPiece(p);
  }
  addPiece(p) { const m = this.pm[p.type]; if (m.count >= m.instanceMatrix.count) return; p.slot = m.count++; m.list[p.slot] = p; m.setMatrixAt(p.slot, art.pieceMatrix(p, HALF, M)); m.instanceMatrix.needsUpdate = true; this.tint(p); }
  tint(p) { const m = this.pm[p.type]; if (m.list[p.slot] !== p) return; m.setColorAt(p.slot, C.set(p.color).multiplyScalar(p.grow ? 1 : .45 + .55 * clamp(p.hp / p.max, 0, 1))); m.instanceColor.needsUpdate = true; }
  dropPiece(p) { const m = this.pm[p.type]; if (m.list[p.slot] !== p) return; const n = --m.count, q = m.list.pop(); if (q !== p) { q.slot = p.slot; m.list[q.slot] = q; m.setMatrixAt(q.slot, art.pieceMatrix(q, HALF, M)); m.instanceMatrix.needsUpdate = true; this.tint(q); } p.slot = -1;
    this.burst(p.cx * 4 - HALF + 2, p.lv * 3 + 1.4, p.cz * 4 - HALF + 2, p.color, 9, 5, .45); }
  addItem(it) {
    const g = new THREE.Group(), m = new THREE.Mesh(it.kind === 'gun' ? art.GUN[it.gun] : art.ITEM[it.kind === 'ammo' ? it.pool : it.kind], art.CLOTH); m.position.y = it.kind === 'gun' ? .55 : .2; m.scale.setScalar(it.kind === 'gun' ? 1.25 : 1.1); g.add(m);
    if (it.kind === 'gun') { const d = new THREE.Mesh(RING, RINGM[it.tier]); d.position.y = .07; g.add(d); } g.position.set(it.x, it.y, it.z); this.items.set(it, g); this.scene.add(g);
  }
  addChest(k) { if (this.chests.has(k)) return; const m = new THREE.Mesh(k.special ? art.BUOY : k.open ? art.CHEST_OPEN : art.CHEST, art.CLOTH); m.castShadow = true; m.position.set(k.x, k.y, k.z); m.rotation.y = k.rot; this.chests.set(k, m); this.scene.add(m); if (k.special) { const b = new THREE.Mesh(BEAM, BEAMM); b.position.y = 60; m.add(b); } }
  openChest(k) { const m = this.chests.get(k); if (!m) return; m.geometry = art.CHEST_OPEN; m.clear(); this.burst(k.x, k.y + .6, k.z, 0xf5b83d, 14, 4, .16); }
  burst(x, y, z, color, n, sp, size) { for (let i = 0; i < n; i++) { if (this.bits.length >= 400) this.bits.shift(); this.bits.push({ x, y, z, vx: (Math.random() - .5) * sp * 2, vy: Math.random() * sp + 1, vz: (Math.random() - .5) * sp * 2, s: size * (.5 + Math.random()), l: .5 + Math.random() * .5, c: color, r: Math.random() * 6 }); } }
  tracer(a, b) { if (this.lines.length < 120) this.lines.push({ a: new THREE.Vector3(...a), b: new THREE.Vector3(b[0], b[1], b[2]), l: .09 }); }
  update(dt, t) {
    const sim = this.sim, cam = this.camera.position;
    this.sea.position.y = sim.sea; this.waterMat.uniforms.t.value = t; this.waterMat.uniforms.sea.value = sim.sea; this.waterMat.uniforms.eye.value.copy(cam); this.dome.position.copy(cam);
    this.figures.forEach((f, i) => { const a = sim.actors[i]; f.g.visible = !a.dead && (!a.hide) && cam.distanceToSquared(f.g.position.set(a.x, a.y, a.z)) < 260 * 260; if (f.g.visible) f.update(a, dt, t); });
    for (const [it, g] of this.items) { g.visible = (it.x - cam.x) ** 2 + (it.z - cam.z) ** 2 < 8100; if (g.visible) g.children[0].rotation.y = t * 1.2 + it.id; }
    for (const [k, m] of this.chests) if (k.fall > 0 || m.fell) { m.position.y = k.y + k.fall; m.fell = k.fall > 0; }
    for (const s of sim.shells) { let m = this.shells.get(s); if (!m) { m = new THREE.Mesh(art.SHELL, art.CLOTH); this.shells.set(s, m); this.scene.add(m); } m.position.set(s.x, s.y, s.z); } for (const [s, m] of this.shells) if (s.gone) { this.scene.remove(m); this.shells.delete(s); }
    let n = 0; for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; if ((b.l -= dt) <= 0) { this.bits.splice(i, 1); continue; } b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 6; this.bitMesh.setMatrixAt(n, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.r, b.r * .7, 0)), S.set(b.s, b.s * .35, b.s * .6).multiplyScalar(Math.min(1, b.l * 3)))); this.bitMesh.setColorAt(n++, C.set(b.c)); }
    this.bitMesh.count = n; this.bitMesh.instanceMatrix.needsUpdate = true; this.bitMesh.instanceColor.needsUpdate = true;
    n = 0; for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i]; if ((l.l -= dt) <= 0) { this.lines.splice(i, 1); continue; } M.lookAt(l.a, l.b, UP); M.setPosition(l.a); M.scale(S.set(1, 1, l.a.distanceTo(l.b))); this.lineMesh.setMatrixAt(n++, M); } this.lineMesh.count = n; this.lineMesh.instanceMatrix.needsUpdate = true;
    this.flash.intensity *= Math.exp(-30 * dt);
    const f = this.focus || cam, sn = 2; this.sun.target.position.set(Math.round(f.x / sn) * sn, Math.round(f.y / sn) * sn, Math.round(f.z / sn) * sn); this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 170);
    this.r.render(this.scene, this.camera);
  }
}
const UP = new THREE.Vector3(0, 1, 0), RING = new THREE.RingGeometry(.42, .55, 20).rotateX(-Math.PI / 2), RINGM = TIER_COLORS.map(color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })), BEAM = new THREE.CylinderGeometry(.5, .5, 120, 8, 1, true), BEAMM = new THREE.MeshBasicMaterial({ color: 0xff7a4a, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false });
