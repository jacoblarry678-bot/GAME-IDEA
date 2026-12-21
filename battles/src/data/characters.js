/**
 * Character Collection. Names and combat focus come from the design brief;
 * `status` says honestly what exists in this build.
 *   playable  – controllable now
 *   companion – fights beside you as an AI ally
 *   boss      – encountered as a boss variant
 *   echo      – fought as a hostile alternate-timeline Echo variant
 *   variant   – a corrupted version of Colton from a broken timeline (enemy)
 *   ally      – a non-combat ally (story and services)
 *   assist    – a friend from a deleted timeline, called into fights for a few seconds (Chapter 4)
 *   planned   – designed for later builds, not implemented
 *   secret    – hidden until discovered (also planned)
 */
export const ROSTER = [
  { id: 'colton', name: 'Colton Benton', style: 'Transformations, portals and reality manipulation', status: 'playable', look: 'colton',
    detail: 'Light/heavy combos, aerial strings, charged launcher and breaker, portal blink and portal pairs, energy blasts, perfect dodge, parry and counter, Maximum Power, Atomic Zero, Corrupted Colton (Chapter 3), the Gaming Afterlife form (Chapter 8: an Extra Life, Triangle Blast marks and Afterlife Overdrive), two ultimates and a team combo.' },
  { id: 'isaiah', name: 'Isaiah Cox', style: 'Energy manipulation and powerful defensive abilities', status: 'playable', look: 'isaiah',
    detail: 'AI companion in Chapter 1; playable from Chapter 2 (press C to switch). Shield-bash combos, a parry that refills energy, Barrier Dome (destroys projectiles, halves damage inside), homing Energy Volley, Overcharge and the Bastion Nova ultimate.' },
  { id: 'ezra', name: 'Ezra', style: 'Reality corruption and dimensional abilities', status: 'boss', look: 'ezra',
    detail: 'Met in this build as Rift Master Ezra — an alternate-timeline variant and the three-phase boss of Chapter 1.' },
  { id: 'bryar', name: 'Bryar Devine', style: 'Strategic combat and equipment upgrades', status: 'ally', look: 'bryar',
    detail: 'Runs an underground workshop beneath the construction site in Chapter 2, turning Glitch Shards into upgrades for both heroes. Not yet playable.' },
  { id: 'zero', name: 'Corrupted Zero Colton', style: 'Adaptation, timeline splitting and corruption', status: 'boss', look: 'zeroColton',
    detail: 'The Chapter 3 boss: Colton from a timeline where the fragment broke him. His shell adapts to whatever kind of attack you lean on; in Phase II he splits into copies tethered to a broken clock; in Phase III he turns Atomic Zero corrupt and fills you with corruption. Your Chapter 2 choice changes the last phase.' },
  { id: 'burnout', name: 'Burnout Colton', style: 'Stuck in Maximum Power', status: 'variant', look: 'burnoutColton',
    detail: 'A Colton who could never power down. Every attack builds heat; at full heat he overheats and is wide open.' },
  { id: 'hollow', name: 'Hollow Colton', style: 'A mimic with nothing left but the fight', status: 'variant', look: 'hollowColton',
    detail: 'Copies the last kind of attack you used, and blocks any kind you repeat three times in a row.' },
  { id: 'riftc', name: 'Rift Colton', style: 'Lost between portals', status: 'variant', look: 'riftColton',
    detail: 'Blinks through portals with a purple ring marking where he lands. Three blinks in a row leave him rift-sick and vulnerable. Summons Glitchlings through doors.' },
  { id: 'paisley', name: 'Paisley Robinson', style: 'Mysterious supernatural abilities and illusions', status: 'assist', look: 'paisley',
    detail: 'Met in Chapter 4 as a version from a deleted timeline, split into backup copies in the Memory Archive. Friend assist (key 2) — Mirage: three copies of you that enemies prefer to attack; a copy that is hit bursts and stuns. Not yet playable.' },
  { id: 'brady', name: 'Brady', style: 'Devil\'s Hand abilities and corrupted energy', status: 'boss', look: 'brady',
    detail: 'An explorer who found the Ancient Temple first. In Chapter 5 the Devil\'s Hand takes him as Corrupted Brady: three phases — the lantern and the Hand, the Hand fighting on its own (break it to expose him), then Brady fighting back from inside. If you destroy the Hand he becomes a friend assist (Sunflare, key 5). Not yet playable.' },
  { id: 'gavin', name: 'Gavin', style: 'Unpredictable abilities and allegiance mechanics', status: 'assist', look: 'gavin',
    detail: 'Went after PLAYER_UNKNOWN alone in Chapter 6 and ended up in a cocoon in the Spored Universe. Friend assist (key 6) — Mystery Box: confetti, snacks, a spring, a cardboard decoy… or a rubber chicken. In Chapter 7 a counterfeit of him shows up in the Animated Shorts Universe, and whether he stays on your side depends on how much he trusts you: if he does not, he hosts the final show himself as Gavin, Unboxed (prize wheel, shell game, anvils). Not yet playable.' },
  { id: 'gavinfake', name: 'Gavin™ — the Counterfeit', style: 'Same great boxes, now with a faceless partner', status: 'boss', look: 'gavinFake',
    detail: 'An original character: a copy of Gavin cut together from footage by PLAYER_UNKNOWN in the Animated Shorts Universe. The Chapter 7 boss if Gavin trusts you: a game-show host with a prize wheel (buzz it onto STUN! or OOPS!), a shell game and an anvil finale.' },
  { id: 'omnicolton', name: 'Alternate Omnipotent Colton', style: 'Omnipotent God Level Twelve: dimensional distortion and reality manipulation', status: 'boss', look: 'omniColton',
    detail: 'An original take on a version of Colton who took every power he was ever offered and never stopped. The Chapter 8 boss on the Throne of Triangles: his crown of glowing white triangles grows from three to six to twelve, and every triangle makes him harder to hurt. Break the crown (one hit per triangle, parries, poise breaks) to make him mortal; interrupt his Reality Rewrite by breaking four triangles, or stand on a floor triangle when it lands.' },
  { id: 'variantprime', name: 'Variant Prime', style: 'Command, splicing and the Reality Engine', status: 'boss', look: 'variantPrime',
    detail: 'An original character: the version of Colton who won his war and kept going, wearing the Reality Engine on his back. The Chapter 9 boss at the Collision Point: three war banners make him harder to hurt, the engine splices whole worlds into the arena and overheats (hit the engine from behind), and in the last phase he channels Total Convergence while his army fights your alliance. Break every node to interrupt it.' },
  { id: 'warvariant', name: 'War Variants', style: 'Alternate Coltons fighting for control of reality', status: 'variant', look: 'warVariant',
    detail: 'Original alternate-timeline Coltons from Chapter 9. They rally when two or more stand together (armour up — split them), captains smash the ground, and Reality Splicers drop patches of other worlds under your feet. In the War of Realities they fight the natives of each world as well as you.' },
  { id: 'forgottenplayer', name: 'The Forgotten Player', style: 'Forgetting, save states and every deleted world', status: 'boss', look: 'forgottenPlayer',
    detail: 'PLAYER_UNKNOWN, revealed: Wren, Colton\'s first friend and "player two" from the erased memories — an original character for this non-canon continuity. The Chapter 10 boss on the Last Day plaza: it fights like Colton and makes you FORGET abilities (pick the Memory back up to stagger it), remixes the worlds you saved and makes SAVE STATES (break the crystal or it reloads its health), then channels NOBODY CAME as the plaza falls away.' },
  { id: 'limit', name: 'The Limit', style: 'Caps, ceilings and measuring', status: 'boss', look: 'limit',
    detail: 'An original character for this non-canon continuity: the reason every power in every world stops at Twelve, a tall gold-and-white measure with a halo and a ceiling over its head. The Chapter 11 boss at the Summit of the Ascent: it caps the damage you deal, raises Cap Pylons that hold you at Maximum Power, then drops the ceiling and tries to Re-measure you. Only something it cannot count can beat it.' },
  { id: 'ascentenemies', name: 'Limiters & Hollow Crowns', style: 'Caps and stolen levels', status: 'enemy', look: 'hollowCrown',
    detail: 'Original Chapter 11 enemies from the Ascent. A Limiter is a flying gold measure: inside its ring your damage is capped and your Omnipotent God level is locked. A Hollow Crown is the shell of someone who reached Twelve and stopped; its hits steal your levels, and breaking it gives them back.' },
  { id: 'collapse', name: 'The Collapse', style: 'ZERO given a shape: pulls, adapts, ends games', status: 'boss', look: 'collapse',
    detail: 'The Chapter 12 final boss: an original entity made of the nothing between worlds, with ZERO where its heart should be. It adapts to the form that hurts it most and moves the fight through four universes — the Zero Point (THE PULL), Battle City (Falling Worlds), the Gaming Afterlife (GAME OVER) and the Convergence (the ZERO COUNTDOWN).' },
  { id: 'zeroenemies', name: 'Singularities & the Collapsed', style: 'Pulls and splits', status: 'enemy', look: 'collapsed',
    detail: 'Chapter 12 enemies at the Zero Point. A Singularity is a small floating piece of ZERO that pulls everyone near it and bursts — stagger it to break the pull. The Collapsed are two worlds folded into one body: when one falls, it splits into the two enemies it was made of.' },
  { id: 'lostenemies', name: 'Erasers & Attract Ghosts', style: 'Forgetting and learning', status: 'enemy', look: 'eraser',
    detail: 'Original Chapter 10 enemies from the Lost Save. An Eraser\'s hit makes you forget one ability until the timer runs out or that Eraser is destroyed. An Attract Ghost is an arcade demo player that learns: four hits of the same kind in a row and it reads that kind for six seconds.' },
  { id: 'fungusqueen', name: 'The Fungus Queen', style: 'Spores, roots and the Great Bloom', status: 'boss', look: 'fungusQueen',
    detail: 'An original character: the gardener of the Spored Universe, who keeps everything "safe" by putting it to sleep. The Chapter 6 boss: rooted and fed by three Spore Hearts, then walking with a cap that turns light hits, then channelling the Great Bloom. Burn her heart, or cure her.' },
  { id: 'zander', name: 'Zander Story', style: 'Maximum Strength and environmental interaction', status: 'echo', look: 'zander',
    detail: 'Fought in Chapter 2 as Echo Zander, an alternate-timeline version: haymakers that leave him open when they miss, ground quakes, and chunks of the street thrown at you. The real Zander is not yet playable.' },
  { id: 'spencer', name: 'Spencer Lyons', style: 'Technological abilities and gadgets', status: 'assist', look: 'spencer',
    detail: 'Met in Chapter 4 as a version from a deleted timeline, stuck in a corrupted save file. Friend assist (key 1) — Gadget Drone: a turret drone that follows you for 10 s and fires energy bolts. Not yet playable.' },
  { id: 'raylee', name: 'Raylee', style: 'Light and dark transformations', status: 'boss', look: 'raylee',
    detail: 'Met in Chapter 2 as Darth Raylee, a variant who chose the dark: a three-phase boss who shifts between light and dark stances, hides in a shroud until the Light Beacons are lit, and reads which kind of attack you rely on.' },
  { id: 'mason', name: 'Mason', style: 'Defensive abilities and heavy attacks', status: 'echo', look: 'mason',
    detail: 'Fought in Chapter 2 as Echo Mason: a frontal guard that only heavy hits, Atomic Zero or attacks from behind can break, shield charges and ground slams.' },
  { id: 'devin', name: 'Devin', style: 'Classic combat abilities', status: 'planned' },
  { id: 'gabe', name: 'Gabe Middleton', style: 'Rapid combat and combination attacks', status: 'echo', look: 'gabe',
    detail: 'Fought in Chapter 2 as Echo Gabe: lightning rush combos that a well-timed parry breaks, zig-zag flurries and thrown energy knives.' },
  { id: 'colten', name: 'Colten Goodlett', style: 'Agility and unique energy abilities', status: 'planned' },
  { id: 'boadie', name: 'Boadie', style: 'Defensive support and team abilities', status: 'assist', look: 'boadie',
    detail: 'Met in Chapter 4 holding a ward line on the edge of the Deleted Desert. Friend assist (key 3) — Ward: a dome where you stand that cuts damage by 80%, heals, and shelters from Sandfall. Not yet playable.' },
  { id: 'jluws', name: 'Jluws', style: 'Dimensional manipulation', status: 'ally', look: 'jluws',
    detail: 'Keeps the camp in the Forgotten Dimension with Chaos, scratching their names back in every morning. Not yet playable.' },
  { id: 'chaos', name: 'Chaos', style: 'Unstable multiversal abilities', status: 'ally', look: 'chaos',
    detail: 'Keeps the camp in the Forgotten Dimension with Jluws. Thinks whatever deletes the worlds starts in the desert. Not yet playable.' },
  { id: 'sandking', name: 'The Storm Sand King', style: 'Sand, storms and the hourglass', status: 'boss', look: 'sandKing',
    detail: 'The Chapter 4 boss: ruler of the Deleted Desert, where erased worlds end up as sand. He burrows (a heavy hit drags him out), raises a storm whose drifting Eye is the only safe ground, and turns the hourglass for Sandfall — render a shelter or call Boadie\'s Ward. Your choice at the end decides whether he becomes a friend assist.' },
  { id: 'fluffy', name: 'Fluffy', style: 'Unlockable companion and secret playable character', status: 'secret' },
];

export const STATUS_LABEL = {
  playable: 'Playable',
  companion: 'AI companion',
  boss: 'Boss variant',
  echo: 'Echo variant (enemy)',
  variant: 'Corrupted Colton (enemy)',
  enemy: 'Enemy',
  ally: 'Ally — not playable',
  assist: 'Friend assist — not playable',
  planned: 'Not in this build',
  secret: 'Secret — not in this build',
};

/** Worlds for the Multiverse screen. Entries with available: true exist in this build (Battle City and the chapter worlds). */
export const WORLDS = [
  { id: 'battlecity', name: 'Battle City', desc: 'One district of the city: streets, rooftops, the plaza, a construction site, a park — fully destructible — and Bryar\'s underground workshop.', available: true },
  { id: 'original', name: 'The Original World', desc: 'A nostalgic take on the early Battles universe.', available: false },
  { id: 'afterlife', name: 'The Gaming Afterlife', desc: 'Where finished games go: floating platforms over a blue void, phase tiles that blink on a beat, a Hall of Saves, a CONTINUE? screen that never reaches zero, the Memory Core and the Throne of Triangles. Respawners, Pixel Wisps and five erased memories.', available: true },
  { id: 'convergence', name: 'The Convergence', desc: 'Where the multiverse collides: six worlds that were already gone (the Fractured Multiverse, the Forgotten Dimension, the Ancient Temple, the Spored Universe, the Animated Shorts and the Gaming Afterlife) pressed together as wedges around the Collision Point. Six reality anchors to capture, a ceasefire table, a spire that drinks the fronts, and Variant Prime\'s army.', available: true },
  { id: 'lostsave', name: 'The Lost Save', desc: 'SAVE 00: a small half-loaded town from Colton\'s erased memories, under an arcade sunset that never finishes setting. The Highscore arcade, two-player pads and a rooftop, Rain Street, a loading wall that is really a bridge, and the Last Day plaza with a bench and a lamp.', available: true },
  { id: 'ascent', name: 'The Ascent', desc: 'A stair of floating tiers above the sky, reached by a white beam from Battle City: the Threshold camp, four tiers behind Level Gates III, VI, IX and XII, Level Wells, a Cap Field, and the Summit under a ceiling that has held every power at Twelve.', available: true },
  { id: 'zeropoint', name: 'The Zero Point', desc: 'Where every fragment came from: white floors over an ink-black void, reached by a white door on Battle City\'s far north-west road. The Landing and its camp, the round Core under ZERO, and six rift islands, one for every world that already collided — each pouring its world into ZERO until its Rift Heart breaks.', available: true },
  { id: 'spored', name: 'The Spored Universe', desc: 'An abandoned world consumed by enormous fungal structures: the Sporewood and its drifting spore clouds, a wall of mycelium only fire burns, the Cocoon Hollow, the Canopy of shelf fungi and bounce caps, and the Queen\'s Garden. Lumen Springs wash the spores off.', available: true },
  { id: 'fractured', name: 'The Fractured Multiverse', desc: 'A shifting landscape of destroyed timelines. In this build: its first stretch — seven floating islands of broken seconds (a frozen fight, an endless fire, a grey street, a door graveyard, a quiet bench) around the Zero Point.', available: true },
  { id: 'temple', name: 'The Ancient Temple', desc: 'The original resting place of the Devil\'s Hand: a dark Hall of Glyphs read by lantern light, four hidden chambers behind cracked walls, a Gallery of Mirrors that bends sunlight to a seal, the Guardian Court and the Sanctum of the Hand.', available: true },
  { id: 'forgotten', name: 'The Forgotten Dimension', desc: 'An unfinished reality of missing characters, abandoned memories and deleted timelines: grey-box slabs over a level-editor grid, wireframe bridges that energy renders solid, a Memory Archive, Jluws and Chaos\'s camp and the Deleted Desert under a giant hourglass.', available: true },
  { id: 'shorts', name: 'Animated Shorts Universe', desc: 'A comedic bonus world drawn in thick outlines: a title card, Main Street, a lot full of mystery boxes (some of them breathing), Bryar\'s repair shop and its overdue notices, Mason\'s hill and a couch that is fine, and the Ezra Industries box factory with its BOX OFFICE soundstage. Cartoon physics: big falls only squash you.', available: true },
];

/** Multiplayer modes from the brief — none are implemented in this single-player slice. */
export const MP_MODES = [
  ['Multiversal Co-op', 'Up to four players exploring and fighting together.'],
  ['Battle Arena', '1v1, 2v2 and 3v3 competitive battles.'],
  ['Multiversal Royale', 'Large-scale mode in a collapsing dimension.'],
  ['Boss Raids', 'Up to eight players against enormous bosses.'],
];
