/**
 * Dynamic music: a small step sequencer that composes each track live from
 * chord progressions, patterns and hand-written motifs, rendered with the
 * same WebAudio synth voices. Layers (pad, bass, arp, drums, power chords,
 * lead, choir) fade in and out from game state: exploration, combat,
 * Maximum Power, and boss phases. Track changes land on bar boundaries.
 */
const F = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (root, q = 'm') => {
  const iv = { m: [0, 3, 7], M: [0, 4, 7], sus: [0, 5, 7] }[q];
  return { root, notes: iv.map((i) => root + i) };
};

// Hand-written motifs: [step, midi, lengthInSteps] per bar.
const MAIN_THEME = [
  [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 71, 4]],
  [[0, 72, 6], [6, 69, 2], [8, 69, 8]],
  [[0, 67, 4], [4, 72, 4], [8, 76, 6], [14, 74, 2]],
  [[0, 74, 8], [8, 71, 4], [12, 67, 4]],
  [[0, 76, 4], [4, 79, 4], [8, 81, 8]],
  [[0, 77, 6], [6, 76, 2], [8, 72, 8]],
  [[0, 79, 6], [6, 76, 2], [8, 74, 4], [12, 72, 4]],
  [[0, 71, 8], [8, 74, 6], [14, 71, 2]],
];
const BOSS_MOTIF = [
  [[0, 72, 3], [3, 72, 3], [6, 75, 2], [8, 74, 4], [12, 72, 4]],
  [[0, 68, 3], [3, 72, 3], [6, 75, 2], [8, 77, 6], [14, 75, 2]],
  [[0, 74, 3], [3, 70, 3], [6, 74, 2], [8, 77, 4], [12, 79, 4]],
  [[0, 79, 6], [6, 74, 2], [8, 71, 8]],
];
const MEMORY_MOTIF = [
  [[0, 72, 4], [4, 69, 4], [8, 67, 8]],
  [[0, 67, 4], [4, 64, 4], [8, 67, 6], [14, 69, 2]],
  [[0, 69, 6], [6, 72, 2], [8, 74, 8]],
  [[0, 70, 4], [4, 69, 4], [8, 65, 8]],
];

// Chapter 2 motifs.
const RAYLEE_MOTIF = [
  [[0, 74, 4], [4, 76, 2], [6, 78, 2], [8, 81, 6], [14, 79, 2]],
  [[0, 78, 6], [6, 76, 2], [8, 74, 8]],
  [[0, 71, 4], [4, 74, 4], [8, 79, 4], [12, 78, 4]],
  [[0, 76, 10], [10, 74, 2], [12, 73, 4]],
];
const ECHO_MOTIF = [
  [[0, 64, 2], [2, 64, 2], [4, 67, 2], [6, 64, 2], [8, 70, 4], [12, 69, 4]],
  [[0, 64, 2], [2, 64, 2], [4, 67, 2], [6, 64, 2], [8, 62, 8]],
];
const LAB_MOTIF = [
  [[0, 72, 2], [4, 79, 2], [8, 76, 2], [12, 74, 2]],
  [[0, 72, 2], [4, 77, 2], [8, 76, 4], [14, 71, 2]],
];
const shift = (motif, n) => motif.map((bar) => bar.map(([s, m, l]) => [s, m + n, l]));

// Chapter 3 motifs. Zero Colton's theme is the main theme turned upside down.
const mirror = (motif, axis) => motif.map((bar) => bar.map(([s, m, l]) => [s, 2 * axis - m, l]));
const ZERO_MOTIF = mirror(MAIN_THEME.slice(0, 4), 74);
const FRACTURED_MOTIF = [
  [[0, 79, 2], [6, 74, 2], [12, 76, 4]],
  [[2, 72, 2], [8, 71, 6]],
  [[0, 79, 2], [4, 81, 2], [12, 76, 4]],
  [[0, 74, 10]],
];

// Chapter 4 motifs. The Forgotten Dimension's theme is the memory motif with
// notes left out, as if it was never finished; the King's theme is a slow,
// heavy descending line that keeps returning to the same note, like sand.
const unfinished = (motif, keep) => motif.map((bar, i) => bar.filter((_, j) => (i + j) % keep !== 0));
const FORGOTTEN_MOTIF = unfinished(shift(MEMORY_MOTIF, 2), 3);
const KING_MOTIF = [
  [[0, 69, 6], [6, 68, 2], [8, 65, 4], [12, 64, 4]],
  [[0, 69, 6], [6, 68, 2], [8, 64, 8]],
  [[0, 72, 4], [4, 71, 2], [6, 69, 2], [8, 68, 4], [12, 65, 4]],
  [[0, 64, 10], [10, 65, 2], [12, 68, 4]],
];
// Chapter 5: a slow Phrygian line for the temple, and Brady's own figure
const TEMPLE_MOTIF = [
  [[0, 62, 6], [6, 63, 2], [8, 65, 8]],
  [[0, 67, 4], [4, 65, 4], [8, 63, 8]],
  [[0, 62, 6], [6, 63, 2], [8, 67, 4], [12, 70, 4]],
  [[0, 69, 8], [8, 67, 4], [12, 63, 4]],
  [[0, 62, 6], [6, 63, 2], [8, 65, 8]],
  [[0, 70, 4], [4, 69, 4], [8, 67, 8]],
  [[0, 65, 4], [4, 63, 4], [8, 62, 4], [12, 63, 4]],
  [[0, 62, 16]],
];
const BRADY_MOTIF = [
  [[0, 66, 4], [4, 69, 2], [6, 71, 2], [8, 73, 8]],
  [[0, 71, 4], [4, 69, 4], [8, 66, 8]],
  [[0, 66, 4], [4, 69, 2], [6, 71, 2], [8, 74, 4], [12, 73, 4]],
  [[0, 71, 8], [8, 70, 8]],
  [[0, 66, 4], [4, 69, 2], [6, 71, 2], [8, 73, 8]],
  [[0, 74, 4], [4, 73, 4], [8, 71, 8]],
  [[0, 69, 4], [4, 67, 4], [8, 66, 4], [12, 67, 4]],
  [[0, 66, 16]],
];
// Chapter 6: a drowsy, swaying Lydian line for the spored world, and the Queen's waltz-like figure
const SPORED_MOTIF = [
  [[0, 64, 6], [6, 66, 2], [8, 68, 8]],
  [[0, 71, 4], [4, 68, 4], [8, 66, 8]],
  [[0, 64, 6], [6, 66, 2], [8, 71, 4], [12, 73, 4]],
  [[0, 70, 8], [8, 68, 8]],
  [[0, 64, 6], [6, 66, 2], [8, 68, 8]],
  [[0, 73, 4], [4, 71, 4], [8, 68, 8]],
  [[0, 66, 4], [4, 68, 4], [8, 64, 4], [12, 66, 4]],
  [[0, 64, 16]],
];
// Chapter 7: a bouncy cartoon march for the shorts, and a game-show fanfare for the host
const SHORTS_MOTIF = [
  [[0, 72, 2], [2, 74, 2], [4, 76, 2], [6, 79, 2], [8, 81, 4], [12, 79, 4]],
  [[0, 76, 2], [2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 8]],
  [[0, 72, 2], [2, 74, 2], [4, 76, 2], [6, 79, 2], [8, 84, 4], [12, 83, 4]],
  [[0, 81, 4], [4, 79, 4], [8, 77, 2], [10, 76, 2], [12, 74, 4]],
  [[0, 72, 2], [2, 74, 2], [4, 76, 2], [6, 79, 2], [8, 81, 4], [12, 79, 4]],
  [[0, 84, 2], [2, 83, 2], [4, 81, 2], [6, 79, 2], [8, 76, 8]],
  [[0, 77, 4], [4, 79, 4], [8, 74, 4], [12, 71, 4]],
  [[0, 72, 12], [12, 79, 2], [14, 84, 2]],
];
const HOST_MOTIF = [
  [[0, 67, 2], [2, 67, 2], [4, 72, 4], [8, 76, 2], [10, 75, 2], [12, 76, 4]],
  [[0, 79, 6], [6, 77, 2], [8, 76, 4], [12, 72, 4]],
  [[0, 67, 2], [2, 67, 2], [4, 72, 4], [8, 77, 2], [10, 76, 2], [12, 77, 4]],
  [[0, 81, 6], [6, 79, 2], [8, 78, 4], [12, 79, 4]],
  [[0, 67, 2], [2, 67, 2], [4, 72, 4], [8, 76, 2], [10, 75, 2], [12, 76, 4]],
  [[0, 84, 4], [4, 83, 4], [8, 81, 4], [12, 79, 4]],
  [[0, 77, 2], [2, 76, 2], [4, 74, 2], [6, 71, 2], [8, 72, 4], [12, 66, 4]],
  [[0, 67, 4], [4, 72, 12]],
];
// Chapter 8: a slow chiptune lullaby for the Afterlife, and a hymn that keeps adding voices for Omnipotent Colton
const AFTER_MOTIF = [
  [[0, 74, 4], [4, 77, 4], [8, 81, 6], [14, 79, 2]],
  [[0, 77, 8], [8, 74, 8]],
  [[0, 74, 4], [4, 77, 4], [8, 82, 6], [14, 81, 2]],
  [[0, 79, 8], [8, 77, 4], [12, 76, 4]],
  [[0, 74, 4], [4, 77, 4], [8, 81, 4], [12, 84, 4]],
  [[0, 82, 6], [6, 81, 2], [8, 79, 8]],
  [[0, 77, 4], [4, 76, 4], [8, 74, 4], [12, 72, 4]],
  [[0, 74, 16]],
];
const OMNI_MOTIF = [
  [[0, 69, 4], [4, 74, 4], [8, 76, 4], [12, 77, 4]],
  [[0, 76, 8], [8, 74, 8]],
  [[0, 69, 4], [4, 74, 4], [8, 77, 4], [12, 81, 4]],
  [[0, 79, 12], [12, 77, 4]],
  [[0, 81, 4], [4, 82, 4], [8, 81, 4], [12, 77, 4]],
  [[0, 79, 4], [4, 77, 4], [8, 76, 8]],
  [[0, 74, 4], [4, 76, 4], [8, 77, 4], [12, 73, 4]],
  [[0, 74, 16]],
];
// Chapter 9: a marching theme that keeps changing key (six worlds, one song), and a war anthem for Variant Prime
const CONV_MOTIF = [
  [[0, 67, 2], [2, 67, 2], [4, 70, 4], [8, 72, 4], [12, 74, 4]],
  [[0, 75, 6], [6, 74, 2], [8, 72, 8]],
  [[0, 69, 2], [2, 69, 2], [4, 72, 4], [8, 74, 4], [12, 76, 4]],
  [[0, 77, 6], [6, 76, 2], [8, 74, 8]],
  [[0, 71, 2], [2, 71, 2], [4, 74, 4], [8, 76, 4], [12, 78, 4]],
  [[0, 79, 6], [6, 78, 2], [8, 76, 4], [12, 74, 4]],
  [[0, 72, 4], [4, 74, 4], [8, 70, 4], [12, 69, 4]],
  [[0, 67, 16]],
];
const PRIME_MOTIF = [
  [[0, 62, 3], [3, 62, 1], [4, 65, 4], [8, 69, 4], [12, 67, 4]],
  [[0, 65, 4], [4, 64, 4], [8, 62, 8]],
  [[0, 62, 3], [3, 62, 1], [4, 65, 4], [8, 70, 4], [12, 69, 4]],
  [[0, 67, 8], [8, 65, 8]],
  [[0, 74, 4], [4, 72, 4], [8, 70, 4], [12, 69, 4]],
  [[0, 70, 4], [4, 69, 4], [8, 67, 4], [12, 65, 4]],
  [[0, 64, 4], [4, 65, 4], [8, 67, 4], [12, 61, 4]],
  [[0, 62, 16]],
];
// Chapter 10: an arcade "attract mode" tune — simple, square, a little lonely
const SAVE_MOTIF = [
  [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 2], [8, 74, 4], [12, 72, 4]],
  [[0, 71, 2], [2, 74, 2], [4, 79, 4], [8, 77, 4], [12, 76, 4]],
  [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 81, 2], [8, 79, 4], [12, 76, 4]],
  [[0, 74, 4], [4, 72, 4], [8, 71, 8]],
];

// Chapter 11: the Ascent climbs a step at a time; the Limit's theme keeps
// rising and hitting the same ceiling note; the Forgotten God's theme is the
// climb with notes missing — it goes past the ceiling by forgetting it.
const ASCENT_MOTIF = [
  [[0, 67, 4], [4, 69, 4], [8, 71, 4], [12, 72, 4]],
  [[0, 74, 6], [6, 72, 2], [8, 71, 8]],
  [[0, 69, 4], [4, 71, 4], [8, 72, 4], [12, 74, 4]],
  [[0, 76, 8], [8, 74, 4], [12, 72, 4]],
  [[0, 71, 4], [4, 72, 4], [8, 74, 4], [12, 76, 4]],
  [[0, 77, 6], [6, 76, 2], [8, 74, 8]],
  [[0, 72, 4], [4, 74, 4], [8, 76, 4], [12, 77, 4]],
  [[0, 79, 16]],
];
const LIMIT_MOTIF = [
  [[0, 62, 2], [2, 64, 2], [4, 65, 2], [6, 67, 2], [8, 69, 8]],
  [[0, 65, 2], [2, 67, 2], [4, 69, 4], [8, 69, 4], [12, 69, 4]],
  [[0, 62, 2], [2, 65, 2], [4, 67, 2], [6, 69, 2], [8, 69, 2], [10, 69, 2], [12, 68, 4]],
  [[0, 69, 12], [12, 65, 4]],
];
const FORGOTTEN_GOD_MOTIF = unfinished(shift(ASCENT_MOTIF, 5), 4);
// Chapter 12: a falling line that never quite lands (the Zero Point), and a medley of every world's motif
const ZP_MOTIF = [
  [[0, 76, 8], [8, 74, 4], [12, 71, 4]],
  [[0, 69, 12], [12, 67, 4]],
  [[0, 72, 8], [8, 71, 4], [12, 67, 4]],
  [[0, 64, 16]],
  [[0, 76, 8], [8, 74, 4], [12, 72, 4]],
  [[0, 71, 8], [8, 69, 8]],
  [[0, 67, 4], [4, 69, 4], [8, 71, 4], [12, 72, 4]],
  [[0, 74, 16]],
];
const bar = (M, i) => M[i % M.length];

const QUEEN_MOTIF = [
  [[0, 69, 6], [6, 72, 2], [8, 76, 4], [12, 75, 4]],
  [[0, 72, 6], [6, 71, 2], [8, 69, 8]],
  [[0, 69, 6], [6, 72, 2], [8, 77, 4], [12, 76, 4]],
  [[0, 75, 8], [8, 71, 8]],
  [[0, 69, 6], [6, 72, 2], [8, 76, 4], [12, 75, 4]],
  [[0, 77, 4], [4, 76, 4], [8, 72, 8]],
  [[0, 71, 4], [4, 72, 4], [8, 69, 4], [12, 68, 4]],
  [[0, 69, 16]],
];

const EVERY_WORLD = [bar(MAIN_THEME, 0), bar(ZERO_MOTIF, 1), bar(KING_MOTIF, 2), bar(TEMPLE_MOTIF, 3), bar(SPORED_MOTIF, 4), bar(SHORTS_MOTIF, 5), bar(AFTER_MOTIF, 6), bar(MAIN_THEME, 7)];

export const TRACKS = {
  menu: {
    title: 'Multiversal Collapse (Main Theme)', bpm: 84,
    chords: [chord(57), chord(53, 'M'), chord(60, 'M'), chord(55, 'M')],
    melody: MAIN_THEME, arp: { rate: 2, oct: 0 }, bassRate: 16, taiko: true, choirBars: [4, 5, 6, 7],
    mix: () => ({ pad: 1, bass: 0.8, arp: 0.6, lead: 0.8, drums: 0.7, choir: 0.6, power: 0 }),
  },
  explore: {
    title: 'Battle City Nights', bpm: 96,
    chords: [chord(50), chord(58, 'M'), chord(53, 'M'), chord(48, 'M')],
    arp: { rate: 2, oct: 12, random: true }, bassRate: 8, hats: 'x...x...x...x.x.',
    mix: (f) => ({ pad: 1, bass: 0.7, arp: 0.7, drums: 0.35 + f.intensity * 0.4, lead: 0, choir: 0, power: 0 }),
  },
  combat: {
    title: 'Glitch Signatures', bpm: 140,
    chords: [chord(52), chord(48, 'M'), chord(50, 'M'), chord(47, 'M')],
    arp: { rate: 1, oct: 12 }, bassRate: 2,
    kick: 'x.....x.x.....x.', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.', riff: true,
    mix: (f) => ({ pad: 0.6, bass: 1, arp: 0.8, drums: 1, power: f.maxpower ? 1 : 0, lead: f.maxpower ? 0.9 : 0, choir: 0 }),
  },
  boss1: {
    title: 'Rift Master — I. The Variant', bpm: 150,
    chords: [chord(48), chord(56, 'M'), chord(58, 'M'), chord(55, 'M')],
    melody: BOSS_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2,
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.8, bass: 1, arp: 0.6, drums: 1, power: 0.8, lead: 0.85, choir: f.maxpower ? 0.4 : 0 }),
  },
  boss2: {
    title: 'Rift Master — II. Anchors', bpm: 150,
    chords: [chord(48), chord(56, 'M'), chord(58, 'M'), chord(55, 'M')],
    melody: BOSS_MOTIF, arp: { rate: 1, oct: 12 }, bassRate: 2, toms: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 0.8, bass: 1, arp: 0.8, drums: 1, power: 1, lead: 0.7, choir: 0.8 }),
  },
  boss3: {
    title: 'Rift Master — III. Corrupted Reality', bpm: 162,
    chords: [chord(49), chord(57, 'M'), chord(59, 'M'), chord(56, 'M')],
    melody: BOSS_MOTIF.map((bar) => bar.map(([s, m, l]) => [s, m + 1, l])), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, glitch: true,
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  emotional: {
    title: 'Erased Memories', bpm: 70,
    chords: [chord(53, 'M'), chord(48, 'M'), chord(50), chord(46, 'M')],
    melody: MEMORY_MOTIF, piano: true, bassRate: 16,
    mix: () => ({ pad: 0.8, bass: 0.6, arp: 1, lead: 0.7, drums: 0, power: 0, choir: 0.3 }),
  },
  // ---------------- Chapter 2 ----------------
  explore2: {
    title: 'Return to Battle City', bpm: 102,
    chords: [chord(52), chord(48, 'M'), chord(55, 'M'), chord(50, 'sus')],
    arp: { rate: 2, oct: 12 }, bassRate: 4, hats: 'x...x.x.x...x.x.',
    mix: (f) => ({ pad: 0.9, bass: 0.8, arp: 0.6, drums: 0.4 + f.intensity * 0.4, lead: 0, choir: f.maxpower ? 0.3 : 0, power: 0 }),
  },
  echo: {
    title: 'Familiar Strangers', bpm: 146,
    chords: [chord(52), chord(53, 'M'), chord(52), chord(50)],
    melody: ECHO_MOTIF, arp: { rate: 1, oct: 12, random: true }, bassRate: 2, glitch: true,
    kick: 'x..x..x...x..x..', snare: '....x.......x...', hats: 'x.xxx.xxx.xxx.xx',
    mix: (f) => ({ pad: 0.5, bass: 1, arp: 0.7, drums: 1, power: f.maxpower ? 1 : 0.5, lead: 0.8, choir: 0 }),
  },
  lab: {
    title: "Bryar's Workshop", bpm: 92,
    chords: [chord(60, 'M'), chord(57), chord(53, 'M'), chord(55, 'sus')],
    melody: LAB_MOTIF, piano: true, bassRate: 8, hats: '..x...x...x...x.',
    mix: () => ({ pad: 0.6, bass: 0.6, arp: 0.5, lead: 0.6, drums: 0.35, power: 0, choir: 0 }),
  },
  raylee1: {
    title: 'Darth Raylee — I. Halo', bpm: 138,
    chords: [chord(50, 'M'), chord(52, 'M'), chord(47), chord(55, 'M')],
    melody: RAYLEE_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.......x.......', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.9, bass: 0.9, arp: 0.6, drums: 0.9, power: 0.5, lead: 0.85, choir: f.maxpower ? 0.7 : 0.45 }),
  },
  raylee2: {
    title: 'Darth Raylee — II. Shroud', bpm: 138,
    chords: [chord(50), chord(51, 'M'), chord(50), chord(48, 'M')],
    melody: shift(RAYLEE_MOTIF, -12), arp: { rate: 1, oct: 0 }, bassRate: 2, toms: true,
    kick: 'x..x....x..x....', snare: '........x.......', hats: '..x...x...x...x.',
    mix: () => ({ pad: 1, bass: 1, arp: 0.7, drums: 0.8, power: 0.7, lead: 0.5, choir: 0.6 }),
  },
  raylee3: {
    title: 'Darth Raylee — III. Eclipse', bpm: 156,
    chords: [chord(50), chord(51, 'M'), chord(55), chord(49, 'M')],
    melody: shift(RAYLEE_MOTIF, 1), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, glitch: true, taiko: true,
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 3 ----------------
  fractured: {
    title: 'The Fractured Multiverse', bpm: 88,
    chords: [chord(50), chord(56, 'M'), chord(49, 'M'), chord(53, 'sus')],
    melody: FRACTURED_MOTIF, piano: true, arp: { rate: 4, oct: 12, random: true }, bassRate: 16, glitch: true, hats: '......x.......x.',
    mix: (f) => ({ pad: 1, bass: 0.6, arp: 0.5, lead: 0.55, drums: 0.15 + f.intensity * 0.3, power: 0, choir: 0.35 }),
  },
  zero1: {
    title: 'Corrupted Zero Colton — I. Mirror', bpm: 144,
    chords: [chord(45), chord(53, 'M'), chord(48, 'M'), chord(52, 'M')],
    melody: ZERO_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x.......x.x.....', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.8, bass: 1, arp: 0.6, drums: 1, power: 0.6, lead: 0.85, choir: f.maxpower ? 0.5 : 0.2 }),
  },
  zero2: {
    title: 'Corrupted Zero Colton — II. Split', bpm: 144,
    chords: [chord(45), chord(46, 'M'), chord(45), chord(44, 'M')],
    melody: shift(ZERO_MOTIF, -12), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true, glitch: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 0.9, bass: 1, arp: 0.8, drums: 1, power: 0.9, lead: 0.6, choir: 0.6 }),
  },
  zero3: {
    title: 'Corrupted Zero Colton — III. Zero Point', bpm: 160,
    chords: [chord(46), chord(54, 'M'), chord(49, 'M'), chord(45, 'M')],
    melody: shift(ZERO_MOTIF, 1), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, glitch: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 4 ----------------
  forgotten: {
    title: 'The Forgotten Dimension', bpm: 76,
    chords: [chord(55, 'M'), chord(52), chord(48, 'M'), chord(50, 'sus')],
    melody: FORGOTTEN_MOTIF, piano: true, arp: { rate: 4, oct: 12 }, bassRate: 16, hats: '........x.......',
    mix: (f) => ({ pad: 0.9, bass: 0.5, arp: 0.45, lead: 0.6, drums: 0.1 + f.intensity * 0.35, power: 0, choir: 0.25 }),
  },
  king1: {
    title: 'The Storm Sand King — I. The Court', bpm: 132,
    chords: [chord(45), chord(44, 'M'), chord(41, 'M'), chord(40, 'M')],
    melody: KING_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x.......x..x....', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.8, bass: 1, arp: 0.5, drums: 1, power: 0.6, lead: 0.85, choir: f.maxpower ? 0.5 : 0.25 }),
  },
  king2: {
    title: 'The Storm Sand King — II. The Storm', bpm: 140,
    chords: [chord(45), chord(46, 'M'), chord(44, 'M'), chord(40, 'M')],
    melody: shift(KING_MOTIF, -12), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 0.8, lead: 0.55, choir: 0.6 }),
  },
  king3: {
    title: 'The Storm Sand King — III. The Hourglass', bpm: 152,
    chords: [chord(46), chord(45, 'M'), chord(42, 'M'), chord(41, 'M')],
    melody: shift(KING_MOTIF, 1), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 5 ----------------
  temple: {
    title: 'The Ancient Temple', bpm: 72,
    chords: [chord(50), chord(51, 'M'), chord(50), chord(48, 'sus')],
    melody: TEMPLE_MOTIF, piano: true, arp: { rate: 4, oct: 12 }, bassRate: 16, taiko: true, hats: '................',
    mix: (f) => ({ pad: 1, bass: 0.6, arp: 0.35, lead: 0.6, drums: 0.15 + f.intensity * 0.4, power: 0, choir: 0.45 }),
  },
  brady1: {
    title: 'Corrupted Brady — I. The Lantern', bpm: 136,
    chords: [chord(54), chord(55, 'M'), chord(52, 'M'), chord(50, 'M')],
    melody: BRADY_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x.......x..x....', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.8, bass: 1, arp: 0.6, drums: 1, power: 0.6, lead: 0.85, choir: f.maxpower ? 0.5 : 0.25 }),
  },
  brady2: {
    title: 'Corrupted Brady — II. The Hand', bpm: 144,
    chords: [chord(54), chord(55, 'M'), chord(54), chord(52, 'M')],
    melody: shift(BRADY_MOTIF, -12), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true, glitch: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.55, choir: 0.65 }),
  },
  brady3: {
    title: 'Corrupted Brady — III. Hold On', bpm: 150,
    chords: [chord(54), chord(50, 'M'), chord(52, 'M'), chord(49, 'M')],
    melody: shift(BRADY_MOTIF, 2), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 6 ----------------
  spored: {
    title: 'The Spored World', bpm: 66,
    chords: [chord(52, 'M'), chord(54, 'M'), chord(52, 'M'), chord(49)],
    melody: SPORED_MOTIF, piano: true, arp: { rate: 2, oct: 12, random: true }, bassRate: 16, hats: '................',
    mix: (f) => ({ pad: 1, bass: 0.5, arp: 0.3, lead: 0.55, drums: 0.1 + f.intensity * 0.35, power: 0, choir: 0.55 }),
  },
  queen1: {
    title: 'The Fungus Queen — I. Rooted', bpm: 128,
    chords: [chord(57), chord(53, 'M'), chord(55, 'M'), chord(52, 'M')],
    melody: QUEEN_MOTIF, piano: true, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x.....x.x.......', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.9, bass: 1, arp: 0.6, drums: 0.9, power: 0.5, lead: 0.85, choir: f.maxpower ? 0.6 : 0.4 }),
  },
  queen2: {
    title: 'The Fungus Queen — II. Uprooted', bpm: 142,
    chords: [chord(57), chord(55, 'M'), chord(53, 'M'), chord(52, 'M')],
    melody: shift(QUEEN_MOTIF, -12), arp: { rate: 1, oct: 12 }, bassRate: 2, toms: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.6, choir: 0.6 }),
  },
  queen3: {
    title: 'The Fungus Queen — III. The Great Bloom', bpm: 150,
    chords: [chord(57), chord(52, 'M'), chord(53, 'M'), chord(55, 'M')],
    melody: shift(QUEEN_MOTIF, 2), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 7 ----------------
  shorts: {
    title: 'Box Office (Main Street)', bpm: 124,
    chords: [chord(60, 'M'), chord(57), chord(53, 'M'), chord(55, 'M')],
    melody: SHORTS_MOTIF, piano: true, arp: { rate: 2, oct: 12 }, bassRate: 4, hats: '..x...x...x...x.',
    kick: 'x...x...x...x...', snare: '....x.......x...',
    mix: (f) => ({ pad: 0.6, bass: 0.9, arp: 0.45, lead: 0.8, drums: 0.4 + f.intensity * 0.4, power: 0, choir: 0 }),
  },
  gavin1: {
    title: 'Tonight\'s Host — I. Spin the Wheel', bpm: 136,
    chords: [chord(60, 'M'), chord(65, 'M'), chord(67, 'M'), chord(60, 'M')],
    melody: HOST_MOTIF, piano: true, arp: { rate: 2, oct: 12 }, bassRate: 2, toms: true,
    kick: 'x...x...x...x...', snare: '....x.......x.x.', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 0.8, bass: 1, arp: 0.6, drums: 0.9, power: 0.4, lead: 0.9, choir: f.maxpower ? 0.5 : 0.2 }),
  },
  gavin2: {
    title: 'Tonight\'s Host — II. The Shell Game', bpm: 148,
    chords: [chord(57), chord(53, 'M'), chord(55, 'M'), chord(52, 'M')],
    melody: shift(HOST_MOTIF, -3), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.8, lead: 0.7, choir: 0.4 }),
  },
  gavin3: {
    title: 'Tonight\'s Host — III. Everything Must Go', bpm: 158,
    chords: [chord(62, 'M'), chord(67, 'M'), chord(69, 'M'), chord(62, 'M')],
    melody: shift(HOST_MOTIF, 2), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 0.9 }),
  },
  // ---------------- Chapter 8 ----------------
  afterlife: {
    title: 'Continue? (The Gaming Afterlife)', bpm: 84,
    chords: [chord(50), chord(58, 'M'), chord(53, 'M'), chord(57)],
    melody: AFTER_MOTIF, arp: { rate: 2, oct: 24 }, bassRate: 8, hats: '................',
    mix: (f) => ({ pad: 1, bass: 0.5, arp: 0.55, lead: 0.6, drums: 0.08 + f.intensity * 0.4, power: 0, choir: 0.5 }),
  },
  omni1: {
    title: 'Omnipotent — I. Level Three', bpm: 132,
    chords: [chord(50), chord(58, 'M'), chord(55), chord(57, 'M')],
    melody: OMNI_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true, choirBars: [0, 4],
    kick: 'x.......x.x.....', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 1, bass: 1, arp: 0.6, drums: 0.9, power: 0.5, lead: 0.85, choir: f.maxpower ? 0.7 : 0.5 }),
  },
  omni2: {
    title: 'Omnipotent — II. Level Six', bpm: 144,
    chords: [chord(50), chord(53, 'M'), chord(55), chord(52, 'M')],
    melody: shift(OMNI_MOTIF, -12), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true, glitch: true, choirBars: [0, 2, 4, 6],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.65, choir: 0.75 }),
  },
  omni3: {
    title: 'Omnipotent — III. Level Twelve', bpm: 156,
    chords: [chord(50), chord(58, 'M'), chord(60, 'M'), chord(57, 'M')],
    melody: shift(OMNI_MOTIF, 5), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 9 ----------------
  convergence: {
    title: 'Six Skies (The Convergence)', bpm: 104,
    chords: [chord(43), chord(46, 'M'), chord(45), chord(47, 'M')],
    melody: CONV_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 4, toms: true,
    kick: 'x.......x.......', snare: '....x.......x...', hats: '..x...x...x...x.',
    mix: (f) => ({ pad: 1, bass: 0.8, arp: 0.6, lead: 0.7, drums: 0.35 + f.intensity * 0.4, power: 0.2, choir: 0.4 }),
  },
  prime1: {
    title: 'Variant Prime — I. Command', bpm: 128,
    chords: [chord(50), chord(46, 'M'), chord(48, 'M'), chord(45, 'M')],
    melody: PRIME_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true, toms: true,
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 1, bass: 1, arp: 0.6, drums: 1, power: 0.6, lead: 0.85, choir: f.maxpower ? 0.6 : 0.4 }),
  },
  prime2: {
    title: 'Variant Prime — II. Splice', bpm: 140,
    chords: [chord(50), chord(53, 'M'), chord(49, 'M'), chord(46, 'M')],
    melody: shift(PRIME_MOTIF, 12), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true, glitch: true,
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.7, choir: 0.6 }),
  },
  prime3: {
    title: 'Variant Prime — III. War of Realities', bpm: 152,
    chords: [chord(50), chord(46, 'M'), chord(53, 'M'), chord(48, 'M')],
    melody: shift(PRIME_MOTIF, 7), arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 2, 4, 6],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 10 ----------------
  lostsave: {
    title: 'Press Start (The Lost Save)', bpm: 96,
    chords: [chord(60, 'M'), chord(57), chord(53, 'M'), chord(55, 'M')],
    melody: SAVE_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 4, hats: '..x...x...x...x.',
    mix: (f) => ({ pad: 0.9, bass: 0.6, arp: 0.7, lead: 0.7, drums: 0.1 + f.intensity * 0.4, power: 0, choir: 0.3 }),
  },
  player2_1: {
    title: 'The Forgotten Player — I. Player Two', bpm: 134,
    chords: [chord(57), chord(53, 'M'), chord(60, 'M'), chord(55, 'M')],
    melody: shift(SAVE_MOTIF, -12), arp: { rate: 2, oct: 12 }, bassRate: 2, toms: true,
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 1, bass: 1, arp: 0.7, drums: 0.95, power: 0.5, lead: 0.8, choir: f.maxpower ? 0.6 : 0.35 }),
  },
  player2_2: {
    title: 'The Forgotten Player — II. Every Deleted World', bpm: 146,
    chords: [chord(57), chord(50), chord(53, 'M'), chord(52, 'M')],
    melody: shift(SAVE_MOTIF, -5), arp: { rate: 1, oct: 12, random: true }, bassRate: 2, toms: true, glitch: true, choirBars: [0, 4],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.7, choir: 0.6 }),
  },
  player2_3: {
    title: 'The Forgotten Player — III. The Last Day', bpm: 120,
    chords: [chord(57), chord(53, 'M'), chord(48, 'M'), chord(55, 'M')],
    melody: shift(SAVE_MOTIF, -12), arp: { rate: 2, oct: 24 }, bassRate: 2, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.......x.x.....', snare: '....x.......x...', hats: 'x...x...x...x...',
    mix: () => ({ pad: 1, bass: 1, arp: 0.6, drums: 0.9, power: 0.9, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 11 ----------------
  ascent: {
    title: 'Every Step Is Measured (The Ascent)', bpm: 100,
    chords: [chord(55, 'M'), chord(52), chord(48, 'M'), chord(50, 'M')],
    melody: ASCENT_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 4, choirBars: [3, 7], hats: '..x...x...x...x.',
    mix: (f) => ({ pad: 1, bass: 0.7, arp: 0.65, lead: 0.75, drums: 0.15 + f.intensity * 0.4, power: 0.1, choir: 0.5 }),
  },
  limit1: {
    title: 'The Limit — I. The Ceiling', bpm: 128,
    chords: [chord(50), chord(53, 'M'), chord(55, 'M'), chord(57)],
    melody: LIMIT_MOTIF, arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 1, bass: 1, arp: 0.6, drums: 0.95, power: 0.55, lead: 0.85, choir: f.maxpower ? 0.6 : 0.4 }),
  },
  limit2: {
    title: 'The Limit — II. Level Cap', bpm: 140,
    chords: [chord(50), chord(46, 'M'), chord(48, 'M'), chord(45, 'M')],
    melody: shift(LIMIT_MOTIF, 12), arp: { rate: 1, oct: 12 }, bassRate: 2, toms: true, choirBars: [0, 4],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.85, drums: 1, power: 0.85, lead: 0.7, choir: 0.6 }),
  },
  limit3: {
    title: 'The Limit — III. Beyond Omnipotence (the Forgotten God)', bpm: 150,
    chords: [chord(55, 'M'), chord(52), chord(60, 'M'), chord(50, 'M')],
    melody: FORGOTTEN_GOD_MOTIF, arp: { rate: 1, oct: 24, random: true }, bassRate: 1, toms: true, taiko: true, glitch: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.8, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  // ---------------- Chapter 12 ----------------
  zeropoint: {
    title: 'Where Everything Falls (The Zero Point)', bpm: 76,
    chords: [chord(52), chord(48, 'M'), chord(45), chord(47, 'sus')],
    melody: ZP_MOTIF, arp: { rate: 4, oct: 12 }, bassRate: 16, choirBars: [3, 7], hats: '................',
    mix: (f) => ({ pad: 1, bass: 0.6, arp: 0.5, lead: 0.6, drums: 0.05 + f.intensity * 0.3, power: 0, choir: 0.45 }),
  },
  zeropointStill: {
    title: 'Still (The Zero Point, After)', bpm: 72,
    chords: [chord(52, 'M'), chord(57, 'M'), chord(49), chord(54, 'M')],
    melody: shift(ZP_MOTIF, 4), piano: true, bassRate: 16,
    mix: () => ({ pad: 0.9, bass: 0.5, arp: 1, lead: 0.6, drums: 0, power: 0, choir: 0.3 }),
  },
  collapse1: {
    title: 'The Collapse — I. Zero', bpm: 126,
    chords: [chord(52), chord(48, 'M'), chord(50, 'M'), chord(47)],
    melody: shift(ZP_MOTIF, -12), arp: { rate: 2, oct: 12 }, bassRate: 2, taiko: true,
    kick: 'x...x...x...x...', snare: '....x.......x...', hats: 'x.x.x.x.x.x.x.x.',
    mix: (f) => ({ pad: 1, bass: 1, arp: 0.6, drums: 0.95, power: 0.5, lead: 0.85, choir: f.maxpower ? 0.6 : 0.4 }),
  },
  collapse2: {
    title: 'The Collapse — II. Battle City Falls', bpm: 140,
    chords: [chord(57), chord(53, 'M'), chord(60, 'M'), chord(55, 'M')],
    melody: shift(MAIN_THEME, -12), arp: { rate: 1, oct: 12 }, bassRate: 2, toms: true, riff: true, choirBars: [4, 5, 6, 7],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hats: 'xx.xxx.xxx.xxx.x',
    mix: () => ({ pad: 1, bass: 1, arp: 0.8, drums: 1, power: 0.9, lead: 0.85, choir: 0.6 }),
  },
  collapse3: {
    title: 'The Collapse — III. Game Over', bpm: 148,
    chords: [chord(50), chord(58, 'M'), chord(53, 'M'), chord(57)],
    melody: shift(AFTER_MOTIF, 12), arp: { rate: 1, oct: 24, random: true }, bassRate: 2, glitch: true, toms: true,
    kick: 'x.x...x.x.x...x.', snare: '....x.......x...', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 0.9, bass: 1, arp: 1, drums: 1, power: 0.7, lead: 0.9, choir: 0.5 }),
  },
  collapse4: {
    title: 'The Collapse — IV. Every World at Once', bpm: 156,
    chords: [chord(57), chord(53, 'M'), chord(48, 'M'), chord(55, 'M')],
    melody: EVERY_WORLD, arp: { rate: 1, oct: 12 }, bassRate: 1, toms: true, taiko: true, choirBars: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.xx', hats: 'xxxxxxxxxxxxxxxx',
    mix: () => ({ pad: 1, bass: 1, arp: 0.9, drums: 1, power: 1, lead: 1, choir: 1 }),
  },
  endRestore: {
    title: 'Everything As It Was (Ending — Restore)', bpm: 74,
    chords: [chord(57), chord(53, 'M'), chord(60, 'M'), chord(55, 'M')],
    melody: MAIN_THEME, piano: true, bassRate: 16, choirBars: [6, 7],
    mix: () => ({ pad: 0.9, bass: 0.6, arp: 1, lead: 0.75, drums: 0, power: 0, choir: 0.4 }),
  },
  endRecreate: {
    title: 'A Blank Page (Ending — Recreate)', bpm: 78,
    chords: [chord(52, 'M'), chord(57, 'M'), chord(54), chord(59, 'M')],
    melody: shift(ZP_MOTIF, 4), arp: { rate: 2, oct: 24 }, bassRate: 8, choirBars: [3, 7],
    mix: () => ({ pad: 1, bass: 0.5, arp: 0.8, lead: 0.7, drums: 0, power: 0, choir: 0.5 }),
  },
  endTogether: {
    title: 'Everyone Came (Ending — Together)', bpm: 88,
    chords: [chord(60, 'M'), chord(55, 'M'), chord(57), chord(53, 'M')],
    melody: shift(MAIN_THEME, 3), arp: { rate: 2, oct: 12 }, bassRate: 4, taiko: true, choirBars: [0, 2, 4, 5, 6, 7], hats: '..x...x...x...x.',
    mix: () => ({ pad: 1, bass: 0.8, arp: 0.7, lead: 0.9, drums: 0.4, power: 0, choir: 0.8 }),
  },
  credits: {
    title: 'Multiversal Collapse (End Credits)', bpm: 92,
    chords: [chord(57), chord(53, 'M'), chord(60, 'M'), chord(55, 'M')],
    melody: MAIN_THEME, arp: { rate: 2, oct: 12 }, bassRate: 4, taiko: true, choirBars: [4, 5, 6, 7], hats: 'x...x.x.x...x.x.',
    mix: () => ({ pad: 1, bass: 0.8, arp: 0.6, lead: 0.85, drums: 0.5, power: 0.2, choir: 0.6 }),
  },
};

// Soundtrack gallery entries (track + flags), unlocked as you hear them.
export const GALLERY = [
  { id: 'menu', track: 'menu', flags: {} },
  { id: 'explore', track: 'explore', flags: { intensity: 0.4 } },
  { id: 'combat', track: 'combat', flags: {} },
  { id: 'maxpower', track: 'combat', flags: { maxpower: true }, title: 'Maximum Power' },
  { id: 'boss1', track: 'boss1', flags: {} },
  { id: 'boss2', track: 'boss2', flags: {} },
  { id: 'boss3', track: 'boss3', flags: {} },
  { id: 'emotional', track: 'emotional', flags: {} },
  { id: 'explore2', track: 'explore2', flags: { intensity: 0.4 } },
  { id: 'echo', track: 'echo', flags: {} },
  { id: 'lab', track: 'lab', flags: {} },
  { id: 'raylee1', track: 'raylee1', flags: {} },
  { id: 'raylee2', track: 'raylee2', flags: {} },
  { id: 'raylee3', track: 'raylee3', flags: {} },
  { id: 'fractured', track: 'fractured', flags: { intensity: 0.3 } },
  { id: 'zero1', track: 'zero1', flags: {} },
  { id: 'zero2', track: 'zero2', flags: {} },
  { id: 'zero3', track: 'zero3', flags: {} },
  { id: 'forgotten', track: 'forgotten', flags: { intensity: 0.3 } },
  { id: 'king1', track: 'king1', flags: {} },
  { id: 'king2', track: 'king2', flags: {} },
  { id: 'king3', track: 'king3', flags: {} },
  { id: 'temple', track: 'temple', flags: { intensity: 0.3 } },
  { id: 'brady1', track: 'brady1', flags: {} },
  { id: 'brady2', track: 'brady2', flags: {} },
  { id: 'brady3', track: 'brady3', flags: {} },
  { id: 'spored', track: 'spored', flags: { intensity: 0.3 } },
  { id: 'queen1', track: 'queen1', flags: {} },
  { id: 'queen2', track: 'queen2', flags: {} },
  { id: 'queen3', track: 'queen3', flags: {} },
  { id: 'shorts', track: 'shorts', flags: { intensity: 0.3 } },
  { id: 'gavin1', track: 'gavin1', flags: {} },
  { id: 'gavin2', track: 'gavin2', flags: {} },
  { id: 'gavin3', track: 'gavin3', flags: {} },
  { id: 'afterlife', track: 'afterlife', flags: { intensity: 0.3 } },
  { id: 'omni1', track: 'omni1', flags: {} },
  { id: 'omni2', track: 'omni2', flags: {} },
  { id: 'omni3', track: 'omni3', flags: {} },
  { id: 'convergence', track: 'convergence', flags: { intensity: 0.4 } },
  { id: 'prime1', track: 'prime1', flags: {} },
  { id: 'prime2', track: 'prime2', flags: {} },
  { id: 'prime3', track: 'prime3', flags: {} },
  { id: 'lostsave', track: 'lostsave', flags: { intensity: 0.3 } },
  { id: 'player2_1', track: 'player2_1', flags: {} },
  { id: 'player2_2', track: 'player2_2', flags: {} },
  { id: 'player2_3', track: 'player2_3', flags: {} },
  { id: 'ascent', track: 'ascent', flags: { intensity: 0.3 } },
  { id: 'limit1', track: 'limit1', flags: {} },
  { id: 'limit2', track: 'limit2', flags: {} },
  { id: 'limit3', track: 'limit3', flags: {} },
  { id: 'zeropoint', track: 'zeropoint', flags: { intensity: 0.3 } },
  { id: 'collapse1', track: 'collapse1', flags: {} },
  { id: 'collapse2', track: 'collapse2', flags: {} },
  { id: 'collapse3', track: 'collapse3', flags: {} },
  { id: 'collapse4', track: 'collapse4', flags: {} },
  { id: 'endRestore', track: 'endRestore', flags: {} },
  { id: 'endRecreate', track: 'endRecreate', flags: {} },
  { id: 'endTogether', track: 'endTogether', flags: {} },
  { id: 'zeropointStill', track: 'zeropointStill', flags: {} },
  { id: 'credits', track: 'credits', flags: {} },
];

const LAYERS = ['pad', 'bass', 'arp', 'drums', 'power', 'lead', 'choir'];

export class Music {
  constructor(audio) {
    this.a = audio;
    this.cur = null;
    this.pending = null;
    this.flags = { intensity: 0, maxpower: false };
    this.timer = null;
    this.onTrack = null; // (galleryId) => void
  }

  get trackId() { return this.cur?.id || null; }

  play(id, { now = false } = {}) {
    if (!this.a.ready) { this.wanted = id; return; }
    if (this.cur && this.cur.id === id && !this.pending) return;
    if (!TRACKS[id]) return;
    if (!this.cur || now) this.start(id, this.a.now + 0.05);
    else this.pending = id;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 25);
  }

  /** Called when audio first becomes available. */
  resumeWanted() { if (this.wanted) { const w = this.wanted; this.wanted = null; this.play(w, { now: true }); } }

  stop(fade = 1) {
    if (this.cur) this.fadeOut(this.cur, fade);
    this.cur = null; this.pending = null;
  }

  setFlags(f) {
    Object.assign(this.flags, f);
    this.applyMix();
    if (this.cur) {
      const gid = this.cur.id === 'combat' && this.flags.maxpower ? 'maxpower' : this.cur.id;
      this.onTrack?.(gid);
    }
  }

  start(id, t) {
    const a = this.a, c = a.ctx;
    const def = TRACKS[id];
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(1, t + 0.25);
    out.connect(a.music);
    const delay = c.createDelay(1);
    delay.delayTime.value = (60 / def.bpm) * 0.75;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const dl = c.createGain(); dl.gain.value = 0.35;
    delay.connect(fb).connect(delay); delay.connect(dl).connect(out);
    const layers = {};
    for (const l of LAYERS) { const g = c.createGain(); g.gain.value = 0; g.connect(out); layers[l] = g; }
    const rs = c.createGain(); rs.gain.value = 0.22; out.connect(rs).connect(a.reverbSend);
    this.cur = { id, def, out, layers, delay, bar: 0, step: 0, next: t, spb: 60 / def.bpm / 4 };
    this.applyMix(true);
    this.onTrack?.(id === 'combat' && this.flags.maxpower ? 'maxpower' : id);
  }

  fadeOut(st, sec) {
    const t = this.a.now;
    st.out.gain.cancelScheduledValues(t);
    st.out.gain.setValueAtTime(st.out.gain.value, t);
    st.out.gain.linearRampToValueAtTime(0.0001, t + sec);
    setTimeout(() => { try { st.out.disconnect(); } catch { /* ignore */ } }, sec * 1000 + 3000);
  }

  applyMix(instant = false) {
    if (!this.cur) return;
    const m = this.cur.def.mix(this.flags);
    const t = this.a.now;
    for (const l of LAYERS) {
      const g = this.cur.layers[l].gain;
      const v = m[l] || 0;
      if (instant) g.setValueAtTime(v, t); else g.setTargetAtTime(v, t, 0.6);
    }
  }

  schedule() {
    if (!this.cur || !this.a.ready) return;
    const ahead = this.a.now + 0.15;
    let guard = 0;
    while (this.cur && this.cur.next < ahead && guard++ < 64) {
      const st = this.cur;
      if (st.step === 0 && this.pending && st.bar % 1 === 0) {
        const id = this.pending; this.pending = null;
        this.fadeOut(st, 0.6);
        this.start(id, st.next);
        continue;
      }
      if (st.next < this.a.now - 0.2) { st.next = this.a.now + 0.02; } // tab was asleep
      this.compose(st, st.next);
      st.next += st.spb;
      st.step++;
      if (st.step >= 16) { st.step = 0; st.bar++; }
    }
  }

  // ---------- composition ----------
  compose(st, t) {
    const d = st.def, s = st.step, bar = st.bar, L = st.layers;
    const ch = d.chords[bar % d.chords.length];
    const spb = st.spb, m = d.mix(this.flags);
    const on = (l) => (m[l] || 0) > 0.01;

    if (s === 0 && on('pad')) this.pad(ch.notes.map((n) => n + 12), t, spb * 16, L.pad, d.piano ? 0.05 : 0.07);
    if (on('bass') && s % d.bassRate === 0) this.bass(ch.root - 12, t, spb * Math.min(d.bassRate, 8) * 0.9, L.bass);
    if (on('arp') && d.arp && s % d.arp.rate === 0) {
      const tones = [...ch.notes, ch.notes[0] + 12, ch.notes[1] + 12];
      const i = d.arp.random ? Math.floor(Math.random() * tones.length) : (s / d.arp.rate) % tones.length;
      this.pluck(tones[i] + d.arp.oct, t, L.arp, st.delay);
    }
    if (on('arp') && d.piano && s % 2 === 0) {
      const tones = [ch.notes[0], ch.notes[1], ch.notes[2], ch.notes[0] + 12, ch.notes[2], ch.notes[1], ch.notes[0] + 12, ch.notes[2] + 12];
      this.piano(tones[(s / 2) % 8] + 12, t, spb * 6, L.arp);
    }
    if (on('lead') && d.melody) {
      const mb = d.melody[bar % d.melody.length];
      for (const [ms, mn, ml] of mb) if (ms === s) (d.piano ? this.piano(mn, t, spb * ml * 1.5, L.lead) : this.lead(mn, t, spb * ml, L.lead));
    }
    if (on('lead') && d.riff && !d.melody) {
      const rr = [0, 3, 6, 8, 10, 12, 14];
      if (rr.includes(s)) {
        const tones = [ch.notes[0] + 12, ch.notes[2] + 12, ch.notes[1] + 24, ch.notes[0] + 24];
        this.lead(tones[(rr.indexOf(s) + bar) % tones.length], t, spb * 2, L.lead);
      }
    }
    if (on('power')) {
      if (s % 2 === 0) this.power(ch.root - 12, t, spb * (s % 8 === 0 ? 1.8 : 0.9), L.power, s % 8 === 0 ? 1 : 0.6);
    }
    if (on('choir') && s === 0 && (!d.choirBars || d.choirBars.includes(bar % 8))) this.choir(ch.notes, t, spb * 16, L.choir);
    if (on('drums')) {
      if (d.taiko) {
        if (s === 0 || s === 8) this.tom(55, t, L.drums, 1);
        if (s === 14 && bar % 2 === 1) this.tom(80, t, L.drums, 0.6);
        if (bar % 8 >= 4 && s % 4 === 2) this.hat(t, L.drums, 0.3);
      }
      if (d.kick?.[s] === 'x') this.kick(t, L.drums);
      if (d.snare?.[s] === 'x') this.snare(t, L.drums);
      if (d.hats?.[s] === 'x') this.hat(t, L.drums, s % 4 === 0 ? 0.6 : 0.4);
      if (d.toms && bar % 4 === 3 && s >= 12) this.tom(140 - (s - 12) * 20, t, L.drums, 0.8);
      if (s === 0 && bar % 4 === 0 && d.kick) this.crash(t, L.drums);
      if (d.glitch && bar % 2 === 1 && s >= 14) { this.hat(t, L.drums, 0.4); this.hat(t + spb / 2, L.drums, 0.4); }
    }
  }

  // ---------- voices ----------
  envGain(dest, t, a, peak, hold, rel) {
    const g = this.a.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, hold));
    g.gain.linearRampToValueAtTime(0, t + Math.max(a, hold) + rel);
    g.connect(dest);
    return g;
  }
  pad(notes, t, dur, dest, vol) {
    const c = this.a.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.6;
    const g = this.envGain(dest, t, 0.6, vol, dur - 0.2, 0.9);
    lp.connect(g);
    for (const n of notes) for (const det of [-8, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 1);
    }
  }
  bass(n, t, dur, dest) {
    const c = this.a.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.2);
    const g = this.envGain(dest, t, 0.008, 0.32, dur * 0.7, dur * 0.3);
    lp.connect(g);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F(n); o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    const s = c.createOscillator(); s.type = 'sine'; s.frequency.value = F(n - 12); s.connect(g); s.start(t); s.stop(t + dur + 0.1);
  }
  pluck(n, t, dest, delay) {
    const c = this.a.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.25);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    lp.connect(g); g.connect(dest); g.connect(delay);
    for (const [type, det] of [['triangle', 0], ['square', -10]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = F(n); o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + 0.4);
    }
  }
  piano(n, t, dur, dest) {
    const c = this.a.ctx;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(1.2, dur));
    g.connect(dest);
    for (const [mul, vol, type] of [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.12, 'sine']]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = F(n) * mul;
      const og = c.createGain(); og.gain.value = vol; o.connect(og).connect(g); o.start(t); o.stop(t + Math.max(1.2, dur) + 0.1);
    }
  }
  lead(n, t, dur, dest) {
    const c = this.a.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 2;
    const g = this.envGain(dest, t, 0.02, 0.085, dur * 0.85, 0.12);
    lp.connect(g);
    const vib = c.createOscillator(); vib.frequency.value = 5.5; const vg = c.createGain();
    vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(0.3, dur)); vib.connect(vg);
    vib.start(t); vib.stop(t + dur + 0.2);
    for (const [type, det] of [['sawtooth', -6], ['square', 6]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = F(n); o.detune.value = det; vg.connect(o.detune);
      o.connect(lp); o.start(t); o.stop(t + dur + 0.2);
    }
  }
  power(n, t, dur, dest, vol) {
    const c = this.a.ctx;
    const ws = c.createWaveShaper(); ws.curve = this.a.dist.curve;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = this.envGain(dest, t, 0.005, 0.07 * vol, dur * 0.8, 0.06);
    ws.connect(lp).connect(g);
    for (const i of [0, 7, 12]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F(n + i); o.detune.value = Math.random() * 10 - 5; o.connect(ws); o.start(t); o.stop(t + dur + 0.1); }
  }
  choir(notes, t, dur, dest) {
    const c = this.a.ctx;
    const g = this.envGain(dest, t, 1.2, 0.09, dur - 0.5, 1.2);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 720; f1.Q.value = 3;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 4;
    f1.connect(g); f2.connect(g);
    for (const n of notes) for (const det of [-12, 0, 11]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F(n + 12); o.detune.value = det;
      o.connect(f1); o.connect(f2); o.start(t); o.stop(t + dur + 1.5);
    }
  }
  kick(t, dest) {
    const c = this.a.ctx;
    const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); g.connect(dest);
    const o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(g); o.start(t); o.stop(t + 0.35);
  }
  snare(t, dest) {
    const a = this.a, c = a.ctx;
    const n = c.createBufferSource(); n.buffer = a.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
    const g = c.createGain(); g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    n.connect(bp).connect(g).connect(dest); n.start(t, Math.random()); n.stop(t + 0.2);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const og = c.createGain(); og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og).connect(dest); o.start(t); o.stop(t + 0.12);
  }
  hat(t, dest, vol = 0.4) {
    const a = this.a, c = a.ctx;
    const n = c.createBufferSource(); n.buffer = a.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    const g = c.createGain(); g.gain.setValueAtTime(vol * 0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(hp).connect(g).connect(dest); n.start(t, Math.random()); n.stop(t + 0.06);
  }
  crash(t, dest) {
    const a = this.a, c = a.ctx;
    const n = c.createBufferSource(); n.buffer = a.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    n.connect(hp).connect(g).connect(dest); n.start(t, Math.random()); n.stop(t + 1.5);
  }
  tom(f, t, dest, vol) {
    const c = this.a.ctx;
    const g = c.createGain(); g.gain.setValueAtTime(0.8 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); g.connect(dest);
    const o = c.createOscillator(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    o.connect(g); o.start(t); o.stop(t + 0.55);
  }
}
