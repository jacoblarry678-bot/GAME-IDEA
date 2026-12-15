/**
 * Colton's transformations. Only forms with `playable: true` exist in this
 * build; the rest are listed in the Transformation Archive as not yet built.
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
};

export const ARCHIVE = [
  { id: 'base', name: 'Base Form' },
  { id: 'maxpower', name: 'Maximum Power' },
  { id: 'atomic', name: 'Atomic Zero' },
  { id: 'afterlife', name: 'Gaming Afterlife' },
  ...Array.from({ length: 12 }, (_, i) => ({ id: `og${i + 1}`, name: `Omnipotent God Level ${i + 1}`, note: i === 11 ? 'Twelve glowing white triangles, dimensional distortion and reality manipulation.' : '' })),
  { id: 'corrupted', name: 'Corrupted Colton' },
  { id: 'forgotten', name: 'Forgotten God', note: 'Exclusive non-canon transformation.' },
];
