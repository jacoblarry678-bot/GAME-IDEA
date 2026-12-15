/**
 * Battle City district layout. Roads run every 48 m; the 2×2 central blocks
 * are Battle City Plaza (the boss arena). Everything is deterministic so
 * saves can reference block indices and landmark ids.
 */
export const CELL = 5; // building block footprint pitch (m)
export const FLOOR_H = 4; // storey height (m)
export const ROADS = [-96, -48, 0, 48, 96];
export const ROAD_W = 14;
export const BLOCK_CENTERS = [-72, -24, 24, 72];
export const BLOCK_SIZE = 34; // kerb to kerb
export const LOT = 30; // buildable lot inside the sidewalk (6×6 cells)
export const BOUND = 118;
export const PLAZA = { x: 0, z: 0, r: 46 };
export const SEED = 1906;

export const isPlazaBlock = (bx, bz) => Math.abs(bx) === 24 && Math.abs(bz) === 24;

/** Named blocks with forced layouts (others are procedural). */
export const SPECIAL_BLOCKS = {
  '72,24': 'signal', // Signal Tower — the Zero Point fragment rooftop
  '-72,-24': 'anchorW',
  '24,-72': 'anchorN',
  '-24,72': 'anchorS',
  '72,-72': 'park',
  '-72,72': 'construction',
  '-72,-72': 'tower', // tallest tower: Ezra's Cube on the roof
};

export const LANDMARKS = {
  start: { x: 10, z: 97, yaw: Math.PI },
  isaiahStart: { x: 22, z: 101 },
  fight1: { x: 34, z: 96 },
  signalApproach: { x: 48, z: 30 },
  signalRoof: { x: 72, y: 28, z: 24 },
  breach: { x: 48, z: 48 },
  plaza: { x: 0, z: 0 },
  couch: { x: -24, z: 87.6 },
  memorial: { x: 72, z: -72 },
  oldPortal: { x: 60, z: -84 },
  terminal: { x: 6, z: 60 }, // Zero Point restoration terminal (south plaza edge)
};
