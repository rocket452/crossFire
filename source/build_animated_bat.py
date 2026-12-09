import bpy,numpy as np,math,sys
from mathutils import Vector,Euler
S='/home/user/crossFire/dist/city-assets/licensed-characters/'
SIGN=float(sys.argv[-1]) if sys.argv[-1] in('1','-1') else 1.0
OUT=sys.argv[-2] if sys.argv[-2].endswith('.glb') else S+'vampire-bat.glb'
SRC='/tmp/vb/bat_static.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath='/tmp/vb/out/bat/bat.fbx')
sc=bpy.context.scene
arm=[o for o in sc.objects if o.type=='ARMATURE'][0]
F0,F1=2,20
elev=[]
for fr in range(F0,F1+1):
    sc.frame_set(fr);bpy.context.view_layer.update()
    e=[]
    for sh,tp,sg in(('rechterSchouder','joint21',-1),('linkerSchouder','joint22',1)):
        s=arm.matrix_world@arm.pose.bones[sh].head;t=arm.matrix_world@arm.pose.bones[tp].head
        d=t-s;e.append(math.atan2(d.z,abs(d.x)))
    elev.append(sum(e)/2)
elev=np.array(elev);print('elev deg',np.round(np.degrees(elev)))
mid=float(np.median(elev[:]))*0+math.radians(10)
delta=(elev-mid)*0.85
for o in list(sc.objects): bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.import_scene.gltf(filepath=SRC)
mesh=[o for o in sc.objects if o.type=='MESH'][0]
mesh.parent=None
ab=bpy.data.armatures.new('BatRig');rig=bpy.data.objects.new('BatRig',ab);sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='EDIT')
cz=0.2
def bone(n,h,t,par=None):
    b=ab.edit_bones.new(n);b.head=h;b.tail=t
    if par:b.parent=ab.edit_bones[par]
    return b
bone('Body',(0,0,cz-.1),(0,0,cz+.1))
for sd,sg in(('L',1),('R',-1)):
    bone('Wing'+sd,(sg*.06,0,cz),(sg*.34,0,cz),'Body')
    bone('Tip'+sd,(sg*.34,0,cz),(sg*.62,0,cz),'Wing'+sd)
bpy.ops.object.mode_set(mode='OBJECT')
# weights
for n in('Body','WingL','WingR','TipL','TipR'):mesh.vertex_groups.new(name=n)
cl=lambda v:max(0,min(1,v))
for v in mesh.data.vertices:
    x=v.co.x;ax=abs(x);sd='L' if x>0 else 'R'
    w=cl((ax-.07)/.18);w=w*w*(3-2*w)
    t=cl((ax-.34)/.2);t=t*t*(3-2*t)*w
    mesh.vertex_groups['Body'].add([v.index],1-w,'REPLACE')
    if w>0:
        mesh.vertex_groups['Wing'+sd].add([v.index],w-t,'REPLACE')
        if t>0:mesh.vertex_groups['Tip'+sd].add([v.index],t,'REPLACE')
mesh.parent=rig;m=mesh.modifiers.new('Armature','ARMATURE');m.object=rig
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='POSE')
for pb in rig.pose.bones:pb.rotation_mode='XYZ'
# detect axis
best=None
for ax in range(3):
    for pb in rig.pose.bones:pb.rotation_euler=(0,0,0)
    rig.pose.bones['WingL'].rotation_euler[ax]=0.5;bpy.context.view_layer.update()
    t=rig.matrix_world@rig.pose.bones['TipL'].head
    print('axis',ax,t)
    if abs(t.y)>0.1:best=(ax,1 if t.y>0 else -1)
AXIS,SGN=best;print('using',best)
for pb in rig.pose.bones:pb.rotation_euler=(0,0,0)
act=bpy.data.actions.new('Fly');rig.animation_data_create();rig.animation_data.action=act
sc.render.fps=24
for i,fr in enumerate(range(F0,F1+1)):
    d=float(delta[i])*SIGN
    for sd,sg in(('L',1),('R',-1)):
        # hinge about head axis (Z); +angle lifts +X wing toward +Y when sign +
        a=d*sg
        w=rig.pose.bones['Wing'+sd];w.rotation_euler=Euler((0,0,0));
        w.rotation_euler[1]=0
        tip=rig.pose.bones['Tip'+sd]
        w.rotation_euler=Euler((0,0,0))
        # bone local axes: use world-ish via matrix: bone along X => local Z ~ world -Y/Y; find axis by test below
        AX=AXIS
        w.rotation_euler[AX]=a*SGN
        tip.rotation_euler[AX]=a*.3*SGN
        w.keyframe_insert('rotation_euler',frame=fr-F0+1)
        tip.keyframe_insert('rotation_euler',frame=fr-F0+1)
bpy.ops.object.mode_set(mode='OBJECT')

sc.frame_start=1;sc.frame_end=F1-F0+1
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_frame_range=True,export_force_sampling=True,export_image_format='AUTO',export_yup=True)
print('saved',OUT)
