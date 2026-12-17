import bpy, sys, time
a=sys.argv[sys.argv.index('--')+1:]
out=a[0]; pct=int(a[1]); frames=[int(x) for x in a[2].split(',') if x] if ',' in a[2] or a[2].isdigit() else None
bpy.ops.wm.open_mainfile(filepath='/tmp/work/fight.blend')
s=bpy.context.scene; s.render.resolution_percentage=pct
if len(a)>3: s.eevee.taa_render_samples=int(a[3])
if frames is None:
    f0,f1=[int(x) for x in a[2].split('-')]; frames=range(f0,f1+1)
for f in frames:
    t=time.time(); s.frame_set(f); s.render.filepath=f'{out}/{f:04d}.png'
    bpy.ops.render.render(write_still=True); print('FRAME',f,round(time.time()-t,1),flush=True)
