# KINGTIDE

An original third-person battle royale with building, for the browser. You and 29 bots land by kite on an
island that is different every match. There is no shrinking circle: the **sea rises** in stages, so the fight moves uphill,
and when the summit goes under, the last players have to build their way out.

Everything (island, castaways, weapons, sounds) is generated in code. No image, model or audio files.

## Run it

```bash
cd kingtide
npm run dev      # http://localhost:5190 (set PORT to change it)
```

There is nothing to install or build. It needs Node 18+ and a browser with WebGL 2. The lettering loads from Google Fonts
and falls back to system fonts offline.

## Controls

| Action | Key |
| --- | --- |
| Move / sprint / jump | WASD / Shift / Space (Shift dives the kite) |
| Fire / aim | Left / right mouse |
| Boathook, weapons | 1, 2 to 4, or the wheel |
| Build on or off | Q |
| Wall, floor, stairs, doorway | Z, X, C, V, then left mouse (hold to keep building) |
| Open or swap | E |
| Reload | R |
| Chowder (health) / patch (armour) | 5 / 6 |

Phones and tablets get touch controls.

## How it plays

- Hit trees, rocks and houses with the boathook for driftwood. A piece costs 10.
- Pieces must connect to the ground. Break what holds a tower up and all of it falls. Houses follow the same rule.
- The gauge at top left shows the sea, the next level (red) and you (yellow). Cold water hurts more each stage.
- After each rise a bell buoy drops better gear under a red light.
- Late in the match, drowned timber rots, so towers don't last.

## Code

| File | What it does |
| --- | --- |
| `src/world.js` | Terrain, places, building pieces, collision, ray casts |
| `src/sim.js` | Weapons, loot, tide, bots. Tuning tables are at the top |
| `src/art.js`, `src/stage.js` | Shapes and rendering (three.js, in `vendor/`) |
| `src/main.js`, `src/audio.js` | Input, camera, HUD, menus, sound |
| `tools/sim-test.mjs` | `npm test`: building checks and six full bot matches without graphics |

Single player only for now.
