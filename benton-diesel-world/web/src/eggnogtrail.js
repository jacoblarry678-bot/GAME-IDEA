// The Eggnog & Cookie Trail: a new kind of Christmas trail for Benton
// Holidays. Not a walkthrough - nine little gingerbread huts round the park
// (and out in Natural Kingdom, Fiesta Plaza and the Lower Lot), each with an
// elf at the counter handing out a free cup of eggnog and a free cookie, a
// different flavor at every stop. Every stop you take a treat at stamps
// your trail card; stamp all nine for a prize.
import { helpers } from './wolverine.js';
import { decorKit } from './christmas.js';
import { addItems, FLOOR } from './lowerlot.js';

const G = 0.1;
const RED = 0xc8102e, GREEN = 0x1e5a2a, GOLD = 0xf0c040, WHITE = 0xf4f4f0, ICING = 0xfbfaf4, GINGER = 0xa8642a, DARK = 0x5a3418;
const CREAM = 0xf2e2a0;

// the stops: a stretch of walkway (ax, az -> bx, bz) to set the hut beside,
// how far along it, and the ground's level
export const STOPS = [
  { id: 'Plaza', name: 'The Gingerbread Hut', land: 'Plaza', seg: [-45, 252, 45, 252], u: 0.78, base: 0, map: true,
    nog: ['NogClassic', 'Classic Eggnog', 'Creamy, nutmeg-dusted, the way the North Pole makes it.', [RED, CREAM]],
    cookie: ['CookieGingerbread', 'Gingerbread Man', 'A gingerbread man with icing buttons.', [0x9a5a2a, ICING]] },
  { id: 'Diesel', name: 'The Sugar Shack', land: 'Diesel', seg: [-30, 15, -158, 15], u: 0.45, base: 0,
    nog: ['NogSpiced', 'Spiced Eggnog', 'Cinnamon, clove and a pinch of ginger.', [GREEN, CREAM]],
    cookie: ['CookieSugar', 'Frosted Sugar Cookie', 'A sugar cookie with red and green sprinkles.', [0xf4e0b0, 0xff6a8a]] },
  { id: 'Haulers', name: 'Snickerdoodle Stop', land: 'Haulers', seg: [-62, 240, -150, 232], u: 0.5, base: 0,
    nog: ['NogVanilla', 'Vanilla Bean Eggnog', 'Smooth and sweet, flecked with vanilla bean.', [GOLD, CREAM]],
    cookie: ['CookieSnickerdoodle', 'Snickerdoodle', 'Soft, chewy and rolled in cinnamon sugar.', [0xd8a868, 0xb87a3a]] },
  { id: 'Studios', name: 'Peppermint Post', land: 'Studios', seg: [0, -118, 0, -290], u: 0.35, base: 0,
    nog: ['NogPeppermint', 'Peppermint Eggnog', 'Cool peppermint swirled through the cream.', [RED, 0xf8e8e8]],
    cookie: ['CookiePeppermint', 'Peppermint Bark Cookie', 'Dark chocolate with crushed candy canes.', [0x4a2a1a, 0xff4a5a]] },
  { id: 'Velocity', name: 'The Pit Stop Bakery', land: 'Velocity', seg: [130, -120, 215, -180], u: 0.5, base: 0,
    nog: ['NogChocolate', 'Chocolate Eggnog', 'Eggnog meets hot chocolate. Full throttle.', [0x2a2a2e, 0xb08060]],
    cookie: ['CookieChocolate', 'Double Chocolate Cookie', 'Chocolate dough, chocolate chunks.', [0x4a2a1a, 0x2a160c]] },
  { id: 'Family', name: "Mrs. Claus's Kitchen", land: 'Family', seg: [112, 246, 300, 246], u: 0.55, base: 0,
    nog: ['NogMaple', 'Maple Eggnog', 'A drizzle of maple syrup in every cup.', [0xd86a1a, CREAM]],
    cookie: ['CookieStar', 'Star Shortbread', 'Buttery shortbread stars with gold sugar.', [0xf0d890, GOLD]] },
  { id: 'KingdomGate', name: 'Gumdrop Cabin', land: 'KingdomGate', seg: [190, 730, 190, 828], u: 0.55, base: 0,
    nog: ['NogCinnamon', 'Cinnamon Eggnog', 'Warm cinnamon and a cinnamon-stick stirrer.', [0xb84a1a, CREAM]],
    cookie: ['CookieGumdrop', 'Gumdrop Cookie', 'Studded with bright gumdrops.', [0xf4e0b0, 0x3ad86a]] },
  { id: 'FiestaPlaza', name: 'La Casita de Galletas', land: 'FiestaPlaza', seg: [-548, 716, -372, 716], u: 0.86, base: 0,
    nog: ['NogRompope', 'Rompope', 'Mexican eggnog, with cinnamon and vanilla.', [0xd82a6a, 0xf8e070]],
    cookie: ['CookiePolvoron', 'Polvorón', 'A crumbly wedding cookie snowed in powdered sugar.', [0xfafaf4, 0xe8dcc0]] },
  { id: 'LowerLot', name: 'Icicle Inn', land: 'NeonDistrict', seg: [392, -770, 1214, -770], u: 0.3, base: FLOOR,
    nog: ['NogCaramel', 'Caramel Eggnog', 'Salted caramel stirred in, whipped cream on top.', [0x2a6ad8, 0xe0b070]],
    cookie: ['CookieThumbprint', 'Jam Thumbprint', 'A butter cookie with a ruby jam middle.', [0xf0d8a0, 0xc8102e]] },
];

const ITEMS = STOPS.flatMap((s) => [
  { id: s.nog[0], base: 'Coffee', name: s.nog[1], description: `Free on the Eggnog & Cookie Trail. ${s.nog[2]} Speed boost!`, price: 0, hunger: 8, bites: 2, colors: s.nog[3], buff: { kind: 'speed', duration: 30, amount: 4 }, food: true },
  { id: s.cookie[0], base: 'GearDonut', name: s.cookie[1], description: `Free on the Eggnog & Cookie Trail. ${s.cookie[2]}`, price: 0, hunger: 14, bites: 2, colors: s.cookie[3], food: true },
]);

const HW = 4.4, HD = 3.2; // the hut's half width and half depth
const WH = 6.2, CH = 2.4; // its walls' height, and the counter's

export function buildEggnogTrail(data) {
  addItems(data, ITEMS);
  const { add, box, sign, cf } = helpers(data);
  const lights = data.xmasLights || (data.xmasLights = []);
  const kit = decorKit(add, box, lights);
  data.staffSpots = data.staffSpots || [];
  data.staff.lines.elf = [...new Set([...(data.staff.lines.elf || []), 'Free eggnog and cookies - help yourself!', 'Have you got your trail card stamped?', 'Nine huts, nine flavors!', 'Fresh out of the oven!'])];
  const hidden = new Set(data.hidden || []);
  const queues = [];
  for (const r of data.rides) {
    const q = r.queue?.points;
    if (q) for (let k = 0; k + 3 < q.length; k += 2) queues.push([q[k], q[k + 1], q[k + 2], q[k + 3]]);
  }
  const segDist = (x, z, [ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  };
  const out = { stops: [] };

  STOPS.forEach((st, si) => {
    const [ax, az, bx, bz] = st.seg;
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
    const base = st.base;
    // everything round the stop, as boxes
    const mid = [ax + ux * len * st.u, az + uz * len * st.u];
    const near = [];
    data.static.forEach((p, i) => {
      if (hidden.has(i) || Math.abs(p[4] - mid[0]) > 90 || Math.abs(p[6] - mid[1]) > 90) return;
      const ex = (Math.abs(p[7]) * p[1] + Math.abs(p[8]) * p[2] + Math.abs(p[9]) * p[3]) / 2;
      const ey = (Math.abs(p[10]) * p[1] + Math.abs(p[11]) * p[2] + Math.abs(p[12]) * p[3]) / 2;
      const ez = (Math.abs(p[13]) * p[1] + Math.abs(p[14]) * p[2] + Math.abs(p[15]) * p[3]) / 2;
      near.push([p[4] - ex, p[4] + ex, p[5] - ey, p[5] + ey, p[6] - ez, p[6] + ez, p[19]]);
    });
    const trees = (data.trees || []).filter((t) => Math.hypot(t.pos[0] - mid[0], t.pos[2] - mid[1]) < 100);
    const tracks = [];
    for (const r of data.rides) if (r.track) for (let i = 0; i < r.track.pos.length; i += 6) {
      const x = r.track.pos[i], y = r.track.pos[i + 1], z = r.track.pos[i + 2];
      if (Math.abs(x - mid[0]) < 100 && Math.abs(z - mid[1]) < 100 && y < base + 16) tracks.push([x, z]);
    }
    // is the hut (and the space in front for guests) clear here? nothing
    // standing in it, no walkway under the hut itself, no queue line,
    // track or tree
    const corners = (x, z, yaw, hw, d0, d1) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return [[-hw, d0], [hw, d0], [-hw, d1], [hw, d1]].map(([dx, dz]) => [x + c * dx + s * dz, z - s * dx + c * dz]);
    };
    const aabb = (pts) => [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    const clearAt = (x, z, yaw) => {
      const [x0, x1, z0, z1] = aabb(corners(x, z, yaw, HW + 0.6, -HD - 0.6, HD + 4.5)); // (with room at the counter)
      const [hx0, hx1, hz0, hz1] = aabb(corners(x, z, yaw, HW + 0.2, -HD - 0.2, HD + 0.3));
      for (const b of near) {
        if (b[3] < base + 0.5) {
          // the ground: paving under the hut is fine unless it's a walkway
          // (a thin strip, not a plaza)
          const w = Math.min(b[1] - b[0], b[5] - b[4]), l = Math.max(b[1] - b[0], b[5] - b[4]);
          if (b[3] > base - 0.5 && b[3] - b[2] < 1.3 && w < 30 && l > 12 && b[0] < hx1 && b[1] > hx0 && b[4] < hz1 && b[5] > hz0) return false;
          continue;
        }
        if (b[2] > base + 9) continue;
        if (b[0] < x1 && b[1] > x0 && b[4] < z1 && b[5] > z0) return false;
      }
      for (const q of queues) if (segDist(x, z, q) < HW + 5) return false;
      for (const [tx, tz] of tracks) if (Math.hypot(tx - x, tz - z) < HW + 6) return false;
      for (const t of trees) if (Math.hypot(t.pos[0] - x, t.pos[2] - z) < HW + 3) return false;
      for (const o of out.stops) if (Math.hypot(o.x - x, o.z - z) < 30) return false;
      // (and clear of every ride's way in and way out, and the shops' counters)
      for (const r of data.config.Rides) for (const e of [r.entrance, r.exit]) if (e && Math.abs((e[1] || 0) - base) < 10 && Math.hypot(e[0] - x, e[2] - z) < HW + 9) return false;
      for (const v of data.config.Venues) if (Math.abs((v.position[1] || 0) - base) < 10 && Math.hypot(v.position[0] - x, v.position[2] - z) < Math.max(v.size[0], v.size[2]) / 2 + HW + 6) return false;
      return true;
    };
    let at = null;
    for (const du of [0, 0.04, -0.04, 0.08, -0.08, 0.12, -0.12, 0.17, -0.17, 0.23, -0.23, 0.3, -0.3]) {
      const u = st.u + du;
      if (u < 0.05 || u > 0.95) continue;
      const px = ax + ux * len * u, pz = az + uz * len * u;
      for (let s = 6; s <= 30 && !at; s += 1) for (const side of [1, -1]) {
        const x = px + nx * side * s, z = pz + nz * side * s;
        const yaw = Math.atan2(-nx * side, -nz * side); // facing the walkway
        if (clearAt(x, z, yaw)) { at = { x, z, yaw, path: [px, pz] }; break; }
      }
      if (at) break;
    }
    if (!at) { console.warn('eggnog trail: no room for', st.name); return; }
    const { x, z, yaw } = at;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const L = (dx, dz) => [x + c * dx + s * dz, z - s * dx + c * dz];
    const y0 = base + G;
    const P3 = (dx, y, dz) => { const [px, pz] = L(dx, dz); return [px, y, pz]; };
    const B = (size, dx, y, dz, color, mat, opts = {}) => box(size, P3(dx, y, dz), color, mat, { yaw, ...opts });
    const A = (size, dx, y, dz, color, mat, opts = {}) => add(size, P3(dx, y, dz), color, mat, { yaw, ...opts });

    // ---- the gingerbread hut: walls, a serving window, a snowy roof
    B([HW * 2 + 0.6, 0.3, HD * 2 + 0.6], 0, y0, 0, 0xe8dcc8, 'WoodPlanks');
    const fy = y0 + 0.3;
    B([HW * 2, WH, 0.35], 0, fy, -HD + 0.17, GINGER, 'SmoothPlastic'); // back
    for (const sd of [-1, 1]) B([0.35, WH, HD * 2], sd * (HW - 0.17), fy, 0, GINGER, 'SmoothPlastic'); // sides
    B([HW * 2, CH, 0.35], 0, fy, HD - 0.17, GINGER, 'SmoothPlastic'); // under the counter
    for (const sd of [-1, 1]) B([1.1, WH, 0.35], sd * (HW - 0.55), fy, HD - 0.17, GINGER, 'SmoothPlastic', { collide: 1 });
    B([HW * 2, 1.4, 0.35], 0, fy + WH - 1.4, HD - 0.17, GINGER, 'SmoothPlastic', { collide: 0 }); // over the window
    // the counter: white icing, with cups of eggnog and a plate of cookies
    B([HW * 2 - 0.4, 0.22, 1.2], 0, fy + CH, HD + 0.2, ICING, 'SmoothPlastic', { collide: 0 });
    for (let k = 0; k < 6; k++) {
      const dx = -3 + (k % 3) * 0.5, dz = HD + (k < 3 ? 0 : 0.5);
      B([0.36, 0.5, 0.36], dx, fy + CH + 0.22, dz, st.nog[3][0], 'SmoothPlastic', { collide: 0, shape: 5 });
      B([0.3, 0.05, 0.3], dx, fy + CH + 0.72, dz, st.nog[3][1], 'SmoothPlastic', { collide: 0, shape: 5 });
    }
    B([1.6, 0.08, 1.1], 1.8, fy + CH + 0.22, HD + 0.2, WHITE, 'SmoothPlastic', { collide: 0, shape: 5 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, r = k ? 0.44 : 0;
      B([0.4, 0.08, 0.4], 1.8 + Math.cos(a) * r, fy + CH + 0.3, HD + 0.2 + Math.sin(a) * r * 0.7, st.cookie[3][0], 'SmoothPlastic', { collide: 0, shape: 5 });
    }
    // inside: a warm glow, a back counter with jugs and cookie jars
    A([HW * 2 - 0.9, 2.6, 0.1], 0, fy + 4.0, -HD + 0.4, 0xffd890, 'Neon', { collide: 0 });
    B([HW * 2 - 1, 2.2, 0.9], 0, fy, -HD + 0.9, WHITE, 'WoodPlanks', { collide: 0 });
    for (const dx of [-2.6, -1.4, 1.4, 2.6]) {
      B([0.7, 1.0, 0.7], dx, fy + 2.2, -HD + 0.9, dx < 0 ? CREAM : 0xd8e8f0, 'SmoothPlastic', { collide: 0, shape: 5, trans: dx < 0 ? 0 : 0.3 });
      B([0.74, 0.14, 0.74], dx, fy + 3.2, -HD + 0.9, dx < 0 ? RED : GOLD, 'SmoothPlastic', { collide: 0, shape: 5 });
    }
    // icing trim along the eaves and down the corners, candy buttons, and
    // peppermint wheels on the sides
    B([HW * 2 + 0.2, 0.3, 0.3], 0, fy + WH - 0.3, HD + 0.05, ICING, 'SmoothPlastic', { collide: 0 });
    for (let k = 0; k < 11; k++) A([0.42, 0.42, 0.42], -HW + 0.2 + k * ((HW * 2 - 0.4) / 10), fy + WH - 0.4, HD + 0.12, ICING, 'SmoothPlastic', { collide: 0, shape: 3 });
    for (const sd of [-1, 1]) {
      B([0.25, WH, 0.25], sd * HW, fy, HD + 0.05, ICING, 'SmoothPlastic', { collide: 0 });
      for (let k = 0; k < 4; k++) A([0.4, 0.4, 0.2], sd * (HW - 0.55), fy + 1.4 + k * 1.1, HD + 0.06, k % 2 ? GREEN : RED, 'SmoothPlastic', { collide: 0, shape: 3 });
      for (const dz of [-1, 1]) {
        A([0.14, 1.5, 1.5], sd * (HW + 0.05), fy + 3.4, dz * 1.4, RED, 'SmoothPlastic', { collide: 0, shape: 2 });
        A([0.16, 0.8, 0.8], sd * (HW + 0.06), fy + 3.4, dz * 1.4, WHITE, 'SmoothPlastic', { collide: 0, shape: 2 });
      }
    }
    // the roof: stepped icing with gumdrops on top
    [[HW * 2 + 1.2, HD * 2 + 1.4], [HW * 2 + 0.8, HD * 2 - 0.8], [HW * 2 + 0.4, HD * 2 - 3], [HW * 2, HD * 2 - 5]].forEach(([w, d], k) => {
      B([w, 0.55, d], 0, fy + WH + k * 0.55, 0, k % 2 ? ICING : 0xf6efe0, 'SmoothPlastic', { collide: k === 0 ? 1 : 0 });
    });
    const gum = [RED, GREEN, GOLD, 0x3a6aff, 0xff6ab8, 0x8a3ac8];
    for (let k = 0; k < 7; k++) A([0.6, 0.6, 0.6], -HW + 0.6 + k * ((HW * 2 - 1.2) / 6), fy + WH + 2.4, 0, gum[k % gum.length], 'SmoothPlastic', { collide: 0, shape: 3 });
    // a striped awning over the window
    for (let k = 0; k < 9; k++) {
      const dx = -HW + 0.4 + k * ((HW * 2 - 0.8) / 8);
      A([(HW * 2 - 0.8) / 8.6, 0.14, 1.5], dx, fy + WH - 1.35, HD + 0.75, k % 2 ? WHITE : RED, 'Fabric', { collide: 0 });
    }
    // the sign over the roof's edge
    const [sgx, sgz] = L(0, HD + 0.85);
    sign([HW * 2 - 0.4, 1.5, 0.2], [sgx, fy + WH + 0.9, sgz], RED, 'Back', [['EGGNOG & COOKIES', 0, 0.02, 1, 0.56, WHITE], [`${st.name.toUpperCase()}  ·  FREE`, 0, 0.6, 1, 0.36, GOLD, 'GothamBold']], { glow: true, yaw });
    for (let k = 0; k < 16; k++) {
      // (along the awning's front edge, under the sign)
      const [lx, lz] = L(-HW + 0.4 + k * ((HW * 2 - 0.8) / 15), HD + 1.55);
      lights.push([lx, fy + WH - 1.55, lz, 0]);
    }
    // the stop's marker post by the walkway: a candy-cane pole and a round
    // sign with the stop's number
    const [mx, mz] = L(HW + 1.6, HD + 2.2);
    for (let k = 0; k < 6; k++) box([0.3, 0.6, 0.3], [mx, y0 + k * 0.6, mz], k % 2 ? WHITE : RED, 'SmoothPlastic', { collide: k === 0 ? 1 : 0, shape: 5 });
    sign([1.6, 1.6, 0.15], [mx, y0 + 4.3, mz], GREEN, 'Back', [[`${si + 1}`, 0, 0.05, 1, 0.62, WHITE], [`OF ${STOPS.length}`, 0, 0.66, 1, 0.28, GOLD, 'GothamBold']], { glow: true, yaw });
    sign([1.6, 1.6, 0.15], [mx, y0 + 4.3, mz], GREEN, 'Front', [['TRAIL', 0, 0.1, 1, 0.4, WHITE], ['STOP', 0, 0.5, 1, 0.4, GOLD]], { yaw });
    // a little tree and presents at the other corner
    const [tx, tz] = L(-HW - 2.2, HD - 0.5);
    kit.tree(tx, tz, 0.45, base);
    // (presents sit on the park's ground, so only up top)
    if (!base) kit.presents(...L(-HW - 2.4, -1.2), si);
    // the elf at the counter
    const [ex, ez] = L(-0.8, 0.4);
    data.staffSpots.push({ role: 'elf', kind: 'idle', land: st.land, seed: 0, cf: cf(ex, fy, ez, yaw + Math.PI) });
    // ---- the trail map, at the first stop
    if (st.map) {
      const [bx2, bz2] = L(-HW - 6, HD + 1);
      for (const sd of [-1.9, 1.9]) {
        const [px, pz] = [bx2 + c * sd, bz2 - s * sd];
        box([0.3, 6.6, 0.3], [px, y0, pz], DARK, 'Wood', { shape: 5 });
      }
      const rows = STOPS.map((t, k) => [`${k + 1}. ${t.name.toUpperCase()}`, 0, 0.27 + k * 0.077, 1, 0.07, k % 2 ? GOLD : WHITE, 'GothamBold']);
      sign([4.4, 6, 0.25], [bx2, y0 + 3.7, bz2], GREEN, 'Back', [['EGGNOG & COOKIE TRAIL', 0, 0.02, 1, 0.12, WHITE], ['FREE EGGNOG + A FREE COOKIE AT EVERY HUT', 0, 0.14, 1, 0.06, GOLD, 'GothamBold'], ['STAMP ALL 9 FOR A PRIZE', 0, 0.2, 1, 0.06, 0xffb0b0, 'GothamBold'], ...rows], { glow: true, yaw });
      for (let k = 0; k < 4; k++) A([0.44, 0.44, 0.44], -HW - 6 + (k - 1.5) * 1.3, y0 + 7, HD + 1, gum[k], 'SmoothPlastic', { collide: 0, shape: 3 });
    }
    const counter = L(0, HD + 2.4);
    out.stops.push({ ...st, index: si, x, z, yaw, y: base, counter, guests: [L(-2.9, HD + 2.0), L(3.0, HD + 2.6), L(-4.8, HD + 3.6)] });
  });
  return out;
}

// ------------------------------------------------------------------ live
// the prompt at each hut's counter, the trail card, and a few guests
// enjoying their treats at each hut
export class EggnogTrail {
  constructor({ layout, sim, player, people, cfg, hooks }) {
    this.layout = layout;
    this.sim = sim;
    this.player = player;
    this.people = people;
    this.items = new Map(cfg.Items.map((i) => [i.id, i]));
    this.hooks = hooks; // { toast, sound }
    this.got = new Map(); // stop id -> { nog, cookie } (today)
    const p = sim.profile;
    p.cookieTrail = p.cookieTrail || { stamps: [], done: false };
    this.card = p.cookieTrail;
    this.told = false;
  }

  near(pos) {
    let best = null, bd = 7;
    for (const st of this.layout.stops) {
      if (Math.abs(pos.y - st.y) > 8) continue;
      const d = Math.hypot(pos.x - st.counter[0], pos.z - st.counter[1]);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  }

  prompt(pos) {
    if (this.player.riding) return null;
    const st = this.near(pos);
    if (!st) return null;
    const g = this.got.get(st.id) || {};
    const n = this.card.stamps.length, total = this.layout.stops.length;
    return {
      key: `nog:${st.id}:${!!g.nog}:${!!g.cookie}`, title: `🥛 ${st.name} · Stop ${st.index + 1} of ${total}`, color: 0xc8102e,
      sub: `Eggnog & Cookie Trail · free ${st.nog[1]} and ${st.cookie[1]} · your card: ${n}/${total} stamps${this.card.done ? ' ✓ complete!' : ''}`,
      actions: [
        { label: g.nog ? `${st.nog[1]} ✓` : `Free ${st.nog[1]}`, run: () => this.take(st, 'nog'), disabled: !!g.nog },
        { label: g.cookie ? `${st.cookie[1]} ✓` : `Free ${st.cookie[1]}`, run: () => this.take(st, 'cookie'), disabled: !!g.cookie },
      ],
    };
  }

  take(st, which) {
    const sim = this.sim;
    const item = this.items.get(st[which][0]);
    if (!item) return;
    if (sim.food.length >= 3) {
      this.hooks.toast('Your hands are full! Finish some food first - the elves will wait.', 'warn');
      return;
    }
    sim.food.push({ id: item.id, bites: item.bites ?? 2 });
    const g = this.got.get(st.id) || {};
    g[which] = true;
    this.got.set(st.id, g);
    this.hooks.sound('buy');
    const total = this.layout.stops.length;
    if (!this.card.stamps.includes(st.id)) {
      this.card.stamps.push(st.id);
      const n = this.card.stamps.length;
      if (n >= total && !this.card.done) {
        this.card.done = true;
        sim.save();
        sim.addBucks(100, `🍪 Eggnog & Cookie Trail complete! All ${total} stops stamped - Merry Christmas!`);
        this.hooks.sound('reward');
        return;
      }
      this.hooks.toast(`Free ${item.name}! Trail card stamped: ${n} of ${total}.${n === 1 ? ' Find all the gingerbread huts for a prize!' : ''}`, 'reward');
    } else {
      this.hooks.toast(`Free ${item.name}! It's in your backpack.`, 'info');
    }
    sim.save();
  }

  update(dt, cam, started) {
    // a toast the first time you come near a hut
    const pos = this.player.pos;
    if (started && !this.told) {
      for (const st of this.layout.stops) {
        if (Math.hypot(pos.x - st.x, pos.z - st.z) < 40 && Math.abs(pos.y - st.y) < 12) {
          this.told = true;
          this.hooks.toast(`🥛 New: the Eggnog & Cookie Trail! ${this.layout.stops.length} gingerbread huts round the park hand out free eggnog and cookies - get your card stamped at every one.`, 'reward');
          break;
        }
      }
    }
    // guests at the counters with their eggnog
    for (const st of this.layout.stops) {
      if (Math.hypot(cam.x - st.x, cam.z - st.z) > 180) continue;
      st.guests.forEach(([gx, gz], k) => this.people.add('idle', (st.index + k) % 3, gx, st.y + G + 0.32, gz, st.yaw, 62000 + st.index * 31 + k * 7));
    }
  }
}
