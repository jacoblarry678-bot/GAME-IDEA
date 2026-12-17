import bpy, os, math
from mathutils import Vector, Matrix
CH='/tmp/in/choso'; SK='/tmp/in/sk3'
def load_choso():
    path=CH+'/source/Sketchfab_2024_01_08_04_04_24.blend'
    with bpy.data.libraries.load(path) as (src,dst):
        dst.objects=[n for n in src.objects]
    ctrl=bpy.data.objects.new('ChosoCTRL',None); bpy.context.scene.collection.objects.link(ctrl)
    rig=None
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o)
        if o.type=='ARMATURE': rig=o
    rig.parent=ctrl
    for img in bpy.data.images:
        fn=os.path.basename(img.filepath).replace(' ','_')
        if os.path.exists(f'{CH}/textures/{fn}'): img.filepath=f'{CH}/textures/{fn}'; img.reload()
    for o in rig.children:
        for m in o.modifiers:
            if m.type=='SUBSURF': m.levels=0; m.render_levels=1
    return ctrl,rig
def load_sukuna(height=1.86):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=SK+'/Sukuna.fbx')
    new=[o for o in bpy.data.objects if o not in before]
    rig=[o for o in new if o.type=='ARMATURE'][0]
    mesh=[o for o in new if o.type=='MESH'][0]
    if rig.animation_data: rig.animation_data.action=None
    if mesh.data.shape_keys and mesh.data.shape_keys.animation_data: mesh.data.shape_keys.animation_data.action=None
    for pb in rig.pose.bones: pb.matrix_basis.identity()
    # FBX quirk: bones are Z-up in armature space but mesh data is Y-up; bring mesh into bone space
    rig.rotation_euler=(0,0,0); mesh.matrix_basis.identity()
    ctrl=bpy.data.objects.new('SukunaCTRL',None); bpy.context.scene.collection.objects.link(ctrl)
    bpy.context.view_layer.update()
    zs=[(mesh.matrix_world@v.co).z for v in mesh.data.vertices]
    h=max(zs)-min(zs); f=height/h
    rig.parent=ctrl; ctrl.empty_display_size=1; ctrl['scale_f']=f; ctrl.scale=(f,f,f)
    return ctrl,rig,mesh
