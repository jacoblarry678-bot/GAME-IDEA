import bpy, math
from mathutils import Vector, Matrix, Quaternion

MAPS = {
 'choso': dict(hips='spine', spine=['spine.001','spine.002'], chest='spine.003', neck=['spine.004','spine.005'], head='spine.006',
   side=lambda s: dict(clav=f'shoulder.{s}', up=f'upper_arm.{s}', fore=f'forearm.{s}', hand=f'hand.{s}', thigh=f'thigh.{s}', shin=f'shin.{s}', foot=f'foot.{s}', toe=f'toe.{s}'),
   fingers=lambda s: [b for b in ('f_index','f_middle','f_ring','f_pinky')], ),
 'sukuna': dict(hips='CC_Base_Hip', spine=['CC_Base_Waist','CC_Base_Spine01'], chest='CC_Base_Spine02', neck=['CC_Base_NeckTwist01','CC_Base_NeckTwist02'], head='CC_Base_Head',
   side=lambda s: (lambda s: dict(clav=f'CC_Base_{s}_Clavicle', up=f'CC_Base_{s}_Upperarm', fore=f'CC_Base_{s}_Forearm', hand=f'CC_Base_{s}_Hand', thigh=f'CC_Base_{s}_Thigh', shin=f'CC_Base_{s}_Calf', foot=f'CC_Base_{s}_Foot', toe=f'CC_Base_{s}_ToeBase'))({'L':'R','R':'L'}[s]),),
}

class Char:
    def __init__(self, kind, ctrl, rig):
        self.kind=kind; self.ctrl=ctrl; self.rig=rig; self.m=MAPS[kind]
        self.L=self.m['side']('L'); self.R=self.m['side']('R')
        bones=rig.data.bones
        # W: armature space -> "meters relative to ctrl origin, ctrl unrotated"
        S=Matrix.Diagonal((*ctrl.scale,1.0))
        self.W = S @ ctrl.matrix_world.inverted() @ rig.matrix_world if False else S @ rig.matrix_basis
        self.Wi=self.W.inverted(); self.W3=self.W.to_3x3().normalized(); self.W3i=self.W3.inverted()
        P=lambda n: self.W@bones[n].head_local
        self.UP=Vector((0,0,1))
        l=P(self.L['up'])-P(self.R['up']); l.z=0; self.LEFT=l.normalized()
        self.FWD=self.LEFT.cross(self.UP).normalized()
        self.handed = 1 if self.UP.cross(self.FWD).dot(self.LEFT)>0 else -1
        self.order=[]
        def walk(b):
            self.order.append(b)
            for c in b.children: walk(c)
        for b in bones:
            if b.parent is None: walk(b)
        for pb in rig.pose.bones: pb.rotation_mode='QUATERNION'
        self.len={n:(P(bones[n].tail_local) if False else (self.W@bones[n].tail_local))-P(n) for n in bones.keys()}
        self.foot_rest={s:(self.W@bones[d['foot']].head_local) for s,d in (('L',self.L),('R',self.R))}
        self.fingers=[b.name for b in bones if any(k in b.name for k in ('f_index','f_middle','f_ring','f_pinky','Index','Mid','Ring','Pinky'))]
        self.thumbs=[b.name for b in bones if 'thumb' in b.name.lower()]
        # finger curl axis/sign: rotate so the tip moves toward rest "down" (palms face down in A/T pose)
        self.finger_side={}
        for nme in self.fingers+self.thumbs:
            b=bones[nme]
            while b and b.name not in (self.L['hand'],self.R['hand']): b=b.parent
            self.finger_side[nme]='L' if (b and b.name==self.L['hand']) else 'R'
        self.curlsign={}
        for nme in self.fingers+self.thumbs:
            b=bones[nme]; ml=b.matrix_local; best=None
            for ax in 'XZ':
                for sg in (1,-1):
                    R=Matrix.Rotation(math.radians(30)*sg,4,ax)
                    tip=(ml@R)@Vector((0,b.length,0))
                    d=self.W@tip-self.W@ml.translation
                    sc=-d.normalized().z
                    if best is None or sc>best[0]: best=(sc,ax,sg)
            self.curlsign[nme]=(best[1],best[2])
        print(kind,'FWD',self.FWD[:],'LEFT',self.LEFT[:],'handed',self.handed)
    def v(self, f=0, l=0, u=0, side='L'):
        if side=='R': l=-l
        return (self.FWD*f + self.LEFT*l + self.UP*u)
    def rot(self, lean=0, twist=0, side=0):
        # degrees; lean: top toward FWD; twist: FWD toward LEFT; side: top toward LEFT
        R=Matrix.Identity(3)
        for ang,a,b in ((twist,self.FWD,self.LEFT),(lean,self.UP,self.FWD),(side,self.UP,self.LEFT)):
            if ang: R = Quaternion(a.cross(b).normalized(), math.radians(ang)).to_matrix() @ R
        return R
    # ---- solve a pose spec into basis matrices
    def apply(self, spec):
        bones=self.rig.data.bones; pbs=self.rig.pose.bones
        P={}; basis={}
        aims={}; rots={}; trans=None; curls={}
        m=self.m
        hipsoff=Vector(spec.get('hips_off',(0,0,0)))
        trans=self.v(*hipsoff)
        rots[m['hips']]=self.rot(*spec.get('hips',(0,0,0)))
        sp=spec.get('spine',(0,0,0)); n=len(m['spine'])
        for b in m['spine']: rots[b]=self.rot(*(x/n for x in sp))
        rots[m['chest']]=self.rot(*spec.get('chest',(0,0,0)))
        nk=spec.get('neck',(0,0,0)); n=len(m['neck'])
        for b in m['neck']: rots[b]=self.rot(*(x/n for x in nk))
        rots[m['head']]=self.rot(*spec.get('head',(0,0,0)))
        for s,d in (('L',self.L),('R',self.R)):
            a=spec.get('arm'+s)
            if a:
                aims[d['up']]=self.v(*a[0],side=s).normalized()
                aims[d['fore']]=self.v(*a[1],side=s).normalized()
                if len(a)>2 and a[2] is not None: aims[d['hand']]=self.v(*a[2],side=s).normalized()
                else: aims[d['hand']]=aims[d['fore']]
            c=spec.get('clav'+s)
            if c: rots[d['clav']]=self.rot(*c) if s=='L' else self.rot(c[0],-c[1],-c[2])
        fist=spec.get('fist',(1,1))
        legs={s:spec.get('leg'+s) for s in 'LR'}
        def M0_of(b):
            if b.parent: return P[b.parent.name] @ (b.parent.matrix_local.inverted() @ b.matrix_local)
            return b.matrix_local.copy()
        def setM(b, R3w=None, aimw=None, extra_t=None):
            M0=M0_of(b)
            Rw=self.W3@M0.to_3x3().normalized()  # world-ish 3x3 orientation (no scale)
            if R3w is not None: Rw = R3w @ Rw
            if aimw is not None:
                y=Rw.col[1].normalized(); q=y.rotation_difference(aimw); Rw=q.to_matrix()@Rw
            Ra=self.W3i@Rw
            sc=M0.to_scale()
            M=Matrix.LocRotScale(M0.translation + (self.Wi.to_3x3()@extra_t if extra_t is not None else Vector()), Ra.to_quaternion(), sc)
            P[b.name]=M; basis[b.name]=M0.inverted()@M
        legik={}
        for b in self.order:
            nme=b.name
            if nme==m['hips']: setM(b,R3w=rots[nme],extra_t=trans); continue
            if nme in rots: setM(b,R3w=rots[nme]); continue
            if nme in aims: setM(b,aimw=aims[nme]); continue
            side=None
            for s,d in (('L',self.L),('R',self.R)):
                if nme in (d['thigh'],d['shin'],d['foot']) and legs[s] is not None: side=s; dd=d
            if side:
                lg=legs[side]
                if nme==dd['thigh']:
                    H=self.W@P[b.parent.name].to_translation() if False else self.W@(M0_of(b).translation)
                    T=Vector(lg['foot']) if 'foot' in lg else None
                    T=self.foot_rest[side]+self.v(*lg.get('foot',(0,0,0)),side=side)
                    a=self.len[dd['thigh']].length; bb=self.len[dd['shin']].length
                    dv=T-H; dist=min(dv.length,(a+bb)*0.999); dist=max(dist,abs(a-bb)+1e-3)
                    nrm=dv.normalized()
                    pole=self.v(*lg.get('knee',(1,0.15,0)),side=side)
                    p=(pole-nrm*pole.dot(nrm)).normalized()
                    ca=(a*a+dist*dist-bb*bb)/(2*a*dist); ca=max(-1,min(1,ca)); al=math.acos(ca)
                    K=H+nrm*a*math.cos(al)+p*a*math.sin(al)
                    T2=H+nrm*dist
                    legik[side]=(K,T2)
                    setM(b,aimw=(K-H).normalized()); continue
                if nme==dd['shin']:
                    K,T2=legik[side]; setM(b,aimw=(T2-K).normalized()); continue
                if nme==dd['foot']:
                    fd=lg.get('footdir')
                    rest_dir=self.W3@b.matrix_local.to_3x3().col[1]
                    if fd is None:
                        yaw=lg.get('yaw',0)
                        aim=Quaternion(self.UP,math.radians(yaw*(1 if side=='L' else -1))*self.handed)@rest_dir
                    else: aim=self.v(*fd,side=side)
                    setM(b,aimw=aim.normalized()); continue
            # fingers / everything else: optional curl
            M0=M0_of(b); bas=Matrix.Identity(4)
            if nme in self.fingers or nme in self.thumbs:
                s=self.finger_side[nme]
                amt=fist[0] if s=='L' else fist[1]
                ang=spec.get('curl',80 if nme in self.fingers else 20)*amt
                bas=Matrix.Rotation(math.radians(ang)*self.curlsign[nme][1],4,self.curlsign[nme][0])
            P[nme]=M0@bas; basis[nme]=bas
        for nme,bm in basis.items():
            pb=pbs[nme]; pb.matrix_basis=bm
        self._last=basis
    def key(self, frame, spec, interp=None):
        self.apply(spec)
        for nme in self._last:
            pb=self.rig.pose.bones[nme]
            pb.keyframe_insert('rotation_quaternion',frame=frame)
            if nme==self.m['hips']: pb.keyframe_insert('location',frame=frame)
    def place(self, frame, x, y, z=0, face=None, tilt=0):
        """put ctrl at world xy, facing world direction 'face' (vec2 or angle deg)."""
        c=self.ctrl; c.location=(x,y,z)
        if face is not None:
            if not isinstance(face,(int,float)):
                fx,fy=face; tgt=math.atan2(fy,fx)
            else: tgt=math.radians(face)
            base=math.atan2(self.FWD.y,self.FWD.x)
            ang=tgt-base
            # unwrap relative to previous
            prev=c.rotation_euler.z
            while ang-prev>math.pi: ang-=2*math.pi
            while ang-prev<-math.pi: ang+=2*math.pi
            c.rotation_euler=(0,0,ang)
        c.rotation_euler.x=math.radians(tilt)
        c.keyframe_insert('location',frame=frame); c.keyframe_insert('rotation_euler',frame=frame)
