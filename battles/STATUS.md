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
- **Easter eggs**, each with a secret achievement: the original portal from Battles I, Ezra's Cube, the Zero Point (story fragment and restoration terminal), Fluffy's memorial, Jluws and Chaos's hidden dimension, Mason's legendary couch, Brady's flashlight, Gavin's changing allegiance (a billboard that changes while you are not looking), Bryar's unpaid invoices, a Gaming Afterlife memory, and the Origins Season Two concept archive. There are also 8 lore pages and 27 achievements. There is no pay-to-win and there are no loot boxes.
- Settings for graphics, FOV, camera shake, volumes, GAME VOICE, difficulty (Story, Normal, Hard), sensitivity, invert Y, subtitles and tutorial hints.

## Not in this build (planned only)

These features appear in menus as information, always marked
**"Not in this build"**:

- Other worlds: Original World, Gaming Afterlife, Spored Universe, Fractured Multiverse, Ancient Temple, Forgotten Dimension, Animated Shorts Universe.
- Other playable characters. Isaiah is an AI companion only and Ezra is a boss. Character switching.
- Transformations beyond Base and Maximum Power: Atomic Zero, Gaming Afterlife, Omnipotent God 1–12, Corrupted Colton, Forgotten God.
- Chapters 2–12, the other bosses, choices, alliances and multiple endings.
- Multiplayer in any form: co-op, arena, royale, raids.
- Character creator, skill trees, cosmetics, mastery.
- Full voice acting. Dialogue is subtitled with short synthesized "voice blips", and GAME VOICE uses speech synthesis.
- Civilian NPCs and underground facilities in Battle City.

## Known limitations

- This is a browser build and needs WebGL 2. Expect about 60 fps on a mid-range desktop GPU in Quality mode. Use Performance or Minimal on weaker machines.
- Pointer lock is needed for normal mouse look. If the page host refuses pointer lock, the camera follows plain mouse movement instead.
- Saves live in the browser's localStorage. Clearing site data deletes them.
