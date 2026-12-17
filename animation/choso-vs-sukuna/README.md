# Choso vs Sukuna — 3D fight short

A 26-second 3D fight animation (1280×720, 24 fps, with sound), made entirely from Python scripts with
Blender's `bpy` module (Blender 5.3, EEVEE). Output: `choso_vs_sukuna.mp4`.

The character models are not in the repo. Supply them yourself:

- Choso: `Sketchfab_2024_01_08_04_04_24.blend` plus its `textures/` folder (paths are set in `load_chars.py`).
- Sukuna: `Sukuna.fbx`, an ActorCore/AccuRIG CC rig.

## Shot list

| Time | Beat |
|------|------|
| 0–3 s | Standoff in a ruined street at dusk, title cards |
| 3–4.5 s | Choso forms **Convergence**, a blood orb between his palms |
| 4.6–5.8 s | **Piercing Blood** beam; Sukuna slips it |
| 5.8–7.3 s | Sukuna dashes in |
| 7.3–8.7 s | Melee: punch into guard, Choso counters, Sukuna's kick launches him |
| 8.7–10.4 s | Choso flies back and skids to a crouch |
| 10.4–13.9 s | **Supernova**: blood orbs fire a barrage; Sukuna slashes it apart |
| 14–17 s | **Dismantle**: flying slashes cut the street and shatter Choso's blood shield |
| 17–20 s | Sukuna blitzes in; the final punch is an inverted impact frame that sends Choso into a wall |
| 20–26 s | Sukuna walks away through the embers; end title |

## Pipeline

| File | What it does |
|------|--------------|
| `load_chars.py` | Imports both models. Fixes the Sukuna FBX: it clears the stray T-pose action, puts the mesh into the bones' Z-up space and scales him to 1.86 m. |
| `rigpose.py` | Poses both rigs through one interface. Limbs are aimed by direction in character space, legs use two-bone IK, and fist curl is detected automatically. The same pose works on Rigify and CC skeletons. |
| `poses.py` | The pose library: stance, guard, punch, kick, dodge, dash, slashes, beam, shield, hit, fly, slump, walk. |
| `build.py` | Builds the environment, choreography, VFX (orbs, beam, slashes, sparks, shockwaves, dust, debris, embers), camera shots and shake, and the bloom compositor. Saves `fight.blend`. |
| `render.py` / `render_all.sh` | Render a frame list or a range of frames. Use small batches: EEVEE memory grows with each frame. |
| `sfx.py` | Synthesizes the soundtrack with numpy: drone, drums, whooshes, impacts, beam zap, slash rings, shatter. |
| `finish.sh` | ffmpeg pass: impact frames, flashes, grade, letterbox, title cards, audio mux. |

```bash
pip install bpy numpy
python -I build.py
python -I render.py -- /tmp/frames 100 1-620 8
python3 sfx.py
./finish.sh /tmp/frames choso_vs_sukuna.mp4
```
