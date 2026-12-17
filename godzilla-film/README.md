# Godzilla destroys Tokyo — rendered 3D short

`godzilla_destroys_tokyo.mp4` — 56 s, 1280×720, 30 fps, with synthesized soundtrack.

Built from the uploaded `godzilla.glb` (rigged, no animations) and `city.fbx` (Tokyo blocks) with Three.js,
rendered headless in Chromium and encoded with ffmpeg.

- The city FBX is split into ~100 individual buildings (connected-component analysis) and tiled into a large city; each building can be crushed, toppled or blown up (debris, dust, fire, smoke).
- Godzilla is animated procedurally on its skeleton: walk cycle, emergence from the bay, roars, tail sweep, arm swipe and an atomic-breath sweep with glowing dorsal veins.
- Audio (`src/audio.py`) is generated from the simulation's event log (footsteps, crashes, explosions, roars, beam).

## Re-render
```
cd src && npm i three@0.169.0 playwright
node server.cjs &            # serves on :8765 (expects node_modules/three)
node render.cjs              # -> video.mp4 + events.json (in /tmp/render paths; adjust)
python3 audio.py events.json audio.wav
```

## Part 2 — Night Siege
`godzilla_part2_night_siege.mp4` — 60 s, continues from where Part 1 ends. Night over the burning city: searchlights,
three waves of jets firing missiles at Godzilla, atomic breath shooting two jets out of the sky (wreckage crashes into
buildings), a rampage, and a final blast of energy that flattens everything around him. Source: `src/film2.js`
(render with `render2.cjs`, audio with `python3 audio.py events2.json audio2.wav 60`).

## Part 3 — Dawn (3 min)
`godzilla_part3_dawn.mp4` — 180 s, continues from Part 2. Before sunrise the army moves into the flattened ruins:
tanks, attack helicopters, and three lightning-beam cannons that bring Godzilla to his knees. He gets up, destroys them
with his atomic breath, and walks back into the bay as the sun rises. Source: `src/film3.js`, rendered in 3 parallel chunks:
`node render3.cjs 0 1800 a.mp4`, `node render3.cjs 1800 3600 b.mp4`, `node render3.cjs 3600 5400 c.mp4 events3.json`,
then concat and `python3 audio3.py events3.json audio3.wav 180`.

## Complete trilogy
`godzilla_complete_trilogy.mp4` — Parts 1–3 joined into one 4:56 film (each part keeps its own title card).
