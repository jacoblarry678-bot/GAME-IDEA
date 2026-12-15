// Draws many people at once: every pose (walk-cycle frames and a few idle
// stances) is a baked body drawn with instancing, in a near and a far
// level of detail, each person colored by their own outfit.
import * as THREE from 'three';
import {
  bakePose, poseWalk, poseIdle, outfit, packOutfit, humanMesh, withOutfitAttributes,
  poseOperate, poseDispatch, poseCheck, poseThumbs, poseWave, poseSweep,
} from './human.js';
import { contactGeometry, contactMaterial, CONTACT_W, CONTACT_L } from './contact.js';

export const WALK_FRAMES = 16;
export const IDLE_KINDS = 4;
// staff stances (index into the 'staff' set)
export const STAFF = { OPERATE: 0, DISPATCH: 1, CHECK: 2, THUMBS: 3, WAVE: 4, SWEEP: 6 };
export const SWEEP_FRAMES = 4;
const STAFF_POSES = [
  poseOperate(), poseDispatch(), poseCheck(), poseThumbs(), poseWave(0), poseWave(1),
  ...Array.from({ length: SWEEP_FRAMES }, (_, k) => poseSweep((k / SWEEP_FRAMES) * Math.PI * 2)),
];
const NEAR = 70; // studs: closer people get the detailed body
const CONTACT_RANGE = 150; // studs: contact shadows drawn this close
const CONTACT_MAX = 2400;

const looks = new Map();
// give a seed a particular outfit (staff uniforms)
export function registerLook(seed, o) {
  const [A, B, C] = packOutfit(o);
  looks.set(seed, { o, A, B, C });
}

// A guest's outfit by seed (cached), packed for the shader.
export function lookFor(seed) {
  let l = looks.get(seed);
  if (!l) {
    const o = outfit(seed);
    const [A, B, C] = packOutfit(o);
    l = { o, A, B, C };
    looks.set(seed, l);
  }
  return l;
}

class Batch {
  constructor(scene, geo, capacity) {
    this.capacity = capacity;
    this.geo = withOutfitAttributes(geo, capacity);
    this.mesh = humanMesh(this.geo, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.a = this.geo.getAttribute('iColA');
    this.b = this.geo.getAttribute('iColB');
    this.c = this.geo.getAttribute('iColC');
    this.used = 0;
    scene.add(this.mesh);
  }
}

export class CrowdRenderer {
  constructor(scene, { walkCapacity = 160, idleCapacity = 1200, staffCapacity = 40, shadows = true } = {}) {
    this.batches = { walk: [[], []], idle: [[], []], staff: [[], []] };
    for (const lod of [0, 1]) {
      for (let f = 0; f < WALK_FRAMES; f++) {
        this.batches.walk[lod].push(new Batch(scene, bakePose(poseWalk((f / WALK_FRAMES) * Math.PI * 2), lod), walkCapacity));
      }
      for (let k = 0; k < IDLE_KINDS; k++) {
        this.batches.idle[lod].push(new Batch(scene, bakePose(poseIdle(k), lod), idleCapacity));
      }
      for (const p of STAFF_POSES) this.batches.staff[lod].push(new Batch(scene, bakePose(p, lod), staffCapacity));
    }
    this.all = Object.values(this.batches).flatMap((l) => [...l[0], ...l[1]]);
    for (const b of this.all) b.mesh.castShadow = shadows;
    // soft contact shadows under everyone's feet
    this.contact = new THREE.InstancedMesh(contactGeometry(), contactMaterial(), CONTACT_MAX);
    this.contact.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.contact.frustumCulled = false;
    this.contact.count = 0;
    this.contact.renderOrder = -1;
    this.contacts = 0;
    this.setShadows(shadows);
    scene.add(this.contact);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.cam = new THREE.Vector3();
  }

  setShadows(on) {
    for (const b of this.all) b.mesh.castShadow = on;
    // (stronger where there are no shadow maps)
    if (this.contact) this.contact.material.opacity = on ? 0.3 : 0.45;
  }

  begin(camPos) {
    this.cam.copy(camPos);
    for (const b of this.all) b.used = 0;
    this.contacts = 0;
  }

  // kind: 'walk' (frame = walk phase 0..1) or 'idle' (frame = stance)
  add(kind, frame, x, y, z, yaw, seed) {
    const near = (x - this.cam.x) ** 2 + (z - this.cam.z) ** 2 < NEAR * NEAR ? 1 : 0;
    const list = this.batches[kind][near];
    const idx = kind === 'walk' ? Math.floor(((frame % 1) + 1) % 1 * WALK_FRAMES) % WALK_FRAMES : frame % list.length;
    const b = list[idx];
    if (b.used >= b.capacity) return;
    const look = lookFor(seed);
    this.q.setFromAxisAngle(this.up, yaw);
    this.p.set(x, y, z);
    this.s.set(look.o.width, look.o.height, look.o.width);
    this.m.compose(this.p, this.q, this.s);
    const i = b.used++;
    b.mesh.setMatrixAt(i, this.m);
    b.a.array.set(look.A, i * 4);
    b.b.array.set(look.B, i * 4);
    b.c.array.set(look.C, i * 4);
    if (this.contacts < CONTACT_MAX && (x - this.cam.x) ** 2 + (z - this.cam.z) ** 2 < CONTACT_RANGE * CONTACT_RANGE) {
      this.p.y += 0.04;
      this.s.set(CONTACT_W * look.o.width * look.o.height, 1, CONTACT_L * look.o.height);
      this.m.compose(this.p, this.q, this.s);
      this.contact.setMatrixAt(this.contacts++, this.m);
    }
  }

  end() {
    this.contact.count = this.contacts;
    if (this.contacts) this.contact.instanceMatrix.needsUpdate = true;
    for (const b of this.all) {
      b.mesh.count = b.used;
      if (b.used) {
        b.mesh.instanceMatrix.needsUpdate = true;
        b.a.needsUpdate = true;
        b.b.needsUpdate = true;
        b.c.needsUpdate = true;
      }
    }
  }
}

// how far one walk cycle (two steps) carries a person, by height
export function strideLength(seed) {
  return 5.2 * lookFor(seed).o.height;
}
