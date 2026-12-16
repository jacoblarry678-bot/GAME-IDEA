# THE BATTLES: MULTIVERSAL COLLAPSE — Chapters 1–2

A playable third-person action game in the browser (three.js), set in one
destructible Battle City district and the underground workshop beneath it.

- **Chapter 1 — The First Glitch.** You play Colton, with Isaiah fighting
  beside you. It ends in a three-phase fight against **Rift Master Ezra**.
- **Chapter 2 — Return to Battle City.** Isaiah becomes playable and you can
  switch between the two heroes. Echo versions of Zander, Gabe and Mason come
  through the fracture. Colton gains **Atomic Zero**, and Bryar's workshop
  turns Glitch Shards into upgrades. The chapter ends with a three-phase fight
  against **Darth Raylee** and a choice that is saved.

> **Unofficial, alternate non-canon fan continuity.** It is inspired by The
> Battles Cinematic Universe by Benton Studios. The story is original. It
> does not retell, change or replace anything in the films, and it is not
> connected to any official Benton Studios project. Every model, texture,
> effect, sound and piece of music is generated in code at runtime. The
> character designs are original stylised figures.

What this build contains and what it does not is listed in
[STATUS.md](STATUS.md). Short version: everything in the brief's
vertical-slice list works, and so does Chapter 2. Other worlds, the rest of
the roster, higher transformations, Chapters 3–12 and multiplayer are **not**
built. The menus show them only as planned content, labelled "Not in this
build".

## Running it

```bash
cd battles
npm install
npm run dev          # http://localhost:5190
```

Production build: `npm run build`, then `npm run preview` (port 4190).
Single self-contained HTML file: `npm run build:single`, which writes
`build/battles.html`.

You need a desktop browser with WebGL 2. A gamepad is optional. Click the game
to capture the mouse. Esc releases the mouse and pauses.

## Controls

| Action | Keyboard / mouse | Gamepad |
|---|---|---|
| Move / camera | WASD / mouse | Left stick / right stick |
| Jump (double jump) | Space | A |
| Dodge (tap) · Sprint (hold) | Shift | B |
| Light attack | Left click / J | X |
| Heavy attack (hold to charge) | Right click / K | Y |
| Block · Parry (tap on impact) | Q | LB |
| Energy blast (Isaiah: homing volley) | E | RB |
| Portal: tap = blink, hold = aim, release = open a portal pair (Isaiah: Barrier Dome) | F | LT |
| Transform: tap = Maximum Power, hold = Atomic Zero, tap again = revert (Isaiah: Overcharge) | T | RT |
| Ultimate | R | D-pad up |
| Team combo | V | D-pad down |
| Switch hero (Chapter 2 on) | C | D-pad right |
| Lock on | Tab / middle click | R3 |
| Interact | G | D-pad left |
| Skip cutscene | Enter | — |
| Pause | Esc / P | Start |

**Combat basics.** Chain up to four light hits. Press heavy at the end of a
chain for a finisher. Hold heavy to charge it: a short hold is a launcher, a
full charge is a ground breaker. In the air, light attacks juggle and the third
spikes the enemy down. Tap block just before a hit lands to parry. A parried
projectile flies back at whoever fired it, and attacking straight after a
parry gives a teleport counter. Dodge at the last moment for a perfect dodge
with slow motion. **Maximum Power** needs a full gold charge meter, which fills
as you fight. While it is active it drains energy, and energy only comes back
from landing hits. Run out and you are left exhausted for a few seconds.

**Atomic Zero** (from Chapter 2) hits nearly twice as hard, fires a
three-way blast, and sends a Zero Pulse out on every hit. It drains energy
fast. If energy runs out while you are in it you suffer a **meltdown**: you are
exhausted for 10 seconds and lose 20% of your max health until you respawn.
Drop out with a tap of T before that happens.

**Isaiah** plays defensively. His blocks refill energy, and his heavy
finisher is a shield hammer. F raises a Barrier Dome that destroys enemy
projectiles and halves the damage taken by heroes inside it. E fires three
homing bolts. T is Overcharge, and R is the Bastion Nova, which shields both
heroes. Switching (C) swaps you into the other hero's body on the field; your
partner's AI takes over the one you leave.

**Portals.** Hold F, aim at the top of a wall or at a roof, then release. The
exit opens up there. Walk through the entrance in front of you.

## Code layout

```
src/
  app.js            state machine (gate → menu → playing / paused / modal) and frame loop
  core/             engine (renderer + post FX), input, settings, saves/profile, utils
  audio/            synthesized SFX, dynamic procedural music, GAME VOICE (speech synthesis)
  world/            district layout, destructible instanced city, collision, sky/weather,
                    props, portals, secrets, Bryar's underground lab
  combat/           hit resolution, melee/blast/sweep shapes, projectiles, particle FX
  entities/         actor base, procedural rig + animations, player (Colton), Isaiah player,
                    companions (Isaiah AI, Colton AI), enemies, Ezra, Echo variants, Raylee
  game/             session (game.js), camera, cutscene director + sequences (cinematics,
                    cinematics2), missions (mission.js = Ch1 + chapter table, chapter2.js),
                    party switching, workshop upgrades
  data/             forms, roster/worlds, story dialogue, lore, secrets, achievements
  ui/               HUD + overlays, menus (main, pause, settings, extras), triangle FX
tools/              e2e test, smoke test, single-file build
```

The code is set up for later expansion:

- A new character is a `CHARACTER_LOOKS` entry plus a subclass of `Actor`.
- A form is an entry in `FORMS`.
- A chapter is a step table like `chapter2.js`, registered in `CHAPTERS` in `mission.js`.
- A playable character is a `Player` subclass (see `isaiah-player.js`) plus a
  body pair in `party.js`.
- A cutscene is a generator function in `cinematics.js`.
- A world is a module that builds into a `CollisionWorld` and the scene.

## Testing

```bash
npm run build && npm run preview &
node tools/e2e.mjs      # full flow: menus → Chapter 1 → boss phases → save/load → sandbox → free roam
node tools/e2e2.mjs     # Chapter 2: switching, Isaiah, echoes, lab + workshop, Atomic Zero, Raylee, choice, save/load
node tools/smoke.mjs    # quick boot check
```

Both tests run in headless Chromium with the software renderer. They need
Playwright installed and drive the game through `window.__battles`. To keep
the run short, the e2e tests use debug hooks: `game.debugDamage`,
`game.debugTeleport` and `game.flushTalk` (finishes queued dialogue). Movement, attacks, aiming, portals, transformation,
pausing and the menus all go through real input.
