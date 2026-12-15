/**
 * Character Collection. Names and combat focus come from the design brief;
 * `status` says honestly what exists in this build.
 *   playable  – controllable now
 *   companion – fights beside you as an AI ally
 *   boss      – encountered as an enemy variant
 *   planned   – designed for later builds, not implemented
 *   secret    – hidden until discovered (also planned)
 */
export const ROSTER = [
  { id: 'colton', name: 'Colton Benton', style: 'Transformations, portals and reality manipulation', status: 'playable', look: 'colton',
    detail: 'Light/heavy combos, aerial strings, charged launcher and breaker, portal blink and portal pairs, energy blasts, perfect dodge, parry and counter, Maximum Power, two ultimates and a team combo.' },
  { id: 'isaiah', name: 'Isaiah Cox', style: 'Energy manipulation and powerful defensive abilities', status: 'companion', look: 'isaiah',
    detail: 'Follows you through Chapter 1. Fires energy bolts, throws punches, raises a protective barrier when you are in trouble and joins the Supernova Breaker team combo (V).' },
  { id: 'ezra', name: 'Ezra', style: 'Reality corruption and dimensional abilities', status: 'boss', look: 'ezra',
    detail: 'Met in this build as Rift Master Ezra — an alternate-timeline variant and the three-phase boss of Chapter 1.' },
  { id: 'bryar', name: 'Bryar Devine', style: 'Strategic combat and equipment upgrades', status: 'planned' },
  { id: 'paisley', name: 'Paisley Robinson', style: 'Mysterious supernatural abilities and illusions', status: 'planned' },
  { id: 'brady', name: 'Brady', style: 'Devil\'s Hand abilities and corrupted energy', status: 'planned' },
  { id: 'gavin', name: 'Gavin', style: 'Unpredictable abilities and allegiance mechanics', status: 'planned' },
  { id: 'zander', name: 'Zander Story', style: 'Maximum Strength and environmental interaction', status: 'planned' },
  { id: 'spencer', name: 'Spencer Lyons', style: 'Technological abilities and gadgets', status: 'planned' },
  { id: 'raylee', name: 'Raylee', style: 'Light and dark transformations', status: 'planned' },
  { id: 'mason', name: 'Mason', style: 'Defensive abilities and heavy attacks', status: 'planned' },
  { id: 'devin', name: 'Devin', style: 'Classic combat abilities', status: 'planned' },
  { id: 'gabe', name: 'Gabe Middleton', style: 'Rapid combat and combination attacks', status: 'planned' },
  { id: 'colten', name: 'Colten Goodlett', style: 'Agility and unique energy abilities', status: 'planned' },
  { id: 'boadie', name: 'Boadie', style: 'Defensive support and team abilities', status: 'planned' },
  { id: 'jluws', name: 'Jluws', style: 'Dimensional manipulation', status: 'planned' },
  { id: 'chaos', name: 'Chaos', style: 'Unstable multiversal abilities', status: 'planned' },
  { id: 'fluffy', name: 'Fluffy', style: 'Unlockable companion and secret playable character', status: 'secret' },
];

export const STATUS_LABEL = {
  playable: 'Playable',
  companion: 'AI companion',
  boss: 'Boss variant',
  planned: 'Not in this build',
  secret: 'Secret — not in this build',
};

/** Worlds for the Multiverse screen. Only Battle City exists in this build. */
export const WORLDS = [
  { id: 'battlecity', name: 'Battle City', desc: 'One district of the city: streets, rooftops, the plaza, a construction site, a park — fully destructible.', available: true },
  { id: 'original', name: 'The Original World', desc: 'A nostalgic take on the early Battles universe.', available: false },
  { id: 'afterlife', name: 'The Gaming Afterlife', desc: 'Floating platforms, glowing blue triangles and forgotten memories.', available: false },
  { id: 'spored', name: 'The Spored Universe', desc: 'An abandoned world of enormous fungal structures.', available: false },
  { id: 'fractured', name: 'The Fractured Multiverse', desc: 'A shifting landscape of destroyed timelines.', available: false },
  { id: 'temple', name: 'The Ancient Temple', desc: 'Resting place of the Devil\'s Hand: puzzles and guardians.', available: false },
  { id: 'forgotten', name: 'The Forgotten Dimension', desc: 'An unfinished reality of deleted timelines.', available: false },
  { id: 'shorts', name: 'Animated Shorts Universe', desc: 'A comedic bonus world.', available: false },
];

/** Multiplayer modes from the brief — none are implemented in this single-player slice. */
export const MP_MODES = [
  ['Multiversal Co-op', 'Up to four players exploring and fighting together.'],
  ['Battle Arena', '1v1, 2v2 and 3v3 competitive battles.'],
  ['Multiversal Royale', 'Large-scale mode in a collapsing dimension.'],
  ['Boss Raids', 'Up to eight players against enormous bosses.'],
];
