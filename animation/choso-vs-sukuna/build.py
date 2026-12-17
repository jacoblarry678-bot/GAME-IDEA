import sys; sys.path.insert(0, '/tmp/scripts')
import bpy, math, random
from mathutils import Vector, Matrix, Quaternion
from load_chars import load_choso, load_sukuna
from rigpose import Char
import poses as PS

random.seed(11)
END = 620
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.fps = 24; scn.frame_start = 1; scn.frame_end = END
col = scn.collection

# ------------------------------------------------------------------ helpers
def link(o): col.objects.link(o); return o

def mat_emit(name, color, strength=5.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (*color, 1); em.inputs[1].default_value = strength
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = alpha
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    m.surface_render_method = 'BLENDED'
    m['mix'] = mix.name; m['em'] = em.name
    return m

def key_alpha(m, frame, a):
    n = m.node_tree.nodes[m['mix']]; n.inputs[0].default_value = a
    n.inputs[0].keyframe_insert('default_value', frame=frame)

def key_strength(m, frame, s):
    n = m.node_tree.nodes[m['em']]; n.inputs[1].default_value = s
    n.inputs[1].keyframe_insert('default_value', frame=frame)

def mat_pbr(name, color, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m

def show(o, on, off=None):
    """visible from frame `on` up to (not incl.) `off`"""
    for f, h in ((1, True), (on, False)) + (((off, True),) if off else ()):
        if f == 1 and on <= 1: continue
        o.hide_render = h; o.hide_viewport = h
        o.keyframe_insert('hide_render', frame=f); o.keyframe_insert('hide_viewport', frame=f)

def kloc(o, f, loc): o.location = loc; o.keyframe_insert('location', frame=f)
def kscale(o, f, s):
    o.scale = (s, s, s) if isinstance(s, (int, float)) else s; o.keyframe_insert('scale', frame=f)
def krot(o, f, r): o.rotation_euler = r; o.keyframe_insert('rotation_euler', frame=f)

def set_interp(o, kind='LINEAR', data_path=None):
    ad = o.animation_data
    if not ad or not ad.action: return
    for fc in all_fcurves(ad.action):
        if data_path is None or fc.data_path == data_path:
            for kp in fc.keyframe_points: kp.interpolation = kind

def all_fcurves(action):
    try:
        return list(action.fcurves)
    except AttributeError:
        out = []
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags: out.extend(bag.fcurves)
        return out

def sphere(name, r, loc=(0, 0, 0), seg=24, ring=12, mat=None):
    me = bpy.data.meshes.new(name)
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(name, me)); o.location = loc
    if mat: me.materials.append(mat)
    return o

def ico(name, r, loc=(0, 0, 0), sub=1, mat=None):
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me)); o.location = loc
    if mat: me.materials.append(mat)
    return o

def box(name, size, loc, mat=None, rot=(0, 0, 0)):
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me)); o.location = loc; o.scale = size; o.rotation_euler = rot
    if mat: me.materials.append(mat)
    return o

def cylinder(name, r, depth, mat=None, seg=24):
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    return o

def torus(name, R, r, mat=None):
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    segs, rs = 48, 8
    verts = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        row = []
        for j in range(rs):
            b = 2 * math.pi * j / rs
            row.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
        verts.append(row)
    for i in range(segs):
        for j in range(rs):
            bm.faces.new((verts[i][j], verts[(i + 1) % segs][j], verts[(i + 1) % segs][(j + 1) % rs], verts[i][(j + 1) % rs]))
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    return o

def arc(name, R, width, span_deg, mat=None, segs=40, taper=True):
    """crescent-shaped flat slash (in local XY plane, opening toward -X, bulging +X)"""
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    outer, inner = [], []
    for i in range(segs + 1):
        t = i / segs
        a = math.radians(-span_deg / 2 + span_deg * t)
        w = width * (math.sin(math.pi * t) if taper else 1.0)
        outer.append(bm.verts.new((R * math.cos(a), R * math.sin(a), 0)))
        inner.append(bm.verts.new(((R - w) * math.cos(a), (R - w) * math.sin(a), 0)))
    for i in range(segs):
        bm.faces.new((outer[i], outer[i + 1], inner[i + 1], inner[i]))
    bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    return o

# ------------------------------------------------------------------ world & environment
w = bpy.data.worlds.new('Sky'); scn.world = w
nt = w.node_tree; nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ')
ramp = nt.nodes.new('ShaderNodeValToRGB'); bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0])
cr = ramp.color_ramp
cr.elements[0].position = 0.0; cr.elements[0].color = (0.02, 0.01, 0.015, 1)
cr.elements[1].position = 0.55; cr.elements[1].color = (0.03, 0.012, 0.03, 1)
e = cr.elements.new(0.49); e.color = (0.55, 0.12, 0.04, 1)
e = cr.elements.new(0.515); e.color = (0.22, 0.05, 0.06, 1)
nt.links.new(ramp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1.6
nt.links.new(bg.outputs[0], wo.inputs[0])

# ground: asphalt with cracks
g = bpy.data.materials.new('Asphalt'); gn = g.node_tree
bsdf = gn.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.92
tco = gn.nodes.new('ShaderNodeTexCoord')
noise = gn.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 0.6; noise.inputs['Detail'].default_value = 8
gn.links.new(tco.outputs['Object'], noise.inputs['Vector'])
vor = gn.nodes.new('ShaderNodeTexVoronoi'); vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 0.18
gn.links.new(tco.outputs['Object'], vor.inputs['Vector'])
cr1 = gn.nodes.new('ShaderNodeValToRGB'); cr1.color_ramp.elements[0].color = (0.035, 0.032, 0.033, 1); cr1.color_ramp.elements[1].color = (0.11, 0.1, 0.1, 1)
gn.links.new(noise.outputs['Fac'], cr1.inputs[0])
cr2 = gn.nodes.new('ShaderNodeValToRGB'); cr2.color_ramp.elements[0].position = 0.0; cr2.color_ramp.elements[0].color = (0.35, 0.35, 0.35, 1)
cr2.color_ramp.elements[1].position = 0.012; cr2.color_ramp.elements[1].color = (1, 1, 1, 1)
gn.links.new(vor.outputs['Distance'], cr2.inputs[0])
mulc = gn.nodes.new('ShaderNodeMix'); mulc.data_type = 'RGBA'; mulc.blend_type = 'MULTIPLY'; mulc.inputs['Factor'].default_value = 1.0
gn.links.new(cr1.outputs[0], mulc.inputs['A']); gn.links.new(cr2.outputs[0], mulc.inputs['B'])
gn.links.new(mulc.outputs['Result'], bsdf.inputs['Base Color'])
me = bpy.data.meshes.new('ground'); me.from_pydata([(-150, -150, 0), (150, -150, 0), (150, 150, 0), (-150, 150, 0)], [], [(0, 1, 2, 3)])
ground = link(bpy.data.objects.new('Ground', me)); me.materials.append(g)

# buildings
def building_mat(seed):
    m = bpy.data.materials.new(f'Bldg{seed}'); n = m.node_tree
    b = n.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.9
    tco = n.nodes.new('ShaderNodeTexCoord')
    brick = n.nodes.new('ShaderNodeTexBrick'); brick.offset = 0.0
    brick.inputs['Scale'].default_value = 0.6; brick.inputs['Mortar Size'].default_value = 0.35
    brick.inputs['Color1'].default_value = (1.0, 0.45, 0.15, 1); brick.inputs['Color2'].default_value = (0.0, 0.0, 0.0, 1)
    brick.inputs['Mortar'].default_value = (0, 0, 0, 1); brick.inputs['Brick Width'].default_value = 1.0; brick.inputs['Row Height'].default_value = 1.4
    n.links.new(tco.outputs['Object'], brick.inputs['Vector'])
    b.inputs['Base Color'].default_value = (0.05, 0.045, 0.05, 1)
    b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    # lit windows only sometimes: multiply by noise
    nz = n.nodes.new('ShaderNodeTexWhiteNoise'); nz.noise_dimensions = '3D'
    snap = n.nodes.new('ShaderNodeVectorMath'); snap.operation = 'SNAP'; snap.inputs[1].default_value = (1.7, 1.7, 2.3)
    n.links.new(tco.outputs['Object'], snap.inputs[0]); n.links.new(snap.outputs[0], nz.inputs['Vector'])
    gt = n.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.72
    n.links.new(nz.outputs['Value'], gt.inputs[0])
    mix = n.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    n.links.new(gt.outputs[0], mix.inputs['Factor']); n.links.new(brick.outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = (1, 1, 1, 1)
    mix2 = n.nodes.new('ShaderNodeMix'); mix2.data_type = 'RGBA'
    mix2.inputs['A'].default_value = (0, 0, 0, 1)
    n.links.new(gt.outputs[0], mix2.inputs['Factor']); n.links.new(brick.outputs['Color'], mix2.inputs['B'])
    n.links.new(mix2.outputs['Result'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 1.2
    return m

bmats = [building_mat(i) for i in range(3)]
def place_buildings(yrange, xr=(-45, 40), n=22):
    for i in range(n):
        x = random.uniform(*xr); y = random.uniform(*yrange)
        w_ = random.uniform(5, 10); d_ = random.uniform(5, 9); h_ = random.uniform(9, 34)
        tilt = (random.uniform(-0.04, 0.04), random.uniform(-0.04, 0.04), random.uniform(-0.2, 0.2))
        box(f'B{i}_{yrange[0]}', (w_, d_, h_), (x, y, h_ / 2 - 0.5), random.choice(bmats), tilt)
place_buildings((16, 45))
place_buildings((-48, -20))
place_buildings((-45, 45), xr=(-60, -45), n=10)
# the wall Choso is smashed into (left side of arena)
wallmat = building_mat(9)
wall = box('CrashWall', (3, 14, 12), (-16.5, 0, 6), wallmat)

# rubble
rock = mat_pbr('Rock', (0.09, 0.085, 0.08), 0.95)
for i in range(90):
    r = random.uniform(0.05, 0.4)
    x = random.uniform(-25, 22); y = random.uniform(-12, 14)
    if abs(y) < 2.5 and -14 < x < 6: continue
    o = ico(f'rub{i}', r, (x, y, r * 0.3), 1, rock)
    o.scale = (1, random.uniform(0.6, 1.4), random.uniform(0.4, 0.9)); o.rotation_euler = (0, 0, random.uniform(0, 6))
# broken lamp posts
metal = mat_pbr('Metal', (0.12, 0.12, 0.13), 0.5, 0.8)
for i, (x, y, tl) in enumerate([(-8, 6.5, 0.0), (4, 7, 0.35), (12, -6.5, 0.0), (-20, -7, -0.3), (16, 7, 0)]):
    p = cylinder(f'post{i}', 0.07, 6, metal, 12); p.location = (x, y, 3); p.rotation_euler = (tl, 0, 0)
    if tl == 0:
        bulb = sphere(f'bulb{i}', 0.18, (x, y, 6.05), mat=mat_emit(f'bulbm{i}', (1.0, 0.6, 0.3), 8))
        L = link(bpy.data.objects.new(f'lamp{i}', bpy.data.lights.new(f'lamp{i}', 'POINT')))
        L.location = (x, y, 5.8); L.data.energy = 300; L.data.color = (1, 0.6, 0.3)

# lights
sun = link(bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')))
sun.data.energy = 3.4; sun.data.color = (1.0, 0.62, 0.42); sun.rotation_euler = (math.radians(72), 0, math.radians(-115))
sun.data.angle = math.radians(2)
fill = link(bpy.data.objects.new('Fill', bpy.data.lights.new('Fill', 'SUN')))
fill.data.energy = 1.0; fill.data.color = (0.55, 0.6, 1.0); fill.rotation_euler = (math.radians(55), 0, math.radians(40))
fill.data.use_shadow = False
rim = link(bpy.data.objects.new('Rim', bpy.data.lights.new('Rim', 'SUN')))
rim.data.energy = 1.6; rim.data.color = (1.0, 0.35, 0.35); rim.rotation_euler = (math.radians(70), 0, math.radians(160))
rim.data.use_shadow = False

# ------------------------------------------------------------------ characters
cc, crig = load_choso(); sc, srig, smesh = load_sukuna()
bpy.context.view_layer.update()
C = Char('choso', cc, crig); S = Char('sukuna', sc, srig)
# anime outline for Sukuna, matching Choso's inverted-hull outline material
outline = bpy.data.materials.get('OH_Outline_Material')
if outline:
    smesh.data.materials.append(outline)
    sol = smesh.modifiers.new('Outline', 'SOLIDIFY')
    sol.thickness = -0.006 / smesh.matrix_world.to_scale()[0] * 1.0
    sol.use_flip_normals = True; sol.material_offset = len(smesh.data.materials) - 1
    sol.use_rim = False
for o in crig.children:
    for md in o.modifiers:
        if md.type == 'SOLIDIFY': pass

def lean_bias(spec, ch):
    if ch is S:
        sp = list(spec.get('spine', (0, 0, 0))); sp[0] += 8; spec = dict(spec, spine=tuple(sp))
    return spec
def K(ch, f, pose, **over):
    spec = dict(getattr(PS, pose) if isinstance(pose, str) else pose); spec.update(over)
    ch.key(f, lean_bias(spec, ch))

R, Lf = (1, 0), (-1, 0)   # facing directions: toward +X / toward -X
# ---------------- choreography -----------------
# Choso: starts x=-3 facing +X.  Sukuna: x=+3 facing -X.
C.place(1, -3, 0, face=R); S.place(1, 3, 0, face=Lf)
K(C, 1, 'STANCE'); K(S, 1, 'COOL')
K(C, 40, 'STANCE', head=(-12, 5, 0)); K(S, 40, 'COOL', head=(-10, -10, 10))
# Convergence
K(C, 62, 'STANCE'); K(C, 74, 'CONVERGE'); K(C, 104, 'CONVERGE', hips_off=(0, 0, -0.14))
K(S, 70, 'COOL'); K(S, 104, 'COOL', head=(-8, 0, 0))
# Piercing Blood fires at 112
K(C, 110, 'CONVERGE', hips_off=(0, 0, -0.14)); K(C, 113, 'BEAM'); K(C, 134, 'BEAM'); K(C, 142, 'STANCE')
S.place(108, 3, 0, face=Lf); K(S, 108, 'COOL')
S.place(112, 3, 0.15, face=Lf); K(S, 112, 'DODGE')
S.place(136, 3, 0.15, face=Lf); K(S, 136, 'DODGE')
S.place(146, 3, 0, face=Lf); K(S, 146, 'STANCE')
# Sukuna dash
K(S, 156, 'STANCE', hips_off=(0, 0, -0.18)); S.place(158, 3, 0, face=Lf)
K(S, 162, 'DASH'); S.place(175, -1.9, 0, face=Lf)
K(S, 172, 'DASH')
K(C, 160, 'STANCE'); K(C, 172, 'GUARD')
# melee
K(S, 178, 'WIND_R'); K(S, 183, 'PUNCH_R'); K(S, 188, 'PUNCH_R')
C.place(172, -3, 0, face=R); K(C, 182, 'GUARD'); C.place(183, -3, 0, face=R); C.place(187, -3.35, 0, face=R); K(C, 186, 'GUARD', hips=(0, -15, 0))
K(C, 191, 'WIND_R'); K(C, 197, 'PUNCH_R')
K(S, 192, 'STANCE'); K(S, 197, 'DODGE'); S.place(192, -1.9, 0, face=Lf); S.place(197, -1.75, 0.0, face=Lf)
K(S, 201, 'STANCE'); K(S, 204, 'WIND_R', hips=(5, -60, 0)); K(S, 209, 'KICK_R'); K(S, 214, 'KICK_R'); K(S, 222, 'STANCE')
S.place(209, -1.9, 0, face=Lf); S.place(222, -2.1, 0, face=Lf)
# Choso launched by the kick
K(C, 200, 'PUNCH_R'); K(C, 209, 'HIT')
C.place(208, -3.35, 0, face=R)
C.place(210, -3.8, 0.25, face=R, tilt=15); K(C, 212, 'FLY')
C.place(226, -8.0, 0.7, face=R, tilt=40)
C.place(234, -9.4, 0.0, face=R, tilt=8); K(C, 233, 'FLY')
K(C, 236, 'CROUCH'); C.place(246, -10.2, 0, face=R, tilt=0)
K(C, 248, 'CROUCH')
# Supernova
K(C, 256, 'STANCE'); K(C, 266, 'CONVERGE', armL=((0.1, 0.9, 0.2), (0.2, 0.9, 0.5)), armR=((0.1, 0.9, 0.2), (0.2, 0.9, 0.5)), head=(-15, 0, 0))
K(C, 284, 'CONVERGE', armL=((0.1, 0.9, 0.3), (0.2, 0.8, 0.6)), armR=((0.1, 0.9, 0.3), (0.2, 0.8, 0.6)), head=(-15, 0, 0))
K(C, 289, 'BEAM'); K(C, 300, 'BEAM'); K(C, 312, 'STANCE')
S.place(240, -2.1, 0, face=Lf); K(S, 240, 'STANCE'); S.place(270, -1.2, 0, face=Lf); K(S, 270, 'COOL')
K(S, 286, 'COOL'); K(S, 290, 'SLASH_WIND'); K(S, 294, 'SLASH_REL'); K(S, 298, 'SLASH_WIND'); K(S, 302, 'SLASH_REL')
K(S, 306, 'SLASH_WIND', armL=((0.6, 0.3, 0.6), (0.4, -0.5, 0.8))); K(S, 311, 'SLASH_REL'); K(S, 322, 'COOL')
# Dismantle
K(S, 336, 'COOL'); K(S, 344, 'POINT'); K(S, 350, 'POINT', armR=((0.95, 0.0, 0.3), (1, -0.1, 0.4), (1, -0.1, 0.45))); K(S, 366, 'POINT'); K(S, 380, 'COOL')
K(C, 330, 'STANCE'); K(C, 346, 'SHIELD'); K(C, 360, 'SHIELD'); K(C, 363, 'HIT'); C.place(362, -10.2, 0, face=R); C.place(368, -10.7, 0, face=R)
K(C, 376, 'CROUCH'); K(C, 400, 'STANCE'); K(C, 414, 'STANCE', head=(-15, 0, 0))
# Finale: Sukuna dash + punch
K(S, 408, 'STANCE', hips_off=(0, 0, -0.2)); S.place(412, -1.2, 0, face=Lf)
K(S, 416, 'DASH'); S.place(436, -8.5, 0, face=Lf); K(S, 434, 'DASH')
K(S, 439, 'WIND_R'); K(S, 444, 'PUNCH_R'); K(S, 452, 'PUNCH_R'); K(S, 468, 'STANCE')
C.place(414, -10.7, 0, face=R); K(C, 432, 'STANCE'); K(C, 440, 'GUARD'); C.place(444, -10.7, 0, face=R)
K(C, 444, 'HIT'); K(C, 447, 'FLY')
C.place(446, -11.3, 0.4, face=R, tilt=40); C.place(456, -14.6, 1.2, face=R, tilt=70)
K(C, 458, 'FLY'); C.place(458, -14.65, 1.2, face=R, tilt=8)
C.place(470, -14.6, 0.0, face=R, tilt=4); K(C, 470, 'SLUMP'); K(C, 620, 'SLUMP')
# Sukuna turns away from the wall and walks toward camera
K(S, 480, 'COOL'); S.place(480, -8.5, 0, face=Lf); S.place(492, -8.5, 0, face=R)
x = -8.5
for i, f in enumerate(range(496, 600, 13)):
    K(S, f, 'WALK_A' if i % 2 == 0 else 'WALK_B'); x += 0.36; S.place(f, x, 0, face=R)
K(S, 612, 'COOL'); S.place(612, x + 0.2, 0, face=R)

# evaluated hand helpers ----------------------------------------
def bone_world(ch, name, f):
    scn.frame_set(f)
    pb = ch.rig.pose.bones[name]
    return (ch.rig.matrix_world @ pb.head).copy(), (ch.rig.matrix_world @ pb.tail).copy()
def hands_mid(ch, f):
    a = bone_world(ch, ch.L['hand'], f)[1]; b = bone_world(ch, ch.R['hand'], f)[1]
    return (a + b) / 2

# ------------------------------------------------------------------ VFX
BLOOD = (0.75, 0.0, 0.02)
glowlights = []
def red_light(name, loc, frames_energy, color=(1, 0.05, 0.05)):
    L = link(bpy.data.objects.new(name, bpy.data.lights.new(name, 'POINT'))); L.location = loc; L.data.color = color
    L.data.shadow_soft_size = 0.3
    for f, e_ in frames_energy:
        L.data.energy = e_; L.data.keyframe_insert('energy', frame=f)
    return L

# 1) Convergence orb + Piercing Blood
p_orb = hands_mid(C, 100)
orb_m = mat_emit('orb', BLOOD, 10)
orb = sphere('Orb', 1.0, p_orb, mat=orb_m)
orb_core = sphere('OrbCore', 0.5, p_orb, mat=mat_emit('orbcore', (1, 0.25, 0.25), 30))
for o in (orb, orb_core):
    show(o, 72, 115)
    kscale(o, 72, 0.001); kscale(o, 92, 0.1); kscale(o, 100, 0.13); kscale(o, 104, 0.11); kscale(o, 110, 0.15); kscale(o, 113, 0.05)
red_light('OrbLight', p_orb + Vector((0.2, -0.3, 0.1)), [(70, 0), (90, 200), (110, 400), (113, 1500), (130, 600), (140, 0)])

def beam(name, origin, direction, f0, f_end, length=40, radius=0.05):
    d = Vector(direction).normalized()
    q = Vector((0, 0, 1)).rotation_difference(d)
    objs = []
    for nm, r, colr, st in ((name + 'Core', radius, (1, 0.6, 0.6), 40), (name + 'Glow', radius * 3.2, BLOOD, 8)):
        m = mat_emit(nm + 'M', colr, st, 1.0 if 'Core' in nm else 0.55)
        o = cylinder(nm, r, 1.0, m, 16)
        # move pivot to base
        for v in o.data.vertices: v.co.z += 0.5
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q; o.location = origin
        show(o, f0, f_end + 4)
        kscale(o, f0, (1, 1, 0.01)); kscale(o, f0 + 3, (1.25, 1.25, length)); kscale(o, f_end, (1, 1, length)); kscale(o, f_end + 4, (0.01, 0.01, length))
        objs.append(o)
    return objs
p_b = hands_mid(C, 116)
beam('Pierce', p_b, (1, 0, 0.0), 113, 132)
# muzzle flare
fl = sphere('Flare', 0.35, p_b, mat=mat_emit('flare', (1, 0.3, 0.3), 25, 0.8)); show(fl, 113, 122)
kscale(fl, 113, 0.2); kscale(fl, 115, 1.4); kscale(fl, 121, 0.3)

# 2) impact sparks helper
def burst(name, center, f0, n=14, speed=4.0, life=10, size=0.035, color=(1, 0.85, 0.6), strength=20, spread=(1, 1, 1), bias=(0, 0, 0), grav=-6):
    m = mat_emit(name + 'M', color, strength)
    for i in range(n):
        d = Vector((random.gauss(0, 1) * spread[0], random.gauss(0, 1) * spread[1], random.gauss(0, 1) * spread[2])).normalized() + Vector(bias)
        sp = speed * random.uniform(0.5, 1.2)
        o = sphere(f'{name}{i}', size, center, 8, 4, m)
        o.rotation_mode = 'QUATERNION'
        show(o, f0, f0 + life)
        for k in range(0, life + 1, 2):
            t = k / 24
            p = Vector(center) + d * sp * t + Vector((0, 0, 0.5 * grav * t * t))
            o.location = p; o.keyframe_insert('location', frame=f0 + k)
            vel = d * sp + Vector((0, 0, grav * t))
            o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(vel.normalized())
            o.keyframe_insert('rotation_quaternion', frame=f0 + k)
            s_ = max(0.01, 1 - k / life)
            o.scale = (s_, s_, s_ * 5); o.keyframe_insert('scale', frame=f0 + k)

def ring(name, center, f0, life=10, r_end=3.0, color=(1, 0.9, 0.8), strength=8, axis=(0, 0, 1), alpha=0.8):
    m = mat_emit(name + 'M', color, strength, alpha)
    o = torus(name, 1.0, 0.06, m); o.location = center
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(axis))
    show(o, f0, f0 + life)
    kscale(o, f0, 0.05); kscale(o, f0 + life, r_end)
    key_alpha(m, f0, alpha); key_alpha(m, f0 + life, 0.0)
    return o

dustm = mat_pbr('Dust', (0.24, 0.21, 0.2), 1.0)
dustm.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.6
dustm.surface_render_method = 'BLENDED'
def dust(name, center, f0, n=8, life=30, rad=1.5, size=0.5, up=0.6):
    for i in range(n):
        m = dustm.copy(); bsdf_ = m.node_tree.nodes['Principled BSDF']
        a = random.uniform(0, 2 * math.pi); r = random.uniform(0.3, 1) * rad
        o = sphere(f'{name}{i}', size, center, 16, 8, m)
        show(o, f0, f0 + life)
        p0 = Vector(center); p1 = p0 + Vector((math.cos(a) * r, math.sin(a) * r, random.uniform(0.1, up)))
        kloc(o, f0, p0); kloc(o, f0 + life, p1)
        kscale(o, f0, 0.2); kscale(o, f0 + life // 3, 1.0); kscale(o, f0 + life, 1.6)
        bsdf_.inputs['Alpha'].default_value = 0.38; bsdf_.inputs['Alpha'].keyframe_insert('default_value', frame=f0 + life // 3)
        bsdf_.inputs['Alpha'].default_value = 0.0; bsdf_.inputs['Alpha'].keyframe_insert('default_value', frame=f0 + life)

def debris(name, center, f0, n=12, speed=5, life=24, dirbias=(0, 0, 1)):
    for i in range(n):
        o = ico(f'{name}{i}', random.uniform(0.04, 0.12), center, 1, rock)
        d = (Vector((random.gauss(0, 1), random.gauss(0, 1), abs(random.gauss(0, 1)))).normalized() + Vector(dirbias)).normalized()
        sp = speed * random.uniform(0.4, 1.1)
        show(o, f0, f0 + life + 30)
        for k in range(0, life + 1, 2):
            t = k / 24
            p = Vector(center) + d * sp * t + Vector((0, 0, -4.9 * t * t))
            if p.z < 0.03: p.z = 0.03
            kloc(o, f0 + k, p); krot(o, f0 + k, (k * 0.4, k * 0.3, 0))

# punches / kicks
p_hit1 = bone_world(S, S.R['hand'], 183)[1]
burst('spk1', p_hit1, 183, n=12, speed=3.5, life=8); ring('ring1', p_hit1, 183, 7, 1.0, axis=(1, 0, 0))
p_hit2 = bone_world(S, S.R['foot'], 209)[1]
burst('spk2', p_hit2, 209, n=18, speed=5, life=10); ring('ring2', p_hit2, 209, 8, 1.6, axis=(1, 0, 0))
red_light('HitL2', p_hit2, [(208, 0), (209, 800), (214, 0)], (1, 0.85, 0.7))
dust('dskid', (-9.4, 0, 0.1), 233, n=7, life=26, rad=1.6, size=0.35)
for i, f in enumerate(range(234, 248, 4)):
    dust(f'dsk{i}', (-9.5 - i * 0.25, 0.0, 0.05), f, n=2, life=20, rad=0.6, size=0.25, up=0.3)
dust('ddash', (3, 0, 0.05), 160, n=6, life=24, rad=1.2, size=0.35, up=0.3)

# 3) Supernova: 5 orbs around Choso, burst into bullets toward Sukuna
cpos = Vector((-10.2, 0, 0))
orbs = []
for i in range(5):
    a = math.radians(-70 + 35 * i)
    p = cpos + Vector((0.9 * math.cos(a) * 0.6 + 0.4, 1.3 * math.sin(a), 1.6 + 0.35 * math.cos(a * 2)))
    m = mat_emit(f'sn{i}M', BLOOD, 12)
    o = sphere(f'Super{i}', 1.0, p, mat=m); show(o, 258 + i * 2, 292)
    kscale(o, 258 + i * 2, 0.001); kscale(o, 272 + i * 2, 0.16); kscale(o, 286, 0.2); kscale(o, 290, 0.26); kscale(o, 292, 0.05)
    kloc(o, 272, p); kloc(o, 288, p + Vector((0, 0, 0.1)))
    orbs.append(p)
red_light('SuperL', cpos + Vector((0.6, 0, 1.7)), [(256, 0), (280, 500), (290, 1200), (296, 0)])
bm_ = mat_emit('bulletM', (1, 0.1, 0.1), 25)
s_target = Vector((-1.2, 0, 1.3))
bullets = []
for i, p in enumerate(orbs):
    for j in range(5):
        o = sphere(f'bul{i}_{j}', 0.03, p, 10, 6, bm_)
        o.scale = (1, 1, 1)
        tgt = s_target + Vector((random.uniform(0, 0.6), random.uniform(-0.9, 0.9), random.uniform(-0.6, 0.8)))
        f0 = 291 + j * 3 + random.randint(0, 2); f1 = f0 + 10
        cut = random.random() < 0.85
        stop = tgt + (p - tgt).normalized() * (random.uniform(1.0, 1.8) if cut else 0.0)
        frac = (stop - p).length / (tgt - p).length
        fstop = f0 + max(3, int(10 * frac))
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((tgt - p).normalized())
        show(o, f0, fstop + 1)
        kloc(o, f0, p); kloc(o, fstop, stop); kscale(o, f0, (1, 1, 10)); kscale(o, fstop, (1, 1, 10))
        set_interp(o, 'LINEAR', 'location')
        bullets.append((stop, fstop))
for k, (pos, f) in enumerate(bullets[::2]):
    burst(f'bsplash{k}', pos, f, n=6, speed=2.5, life=8, size=0.03, color=BLOOD, strength=12)

# Sukuna's slashes (Cleave/Dismantle arcs)
slash_m_base = None
def slash(name, center, f0, life=7, R=1.4, width=0.18, span=150, rot=(0, 0, 0), travel=None, strength=18, color=(1, 0.95, 0.95), quat=None):
    m = mat_emit(name + 'M', color, strength, 1.0)
    o = arc(name, R, width, span, m)
    o.location = center; o.rotation_euler = rot
    if quat is not None: o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = quat
    show(o, f0, f0 + life)
    kscale(o, f0, 0.4); kscale(o, f0 + 2, 1.0); kscale(o, f0 + life, 1.15)
    key_alpha(m, f0 + life - 3, 1.0); key_alpha(m, f0 + life, 0.0)
    if travel:
        kloc(o, f0, center); kloc(o, f0 + life, Vector(center) + Vector(travel)); set_interp(o, 'LINEAR', 'location')
    # red edge copy
    m2 = mat_emit(name + 'EM', (0.9, 0.05, 0.05), 10, 0.7)
    o2 = arc(name + 'E', R * 1.04, width * 1.9, span * 1.05, m2); o2.parent = o
    o2.location = (-0.02, 0, -0.01)
    show(o2, f0, f0 + life)
    return o

# slashes in front of Sukuna (he faces -X at x=-1.2): plane mostly vertical-ish, facing the camera axis
sl_c = Vector((-1.9, 0, 1.3))
slash('slA', sl_c, 293, rot=(math.radians(75), 0, math.radians(180)))
slash('slB', sl_c + Vector((-0.1, 0, 0.1)), 301, rot=(math.radians(110), math.radians(20), math.radians(180)))
slash('slC', sl_c + Vector((-0.1, 0, 0.0)), 310, rot=(math.radians(60), math.radians(-25), math.radians(180)), R=1.6)
for i, f in enumerate((294, 302, 311)):
    burst(f'slsp{i}', sl_c + Vector((-0.3, random.uniform(-0.5, 0.5), random.uniform(-0.3, 0.4))), f, n=10, speed=3, life=8, size=0.025)

# 4) Dismantle: big flying slashes toward Choso, ground gashes
gash_m = mat_emit('gashM', (1, 0.25, 0.1), 15, 1.0)
for i, (f0, yoff, ang) in enumerate(((351, 0.0, 225), (354, 0.4, 160), (357, -0.35, 300))):
    st = Vector((-2.0, yoff, 1.25))
    o = slash(f'dis{i}', st, f0, life=12, R=1.6, width=0.3, span=130, quat=Quaternion((0, 1, 0), math.radians(90)) @ Quaternion((0, 0, 1), math.radians(ang)),
              travel=(-8.0, -yoff * 0.8, -0.1), strength=25)
    # ground gash appears along the path
    me = bpy.data.meshes.new(f'gash{i}')
    L_ = 7.2; wdt = 0.05
    me.from_pydata([(0, -wdt, 0), (L_, -wdt, 0), (L_, wdt, 0), (0, wdt, 0)], [], [(0, 1, 2, 3)])
    gm = gash_m.copy(); g_ = link(bpy.data.objects.new(f'Gash{i}', me)); me.materials.append(gm)
    g_.location = (-2.4, yoff * 0.7 + (i - 1) * 0.25, 0.012); g_.rotation_euler = (0, 0, math.radians(180 + (i - 1) * 2))
    show(g_, f0 + 1)
    kscale(g_, f0 + 1, (0.02, 1, 1)); kscale(g_, f0 + 12, (1, 1, 1))
    key_strength(gm, f0 + 12, 15); key_strength(gm, f0 + 60, 1.0); key_strength(gm, 620, 0.4)
red_light('DisL', (-4, 0, 1.4), [(349, 0), (352, 300), (362, 300), (366, 0)], (1, 0.9, 0.9))
# blood shield
shield_m = mat_emit('shieldM', (0.6, 0.0, 0.02), 6, 0.75)
sh = sphere('Shield', 1.0, (-9.4, 0, 1.2), mat=shield_m); sh.scale = (0.08, 1, 1)
show(sh, 346, 364)
kscale(sh, 346, (0.02, 0.05, 0.05)); kscale(sh, 352, (0.1, 0.9, 1.0)); kscale(sh, 362, (0.1, 0.95, 1.05))
burst('shshatter', (-9.4, 0, 1.2), 363, n=26, speed=4, life=14, size=0.06, color=BLOOD, strength=10, bias=(-0.6, 0, 0.2))
burst('shspk', (-9.3, 0, 1.2), 363, n=16, speed=6, life=8, size=0.03)
ring('ring3', (-9.3, 0, 1.2), 363, 9, 2.2, axis=(1, 0, 0))
red_light('ShL', (-8.8, -0.4, 1.4), [(345, 0), (352, 250), (362, 300), (363, 1500), (370, 0)])
dust('dsh', (-10.2, 0, 0.1), 364, n=6, life=24, rad=1.3, size=0.35, up=0.3)

# 5) Finale punch
p_fin = bone_world(S, S.R['hand'], 444)[1]
burst('fin', p_fin, 444, n=30, speed=7, life=12, size=0.04)
ring('ring4', p_fin, 444, 10, 3.5, axis=(1, 0, 0), strength=15)
ring('ring5', (p_fin.x, 0, 0.05), 445, 14, 6.0, axis=(0, 0, 1), strength=6, color=(1, 0.6, 0.4))
red_light('FinL', p_fin, [(443, 0), (444, 3000), (450, 0)], (1, 0.9, 0.8))
dust('dfin', (p_fin.x, 0, 0.1), 445, n=10, life=36, rad=2.5, size=0.5)
debris('dbf', (p_fin.x, 0, 0.1), 445, n=14, speed=5)
# wall impact
wall_hit = Vector((-15, 0, 1.4))
burst('wall', wall_hit, 457, n=20, speed=5, life=12, size=0.04, bias=(1.0, 0, 0.2))
debris('dbw', wall_hit, 457, n=26, speed=6, dirbias=(1.2, 0, 0.3))
dust('dwall', wall_hit, 457, n=12, life=60, rad=3.0, size=0.8, up=1.2)
dust('dwall2', (-14.6, 0, 0.2), 470, n=8, life=60, rad=2.0, size=0.6, up=0.5)
# crater crack decal on the wall
crk = mat_emit('crackM', (0.0, 0.0, 0.0), 0.0, 1.0)
cdisk = sphere('Crater', 1.0, (-15.0, 0, 1.4), mat=mat_pbr('CraterM', (0.015, 0.012, 0.012), 1.0)); cdisk.scale = (0.02, 1.0, 1.2)
show(cdisk, 457)

# embers rising in the finale
em_m = mat_emit('ember', (1, 0.4, 0.1), 15)
for i in range(70):
    p0 = Vector((random.uniform(-17, -2), random.uniform(-5, 5), random.uniform(0, 1.5)))
    o = sphere(f'emb{i}', 0.015, p0, 6, 4, em_m)
    f0 = random.randint(440, 560); show(o, f0)
    kloc(o, f0, p0); kloc(o, 621, p0 + Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(2, 5))))
    set_interp(o, 'LINEAR', 'location')

# ------------------------------------------------------------------ camera
shake = link(bpy.data.objects.new('Shake', None))
cam = link(bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))); cam.parent = shake; scn.camera = cam
cam.data.sensor_width = 36; cam.data.clip_end = 400
cam.rotation_mode = 'QUATERNION'
_prevq = [None]
def ckey(f, loc, tgt, lens):
    loc = Vector(loc); d = (Vector(tgt) - loc).normalized()
    q = d.to_track_quat('-Z', 'Y')
    if _prevq[0] is not None and _prevq[0].dot(q) < 0: q = -q
    _prevq[0] = q
    cam.location = loc; cam.rotation_quaternion = q; cam.data.lens = lens
    cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f); cam.data.keyframe_insert('lens', frame=f)
def shot(f0, f1, l0, t0, l1, t1, lens0, lens1=None):
    ckey(f0, l0, t0, lens0); ckey(f1, l1, t1, lens1 or lens0)
def track(f0, f1, ch, off, tz=1.1, lens=30, step=3, tgt_off=(0, 0, 0)):
    for f in list(range(f0, f1, step)) + [f1]:
        scn.frame_set(f); p = ch.ctrl.matrix_world.translation.copy()
        ckey(f, p + Vector(off), p + Vector((0, 0, tz)) + Vector(tgt_off), lens)

shot(1, 69, (-0.6, -8.0, 1.9), (0, 0, 1.0), (0.6, -6.2, 1.45), (0, 0, 1.15), 26, 30)
shot(70, 109, (-1.35, -1.9, 1.55), (-2.5, 0, 1.3), (-1.55, -1.45, 1.45), (-2.55, 0, 1.35), 38, 44)
shot(110, 139, (0.0, -6.6, 1.35), (0.0, 0, 1.2), (0.2, -7.0, 1.35), (0.2, 0, 1.2), 22)
shot(140, 159, (1.3, -1.5, 1.6), (3, 0, 1.4), (1.55, -1.25, 1.55), (3, 0, 1.4), 38, 44)
shot(160, 175, (0.5, -4.5, 1.0), (2.5, 0, 1.1), (-0.5, -3.8, 1.0), (-1.5, 0, 1.1), 26)
shot(176, 209, (-2.3, -4.0, 1.25), (-2.5, 0, 1.15), (-2.6, -3.5, 1.2), (-2.6, 0, 1.15), 30, 32)
track(210, 249, C, (1.2, -5.0, 0.3), tz=0.9, lens=28)
shot(250, 289, (-8.2, -2.4, 0.55), (-10.2, 0, 1.5), (-8.0, -2.8, 0.75), (-10.2, 0, 1.45), 26)
shot(290, 334, (-5.6, -8.2, 1.7), (-5.6, 0, 1.2), (-5.4, -7.4, 1.6), (-5.4, 0, 1.2), 26)
shot(335, 349, (-2.5, -1.7, 1.65), (-1.2, 0, 1.55), (-2.4, -1.5, 1.6), (-1.2, 0, 1.55), 40, 46)
shot(350, 369, (0.7, -1.0, 1.75), (-9, 0, 1.0), (0.35, -0.9, 1.7), (-9, 0, 1.1), 30)
shot(370, 407, (-7.2, -3.0, 1.2), (-10.4, 0, 1.0), (-7.6, -2.6, 1.15), (-10.4, 0, 1.1), 30)
track(408, 445, S, (0.8, -4.0, 0.25), tz=1.1, lens=28, tgt_off=(-0.6, 0, 0))
shot(446, 479, (-9.0, -8.5, 2.2), (-12.8, 0, 1.4), (-9.6, -8.0, 2.0), (-13.2, 0, 1.2), 24, 26)
track(480, 560, S, (3.2, -1.3, 0.55), tz=1.35, lens=32, step=6, tgt_off=(0, 0, 0.1))
shot(561, 620, (-2.5, -6.0, 1.4), (-9.5, 0, 1.4), (0.5, -9.0, 2.3), (-9.0, 0, 1.6), 30, 26)

# camera shake at impacts
def shakeit(f0, life, amp):
    for k in range(life + 1):
        a = amp * (1 - k / life)
        kloc(shake, f0 + k, (random.uniform(-a, a), random.uniform(-a, a) * 0.5, random.uniform(-a, a)))
kloc(shake, 1, (0, 0, 0))
for f0, life, amp in ((113, 8, 0.05), (183, 5, 0.03), (209, 8, 0.07), (291, 18, 0.025), (351, 10, 0.03), (363, 8, 0.06), (444, 12, 0.12), (457, 14, 0.1)):
    kloc(shake, f0 - 1, (0, 0, 0)); shakeit(f0, life, amp); kloc(shake, f0 + life + 1, (0, 0, 0))
set_interp(shake, 'LINEAR')

# hard cuts: make camera channels constant between shots
cuts = {69, 109, 139, 159, 175, 209, 249, 289, 334, 349, 369, 407, 445, 479, 560}
for fc in all_fcurves(cam.animation_data.action) + all_fcurves(cam.data.animation_data.action):
    for kp in fc.keyframe_points:
        if int(round(kp.co.x)) in cuts: kp.interpolation = 'CONSTANT'

# ------------------------------------------------------------------ render settings
r = scn.render
r.engine = 'BLENDER_EEVEE'
r.resolution_x = 1280; r.resolution_y = 720; r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'
ee = scn.eevee
ee.taa_render_samples = 12
for k, v in (('use_raytracing', False), ('shadow_ray_count', 1), ('shadow_step_count', 4), ('use_volumetric_shadows', False),
             ('fast_gi_method', 'GLOBAL_ILLUMINATION'), ('use_fast_gi', False), ('shadow_resolution_scale', 0.5)):
    try: setattr(ee, k, v)
    except Exception as ex: print('skip', k, ex)
try: ee.use_shadows = True
except Exception: pass
scn.view_settings.view_transform = 'AgX'
scn.view_settings.exposure = 0.35
scn.view_settings.look = 'AgX - Punchy' if 'AgX - Punchy' in [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties['look'].enum_items] else 'None'

# compositor glare (bloom)
try:
    tree = bpy.data.node_groups.new('Comp', 'CompositorNodeTree')
    scn.compositing_node_group = tree
    rl = tree.nodes.new('CompositorNodeRLayers')
    gl = tree.nodes.new('CompositorNodeGlare')
    try: gl.inputs['Type'].default_value = 'Bloom'
    except Exception:
        try: gl.glare_type = 'BLOOM'
        except Exception: gl.glare_type = 'FOG_GLOW'
    for k, v in (('Threshold', 1.0), ('Strength', 0.9), ('Size', 0.6)):
        try: gl.inputs[k].default_value = v
        except Exception: pass
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    go = tree.nodes.new('NodeGroupOutput')
    tree.links.new(rl.outputs['Image'], gl.inputs['Image']); tree.links.new(gl.outputs['Image'], go.inputs[0])
    print('compositor glare ok')
except Exception as ex:
    print('compositor setup failed', ex)

scn.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/work/fight.blend')
print('BUILD DONE')
