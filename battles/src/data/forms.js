/**
 * Colton's transformations. Only forms with `playable: true` exist in this
 * build (Base, Maximum Power, Atomic Zero, Corrupted Colton, Gaming Afterlife, Omnipotent God, Forgotten God); the rest are listed in the
 * Transformation Archive as not yet built.
 */
export const FORMS = {
  base: {
    id: 'base', name: 'Base Form', playable: true,
    speed: 1, dmg: 1, jump: 1, armor: 0, drain: 0, color: 0x3fa0ff, glow: 0.8,
    desc: 'Colton as he is: fast hands, portal blinks and reality-bending energy blasts. Energy regenerates steadily.',
    traits: ['Energy regenerates after a short pause', 'Ultimate: Rift Barrage — portal strikes on every nearby enemy', 'Blink: short-range portal teleport'],
  },
  maxpower: {
    id: 'maxpower', name: 'Maximum Power', playable: true,
    speed: 1.25, dmg: 1.5, jump: 1.3, armor: 30, drain: 5.5, color: 0xbfe6ff, glow: 3.2,
    desc: 'The Zero Point fragment cranks Colton past his limit. Everything hits harder and faster, but energy no longer regenerates on its own — it only comes back from landing hits. When it runs out, the form collapses and leaves him exhausted.',
    traits: ['+50% damage, +25% speed, higher jumps', 'Super armour against light hits', 'Every light hit releases a shockwave', 'Maximum Blast: bigger, piercing energy blasts that level buildings', 'Flash Step dodge', 'Ultimate: Maximum Overdrive Wave', 'Drains 5.5 energy/s; no passive regen; reverting early avoids exhaustion'],
  },
  atomic: {
    id: 'atomic', name: 'Atomic Zero', playable: true, chapter: 2,
    speed: 1.38, dmg: 1.95, jump: 1.45, armor: 50, drain: 9.5, color: 0x6ffff0, glow: 4.6, hair: 0x9ffff4,
    desc: 'The second Zero Point fragment splits Colton\'s power down to its core. Atomic Zero is the strongest energy form in this build and the hardest to keep alive: it burns energy almost twice as fast as Maximum Power, and running dry causes a meltdown that hurts him and leaves him exhausted for longer.',
    traits: ['+95% damage, +38% speed, highest jumps', 'Heavy super armour', 'Zero Pulse: every hit you land sets off a small atomic shock', 'Atomic Blast: a three-way spread of piercing blasts (30 energy)', 'Ultimate: Atomic Overdrive — a wider, stronger beam', 'Drains 9.5 energy/s; at zero energy: MELTDOWN (lose 20% health, exhausted 10 s)', 'Enter: hold T from Base Form or Maximum Power (needs a full charge from Base Form)'],
  },
  corrupted: {
    id: 'corrupted', name: 'Corrupted Colton', playable: true, chapter: 3,
    speed: 1.34, dmg: 2.15, jump: 1.42, armor: 55, drain: 0, hpDrain: 2.4, color: 0xb04cff, glow: 4.4, hair: 0xc070ff,
    desc: 'The corrupted fragment Colton kept from the Zero Point. Corrupted Colton hits harder than Atomic Zero, but it feeds on him instead of on energy: it burns his health every second and gives a little back for every hit he lands. Energy recharges normally in this form. If his health falls too low, the corruption throws him out.',
    traits: ['+115% damage, +34% speed', 'Heavy super armour', 'Burns 2.4% of max health per second instead of energy', 'Lifesteal: landed hits heal 18% of their damage', 'Void Pulse: landed hits set off a small corrupted shock', 'Void Blast: a three-way spread of corrupted blasts (30 energy)', 'Ultimate: Corrupted Overdrive', 'Reverts on its own below 15% health (exhausted 8 s)', 'Enter: hold T while in Atomic Zero, with at least 35% health. Unlocked by keeping the corrupted fragment at the end of Chapter 3'],
  },
  afterlife: {
    id: 'afterlife', name: 'Gaming Afterlife', playable: true, chapter: 8,
    speed: 1.32, dmg: 1.8, jump: 1.5, armor: 45, drain: 7.5, color: 0x38b6ff, glow: 4.2, hair: 0x8fd8ff,
    desc: 'The form the Gaming Afterlife gave back to Colton: glowing blue triangles, and the rules of a game nobody plays any more. It is not the strongest form, but it is the hardest to finish off — once per transformation, a hit that would knock him out spends an Extra Life instead. It burns energy faster than Maximum Power, and its blasts leave enemies marked so they take more damage.',
    traits: ['+80% damage, +32% speed, the highest jumps', 'Heavy super armour', 'EXTRA LIFE: once per transformation, a hit that would knock you out leaves you at 35% health instead', 'Triangle Blast: two piercing blue triangles that MARK what they hit (+25% damage taken for 6 s)', 'Respawners you defeat in this form stay down', 'Ultimate: Afterlife Overdrive', 'Drains 7.5 energy/s; at zero energy it collapses and leaves you exhausted', 'Enter: keep holding T past Atomic Zero (about one second) from Base Form or Maximum Power. Unlocked in Chapter 8'],
  },
  omnigod: {
    id: 'omnigod', name: 'Omnipotent God', playable: true, chapter: 9,
    speed: 1.4, dmg: 1.6, jump: 1.55, armor: 60, drain: 5, color: 0xffffff, glow: 5, hair: 0xffffff,
    desc: 'Every Omnipotent God Level, from One to Twelve, in a single form that has to be earned in the fight. Colton ascends at Level One; every few hits he lands raise his level, a white triangle in his crown and a little more damage — and burn energy faster. Heavy hits knock a triangle out of the crown. At Level Twelve, with twelve glowing white triangles, reality bends around him and the ultimate becomes a Reality Rewrite.',
    traits: ['Levels 1–12: each level adds +5% damage on top of +60%, and drains 1.1 more energy per second (6.1/s at Level 1, 18.2/s at Level 12)', 'Level up by landing hits (energy hits count double); landed hits also give back a little energy', 'Heavy hits, launches and big knockbacks drop you one level', 'White Triangles: two homing piercing triangles; from Level 6 a Triangle Volley of three to six', 'Level 12: dimensional distortion and REALITY REWRITE (R): a huge blast that heals you 30% and drops you to Level 8', 'Heavy super armour, very high jumps', 'At zero energy omnipotence collapses: exhausted for 10 s', 'Enter: in the Gaming Afterlife form, hold T (40 energy). Unlocked in Chapter 9'],
  },
  forgottengod: {
    id: 'forgottengod', name: 'Forgotten God', playable: true, chapter: 11, exclusive: true,
    speed: 1.45, dmg: 2.25, jump: 1.6, armor: 70, drain: 0, color: 0xdfe4f0, glow: 4.8, hair: 0xeef2ff,
    desc: 'The game\'s exclusive, non-canon final transformation. Past Level Twelve there is no Level Thirteen, so Colton stops counting and lets go: he becomes an outline of himself, a white wireframe with a crown of twelve dashed triangles. Nothing can cap, steal or measure him. The price is FADING: the form slowly forgets what it can do, one ability at a time, until there is nothing left to forget and he falls back to himself.',
    traits: ['+125% damage, +45% speed, the highest jumps', 'Heaviest super armour; energy regenerates as in Base Form', 'UNMEASURED: ignores damage caps, level caps, level theft and being made to forget', 'ERASE (E, 26 energy): a wide cone that erases enemies for 6 s — they cannot attack and take +25% damage', 'UNSEEN STEP (dodge): vanish for a second; nothing can target you. Your next hit is a FORGOTTEN STRIKE (+50% damage)', 'UNWRITE (R): a huge blast that erases everything nearby and clears every projectile and hazard', 'FADING: every 8 s the form forgets one of Block, Blink, Assist or Team Attack. Defeating an erased enemy remembers one and buys time', 'When there is nothing left to forget, it fades out: exhausted for 10 s', 'Enter: in Omnipotent God at Level 12, keep holding T for about a second. Unlocked in Chapter 11'],
  },
};

/** Isaiah's states, shaped like forms so shared player code can read them. */
export const ISAIAH_FORMS = {
  base: { id: 'base', name: 'Isaiah', speed: 0.96, dmg: 1, jump: 0.95, armor: 30, drain: 0, color: 0xffa23a, glow: 0.8 },
  overcharge: { id: 'overcharge', name: 'Overcharged', speed: 1.08, dmg: 1.35, jump: 1.05, armor: 60, drain: 0, color: 0xffd27a, glow: 2.8 },
};

export const ARCHIVE = [
  { id: 'base', name: 'Base Form' },
  { id: 'maxpower', name: 'Maximum Power' },
  { id: 'atomic', name: 'Atomic Zero' },
  { id: 'afterlife', name: 'Gaming Afterlife' },
  { id: 'omnigod', name: 'Omnipotent God (Levels 1–12)' },
  { id: 'corrupted', name: 'Corrupted Colton' },
  { id: 'forgottengod', name: 'Forgotten God', note: 'Exclusive non-canon transformation.' },
];
