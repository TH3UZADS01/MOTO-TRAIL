"""Pack the supplied SketchUp Tiger Sport 660 ZIP. Run from repo root with numpy."""
import base64, collections, json, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np

with zipfile.ZipFile(sys.argv[1]) as source:
    root = ET.fromstring(source.read('model.dae'))
for element in root.iter():
    element.tag = element.tag.split('}')[-1]
ids = {'#'+e.get('id'):e for e in root.iter() if e.get('id')}
groups = collections.defaultdict(list)
scale = 1.42 / (33.04+24.34)
steer = np.array([0,1,.4])
zero = np.zeros(3)
pivots = dict(Body=zero, Steering=steer, FrontSuspension=steer, RearSuspension=zero,
              RearWheel=np.array([0,.315,-.71]), FrontWheel=np.array([0,.300,.71]))
parents = dict(Body=None, Steering='Body', FrontSuspension='Steering',
               RearSuspension='Body', RearWheel='Body', FrontWheel='Steering')
palette = {'Paint':0x65ab28,'Glass':0xbad9e5,'Headlamp':0xe7f6ff,'TailLens':0xc91923,
           'Seat':0x27292c,'Metal':0x46484b,'Rubber':0x242529,'Mirror':0x24262a,
           'MirrorGlass':0xbacada,'Guards':0x26272a,'Lever':0xb7bbc1}
data = dict(materials={},textures={},parts=[])

# SketchUp exports reversed duplicates as ID12. Use the front surfaces only.
for j,g in enumerate(ids['#ID4'].iter('instance_geometry')):
    mesh = ids[g.get('url')].find('mesh')
    mats = {m.get('symbol'):m.get('target') for m in g.findall('.//instance_material')}
    p = np.fromstring(mesh.findtext('source/float_array'),sep=' ').reshape(-1,3)
    for t in mesh.findall('triangles'):
        key = mats[t.get('material')]
        # Remove the baked readout and warning symbols above the original glass.
        if j in (2360,2361,2363,2364,2380,2459,2468) or 2404<=j<=2430 or 2432<=j<=2450:
            continue
        if j>=2857 or key in ('#ID12','#ID21452') or 1294<=j<=1306 or (j in (2570,2571) and key=='#ID20608'):
            continue  # omit old plate artwork, antenna and duplicate light covers
        a = np.fromstring(t.findtext('p'),sep=' ',dtype=int).reshape(-1,len(t.findall('input')))[:,0]
        x,y,h = p.T
        pos = np.stack([-x,h+24.28,y-4.35],1)*scale
        part = 'Body'
        mat = key[1:]
        if j==2362:
            # Map the display onto the 29 actual front triangles, retaining the bevel.
            triangles = a.reshape(-1,3)
            face = (.866*y-.5*h)[triangles].max(axis=1)<13.435
            # Offset 0.6 mm toward the rider along the normal, inside the raised lip.
            groups['Body','Display'].append(pos[triangles[face].ravel()]+[0,.0003,-.00052])
            data['materials']['Display']=dict(color=[0,0,0],roughness=.25,metalness=0)
            a = triangles[~face].ravel()
        if 674<=j<=1008 or 1448<=j<=1840:
            front = j>=1448
            part = 'FrontWheel' if front else 'RearWheel'
            radius = pivots[part][1]
            pos[:,0] = -(x+(.14 if front else -.08))*(.025 if front else .029)
            pos[:,1] = (h+(11.72 if front else 11))*radius/(12.46 if front else 13.29)+radius
            pos[:,2] = (y-(33.04 if front else -24.34))*radius/(12.54 if front else 13.29)+pivots[part][2]
            if key=='#ID6':mat='Rubber'
        elif j<674:part='RearSuspension'
        elif 1307<=j<=1447 or 1009<=j<=1032:part='FrontSuspension'
        elif 1033<=j<=1293:part='Steering'
        if 1252<=j<=1259:mat='Mirror'
        elif 1260<=j<=1261:mat='MirrorGlass'
        elif 1262<=j<=1293:mat='Guards'
        elif j in (1182,1183):mat='Lever'
        elif j==2572:mat='Glass'
        elif j in (2570,2571):mat='Headlamp'
        elif j==2583:mat='TailLens'
        elif j==2584:mat='Seat'
        elif key=='#ID18890':mat='Paint'
        elif key=='#ID6' and part=='Body' and j<2359:mat='Metal'
        if mat not in data['materials']:
            effect = ids[ids[key].find('instance_effect').get('url')]
            rgb = np.fromstring(effect.findtext('.//diffuse/color','0 0 0'),sep=' ')[:3]
            if mat in palette:rgb=np.array(list(palette[mat].to_bytes(3,'big')))/255
            metallic = mat in ('Metal','Lever','ID372','ID8710','ID9946','ID21557')
            data['materials'][mat]=dict(color=list(np.maximum(rgb,.09)**2.2),
                roughness=.34 if metallic or mat=='Paint' else .67,metalness=.62 if metallic else .08)
        groups[part,mat].append(pos[a]-pivots[part])

def encode(array,dtype):
    return base64.b64encode(array.astype(dtype).tobytes()).decode()

for part,pivot in pivots.items():
    parent = parents[part]
    meshes = []
    for (group,mat),arrays in groups.items():
        if part!=group:continue
        vertices,index = np.unique(np.vstack(arrays).round(5),axis=0,return_inverse=True)
        index = index.ravel()
        a,b,c = vertices[index].reshape(-1,3,3).transpose(1,0,2)
        normals = np.zeros_like(vertices)
        np.add.at(normals,index,np.cross(b-a,c-a).repeat(3,axis=0))
        normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-12)
        uvs = ''
        if mat=='Display':
            # Rider looks down the positive Z axis. Project up the inclined glass.
            uv = np.stack([-vertices[:,0],vertices[:,1]*.866+vertices[:,2]*.5],1)
            uvs = encode((uv-uv.min(axis=0))/np.ptp(uv,axis=0),'<f4')
        meshes.append(dict(material=mat,positions=encode(vertices,'<f4'),normals=encode(normals*32767,'<i2'),
                           uvs=uvs,indices=encode(index,'<u4')))
        if mat in ('Guards','Mirror','MirrorGlass','Lever'):print(mat,len(index))
    data['parts'].append(dict(name=part,parent=parent,position=list(pivot-pivots.get(parent,0)),meshes=meshes))
Path('src/assets/tiger660-model.json').write_text(json.dumps(data,separators=(',',':')))
