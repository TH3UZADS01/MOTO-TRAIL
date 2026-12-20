# Run with blender -b --factory-startup -P tools/build_handguard.py
# Model one side in millimetres. Local origin is the grip centre.
import bpy
import bmesh
import json
from pathlib import Path
from mathutils import Vector
from math import sin, cos, tau

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {}
for name, color in dict(graphite=(.012,.017,.024), accent=(.73,.81,.9),
                        alloy=(.24,.29,.34), bolt=(.57,.63,.69)).items():
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.metallic = .6 if name in ('alloy','bolt') else .04
    mat.roughness = .34
    palette[name] = mat


def mesh(name, verts, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(palette[mat])
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    edit(obj)
    return obj


def edit(obj, bend=False):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if bend:
        for axis, cuts in [(0, [-90,-55,-20,15,40,60,74,86,96]), (1, [-17,8,31])]:
            for k in cuts:
                normal = Vector((0,0,0))
                normal[axis] = 1
                bmesh.ops.bisect_plane(bm, geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                                       plane_co=normal*k, plane_no=normal, dist=.0001)
        for v in bm.verts:
            x,y,z = v.co
            v.co.z = depth(x,y)+z
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def depth(x,y):
    return 117 - .0017*(x+18)**2 - .012*max(0,x-48)**2 - .0036*(y-4)**2


def finish(obj, bevel, bend=False):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Edge highlights','BEVEL')
    mod.width = bevel
    mod.segments = 2
    mod.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if bend:
        edit(obj, True)
    return obj


def slab(name, outline, back, front, mat='graphite'):
    n = len(outline)
    verts = [(x,y,z) for z in (back,front) for x,y in outline]
    faces = [list(range(n)),list(range(n,2*n))]
    faces += [[i,(i+1)%n,(i+1)%n+n,i+n] for i in range(n)]
    return mesh(name,verts,faces,mat)


def vent(obj, outline):
    cutter = slab('Cut',outline,-20,20)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Air passage','BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.object = cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


shell = slab('Wraparound shell',[(-121,8),(-104,25),(-49,36),(36,58),(75,54),(99,36),
              (106,16),(101,-14),(84,-33),(39,-42),(-56,-32),(-110,-15)],-6,0)
for x in (-64,-37,-10):
    vent(shell,[(x,-20),(x+14,-22),(x+28,-6),(x+9,-8)])
finish(shell,2.5,True)
finish(slab('Swept brow',[(-117,9),(-96,27),(-38,39),(34,61),(74,57),(96,40),
            (69,38),(16,20),(-42,10),(-96,5)],-4,4,'accent'),1.8,True)
finish(slab('Outer cheek',[(18,14),(72,33),(99,34),(105,16),(100,-12),(82,-28),
            (50,-34),(67,-16),(76,8),(59,10)],-2,3,'accent'),1.6,True)
finish(slab('Lower return',[(-88,-19),(-43,-30),(33,-35),(58,-28),(47,-39),
            (33,-43),(-50,-34)],-3,2,'alloy'),1.1,True)
finish(slab('Brow inset',[(-49,21),(32,51),(63,51),(23,43)],3,5),.7,True)
finish(slab('Inside reinforcing rib',[(-103,8),(-70,18),(28,40),(78,37),(25,32),(-64,13)],
            -10,-5,'alloy'),1.4,True)

# Forged back brace follows the lever, returning to the bar-end insert.
path = [(67,0),(87,0),(99,12),(100,34),(85,56),(60,80),(33,96),
        (-18,102),(-78,97),(-99,80),(-109,40),(-106,0)]
verts, faces = [], []
for i,(x,z) in enumerate(path):
    delta = Vector(path[min(i+1,len(path)-1)])-Vector(path[max(0,i-1)])
    delta.normalize()
    for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]:
        verts.append((x+s*4*delta.y,t*7,z-s*4*delta.x))
    if i:
        for j in range(4):
            a,b = 4*i+j,4*i+(j+1)%4
            faces.append([a-4,b-4,b,a])
n = len(verts)
finish(mesh('Spine',verts,faces+[[0,1,2,3],list(range(n-4,n))],'alloy'),1.7)


def pin(name, start, end, radius, mat, sides=12):
    a,b = Vector(start),Vector(end)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=radius,depth=(a-b).length,location=(a+b)/2)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    obj.data.materials.append(palette[mat])
    finish(obj,.6)


pin('Clamp',(-114,0,0),(-97,0,0),17,'graphite',16)
pin('End weight',(48,0,0),(88,0,0),13,'graphite',16)
pin('Hex plug',(86,0,0),(94,0,0),8,'bolt',6)
for x,y in [(-81,-4),(39,0)]:
    z = depth(x,y)
    pin('Stand-off',(x,y,94),(x,y,z+2),7,'graphite')
    pin('Washer',(x,y,z+1),(x,y,z+3),5.5,'bolt')
    pin('Socket',(x,y,z+2),(x,y,z+4),2.8,'graphite',6)

# Indexed triangles, 0.1 mm quantisation. Blender +Z becomes world up in the editable copy.
bpy.context.view_layer.update()
buffers = {}
for obj in bpy.context.scene.objects:
    data = obj.data
    data.calc_loop_triangles()
    key = {'End weight': 'endWeight', 'Hex plug': 'endPlug'}.get(obj.name, data.materials[0].name)
    buf = buffers.setdefault(key,dict(vertices=[],indices=[]))
    base = len(buf['vertices'])//3
    for v in data.vertices:
        buf['vertices'].extend(round(c*10) for c in obj.matrix_world @ v.co)
    for tri in data.loop_triangles:
        buf['indices'].extend(base+i for i in tri.vertices)
(root/'src/handguard.json').write_text(json.dumps(buffers,separators=(',',':')))
from mathutils import Matrix
for obj in bpy.context.scene.objects:
    obj.matrix_world = Matrix.Rotation(tau/4,4,'X') @ obj.matrix_world
bpy.context.scene.unit_settings.scale_length = .001
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'artifacts/handguard.blend'),compress=True)
