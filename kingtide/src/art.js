// Every shape in the game, built from simple solids with painted vertices.
import * as THREE from '../vendor/three.module.min.js';
const C = new THREE.Color();
export function merge(parts) { // [geometry, colour]
  const pos = [], nor = [], col = [];
  for (let [g, c] of parts) {
    g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); C.set(c);
    const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); } for (let i = 0; i < p.length / 3; i++) col.push(C.r, C.g, C.b);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o;
}
const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
const cyl = (a, b, h, n, x = 0, y = 0, z = 0, rx = 0, rz = 0) => new THREE.CylinderGeometry(a, b, h, n).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z));
const ball = (r, x, y, z, sy = 1, d = 1) => new THREE.IcosahedronGeometry(r, d).applyMatrix4(new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));

// ---- building pieces, origin at the cell's low corner; light greys tint with the piece colour
const A = 0xffffff, B = 0xd8d8d8, D = 0xa8a8a8;
const frame = [[box(.22, 3, .26, .11, 1.5), D], [box(.22, 3, .26, 3.89, 1.5), D], [box(4, .2, .25, 2, 2.9), D]];
const planks = (x0, x1, y0, y1) => { const out = [], n = Math.max(1, Math.round((y1 - y0) / .5)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) out.push([box(x1 - x0, h - .03, .14 + (i % 2) * .03, (x0 + x1) / 2, y0 + h * (i + .5)), i % 2 ? A : B]); return out; };
export const PIECES = {
  wall: merge([...frame, ...planks(.1, 3.9, 0, 2.9), [box(4.1, .16, .2, 2, 1.45, 0, 0, 0, .55), D]]),
  door: merge([...frame, ...planks(.1, 1.2, 0, 2.9), ...planks(2.8, 3.9, 0, 2.9), ...planks(1.2, 2.8, 2.4, 2.9), [box(.14, 2.4, .28, 1.2, 1.2), D], [box(.14, 2.4, .28, 2.8, 1.2), D]]),
  window: merge([...frame, ...planks(.1, 3.9, 0, 1), ...planks(.1, 1.2, 1, 2.1), ...planks(2.8, 3.9, 1, 2.1), ...planks(.1, 3.9, 2.1, 2.9), [box(1.8, .12, .34, 2, 1), D], [box(.08, 1.1, .1, 2, 1.55), D]]),
  floor: merge([...Array(8)].map((_, i) => [box(.47, .13, 3.98, .25 + i * .5, -.075, 2), i % 2 ? A : B]).concat([[box(4, .14, .2, 2, -.18, .4), D], [box(4, .14, .2, 2, -.18, 3.6), D]])),
  // ramp rises toward -z (rot 0) around the cell centre
  ramp: merge([...Array(10)].map((_, i) => [box(3.96, .12, .52, 0, .3 * i + .1, 1.8 - i * .4, .6435), i % 2 ? A : B]).concat([[box(.16, .2, 5, -1.85, 1.38, 0, .6435), D], [box(.16, .2, 5, 1.85, 1.38, 0, .6435), D]])),
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
export function pieceMatrix(p, half, out = M) {
  const x = p.cx * 4 - half, z = p.cz * 4 - half, y = p.lv * 3;
  if (p.type === 'ramp') return out.compose(V.set(x + 2, y, z + 2), Q.setFromAxisAngle(UP, -p.rot * Math.PI / 2), ONE);
  return out.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, p.type !== 'floor' && p.rot ? -Math.PI / 2 : 0), ONE);
}
// ---- nature
export const TREE = merge([[cyl(.2, .4, 4.2, 6, 0, 2.1), 0x6e4a44], [ball(1.7, 0, 4.3, 0, .62), 0xf2f2f2], [ball(1.35, .8, 5.2, .3, .6), 0xffffff], [ball(1.15, -.7, 5.5, -.4, .6), 0xe6e6e6], [ball(.85, .05, 6.2, 0, .6), 0xffffff]]);
export const ROCK = (() => { const g = ball(1.5, 0, .75, 0, .8, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .16 * Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 3.7) ; p.setXYZ(i, p.getX(i) * k, p.getY(i) * (2 - k), p.getZ(i) * k); } return merge([[g, 0xe8e2d2]]); })();
export const TUFT = merge([[new THREE.ConeGeometry(.07, .7, 3).translate(0, .35, 0), 0xffffff], [new THREE.ConeGeometry(.06, .55, 3).rotateZ(.4).translate(-.12, .25, .05), 0xdddddd], [new THREE.ConeGeometry(.06, .5, 3).rotateZ(-.45).translate(.13, .23, -.05), 0xeeeeee]]);
// ---- loot
export const CHEST = merge([[cyl(.42, .42, 1.1, 8, 0, .42, 0, 0, Math.PI / 2), 0x9c5a3c], [cyl(.45, .45, .12, 8, -.36, .42, 0, 0, Math.PI / 2), 0xf5b83d], [cyl(.45, .45, .12, 8, .36, .42, 0, 0, Math.PI / 2), 0xf5b83d], [box(.2, .24, .1, 0, .5, .42), 0xfff0b8], [ball(.12, .5, .84, 0), 0xfff6d2]]);
export const CHEST_OPEN = merge([[box(1.1, .36, .8, 0, .18), 0x7a4630], [box(.95, .05, .65, 0, .37), 0x2e1d18]]);
export const BUOY = merge([[cyl(.25, .8, 1.3, 8, 0, .9), 0xe4472b], [cyl(.84, .7, .4, 8, 0, .25), 0xfff5e2], [cyl(.06, .06, .7, 4, 0, 1.8), 0xfff5e2], [ball(.22, 0, 2.2, 0), 0xf5b83d]]);
const S1 = 0x33494d, S2 = 0x9a6a42, S3 = 0xf5b83d, S4 = 0xd7dfd6;
export const GUN = { // muzzle along -z
  hook: merge([[cyl(.035, .04, 1.5, 6, 0, .1, -.35, Math.PI / 2), S2], [cyl(.05, .05, .2, 6, 0, .1, -1.1, Math.PI / 2), S3], [box(.05, .3, .07, 0, .22, -1.18), S4], [box(.05, .07, .22, 0, .36, -1.1), S4]]),
  carbine: merge([[box(.09, .14, .6, 0, 0, -.15), S1], [cyl(.03, .03, .55, 6, 0, .03, -.65, Math.PI / 2), S4], [box(.08, .16, .34, 0, -.04, .28), S2], [box(.07, .24, .12, 0, -.17, -.15, .2), S3]]),
  chatter: merge([[box(.11, .15, .42, 0, 0, -.1), 0x2f9c98], [cyl(.045, .045, .22, 6, 0, .02, -.42, Math.PI / 2), S1], [cyl(.13, .13, .08, 10, 0, -.14, -.16, 0, Math.PI / 2), S4], [box(.06, .16, .1, 0, -.12, .08, -.3), S2]]),
  foghorn: merge([[cyl(.05, .05, .5, 8, 0, .03, -.3, Math.PI / 2), S3], [cyl(.05, .15, .3, 10, 0, .03, -.66, Math.PI / 2), S3], [box(.1, .16, .4, 0, -.03, .14), S2], [box(.12, .1, .2, 0, -.06, -.28), S1]]),
  longglass: merge([[cyl(.025, .035, 1.1, 6, 0, .02, -.7, Math.PI / 2), S1], [box(.08, .15, .6, 0, -.03, .1), S2], [cyl(.05, .04, .4, 8, 0, .14, -.1, Math.PI / 2), S3], [box(.06, .16, .1, 0, -.14, .02), S1]]),
  mortar: merge([[cyl(.12, .14, .75, 10, 0, .04, -.3, Math.PI / 2), 0x5c7f6d], [cyl(.16, .16, .08, 10, 0, .04, -.68, Math.PI / 2), S3], [box(.08, .16, .3, 0, -.08, .18), S2]]),
};
export const ITEM = {
  light: merge([[box(.36, .22, .26, 0, .12), 0x2f9c98], [box(.3, .04, .2, 0, .25), S3]]), heavy: merge([[box(.36, .22, .26, 0, .12), 0xe4472b], [box(.3, .04, .2, 0, .25), S3]]),
  charge: merge([[ball(.2, 0, .2, 0), S1], [cyl(.05, .05, .1, 5, 0, .42), S3]]), wood: merge([[box(.7, .1, .14, 0, .06, -.1), 0xc79a63], [box(.7, .1, .14, 0, .06, .1), 0xa8794e], [box(.7, .1, .14, 0, .16, 0), 0xd9b27c]]),
  chowder: merge([[cyl(.24, .16, .22, 10, 0, .14), 0xfff5e2], [cyl(.21, .21, .03, 10, 0, .25), 0xf5b83d], [box(.05, .3, .04, .1, .35, 0, 0, 0, -.4), S4]]), patch: merge([[box(.42, .08, .42, 0, .06, 0, 0, .4), 0xf0c53a], [box(.3, .07, .3, 0, .13, 0, 0, -.2), 0x58b7c4]]),
};
export const SHELL = merge([[ball(.2, 0, 0, 0), 0x33494d], [cyl(.21, .21, .07, 8), 0xe4472b]]);

// ---- castaways: bell-shaped oilskins, round heads, wide rain hats
const COATS = [0xf0c53a, 0xe4472b, 0x2f9c98, 0xe88fa0, 0x6d7fc1, 0xf08a3c, 0x7aa35a, 0xb8c9c6, 0x9a5f86, 0x4c5f66];
const SKIN = [0xf2c9a1, 0xc98d62, 0x8a5a3e, 0x5f3d2c, 0xe5b088];
export const CLOTH = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export class Figure {
  constructor(i, player) {
    const coat = player ? COATS[0] : COATS[1 + i % (COATS.length - 1)], skin = SKIN[(i * 7) % 5], trim = i % 2 ? 0xfff5e2 : 0x33494d, hat = i % 3;
    const g = this.g = new THREE.Group(), body = [
      [cyl(.24, .47, .85, 10, 0, .82), coat], [cyl(.48, .48, .08, 10, 0, .42), trim], [box(.06, .7, .04, 0, .85, -.37, -.27), trim], [ball(.29, 0, 1.5, 0), skin],
      [ball(.045, -.1, 1.53, -.27), 0x1c2528], [ball(.045, .1, 1.53, -.27), 0x1c2528], [cyl(.27, .27, .13, 10, 0, 1.27), trim], [box(.3, .4, .18, 0, .95, .38, .25), 0x9a6a42] ];
    if (hat === 0) body.push([cyl(.27, .33, .24, 10, 0, 1.75), coat], [cyl(.34, .54, .1, 10, 0, 1.64), coat]);
    else if (hat === 1) body.push([ball(.33, 0, 1.6, .05, .95), coat], [cyl(.02, .12, .25, 6, 0, 1.98, .05), coat]);
    else body.push([cyl(.3, .31, .2, 10, 0, 1.76), trim], [ball(.1, 0, 1.93, 0), coat]);
    this.body = new THREE.Mesh(merge(body), CLOTH); this.body.castShadow = true;
    const leg = merge([[box(.17, .34, .19, 0, -.16), 0x33494d], [box(.19, .14, .3, 0, -.36, -.05), trim]]), arm = merge([[cyl(.09, .11, .55, 7, 0, -.24), coat], [ball(.1, 0, -.54, 0), skin]]);
    this.legs = [-.16, .16].map(x => { const m = new THREE.Mesh(leg, CLOTH); m.position.set(x, .44, 0); g.add(m); return m; });
    this.arms = [-.3, .3].map(x => { const m = new THREE.Mesh(arm, CLOTH); m.position.set(x, 1.15, 0); g.add(m); return m; });
    this.gun = new THREE.Mesh(GUN.hook, CLOTH); this.gun.castShadow = true; g.add(this.body, this.gun);
    const kite = new THREE.BufferGeometry(); kite.setAttribute('position', new THREE.Float32BufferAttribute([0, .5, -1.6, -2, 0, 0, 0, .5, 0, 0, .5, -1.6, 0, .5, 0, 2, 0, 0, 0, .5, 0, -2, 0, 0, 0, .2, 1.5, 0, .5, 0, 0, .2, 1.5, 2, 0, 0], 3));
    const km = new THREE.MeshLambertMaterial({ color: coat, side: THREE.DoubleSide, flatShading: true, emissive: coat, emissiveIntensity: .15 }); this.kite = new THREE.Mesh(kite, km); this.kite.position.y = 3; g.add(this.kite); this.phase = 0;
  }
  update(a, dt, t) {
    const g = this.g; g.position.set(a.x, a.y, a.z); g.rotation.y = a.yaw; const v = Math.hypot(a.vx, a.vz); this.phase += v * dt * 1.7; const s = a.onGround ? Math.sin(this.phase) * Math.min(1, v / 4) : .4;
    this.legs[0].rotation.x = s * .9; this.legs[1].rotation.x = -s * .9; this.body.position.y = Math.abs(Math.cos(this.phase)) * .05 * Math.min(1, v / 4); this.body.rotation.x = a.glide ? -.35 : -Math.min(.12, v * .014); this.body.rotation.z = Math.sin(this.phase) * .04 * Math.min(1, v / 4);
    this.kite.visible = a.glide; this.gun.visible = !a.glide && !a.using;
    const geo = GUN[a.cur ? a.slots[a.cur - 1]?.gun : 'hook'] || GUN.hook; if (this.gun.geometry !== geo) this.gun.geometry = geo;
    if (a.glide) { this.arms[0].rotation.set(0, 0, -2.8); this.arms[1].rotation.set(0, 0, 2.8); this.kite.rotation.z = Math.sin(t * 2 + a.id) * .12; }
    else if (a.using) { this.arms[0].rotation.set(1.9 + Math.sin(t * 9) * .15, 0, .5); this.arms[1].rotation.set(1.9, 0, -.5); }
    else { const p = a.pitch, sw = a.cur ? 0 : a.swing; this.arms[1].rotation.set(1.35 + p + sw * 1.2, 0, -.25); this.arms[0].rotation.set(1.35 + p + sw * 1.2, 0, .75); this.gun.position.set(.14, 1.13 + sw * .3, -.42); this.gun.rotation.set(p + sw * 1.4 - (a.reload > 0 ? .7 : 0) - (a.cur ? 0 : -.35), 0, 0); }
  }
  dispose() { this.g.traverse(o => { if (o.isMesh && o !== this.gun) o.geometry.dispose(); }); this.kite.material.dispose(); }
}
