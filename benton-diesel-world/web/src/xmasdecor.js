// Benton Holidays out in the newer parts of the resort (christmas.js
// decorates the main park): Natural Kingdom, Fiesta Plaza and the Lower Lot.
//   Natural Kingdom: wreaths and a garland on the gate, strands of lights
//     across Kingdom Walk and wreaths on its lamps, bulbs round the Sunstone's
//     pool and up its arch, lights along the Kingdom Bridge, trees at every
//     land's plaza, and trees, presents, candy canes and snowmen along the
//     paths.
//   Fiesta Plaza: luminarias lining the Fiesta Trail, poinsettias round the
//     fountain, star piñatas, and a tree in the plaza.
//   The Lower Lot: strands of lights across the avenue, trees of lights
//     along it, and a giant tree of lights in Neon District.
import { helpers } from './wolverine.js';
import { decorKit } from './christmas.js';
import { HUB } from './naturalkingdom.js';
import { FLOOR } from './lowerlot.js';

const G = 0.1;
const RED = 0xc8102e, GREEN = 0x1e5a2a, GOLD = 0xf0c040, WHITE = 0xf4f4f0;
const RZ = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];

export function buildXmasDecor(data) {
  const { add, box } = helpers(data);
  const lights = data.xmasLights || (data.xmasLights = []);
  const kit = decorKit(add, box, lights);
  const hidden = new Set(data.hidden || []);
  const made = { nk: 0, fiesta: 0, lot: 0 };

  // ---- what's standing in an area: boxes of every part, and a check that
  // a circle at (x, z) on the ground at `base` is clear up to `h`
  const area = (x0, z0, x1, z1) => {
    const boxes = [];
    data.static.forEach((p, i) => {
      if (hidden.has(i) || p[4] < x0 - 60 || p[4] > x1 + 60 || p[6] < z0 - 60 || p[6] > z1 + 60) return;
      const ex = (Math.abs(p[7]) * p[1] + Math.abs(p[8]) * p[2] + Math.abs(p[9]) * p[3]) / 2;
      const ey = (Math.abs(p[10]) * p[1] + Math.abs(p[11]) * p[2] + Math.abs(p[12]) * p[3]) / 2;
      const ez = (Math.abs(p[13]) * p[1] + Math.abs(p[14]) * p[2] + Math.abs(p[15]) * p[3]) / 2;
      boxes.push([p[4] - ex, p[4] + ex, p[5] - ey, p[5] + ey, p[6] - ez, p[6] + ez]);
    });
    const queues = [];
    for (const r of data.rides) {
      const q = r.queue?.points;
      if (q) for (let k = 0; k + 3 < q.length; k += 2) if (q[k] > x0 - 60 && q[k] < x1 + 60 && q[k + 1] > z0 - 60 && q[k + 1] < z1 + 60) queues.push([q[k], q[k + 1], q[k + 2], q[k + 3]]);
    }
    const tracks = [];
    for (const r of data.rides) if (r.track) for (let i = 0; i < r.track.pos.length; i += 6) {
      const x = r.track.pos[i], z = r.track.pos[i + 2];
      if (x > x0 - 30 && x < x1 + 30 && z > z0 - 30 && z < z1 + 30) tracks.push([x, r.track.pos[i + 1], z]);
    }
    const segDist = (x, z, [ax, az, bx, bz]) => {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      return Math.hypot(x - ax - dx * t, z - az - dz * t);
    };
    const placed = [];
    const clear = (x, z, r, base = 0, h = 8) => {
      for (const b of boxes) {
        if (b[3] < base + 0.5 || b[2] > base + h) continue; // (the ground, or overhead)
        if (b[0] < x + r && b[1] > x - r && b[4] < z + r && b[5] > z - r) return false;
      }
      for (const q of queues) if (segDist(x, z, q) < r + 2) return false;
      for (const [tx, ty, tz] of tracks) if (Math.hypot(tx - x, tz - z) < r + 4 && ty < base + h + 5) return false;
      for (const t of data.trees || []) if (Math.abs(t.pos[0] - x) < r + 3 && Math.abs(t.pos[2] - z) < r + 3) return false;
      for (const [px, pz, pr] of placed) if (Math.hypot(px - x, pz - z) < r + pr + 1) return false;
      return true;
    };
    clear.mark = (x, z, r) => placed.push([x, z, r]);
    return clear;
  };

  // ---- festive things beside paths: every so often, alternating sides,
  // just past the path's edge
  const along = (clear, lines, { base = 0, every = 26, items }) => {
    let k = 0, n = 0;
    for (const [[ax, az], [bx, bz], half] of lines) {
      const len = Math.hypot(bx - ax, bz - az);
      const dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz, nz = dx;
      for (let t = 8; t < len - 6; t += every) {
        const side = (Math.round(t / every) + k) % 2 ? 1 : -1;
        for (let s = half + 2.5; s <= half + 7; s += 1.5) {
          const px = ax + dx * t + nx * side * s, pz = az + dz * t + nz * side * s;
          const item = items[k % items.length];
          if (!clear(px, pz, item.r, base, item.h)) continue;
          const yawIn = Math.atan2(nx * side, nz * side); // (away from the path; the decorations face it)
          item.make(px, pz, yawIn, k);
          clear.mark(px, pz, item.r);
          k++;
          n++;
          break;
        }
      }
    }
    return n;
  };
  const parkItems = [
    { r: 2.6, h: 9, make: (x, z) => kit.tree(x, z, 0.8) },
    { r: 2.4, h: 2, make: (x, z, yaw, k) => kit.presents(x, z, k) },
    { r: 1.6, h: 7, make: (x, z, yaw) => kit.candyCane(x, z, yaw) },
    { r: 1.8, h: 8, make: (x, z, yaw) => kit.snowman(x, z, yaw) },
  ];
  // a wreath: a ring of evergreen with a red bow, facing along `yaw`
  const wreath = (x, y, z, yaw, R = 1.2) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      add([0.55, 0.55, 0.55], [x + c * Math.cos(a) * R, y + Math.sin(a) * R, z - s * Math.cos(a) * R], GREEN, 'Grass', { collide: 0, shape: 3 });
      if (k % 3 === 0) lights.push([x + c * Math.cos(a + 0.26) * R, y + Math.sin(a + 0.26) * R, z - s * Math.cos(a + 0.26) * R, 1]);
    }
    add([0.8, 0.5, 0.3], [x, y - R, z], RED, 'Fabric', { collide: 0, yaw });
  };
  // a tree of lights: a pole with strands of bulbs fanned down to the ground
  const lightTree = (x, z, base, h = 9, r = 3, strands = 10) => {
    box([0.3, h, 0.3], [x, base + G, z], 0x3a3a40, 'Metal', { collide: 1, shape: 5 });
    add([1.2, 1.2, 1.2], [x, base + G + h + 0.4, z], GOLD, 'Neon', { collide: 0, shape: 3 });
    for (let j = 0; j < strands; j++) {
      const a = (j / strands) * Math.PI * 2;
      const n = Math.round(h / 0.9);
      for (let q = 1; q <= n; q++) {
        const u = q / n;
        lights.push([x + Math.cos(a) * r * u, base + G + h - (h - 0.4) * u, z + Math.sin(a) * r * u, j % 2]);
      }
    }
  };

  // ======== Natural Kingdom
  {
    const clear = area(-100, 560, 830, 1300);
    const [hx, hz] = HUB;
    // the gate: a garland with bulbs along the bottom of the sign
    for (let k = 0; k <= 22; k++) {
      const x = 169 + k * (42 / 22), sag = 0.8 * Math.sin((k / 22) * Math.PI * 3) ** 2;
      for (const z of [716.5, 719.5]) {
        add([0.7, 0.6, 0.6], [x, G + 15.6 - sag, z], GREEN, 'Grass', { collide: 0, shape: 3 });
        lights.push([x, G + 15.3 - sag, z + (z < 718 ? -0.3 : 0.3), 0]);
      }
    }
    // Kingdom Walk: strands of lights between the lamps, wreaths on them
    for (const z of [730, 755, 780, 805]) {
      for (let j = 0; j <= 16; j++) {
        const x = 174 + j * 2, u = (x - 190) / 16;
        lights.push([x, G + 7.6 - 1.4 * (1 - u * u), z, 1]);
      }
      for (const x of [174, 206]) wreath(x + (x < 190 ? 0.5 : -0.5), G + 5, z, Math.PI / 2, 0.8);
    }
    // the Sunstone: bulbs round the pool and up the arch, a garland on the crown
    for (let k = 0; k < 140; k++) {
      const a = (k / 140) * Math.PI * 2;
      lights.push([hx + Math.cos(a) * 41.2, G + 1.6, hz + Math.sin(a) * 41.2, 0]);
    }
    for (const sx of [-1, 1]) for (const dz of [-5.7, 5.7]) for (let q = 0; q < 16; q++) {
      const y = 1 + q * 1.8;
      lights.push([hx + sx * (14 + 4.7 + 0.12 * (15 - y)), G + y, hz + dz, 0]);
    }
    for (let k = 0; k <= 20; k++) for (const dz of [-6.7, 6.7]) {
      lights.push([hx - 20 + k * 2, G + 33.9, hz + dz, 1]);
      if (k % 2 === 0) add([0.8, 0.7, 0.7], [hx - 20 + k * 2, G + 33.6, hz + dz * 0.97], GREEN, 'Grass', { collide: 0, shape: 3 });
    }
    // the Kingdom Bridge: bulbs along both railings
    for (let z = 612; z <= 688; z += 1.6) for (const x of [185.8, 194.2]) lights.push([x, 9 + 1.3, z, 0]);
    // a tree at the hub and at every land's plaza
    for (const [x, z, s] of [[hx - 30, hz - 62, 1.8], [hx + 30, hz - 62, 1.8], [30, hz, 1.6], [340, 852, 1.6], [hx, 1000, 1.6]]) {
      for (let d = 0; d <= 24; d += 2) {
        let done = false;
        for (let a = 0; a < Math.PI * 2 && !done; a += Math.PI / 6) {
          const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
          if (!clear(px, pz, 2.8 * s, 0, 9 * s)) continue;
          kit.tree(px, pz, s);
          clear.mark(px, pz, 2.8 * s);
          for (let j = 0; j < 3; j++) { const b = j * 2.1 + 0.5; kit.presents(px + Math.cos(b) * 4.2 * s, pz + Math.sin(b) * 4.2 * s, j); }
          made.nk++;
          done = true;
        }
        if (done) break;
      }
    }
    // along the paths (each: from, to, half its width)
    const ring = [];
    for (let k = 0; k < 16; k += 2) {
      const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2;
      ring.push([[hx + Math.cos(a0) * 52, hz + Math.sin(a0) * 52], [hx + Math.cos(a1) * 52, hz + Math.sin(a1) * 52], 7]);
    }
    made.nk += along(clear, [
      [[190, 730], [190, 826], 13],
      [[hx - 59, hz], [40, hz], 7],
      [[hx + 59, hz], [330, 860], 7],
      [[340, 852], [392, 812], 6],
      [[340, 852], [440, 772], 5],
      [[hx, hz + 59], [hx, 990], 7],
      ...ring,
    ], { items: parkItems, every: 22 });
  }

  // ======== Fiesta Plaza
  {
    const clear = area(-560, 690, 8, 892);
    // luminarias lining the Fiesta Trail, both edges
    for (let x = -2; x > -370; x -= 5) for (const sd of [-1, 1]) {
      const z = 880 + sd * 5.6;
      if (!clear(x, z, 0.4, 0, 1)) continue;
      box([0.6, 0.75, 0.5], [x, G, z], 0xe8c890, 'Fabric', { collide: 0, trans: 0.15 });
      add([0.3, 0.3, 0.3], [x, G + 0.45, z], 0xffb040, 'Neon', { collide: 0, shape: 3 });
      made.fiesta++;
    }
    for (let z = 872; z > 756; z -= 5) for (const x of [-377.6, -366.4]) {
      if (!clear(x, z, 0.4, 0, 1)) continue;
      box([0.6, 0.75, 0.5], [x, G, z], 0xe8c890, 'Fabric', { collide: 0, trans: 0.15 });
      add([0.3, 0.3, 0.3], [x, G + 0.45, z], 0xffb040, 'Neon', { collide: 0, shape: 3 });
      made.fiesta++;
    }
    // poinsettias round the fountain
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, x = -465 + Math.cos(a) * 9.6, z = 705 + Math.sin(a) * 9.6;
      if (!clear(x, z, 0.6, 0, 1.5)) continue;
      box([0.9, 0.7, 0.9], [x, G, z], GOLD, 'Metal', { shape: 5 });
      for (let j = 0; j < 6; j++) { const b = (j / 6) * Math.PI * 2; add([0.55, 0.12, 0.3], [x + Math.cos(b) * 0.35, G + 0.95, z + Math.sin(b) * 0.35], 0xd01828, 'Fabric', { collide: 0, yaw: -b }); }
      add([0.9, 0.4, 0.9], [x, G + 0.8, z], GREEN, 'Grass', { collide: 0, shape: 3 });
      clear.mark(x, z, 0.6);
      made.fiesta++;
    }
    // star piñatas on posts, and a tree in the plaza
    const PIN = [0xd82a6a, 0x2aa04a, 0xf2c418, 0x2a8ad8, 0xff6a1a, 0x8a3ac8, 0xd82a6a];
    let pins = 0;
    for (const [x, z] of [[-500, 712], [-430, 712], [-520, 698], [-410, 698], [-545, 718], [-385, 718]]) {
      if (pins >= 4 || !clear(x, z, 1.4, 0, 6.5)) continue;
      box([0.3, 5.6, 0.3], [x - 0.9, G, z], 0x6a4a2a, 'Wood', { collide: 1 });
      add([2, 0.25, 0.25], [x, G + 5.5, z], 0x6a4a2a, 'Wood', { collide: 0 });
      add([1, 1, 1], [x + 0.6, G + 4.2, z], GOLD, 'SmoothPlastic', { collide: 0, shape: 3 });
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        add([0.5, 1.2, 0.5], [x + 0.6 + Math.sin(a) * 0.8, G + 4.2 + Math.cos(a) * 0.8, z], PIN[(k + pins) % 7], 'SmoothPlastic', { collide: 0, shape: 5, rot: RZ(-a) });
      }
      clear.mark(x, z, 1.4);
      pins++;
      made.fiesta++;
    }
    for (const [x, z] of [[-540, 700], [-390, 706], [-480, 694], [-450, 694]]) {
      if (!clear(x, z, 3, 0, 10)) continue;
      kit.tree(x, z, 1.1);
      clear.mark(x, z, 3);
      made.fiesta++;
      break;
    }
  }

  // ======== the Lower Lot
  {
    const base = FLOOR;
    const clear = area(380, -1000, 1226, -690);
    const AVE = -770;
    // strands of lights across the avenue
    for (let x = 400; x < 1210; x += 24) {
      for (let j = 0; j <= 10; j++) {
        const z = AVE - 5 + j, u = (z - AVE) / 5;
        lights.push([x, base + 9.4 - 1.2 * (1 - u * u), z, 1]);
      }
    }
    // trees of lights along the avenue and the lot's other walks
    made.lot += along(clear, [
      [[392, AVE], [1214, AVE], 5],
      [[520, AVE], [520, -990], 4],
      [[1060, AVE], [1060, -972], 4],
      [[960, -900], [1200, -900], 3],
    ], { base, every: 30, items: [
      { r: 3.2, h: 10, make: (x, z, yaw, k) => lightTree(x, z, base, 8 + (k % 2) * 2, 3) },
      { r: 3, h: 9, make: (x, z) => kit.tree(x, z, 0.8, base) },
    ] });
    // a giant tree of lights in Neon District
    for (const [x, z] of [[560, -860], [600, -900], [470, -880], [580, -820]]) {
      if (!clear(x, z, 7, base, 26)) continue;
      lightTree(x, z, base, 22, 7, 16);
      clear.mark(x, z, 7);
      made.lot++;
      break;
    }
  }
  return made;
}
