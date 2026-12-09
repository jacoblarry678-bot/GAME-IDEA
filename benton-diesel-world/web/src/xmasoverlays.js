// Holiday overlays: for Benton Holidays seven rides get a Christmas
// makeover - a holiday name, a candy-cane arch over the way in with a gold
// star on each post and bulbs along the banner, decorations round the
// entrance (little trees, presents, candy canes, snowmen, sleighs, light-up
// reindeer, nutcrackers, fire pits, luminarias, poinsettias, star piñatas,
// hot cocoa stands), and snow, fireworks and holiday confetti on the ride.
//   Cyclone             -> Cyclone: Blizzard Warning
//   Harbor Run          -> Harbor Run: Parade of Lights
//   RC Race             -> RC Race: Toy Shop Grand Prix
//   Benton Blitz        -> Benton Blitz: Runaway Sleigh
//   Flying Fire         -> Flying Fire: Yule Blaze
//   Savanna Trek Safari -> Savanna Trek: Safari of Lights
//   The Mexico Tour     -> The Mexico Tour: Noche de Posadas
// The placement is the summer overlays' engine (overlaySite): clear of
// walls, tracks, queue lines and paths, on the guests' side of any wall.
import { helpers } from './wolverine.js';
import { overlaySite, summerDrawers } from './summeroverlays.js';
import { decorKit } from './christmas.js';

const G = 0.1;
const RED = 0xc8102e, GREEN = 0x1e5a2a, GOLD = 0xf0c040, WHITE = 0xf4f4f0, SNOW = 0xf2f6fa, WOOD = 0x6a4a2a, INK = 0x1a1a1c;

export const XMAS_OVERLAYS = [
  {
    id: 'Cyclone', title: 'Blizzard Warning', name: 'Cyclone: Blizzard Warning', colors: [0x2a5aa8, WHITE], kit: 'blizzard',
    blurb: 'A blizzard has hit the farm: snowdrifts, snowmen and sleds round the barn, a hot cocoa stand, and the twister whips up a whiteout.',
    greet: 'Cyclone: Blizzard Warning - bundle up, it\'s a whiteout in there!',
    cues: [[0.4, 'snow', [0, 1, -3]], [0.62, 'snow', [0, 1, 0]], [0.93, 'xmas', [0, 3, 0]]],
  },
  {
    id: 'HarborRun', title: 'Parade of Lights', name: 'Harbor Run: Parade of Lights', colors: [0x1a2a6a, GOLD], kit: 'harbor',
    blurb: 'The harbor\'s holiday boat parade: every mast strung with lights, garlands on the dock, luminarias along the pier, and fireworks over the breakwater.',
    greet: 'Harbor Run: Parade of Lights - the whole harbor is lit up tonight!',
    cues: [[0.36, 'fireworks', [0, 6, 0]], [0.92, 'xmas', [0, 4, 0]]],
  },
  {
    id: 'RCRace', title: 'Toy Shop Grand Prix', name: 'RC Race: Toy Shop Grand Prix', colors: [RED, GREEN], kit: 'toyshop',
    blurb: 'The cars have escaped the toy shop: nutcracker marshals, chequered flags, giant presents and candy canes on the grid, snow on the straights and confetti at the finish.',
    greet: 'RC Race: Toy Shop Grand Prix - wind \'em up, racers!',
    cues: [[0.3, 'snow', [0, 1, 3]], [0.68, 'snow', [0, 1, 3]], [0.94, 'xmas', [0, 3, 0]]],
  },
  {
    id: 'BentonBlitz', title: 'Runaway Sleigh', name: 'Benton Blitz: Runaway Sleigh', colors: [RED, GOLD], kit: 'sleigh',
    blurb: 'The reindeer have bolted with the sleigh: light-up reindeer round the station, presents spilled everywhere, and a snow squall every time you go backwards.',
    greet: 'Benton Blitz: Runaway Sleigh - hold on to your presents!',
    cues: [[0.3, 'snow', [0, 1, 3]], [0.6, 'snow', [0, 1, -3]], [0.94, 'xmas', [0, 3, 0]]],
  },
  {
    id: 'FlyingFire', title: 'Yule Blaze', name: 'Flying Fire: Yule Blaze', colors: [0xd8501a, GREEN], kit: 'yule',
    blurb: 'Yule Blaze: fire pits and log benches round the station, a s\'mores stand, a lit star on a pole, and fireworks bursting over the train.',
    greet: 'Flying Fire: Yule Blaze - warm up by the fire pits after!',
    cues: [[0.22, 'fireworks', [0, 10, 0]], [0.62, 'fireworks', [0, 10, 0]], [0.93, 'xmas', [0, 3, 0]]],
  },
  {
    id: 'SavannaSafari', title: 'Safari of Lights', name: 'Savanna Trek: Safari of Lights', colors: [0xb87a1a, GOLD], kit: 'lights',
    blurb: 'A lantern safari after dark: light-up antelope and giraffes, luminarias along the trail, a gold star over base camp, and snow on the plains.',
    greet: 'Savanna Trek: Safari of Lights - look for the glowing herds!',
    cues: [[0.5, 'snow', [0, 2, 0]], [0.94, 'xmas', [0, 3, 0]]],
  },
  {
    id: 'MexicoTour', title: 'Noche de Posadas', name: 'The Mexico Tour: Noche de Posadas', colors: [0xd82a6a, 0x2aa04a], kit: 'posadas',
    blurb: 'Noche de Posadas: luminarias light the way, poinsettias and star piñatas at the dock, warm ponche and churros, and confetti in the plaza.',
    greet: 'The Mexico Tour: Noche de Posadas - ¡Feliz Navidad!',
    cues: [[0.5, 'xmas', [0, 3, 0]]],
  },
];

const KITS = {
  blizzard: [['snowpile', 3], ['snowman', 2], ['xtree', 2], ['stand', 1, 'HOT COCOA'], ['garland', 1]],
  harbor: [['litboat', 2], ['garland', 2], ['luminaria', 3], ['xtree', 1], ['stand', 1, 'WARM CIDER']],
  toyshop: [['nutcracker', 2], ['gifts', 3], ['chequer', 2], ['cane', 2], ['xtree', 1]],
  sleigh: [['sleigh', 1], ['deer', 3], ['gifts', 2], ['cane', 2], ['stand', 1, 'HOT COCOA']],
  yule: [['firepit', 2], ['star', 1], ['xtree', 2], ['rockets', 2], ['stand', 1, "S'MORES"]],
  lights: [['antelope', 2], ['giraffe', 1], ['luminaria', 3], ['star', 1], ['garland', 1]],
  posadas: [['luminaria', 4], ['pinata', 2], ['poinsettia', 3], ['stand', 1, 'PONCHE & CHURROS']],
};
// how much room each decoration needs (radius) and how tall it is
const SIZE = {
  xtree: [2, 6.6], gifts: [2.4, 1.8], cane: [1.6, 6.6], snowman: [1.8, 7.5], snowpile: [2.4, 2.4], sleigh: [2.6, 3.6], deer: [1.6, 3.6], antelope: [1.6, 3.4], giraffe: [1.8, 6.4],
  nutcracker: [1, 6.4], firepit: [3.2, 1.2], star: [1.2, 7], luminaria: [1.8, 0.9], poinsettia: [1.4, 1.4], pinata: [1, 6], stand: [2.8, 4], garland: [4.6, 5], litboat: [2.2, 5.6],
  chequer: [0.8, 5.4], rockets: [1, 1.6],
};

export function buildXmasOverlays(data) {
  const W = helpers(data);
  const { add, box, sign } = W;
  data.tags.Campfire = data.tags.Campfire || [];
  data.staffSpots = data.staffSpots || [];
  const lights = data.xmasLights || (data.xmasLights = []);
  const kit = decorKit(add, box, lights);
  const out = { overlays: [] };
  const RZ = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];

  for (const ov of XMAS_OVERLAYS) {
    const cfg = data.config.Rides.find((r) => r.id === ov.id), ride = data.rides.find((r) => r.id === ov.id);
    if (!cfg || !ride || !ride.queue?.points) continue;
    const { E, placed, spot, findArch } = overlaySite(data, cfg, ride, SIZE);
    const [C1, C2] = ov.colors;
    const S = summerDrawers({ data, add, box, sign, C1, C2 });
    // a point `dx` across and `dz` along from (x, z), turned by yaw
    const L = (x, z, yaw, dx, dz) => [x + Math.cos(yaw) * dx + Math.sin(yaw) * dz, z - Math.sin(yaw) * dx + Math.cos(yaw) * dz];
    // a glowing outline animal: body, neck, head and legs in white neon
    const glowBeast = (x, z, yaw, { body = [0.7, 0.8, 2.2], legs = 1.6, neck = 1.2, lean = 0.5, color = 0xfff4d0, antlers = false, spots = 0 }) => {
      const by = G + legs + body[1] / 2;
      add(body, [x, by, z], color, 'Neon', { collide: 0, yaw });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [px, pz] = L(x, z, yaw, sx * body[0] * 0.35, sz * body[2] * 0.38);
        box([0.14, legs, 0.14], [px, G, pz], color, 'Neon', { collide: 0 });
      }
      const [nx, nz] = L(x, z, yaw, 0, -body[2] / 2 - 0.1);
      add([0.22, neck, 0.22], [nx, by + neck / 2, nz], color, 'Neon', { collide: 0, yaw, rot: null });
      const [hx, hz] = L(x, z, yaw, 0, -body[2] / 2 - 0.1 - lean);
      add([0.4, 0.4, 0.8], [hx, by + neck, hz], color, 'Neon', { collide: 0, yaw });
      if (antlers) for (const s of [-1, 1]) {
        const [ax, az] = L(x, z, yaw, s * 0.25, -body[2] / 2 + 0.1 - lean);
        add([0.1, 0.9, 0.1], [ax, by + neck + 0.6, az], color, 'Neon', { collide: 0, rot: RZ(s * 0.5) });
      }
      for (let k = 0; k < spots; k++) {
        const [sx, sz] = L(x, z, yaw, (k % 2 ? 1 : -1) * body[0] * 0.52, -body[2] * 0.3 + k * 0.4);
        add([0.06, 0.3, 0.3], [sx, by + 0.1, sz], 0xd88a1a, 'Neon', { collide: 0, yaw });
      }
      box([body[0] + 0.4, 0.12, body[2] + 0.4], [x, G, z], 0x6a6a6a, 'Metal', { collide: 1, yaw }); // the stand
    };
    const D = {
      xtree: (x, z) => kit.tree(x, z, 0.7),
      gifts: (x, z, yaw, _l, k) => kit.presents(x, z, k),
      cane: (x, z, yaw) => kit.candyCane(x, z, yaw + Math.PI),
      snowman: (x, z, yaw) => kit.snowman(x, z, yaw + Math.PI),
      stand: S.stand,
      chequer: S.chequer,
      rockets: S.rockets,
      snowpile(x, z, yaw) {
        // snowdrifts, with a sled leaning on them
        [[0, 0, 3.4, 1.6], [1.4, 0.8, 2.4, 1.2], [-1.2, 0.9, 2, 1]].forEach(([dx, dz, d, h], j) => {
          const [px, pz] = L(x, z, yaw, dx, dz);
          add([d, h * 2, d], [px, G, pz], SNOW, 'SmoothPlastic', { shape: 3, collide: j === 0 ? 1 : 0 });
        });
        const [sx, sz] = L(x, z, yaw, 0, -1.8);
        add([0.9, 0.12, 2.2], [sx, G + 0.6, sz], RED, 'WoodPlanks', { collide: 0, yaw, rot: null });
        for (const s of [-0.4, 0.4]) {
          const [rx, rz] = L(x, z, yaw, s, -1.8);
          add([0.08, 0.3, 2.3], [rx, G + 0.42, rz], GOLD, 'Metal', { collide: 0, yaw });
        }
      },
      sleigh(x, z, yaw) {
        box([2.6, 1.6, 4.2], [x, G + 0.5, z], RED, 'SmoothPlastic', { yaw });
        const [bx, bz] = L(x, z, yaw, 0, 1.5);
        box([2.6, 1.4, 1.2], [bx, G + 2.1, bz], RED, 'SmoothPlastic', { collide: 0, yaw });
        add([2.66, 0.25, 4.26], [x, G + 2.0, z], GOLD, 'Metal', { collide: 0, yaw });
        for (const s of [-1.2, 1.2]) {
          const [rx, rz] = L(x, z, yaw, s, 0);
          add([0.2, 0.2, 5], [rx, G + 0.15, rz], GOLD, 'Metal', { collide: 0, yaw });
          const [tx, tz] = L(x, z, yaw, s, -2.5);
          add([0.2, 0.8, 0.2], [tx, G + 0.5, tz], GOLD, 'Metal', { collide: 0, yaw });
        }
        const [sx, sz] = L(x, z, yaw, 0, 0.2);
        add([1.6, 1.6, 1.6], [sx, G + 2.6, sz], 0x8a6a3a, 'Fabric', { shape: 3, collide: 0 }); // the sack
        kit.presents(...L(x, z, yaw, 3.2, 0.5), 1);
      },
      deer: (x, z, yaw) => glowBeast(x, z, yaw, { antlers: true }),
      antelope: (x, z, yaw) => glowBeast(x, z, yaw, { body: [0.6, 0.7, 1.9], legs: 1.5, neck: 1, lean: 0.4, color: 0xffe0a0, antlers: true }),
      giraffe: (x, z, yaw) => glowBeast(x, z, yaw, { body: [0.8, 0.9, 2], legs: 2.4, neck: 2.6, lean: 0.35, color: 0xffd060, spots: 4 }),
      nutcracker(x, z, yaw) {
        box([1.3, 0.4, 1.3], [x, G, z], GOLD, 'Metal');
        for (const s of [-0.25, 0.25]) {
          const [px, pz] = L(x, z, yaw, s, 0);
          box([0.36, 1.8, 0.36], [px, G + 0.4, pz], 0xf4f4f0, 'SmoothPlastic', { collide: 0 });
        }
        const [fx, fz] = L(x, z, yaw, 0, -0.36), [gx, gz] = L(x, z, yaw, 0, -0.38);
        box([1, 1.6, 0.8], [x, G + 2.2, z], RED, 'SmoothPlastic', { collide: 0, yaw });
        add([1.04, 0.2, 0.84], [x, G + 2.5, z], INK, 'SmoothPlastic', { collide: 0, yaw });
        for (const s of [-1, 1]) {
          const [px, pz] = L(x, z, yaw, s * 0.62, 0);
          add([0.26, 1.4, 0.26], [px, G + 3.0, pz], RED, 'SmoothPlastic', { collide: 0, yaw });
          add([0.5, 0.18, 0.4], [px, G + 3.78, pz], GOLD, 'Metal', { collide: 0, yaw });
        }
        add([0.8, 0.8, 0.7], [x, G + 4.25, z], 0xf0c8a0, 'SmoothPlastic', { collide: 0, yaw });
        add([0.6, 0.3, 0.1], [fx, G + 4.0, fz], WHITE, 'Fabric', { collide: 0, yaw });
        box([0.84, 1.3, 0.74], [x, G + 4.65, z], INK, 'Fabric', { collide: 0, yaw });
        add([0.3, 0.3, 0.1], [gx, G + 5.3, gz], GOLD, 'Neon', { collide: 0, yaw });
      },
      firepit(x, z, yaw) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          box([0.7, 0.6, 0.7], [x + Math.cos(a) * 1.2, G, z + Math.sin(a) * 1.2], 0x7a7a7a, 'Slate', { collide: k === 0 ? 1 : 0, yaw: a });
        }
        add([1.6, 0.2, 0.3], [x, G + 0.35, z], WOOD, 'Wood', { collide: 0, yaw: 0.7 });
        add([1.6, 0.2, 0.3], [x, G + 0.45, z], WOOD, 'Wood', { collide: 0, yaw: -0.7 });
        data.tags.Campfire.push([x, G + 0.6, z, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
        for (const s of [-1, 1]) {
          const [bx, bz] = L(x, z, yaw, s * 2.6, 0);
          box([0.7, 0.6, 2.4], [bx, G, bz], WOOD, 'Wood', { yaw });
        }
      },
      star(x, z) {
        box([0.3, 5.8, 0.3], [x, G, z], WHITE, 'Metal', { collide: 1, shape: 5 });
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          add([0.34, 1.1, 0.2], [x - Math.sin(a) * 0.6, G + 6.3 + Math.cos(a) * 0.6, z], 0xffd040, 'Neon', { collide: 0, rot: RZ(a) });
        }
        add([0.8, 0.8, 0.3], [x, G + 6.3, z], 0xfff0a0, 'Neon', { collide: 0, shape: 3 });
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          lights.push([x + Math.sin(a) * 1.1, G + 6.3 + Math.cos(a) * 1.1, z, 1]);
        }
      },
      luminaria(x, z, yaw) {
        // paper bags with a candle glowing inside, in a row
        for (let k = -1; k <= 1; k++) {
          const [px, pz] = L(x, z, yaw, k * 1.3, 0);
          box([0.6, 0.75, 0.5], [px, G, pz], 0xe8c890, 'Fabric', { collide: 0, yaw, trans: 0.15 });
          add([0.3, 0.3, 0.3], [px, G + 0.45, pz], 0xffb040, 'Neon', { collide: 0, shape: 3 });
        }
      },
      poinsettia(x, z) {
        box([0.9, 0.7, 0.9], [x, G, z], GOLD, 'Metal', { shape: 5 });
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          add([0.55, 0.12, 0.3], [x + Math.cos(a) * 0.35, G + 0.95, z + Math.sin(a) * 0.35], 0xd01828, 'Fabric', { collide: 0, yaw: -a });
        }
        add([0.9, 0.4, 0.9], [x, G + 0.8, z], GREEN, 'Grass', { collide: 0, shape: 3 });
        add([0.2, 0.2, 0.2], [x, G + 1.05, z], GOLD, 'SmoothPlastic', { collide: 0, shape: 3 });
      },
      pinata(x, z) {
        // a seven-point star piñata hung from a post and crossbar
        box([0.3, 5.6, 0.3], [x - 0.9, G, z], WOOD, 'Wood', { collide: 1 });
        add([2, 0.25, 0.25], [x, G + 5.5, z], WOOD, 'Wood', { collide: 0 });
        add([0.05, 0.8, 0.05], [x + 0.6, G + 5, z], WHITE, 'Fabric', { collide: 0 });
        add([1, 1, 1], [x + 0.6, G + 4.2, z], GOLD, 'SmoothPlastic', { collide: 0, shape: 3 });
        const cols = [C1, C2, 0xf2c418, 0x2a8ad8, 0xff6a1a, C1, C2];
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          add([0.5, 1.2, 0.5], [x + 0.6 + Math.sin(a) * 0.8, G + 4.2 + Math.cos(a) * 0.8, z], cols[k], 'SmoothPlastic', { collide: 0, shape: 5, rot: RZ(-a) });
        }
      },
      garland(x, z, yaw) {
        // candy-cane posts 8 apart, a green swag between them, bulbs along it
        const ax = Math.cos(yaw), az = -Math.sin(yaw);
        for (const s of [-4, 4]) for (let k = 0; k < 5; k++) box([0.3, 0.92, 0.3], [x + ax * s, G + k * 0.92, z + az * s], k % 2 ? WHITE : RED, 'SmoothPlastic', { collide: k === 0 ? 1 : 0, shape: 5 });
        for (let k = 0; k < 12; k++) {
          const s = -3.6 + k * 0.66, sag = 0.9 * (1 - (s / 4) ** 2);
          add([0.7, 0.45, 0.45], [x + ax * s, G + 4.2 - sag, z + az * s], GREEN, 'Grass', { collide: 0, shape: 3 });
          lights.push([x + ax * s, G + 3.9 - sag, z + az * s, 0]);
        }
        add([1.4, 0.9, 0.2], [x, G + 3.4, z], RED, 'Fabric', { collide: 0, yaw: yaw + Math.PI / 2 }); // a bow
      },
      litboat(x, z, yaw, label, k) {
        S.boat(x, z, yaw);
        // a string of lights from the bow up the mast and down to the stern
        const [bx, bz] = L(x, z, yaw, 0, -1.9), [mx, mz] = [x, z], [sx, sz] = L(x, z, yaw, 0, 1.9);
        for (let j = 0; j <= 8; j++) {
          const u = j / 8;
          lights.push([bx + (mx - bx) * u, G + 1.2 + 4 * u, bz + (mz - bz) * u, 0]);
          lights.push([mx + (sx - mx) * u, G + 5.2 - 4 * u, mz + (sz - mz) * u, 0]);
        }
      },
    };
    const made = {};
    for (const [kind, count, label] of KITS[ov.kit]) for (let k = 0; k < count; k++) {
      const at = spot(kind, k + Object.keys(made).length);
      if (!at) continue;
      D[kind](at[0], at[1], at[2], label, k);
      made[kind] = (made[kind] || 0) + 1;
    }

    // ---- the arch: candy-cane posts with gold stars, a green banner with
    // the holiday name, bulbs chasing along the top
    const arch = findArch();
    if (arch) {
      const { dx, dz } = arch;
      const yaw = Math.atan2(dx, dz);
      for (const [x, z] of arch.posts) {
        box([0.6, 7.4, 0.6], [x, G, z], WHITE, 'SmoothPlastic', { shape: 5 });
        for (let k = 0; k < 6; k++) add([0.66, 0.5, 0.66], [x, G + 0.6 + k * 1.2, z], RED, 'SmoothPlastic', { collide: 0, shape: 5 });
        for (let k = 0; k < 5; k++) {
          // a five-point star in the arch's plane (turned by yaw, then by a)
          const a = (k / 5) * Math.PI * 2, c = Math.cos(yaw), s = Math.sin(yaw), ca = Math.cos(a), sa = Math.sin(a);
          add([0.24, 0.9, 0.16], [x - c * sa * 0.5, G + 8.2 + ca * 0.5, z + s * sa * 0.5], 0xffd040, 'Neon', { collide: 0, rot: [c * ca, -c * sa, s, sa, ca, 0, -s * ca, s * sa, c] });
        }
        add([0.7, 0.7, 0.3], [x, G + 8.2, z], 0xfff0a0, 'Neon', { collide: 0, shape: 3 });
        placed.push([x, z, 0.6]);
      }
      add([arch.w * 2 + 0.8, 2.2, 0.4], [arch.cx, G + 6.6, arch.cz], GREEN, 'Grass', { collide: 0, yaw });
      for (const [face, off] of [['Back', 0.22], ['Front', -0.22]]) {
        sign([arch.w * 2 - 0.2, 1.9, 0.1], [arch.cx + dx * off, G + 6.6, arch.cz + dz * off], RED, face, [['★ ' + ov.name.toUpperCase() + ' ★', 0, 0, 1, 0.66, WHITE], ['HOLIDAY OVERLAY', 0, 0.66, 1, 0.34, GOLD, 'GothamBold']], { glow: true, yaw });
      }
      // a garland swag along the top, with bulbs
      const n = Math.round(arch.w * 2 / 0.7);
      for (let k = 0; k <= n; k++) {
        const s = -arch.w + (k / n) * arch.w * 2;
        lights.push([arch.cx - dz * s, G + 7.9, arch.cz + dx * s, 0]);
        add([0.6, 0.5, 0.5], [arch.cx - dz * s, G + 7.75, arch.cz + dx * s], GREEN, 'Grass', { collide: 0, shape: 3 });
      }
    }

    // ---- the holiday name, the ride's new effects, the crew's lines
    cfg.holidayOverlay = ov.title;
    cfg.baseName = cfg.name;
    cfg.name = ov.name;
    cfg.description = `★ HOLIDAY OVERLAY: ${ov.blurb} ${cfg.description}`;
    cfg.cues = [...(cfg.cues || []), ...ov.cues];
    data.staff.lines.greeter = [...(data.staff.lines.greeter || []), ov.greet];
    out.overlays.push({ id: ov.id, name: ov.name, entrance: E, arch: !!arch, archAt: arch ? [arch.cx, arch.cz, arch.dx, arch.dz] : null, made });
  }
  return out;
}

// a toast the first time you come near each overlay
export class XmasOverlaySite {
  constructor(hooks, layout) {
    this.hooks = hooks;
    this.layout = layout;
    this.told = new Set();
    this.first = false;
  }

  update(dt, pos, started) {
    if (!started) return;
    if (!this.first) {
      this.first = true;
      this.hooks.toast(`★ Holiday overlays are here! ${this.layout.overlays.length} rides have Christmas makeovers - look for the candy-cane arches.`, 'reward');
    }
    for (const o of this.layout.overlays) {
      if (this.told.has(o.id)) continue;
      if (Math.hypot(pos.x - o.entrance[0], pos.z - o.entrance[1]) < 30) {
        this.told.add(o.id);
        this.hooks.toast(`★ Holiday overlay: ${o.name}!`, 'reward');
      }
    }
  }
}
