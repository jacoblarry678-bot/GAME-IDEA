/**
 * Lore pages, secrets and achievements for this build. All text here is
 * original to this non-canon continuity.
 */
export const LORE = [
  { id: 'lore1', title: 'Page 1 — Static', text: 'For three nights the sky over Battle City has flickered like a bad signal. People stopped looking up after the first night. I keep looking up. Some of the stars are in the wrong places, and some of them are not stars.' },
  { id: 'lore2', title: 'Page 2 — The Echoes', text: 'The things coming out of the cracks walk like people who forgot how. Triangles where their faces should be. They do not bleed when they break; they come apart like a save file failing to load.' },
  { id: 'lore3', title: 'Page 3 — Zero Point Residue', text: 'Readings near the Signal Tower match nothing on record except one: Zero Point residue. That should not be possible. Whatever is left of the Zero Point is not where it is supposed to be anymore.' },
  { id: 'lore4', title: 'Page 4 — Overlapping Streets', text: 'On 3rd Street, for eleven seconds, there were two of the same building. One of them was older, cleaner, like a memory of the street. Then it folded into the other one and the sidewalk was warm to the touch.' },
  { id: 'lore5', title: 'Page 5 — Variants', text: 'A witness swears she saw someone she knew walk out of the fracture. Same face, same voice, wrong eyes. When she said his name, he looked at her like she was the one who did not belong.' },
  { id: 'lore6', title: 'Page 6 — A Name in the Noise', text: 'Under the static there is a repeating pattern. When it is slowed down it is not a signal. It is a username. Most of the letters are corrupted. The last word is PLAYER.' },
  { id: 'lore7', title: 'Page 7 — Restoration Theory', text: 'If a fragment of the Zero Point can tear a hole between worlds, maybe enough of them could stitch the holes closed. Or maybe enough of them would let someone write the worlds over from scratch.' },
  { id: 'lore8', title: 'Page 8 — Between Dimensions', text: 'There are pockets up there. Places that were never finished. Someone has been living in one. There are two names scratched into the floor, and both of them have been crossed out and written again.' },
];

export const SECRETS = {
  oldPortal: { title: 'The Original Portal', text: 'A dormant portal frame, older than anything else in the district. Scratched into the base: "BATTLES I". It hums when you get close, like it remembers you.', ach: 'secret_portal' },
  cube: { title: "Ezra's Cube", text: 'A perfect cube, floating a hand-width above the roof, turning slowly. It is warm. It is also, somehow, watching. Probably best not to take it.', ach: 'secret_cube' },
  memorial: { title: "Fluffy's Memorial", text: 'Fresh flowers, a candle that never seems to burn down, and a hand-painted sign: FLUFFY — NEVER FORGOTTEN. Someone still comes here every day.', ach: 'secret_memorial' },
  couch: { title: "Mason's Legendary Couch", text: 'It has survived a building collapse, a rift storm and at least one Maximum Power shockwave. It has not survived Mason\'s snacks, judging by the crumbs.', ach: 'secret_couch' },
  flashlight: { title: "Brady's Flashlight", text: 'A battered flashlight with BRADY written on the side in marker. Still works. Still pointed at the darkest corner, like it is expecting something to be there.', ach: 'secret_flashlight' },
  invoices: { title: "Bryar's Unpaid Invoices", text: 'A stack of invoices addressed to Bryar Devine. FINAL NOTICE. FINAL FINAL NOTICE. PLEASE, BRYAR. One just says: "equipment upgrades (again)".', ach: 'secret_invoices' },
  archive: { title: 'Origins Season Two — Concept Archive', text: 'A sealed archive drive labelled ORIGINS S2 / CONCEPTS. Most of it is corrupted. The parts that load are sketches of places that were never finished, and a note: "someday."', ach: 'secret_archive' },
  gavin: { title: "Gavin's Allegiance", text: 'The graffiti keeps changing whenever you look away. GAVIN ♥ HEROES. GAVIN ♥ VILLAINS. GAVIN ♥ WHOEVER IS WINNING.', ach: 'secret_gavin' },
  pocket: { title: "Jluws and Chaos's Hidden Dimension", text: 'A pocket of unfinished reality hanging above the city. Two names are scratched into the floor — JLUWS and CHAOS — crossed out and written again, over and over.', ach: 'secret_pocket' },
  afterlife: { title: 'A Memory of the Gaming Afterlife', text: 'A glowing blue triangle, humming with something that feels like a memory you never had. When you touch it you hear, faintly, a menu sound.', ach: 'secret_afterlife' },
};

export const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'Glitch in the System', desc: 'Defeat your first corrupted echo.' },
  { id: 'maxpower', name: 'Maximum Power', desc: 'Transform for the first time.' },
  { id: 'perfect', name: 'Not Even Close', desc: 'Perform a perfect dodge.' },
  { id: 'parry', name: 'Denied', desc: 'Parry an attack.' },
  { id: 'reflect', name: 'Return to Sender', desc: 'Parry a projectile back at its owner.' },
  { id: 'combo25', name: 'Combo Breaker', desc: 'Land a 25-hit combo.' },
  { id: 'combo60', name: 'Unstoppable', desc: 'Land a 60-hit combo.' },
  { id: 'portal', name: 'Door to Anywhere', desc: 'Travel through a portal you opened.' },
  { id: 'destruction', name: 'Urban Renewal', desc: 'Destroy 150 building sections.' },
  { id: 'ult', name: 'Full Power', desc: 'Use an ultimate ability.' },
  { id: 'team', name: 'Better Together', desc: 'Perform a team combo with Isaiah.' },
  { id: 'anchors', name: 'Grounded', desc: 'Destroy all three Rift Anchors.' },
  { id: 'boss', name: 'Variant Defeated', desc: 'Defeat Rift Master Ezra.' },
  { id: 'chapter1', name: 'The First Glitch', desc: 'Complete Chapter 1.' },
  { id: 'restore', name: 'Good as New', desc: 'Restore the district with the Zero Point terminal.' },
  { id: 'level5', name: 'Leveling Up', desc: 'Reach level 5.' },
  { id: 'secret_portal', name: 'Where It All Began', desc: 'Find the original portal.', secret: true },
  { id: 'secret_cube', name: 'Cube Logic', desc: "Find Ezra's Cube.", secret: true },
  { id: 'secret_memorial', name: 'Never Forgotten', desc: "Visit Fluffy's memorial.", secret: true },
  { id: 'secret_couch', name: 'Seemingly Indestructible', desc: "Try very hard to destroy Mason's couch.", secret: true },
  { id: 'secret_flashlight', name: 'Pointed at the Dark', desc: "Find Brady's flashlight.", secret: true },
  { id: 'secret_invoices', name: 'Final Final Notice', desc: "Find Bryar's unpaid invoices.", secret: true },
  { id: 'secret_archive', name: 'Someday', desc: 'Open the Origins Season Two concept archive.', secret: true },
  { id: 'secret_gavin', name: 'Undecided', desc: "Catch Gavin's allegiance changing.", secret: true },
  { id: 'secret_pocket', name: 'Pocket Dimension', desc: 'Find the hidden dimension above the city.', secret: true },
  { id: 'secret_afterlife', name: 'Menu Sound', desc: 'Touch a memory of the Gaming Afterlife.', secret: true },
  { id: 'secret_lore', name: 'Archivist', desc: 'Collect every lore page.', secret: true },
];
