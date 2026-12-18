# Build status — what is real, what is planned

This file says exactly what the build contains. Nothing below is listed as
working unless it can be played.

## Vertical-slice checklist (from the brief)

| Requirement | Status | Where |
|---|---|---|
| Functional main menu | ✅ Continue, New Game, Multiverse, Multiplayer (info only, see below), Sandbox, Character Collection, Transformation Archive, Settings, Extras | `ui/menus.js` |
| One explorable Battle City district | ✅ about 240 m × 240 m: 4×4 city blocks, a central plaza, a park, a construction site, 3 tall landmarks and about 3,000 destructible building sections, plus props and a skyline | `world/` |
| Playable Colton | ✅ | `entities/player.js` |
| Third-person movement & camera | ✅ run, sprint, double jump, dodge, collision-aware camera, lock-on, over-the-shoulder aim, gamepad | `game/camera.js`, `core/input.js` |
| Working combat | ✅ 4-hit ground chain, finishers, charged launcher and breaker, 3-hit aerial string with juggle and spike, block, parry, counter, perfect dodge, energy blasts, projectile reflect, 2 ultimates, team combo, hit-stop, damage numbers, combo counter | `entities/player.js`, `combat/` |
| Maximum Power transformation | ✅ changes gameplay: damage ×1.5, speed ×1.25, higher jumps, super armour, shockwave lights, piercing blasts that level buildings, flash-step dodge, its own ultimate, energy drain with no passive regen, exhaustion | `data/forms.js`, `entities/player.js` |
| Basic portal mechanics | ✅ blink (tap F), aimed portal pairs (hold F) that keep momentum and camera direction, roof-edge placement, permanent world portals (old portal → tower roof, construction site → pocket dimension) | `world/portals.js` |
| Enemy AI | ✅ Glitchlings (melee swarmers), Sentries (flying, ranged), Brutes (armoured, unblockable slam, charge). They take turns to attack, strafe, avoid obstacles and spawn from rifts | `entities/enemy.js` |
| One multi-phase boss | ✅ Rift Master Ezra. Phase I: duelist. Phase II: shielded in the air, fed by 3 Rift Anchors on rooftops you reach by portal. Phase III: enraged, the sky becomes a rift, the arena shrinks and buildings break. Each phase has its own music | `entities/boss.js`, `game/cinematics.js` |
| Health & energy systems | ✅ health, energy, transformation charge, ultimate meter, team meter, Isaiah's shield, XP and levels, health and energy orbs | |
| Save & load | ✅ autosave at checkpoints and 3 manual slots (from pause, not during combat). Saves hold position, stats, story step, unlocks, district destruction, collected secrets, time of day and weather. There is also a profile for achievements, lore, soundtrack, forms and stats. Saves carry a version number | `core/save.js`, `game/game.js` |

## Chapter 2 — Return to Battle City

| Feature | Status | Where |
|---|---|---|
| Chapter 2 story | ✅ Opening, street fight, Echo Zander at the construction site, the freight elevator down to Bryar's lab, restoring power to the scanner, the Echo Gabe ambush, the second fragment on the Battle City Tower roof, Echo Mason in the park, then Darth Raylee. Cutscenes can be skipped. Can be started from New Game (starts at level 5), or straight after Chapter 1 from the end card | `game/chapter2.js`, `game/cinematics2.js`, `data/story2.js` |
| Isaiah playable + character switching | ✅ Press C in Chapter 2, free roam and Sandbox. You take over the other hero's body on the field and the AI takes the one you leave. Level, XP and the team meter are shared. Switching is blocked during cutscenes, mid-move or while your partner is down. Isaiah's kit: shield-bash chain and hammer finisher, a block that refills energy, Barrier Dome, a homing Energy Volley, Overcharge and the Bastion Nova ultimate. Colton's AI blinks in to strike and fires a cover blast | `entities/isaiah-player.js`, `entities/colton-ai.js`, `game/party.js` |
| Atomic Zero | ✅ Hold T with a full charge, or hold T while in Maximum Power. Damage ×1.95, a three-way blast, a Zero Pulse on hits, a wider overdrive beam. It drains 9.5 energy a second; running out causes a meltdown (10 s exhausted, −20% max health until you respawn) | `data/forms.js`, `entities/player.js` |
| Echo variants (elites) | ✅ Echo Zander (haymaker that leaves him open on a miss, quake waves, thrown debris you can parry), Echo Gabe (rush combos a parry breaks, zig-zag flurries, knives), Echo Mason (frontal guard that only heavy hits, Atomic Zero or hits from behind break, shield charge, slam) | `entities/echo.js` |
| Darth Raylee (3 phases) | ✅ Phase I: light lances (parry them back), radiant dashes, pillars of light. Phase II: she hides in a shroud and the park goes dark until you light 3 Light Beacons (energy attacks charge them fastest). Phase III: she swaps between a light stance (punishes melee with a riposte) and a dark stance (absorbs energy attacks), plus an eclipse attack | `entities/raylee.js` |
| Underground facility | ✅ Bryar's lab under the construction site, reached by a freight elevator. It is lit as an interior and has its own music | `world/lab.js` |
| Bryar's workshop | ✅ Glitch Shards drop from enemies, Echoes and bosses. 7 upgrades with 2–3 tiers each (health, energy, energy damage, melee damage, cheaper portals and dome, faster charge, stronger shields). Both heroes use them and they are kept in your save. There is no other currency, nothing costs real money, and there are no loot boxes | `game/upgrades.js`, `ui/menus.js` |
| End-of-chapter choice | ✅ Restore Raylee (orbs heal 50% more, team meter fills 25% faster) or take her power (+10% damage, transformations drain 10% slower). The choice is stored in the save and the profile. The later chapters that would react to it are **not** built | `game/game.js` |
| Music, lore, achievements | ✅ 6 new procedural tracks (Chapter 2 exploration, Echo fights, the workshop, three Raylee phases), 3 new lore pages, 16 new achievements | `audio/music.js`, `data/lore.js` |
| Sandbox / free roam | ✅ Sandbox adds Echo variants, Darth Raylee and her starting phase, starting as Isaiah, and starting in Atomic Zero. Free roam has switching; Atomic Zero and the workshop unlock there once you reach them in the story | `game/game.js` |

## Chapter 3 — The Broken Timeline

| Feature | Status | Where |
|---|---|---|
| Chapter 3 story | ✅ A late-night opening in the plaza, the rift gate, arrival in the Fractured Multiverse, a Rewind Wraith ambush on the frozen island, Timeline Lock 1, Burnout Colton, Hollow Colton, Rift Colton, Timeline Lock 2, then Corrupted Zero Colton at the Zero Point. Cutscenes can be skipped. Can be started from New Game (level 8, Atomic Zero; asks for a Chapter 2 choice if none is saved) or from the Chapter 2 end card | `game/chapter3.js`, `game/cinematics3.js`, `data/story3.js` |
| The Fractured Multiverse | ✅ A separate zone: 7 main islands of broken timelines (a street, a frozen fight, an endless fire, a grey street of hollow people, a door graveyard, a centre stone and the Zero Point) plus a lower ledge, stepping stones and a quiet island. Void falls (−10% health, back to the last solid ground; enemies that fall are destroyed), phasing bridges, Timeline Locks that rewind bridges into place, a rift spring, floating debris, its own music. The AI keeps enemies from walking off edges, and your partner warps after you if stranded | `world/fractured.js`, `world/collision.js` |
| Rewind Wraith (new enemy) | ✅ Records the last 3 seconds and snaps back, taking back the health it lost; a ring shows where it will return to. Heavy hits, launchers and spikes break its clock for 3 s | `entities/enemy.js` |
| Corrupted Coltons (elites) | ✅ Burnout Colton (every attack builds heat; at 100% he overheats and takes 60% more damage), Hollow Colton (copies your last attack type and blocks any type you repeat three times), Rift Colton (blinks with a telegraphed landing ring, portal volleys, summons; three blinks leave him rift-sick) | `entities/variants.js` |
| Corrupted Zero Colton (3 phases) | ✅ Phase I: an adaptive shell — use one attack type (light, heavy or energy) six times in eight hits and it takes only 30%. Phase II: he splits into two copies and is tethered to a broken clock; he takes half damage while a copy stands, shattering both stuns him and he splits again later. Phase III: Corrupted Atomic — purple pools and his attacks fill your Corruption meter, which bursts at 100%; a jumpable beam, Zero Nova (then he overheats) and falling pillars | `entities/zero-colton.js` |
| Chapter 2 choice matters | ✅ If you restored Raylee, she appears in Phase III, strikes him every few seconds and cleanses your corruption. If you took her power, corruption builds 20% slower and a burst hurts him instead of you | `entities/zero-colton.js` |
| Corrupted Colton form | ✅ Hold T in Atomic Zero (at least 35% health). Damage ×2.15, heavy armour, no energy drain; burns 2.4% health a second, 18% lifesteal, Void Pulse and Void Blast, Corrupted Overdrive. Throws you out below 15% health | `data/forms.js`, `entities/player.js` |
| End-of-chapter choice | ✅ Keep the fragment (unlocks Corrupted Colton) or give it to Bryar (+150 shards and the Zero Anchor upgrade: more damage, slower transformation drain). Saved in the save and the profile. Later chapters that would react to it are **not** built | `game/game.js`, `game/upgrades.js` |
| Collectibles, music, achievements | ✅ 6 Memory Shards, 3 lore pages, a secret (the quiet timeline), 4 new procedural tracks (the zone and three Zero Colton phases), 15 new achievements | `world/fractured.js`, `audio/music.js`, `data/lore.js` |
| Sandbox / free roam | ✅ Sandbox adds Rewind Wraiths, the three corrupted Coltons, Zero Colton (fought at the Zero Point) and starting as Corrupted Colton after Chapter 3. After Chapter 3 the plaza's rift gate stays open in free roam, and the Multiverse screen can start free roam in the zone, with Wraith ambushes on the islands | `game/game.js`, `ui/menus.js` |
| Saves | ✅ Saving works inside the zone (not during fights): which zone you are in, the bridges and the locks are stored | `world/fractured.js` |

## Chapter 4 — Forgotten Friends

| Feature | Status | Where |
|---|---|---|
| Chapter 4 story | ✅ An early-morning opening that depends on the Chapter 3 choice, a draft gate at the west intersection, arrival on the Loading Edge, rendering the first bridge, a Null ambush, Spencer's corrupted save (render three save nodes), Paisley's four copies in the Memory Archive, Jluws and Chaos's camp, holding Boadie's ward against Sand Soldiers, then the Storm Sand King in the Deleted Desert, the choice, and an ending at the camp. Cutscenes can be skipped. Can be started from New Game (level 11; asks for a Chapter 3 choice if none is saved) or from the Chapter 3 end card | `game/chapter4.js`, `game/cinematics4.js`, `data/story4.js` |
| The Forgotten Dimension | ✅ A separate zone west of the district: 6 slabs of unfinished world over a level-editor grid (the Loading Edge, the Draft District, the Memory Archive, the camp, the Deleted Desert and a small TODO slab), grey-box buildings labelled like files, a giant hourglass, void falls, its own sky and music. **Rendering:** wireframe drafts (6 bridges, a flight of stairs, 3 save nodes, 3 Sandfall shelters) turn solid when a hero's energy blast passes through them and fade back after about 15 s (never under your feet); blasts fired roughly at an outline aim at it | `world/forgotten.js` |
| Nulls and Sand Soldiers (new enemies) | ✅ Nulls: physical hits pass through them until an energy hit renders them for 6 s; unrendered ones skip sideways. Sand Soldiers: burrow, travel under the sand and erupt under you after a telegraph ring | `entities/forgotten-enemies.js` |
| Friend assists | ✅ Spencer (1, turret drone that fires energy bolts and renders Nulls), Paisley (2, three decoy copies that enemies prefer and that burst and stun when hit), Boadie (3, a ward: −80% damage, healing, storm and Sandfall cover), the Storm Sand King (4, alliance ending: a sandstorm that grinds and slows enemies). Each recharges after use (28–45 s). HUD chips show recharge; X calls the selected friend and Z switches. Earned only in the story, then kept for free roam and the sandbox | `game/assists.js`, `ui/ui.js` |
| The Storm Sand King (3 phases) | ✅ Phase I: sand-blade combos, telegraphed spear lines, quicksand pools, Sand Soldier summons, and burrowing (a heavy hit on the mound drags him out and stuns him). Phase II: a sandstorm hurts you anywhere outside a drifting Eye; he takes a quarter damage in the storm unless exposed after a storm dash; tornadoes. Phase III: he grows, and every 18 s the hourglass empties into Sandfall (40% of max health) unless you are under a rendered shelter or Boadie's Ward; afterwards he is exhausted and takes extra damage | `entities/sand-king.js` |
| Chapter 3 choice matters | ✅ The opening is different if Colton kept the fragment or gave it to Bryar, and the Corrupted Colton form is available only if he kept it | `game/cinematics4.js`, `game/game.js` |
| End-of-chapter choice | ✅ Offer the King an alliance (he becomes friend assist 4) or seal him away (+200 shards and the Friendship Weave upgrade: friend assists recharge faster). Saved in the save and the profile. Later chapters that would react to it are **not** built | `game/game.js`, `game/upgrades.js` |
| Collectibles, secrets, music, achievements | ✅ 6 Lost Save Files, 5 replayable Abandoned Memories, 3 lore pages, a secret (the TODO note), 4 new procedural tracks (the zone and three King phases), 17 new achievements | `world/forgotten.js`, `audio/music.js`, `data/lore.js` |
| Sandbox / free roam | ✅ Sandbox adds Nulls, Sand Soldiers, the Storm Sand King (fought in the Deleted Desert) and the friend assists you have earned. After Chapter 4 the draft gate stays open in free roam, the Multiverse screen can start free roam in the zone with everyone at the camp, and unrendered things load in around you | `game/game.js`, `ui/menus.js` |
| Saves | ✅ Saving works inside the zone (not during fights): permanent drafts, the cage, Paisley's puzzle, where everyone is, viewed memories and unlocked assists are stored | `world/forgotten.js`, `game/assists.js` |

## Chapter 5 — The Devil's Hand

| Feature | Status | Where |
|---|---|---|
| Chapter 5 story | ✅ An evening opening in Battle City where Brady shows Colton and Isaiah that the Devil's Hand reacts to the Zero Point fragments, a temple gate at the north-west intersection, Brady's camp in the Sun Court, the Hall of Glyphs, the Mirror Gallery, the Guardian Court, then Corrupted Brady in the Sanctum of the Hand, the choice, and an ending at the camp. Cutscenes can be skipped. Can be started from New Game (level 14 with the friends; asks for a Chapter 4 choice if none is saved) or from the Chapter 4 end card | `game/chapter5.js`, `game/cinematics5.js`, `data/story5.js` |
| The Ancient Temple | ✅ A separate zone north of the district: eight rooms on one floor behind 8 m walls (Sun Court, Hall of Glyphs, four hidden chambers, Mirror Gallery, Guardian Court, Sanctum), three doors, a dusk sky, torches, statues and its own music. **Lantern:** in the dark rooms Brady's flashlight follows the camera; resting it on a glyph reveals it (three Sun Glyphs open the Glyph Door; four hand glyphs open hidden chambers). **Mirrors:** four mirrors turn with G or an energy blast; the light has to reach the Sun Seal and charge it | `world/temple.js` |
| Guardians and Grasping Hands (new enemies) | ✅ Guardians: stone skin takes a quarter damage until cracked by a parry or a heavy hit while their fists are stuck after a slam; cracked, they take extra damage. Grasping Hands rise after a ring telegraph, hold you briefly and swipe until broken or they sink | `entities/temple-enemies.js` |
| Corrupted Brady (3 phases) | ✅ Phase I: combos, Grasping Hands, a long reach that yanks you in, a leap, a sweeping lantern beam. Phase II: the Hand detaches and fights on its own (slams that get it stuck, sweeps); Brady takes a quarter damage until the Hand is broken, then is exposed for 9 s. Phase III: falling stones, and every 12–15 s Brady resists the Hand from inside for 4.5 s (double damage) | `entities/corrupted-brady.js` |
| Chapter 4 choice matters | ✅ The King's Sandstorm assist comes along only if he is an ally, and the opening reflects it | `game/cinematics5.js`, `game/game.js` |
| End-of-chapter choice | ✅ Destroy the Hand (+100 shards; Brady becomes friend assist 5, Sunflare: a cone flash that stuns enemies and cracks guardians) or bind it to the fragments (Colton's base-form ultimate becomes Devil's Grasp: a giant hand pulls enemies together, pins them and slams down). Saved in the save and the profile. Later chapters that would react to it are **not** built | `game/game.js`, `game/assists.js`, `entities/player.js` |
| Collectibles, secrets, music, achievements | ✅ 6 Temple Relics, 4 hidden chambers, 4 inscriptions, 2 lore pages, a secret (Brady's journal), 4 new procedural tracks (the temple and three Brady phases), 17 new achievements | `world/temple.js`, `audio/music.js`, `data/lore.js` |
| Sandbox / free roam | ✅ Sandbox adds guardians, Grasping Hands and Corrupted Brady (fought in the Sanctum). After Chapter 5 the temple gate stays open in free roam, the Multiverse screen can start free roam in the temple with every puzzle solved, and guardians wake in the big rooms | `game/game.js`, `ui/menus.js` |
| Saves | ✅ Saving works inside the temple (not during fights): doors, glyphs, chambers, mirrors, the seal, the lantern, the altar and where Brady is are stored | `world/temple.js` |
| Touch | ✅ The fifth friend gets its own round button; tutorial text names the buttons | `ui/touch.js` |

## Chapter 6 — The Spored World

| Feature | Status | Where |
|---|---|---|
| Chapter 6 story | ✅ An opening that depends on the Chapter 5 choice, Gavin's note (he went in alone), a spore gate at the north-east intersection, the Sporewood, a mycelium wall to burn, the Cocoon Hollow where Gavin is cut free, the Shelf Climb up bounce caps and shelf mushrooms to burn three root locks, the Root Gate, then the Fungus Queen in her garden, the choice, and an ending. Cutscenes can be skipped. Can be started from New Game (level 17 with the friends; asks for a Chapter 5 choice if none is saved) or from the Chapter 5 end card | `game/chapter6.js`, `game/cinematics6.js`, `data/story6.js` |
| The Spored Universe | ✅ A separate zone reached through the gate: a fungal forest of giant mushrooms, ridges, shelf mushrooms, bounce caps, glowing Lumen Springs, spore clouds, a cocoon, the Queen's garden and throne, a green sky that heals after the cure ending, and its own music. **Spores:** clouds fill a SPORES bar; at 100 you are Overgrown (slowed, losing health down to 1 hp) until it drains below half; springs wash spores off and heal. **Burning:** energy attacks burn clouds (they regrow), mycelium walls, root locks and husks | `world/spored.js` |
| Sporelings, Cap Knights, Spitters (new enemies) | ✅ Sporelings burst into a spore cloud when they die unless killed with energy. Cap Knights take 30% damage from the front and 140% from behind; energy sets their cap alight. Spitters are rooted and lob spore balls that leave clouds | `entities/spored-enemies.js` |
| The Fungus Queen (3 phases) | ✅ Phase I: rooted, shielded by three Spore Hearts (damage ×0.2); breaking all three makes her wilt for 10 s (×1.5). Phase II: she uproots and chases you; her front takes half damage and energy scorches her until she staggers. Phase III: she reroots and every so often grows a Great Bloom with three buds; break them to stun her (double damage), or shelter in a spring or Boadie's ward when it goes off. Moves: spore volleys, root-spike lines, summons, a vine whip, a charge and a spin | `entities/fungus-queen.js` |
| Gavin, friend assist 6 | ✅ The Mystery Box: confetti that stuns, healing snacks, a small Lumen Spring, a decoy, or a chicken | `game/assists.js` |
| Chapter 5 choice matters | ✅ The opening is different if the Hand was destroyed or bound, and Brady's Sunflare comes along only if he is a friend | `game/cinematics6.js`, `game/game.js` |
| End-of-chapter choice | ✅ Burn the Queen's heart (+150 shards) or cure her (spores can no longer overgrow you, and the world heals). Gavin's trust in the team is stored with the choice. Saved in the save and the profile. Chapter 7 (Gavin's allegiance) and anything else that would react to it are **not** built | `game/game.js` |
| Collectibles, secrets, music, achievements | ✅ 6 Spore Seeds, 2 lore pages, a secret (Gavin's stash), 4 new procedural tracks (the zone and three Queen phases), 19 new achievements | `world/spored.js`, `audio/music.js`, `data/lore.js` |
| Sandbox / free roam | ✅ Sandbox adds Sporelings, Cap Knights, Spitters and the Fungus Queen (fought in the garden). After Chapter 6 the spore gate stays open in free roam and the Multiverse screen can start free roam in the zone | `game/game.js`, `ui/menus.js` |
| Saves | ✅ Saving works inside the zone (not during fights): burned walls and locks, the cocoon, the Root Gate, the Queen's heart, the healed world and where Gavin is are stored (seeds are kept with the other collectibles) | `world/spored.js` |
| Touch | ✅ The sixth friend gets its own round button | `ui/touch.js` |

Save files are now version 2. Version 1 saves from the Chapter 1 build are
upgraded when they load.

## Also included

- **Scripted opening**, beat for beat as written in the brief. It can be skipped.
- Cutscenes for the fragment pickup, Ezra's arrival, each phase change and the ending.
- **Chapter 1 — The First Glitch.** Tutorial street fight, then the Signal Tower fight, the portal climb, the Zero Point fragment, three waves at the Breach Street breach, the plaza boss and an end-of-slice card. After that you can keep playing in free roam.
- **Free roam** (Multiverse → Battle City) at 4 times of day, with random Glitch Rift encounters.
- **Sandbox.** Choose enemy counts, endless waves, Ezra and his starting phase, Isaiah on or off, Maximum Power at the start, infinite energy, time of day and storm weather.
- **Destruction.** Buildings break section by section and collapse when they lose support. Falling debris hurts. Cars explode, lamps and trees fall. Damage persists through the mission and in saves. You can restore the district from the pause menu or from the terminal at the plaza.
- **Day/night cycle, rain and lightning, fog, bloom**, and a colour grade with glitch and aberration effects. Graphics modes: Quality, Performance and Minimal.
- **Dynamic soundtrack.** Original procedural music: menu theme, exploration, combat, a Maximum Power layer, three boss phases and an emotional theme. It reacts to combat, transformation and boss phases. Tracks unlock into the soundtrack gallery.
- **GAME VOICE** lines are read by the browser's speech synthesis. You can turn this off.
- **Easter eggs**, each with a secret achievement: the original portal from Battles I, Ezra's Cube, the Zero Point (story fragment and restoration terminal), Fluffy's memorial, Jluws and Chaos's hidden dimension, Mason's legendary couch, Brady's flashlight, Gavin's changing allegiance (a billboard that changes while you are not looking), Bryar's unpaid invoices, a Gaming Afterlife memory, the Origins Season Two concept archive, an unfinished TODO slab in the Forgotten Dimension, Brady's journal in the Ancient Temple, and Gavin's stash in the Spored Universe. There are also 21 lore pages, 6 Memory Shards, 6 Lost Save Files, 5 Abandoned Memories, 6 Temple Relics, 4 temple inscriptions, 6 Spore Seeds and 109 achievements. There is no pay-to-win and there are no loot boxes.
- **Mobile and touch support.** On-screen touch controls appear automatically on phones and tablets: a floating move stick (push past the ring to sprint), drag-to-look, an arc of action buttons with tap and hold like the keys, slide-to-aim from a held button, friend-assist buttons, a USE button for interactables, a pause button and a SKIP button for cutscenes. The HUD, menus, pause menu and cards are laid out for phone screens in landscape and portrait, and tutorial hints and objectives name the buttons. Settings → Touch: on / off / automatic, camera speed, button size, and fullscreen where the browser allows it.
- Settings for graphics, FOV, camera shake, volumes, GAME VOICE, difficulty (Story, Normal, Hard), sensitivity, invert Y, subtitles and tutorial hints.

## Not in this build (planned only)

These features appear in menus as information, always marked
**"Not in this build"**:

- Other worlds: Original World, Gaming Afterlife, Animated Shorts Universe. Only the first part of the Fractured Multiverse is built; the Forgotten Dimension is built as the Chapter 4 zone, the Ancient Temple as the Chapter 5 zone and the Spored Universe as the Chapter 6 zone.
- Playable characters other than Colton and Isaiah. Zander, Gabe and Mason appear only as enemy Echo variants, Raylee, the Storm Sand King and Corrupted Brady only as bosses, Bryar only as the workshop ally, Spencer, Paisley, Boadie and Brady only as friend assists, and Jluws and Chaos only as camp allies.
- Transformations beyond Base, Maximum Power, Atomic Zero and Corrupted Colton: Gaming Afterlife, Omnipotent God 1–12, Forgotten God.
- Chapters 7–12, the other bosses, the wider alliances and the multiple endings. The Chapter 2 choice changes the Chapter 3 boss fight, the Chapter 3 choice the Chapter 4 opening, the Chapter 4 choice the Chapter 5 opening and the Chapter 5 choice the Chapter 6 opening; the Chapter 6 choice and Gavin's trust are saved, but nothing that reacts to them later exists yet.
- Multiplayer in any form: co-op, arena, royale, raids.
- Character creator, skill trees, cosmetics, mastery.
- Full voice acting. Dialogue is subtitled with short synthesized "voice blips", and GAME VOICE uses speech synthesis.
- Civilian NPCs in Battle City. (One underground facility, Bryar's lab, is built.)

## Known limitations

- This is a browser build and needs WebGL 2. Expect about 60 fps on a mid-range desktop GPU in Quality mode. Use Performance or Minimal on weaker machines.
- On phones the game is a full 3D action game in the browser: expect it to run smoothly only on recent devices, and use the Performance or Minimal graphics mode. Fullscreen is offered only where the browser allows it (not on iPhone Safari or inside most embedded viewers). Touch controls are tested with emulated touch input in Chromium, not on physical devices.
- Pointer lock is needed for normal mouse look. If the page host refuses pointer lock, the camera follows plain mouse movement instead.
- Saves live in the browser's localStorage. Clearing site data deletes them.
