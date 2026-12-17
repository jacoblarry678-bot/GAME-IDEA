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
