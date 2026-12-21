"""Pack the Honda Biz 2018 SketchUp Collada export (distributed as .zip)."""
import base64,json,sys
from pathlib import Path
import xml.etree.ElementTree as ET,numpy as np
r=ET.parse(sys.argv[1]).getroot()
for e in r.iter():e.tag=e.tag.split('}')[-1]
refs={'#'+e.get('id'):e for e in r.iter() if e.get('id')}
parts=[]
def read(node,m=np.eye(4)):
 if node.find('matrix') is not None:m=m@np.fromstring(node.findtext('matrix'),sep=' ').reshape(4,4)
 for i in node.findall('instance_geometry'):
  mesh=refs[i.get('url')].find('mesh')
  for t in mesh.findall('triangles'):
   key=i.find(".//instance_material[@symbol='%s']"%t.get('material')).get('target')
   def vec(k,d=3):
    src=mesh.find("vertices/input[@semantic='%s']"%k)
    if src is None:src=t.find("input[@semantic='%s']"%k)
    if src is not None:return np.fromstring(refs[src.get('source')].findtext('float_array'),sep=' ').reshape(-1,d)
   v=vec('POSITION')@m[:3,:3].T+m[:3,3]
   n=vec('NORMAL')@np.linalg.inv(m[:3,:3])
   uv=vec('TEXCOORD',2)
   f=np.fromstring(t.findtext('p'),dtype=int,sep=' ').reshape(int(t.get('count')),3,-1)
   parts.append((node.get('name'),key,v*.0254,n,f,uv))
 for c in node.findall('node'):read(c,m)
 for i in node.findall('instance_node'):read(refs[i.get('url')],m)
read(r.find('.//visual_scene'))

if len(parts)!=1868 or parts[1196][1]!='#ID9060':
 raise ValueError('Expected the original BBB.obj SketchUp export')
scale=.75
origins={
 'Body':(None,[0,0,0]), 'Steering':('Body',[0,.86,.342]),
 'FrontWheel':('Steering',[0,.270,.636]), 'RearWheel':('Body',[0,.252,-.636]),
 'FrontSuspension':('Steering',[0,.86,.342]), 'RearSuspension':('Body',[0,0,0])
}
colors={'Paint':0xf3f2ed,'Frame':0x28282c,'Seat':0x1d1e22,'Tyre':0x191a1b,
 'Rim':0xb0b3b8,'Disc':0x979ba1,'Metal':0xc1c2c2,'Rubber':0x1c1c20,
 'Case':0x64656a,'Indicator':0xf58a18,'Mirror':0x27292b,'MirrorGlass':0x98b6c9,
 'Headlamp':0xd8eaff,'TailLens':0xdb161c,'Glass':0x94a4b1,'Dash':0x80dbe6,
 'Blue':0x326acd,'Green':0x24ba37,'Red':0xbb1019}

def classify(i,b):
 if 892<=i<=992 or 1198<=i<=1298:
  wheel='RearWheel' if i<993 else 'FrontWheel'
  return wheel,'Tyre' if 892<=i<=982 or i>=1208 else 'Rim'
 if i<892:return 'RearSuspension','Case' if b=='#ID6' else 'Metal' if b=='#ID7086' else 'Rubber'
 if 1192<=i<=1197:return 'Steering','MirrorGlass' if i>=1196 else 'Mirror'
 if i==1835:return 'Body','Seat'
 if i in (993,994) or 1299<=i<=1328:g='FrontSuspension'
 elif i<1192:g='Steering'
 else:g='Body'
 return g,{'#ID9254':'Paint','#ID13468':'TailLens','#ID9568':'Headlamp',
  '#ID13594':'Glass' if i>=1836 else 'Metal','#ID13494':'Indicator','#ID13560':'Indicator',
  '#ID9402':'Indicator','#ID9452':'Indicator','#ID9462':'Green','#ID9488':'Blue',
  '#ID9516':'Red','#ID9542':'Red','#ID9312':'Dash','#ID7086':'Metal',
  '#ID10440':'Case','#ID7962':'Metal','#ID10682':'Frame','#ID14734':'Case'}.get(b,'Rubber')

# Remove factory bar weights, their fasteners and the export's printed plate.
skip={1093,1094,1132,1137,1140,1141}
batches={}
for i,(_,b,v,n,f,uv) in enumerate(parts):
 if i in skip or i>=1838:continue
 g,mat=classify(i,b)
 if 1192<=i<=1197:
  # Unfold the left and right assemblies around their original threaded sockets.
  left=i in (1192,1193,1196)
  pivot=np.array([-.6645 if left else -.2345,-.819,0])
  angle=np.deg2rad(-78 if left else 78)
  c,s=np.cos(angle),np.sin(angle)
  rot=np.array([[c,s,0],[-s,c,0],[0,0,1]])
  v=(v-pivot)@rot+pivot
  n=n@rot
 x,y,h=v.T
 drop=.033*np.clip((-y-.81)/.91,0,1)
 pos=np.column_stack([x+.4495,h-drop,y+1.208])*scale-origins[g][1]
 norm=np.column_stack([n[:,0],n[:,2],n[:,1]])
 norm/=np.maximum(1e-10,np.linalg.norm(norm,axis=1,keepdims=True))
 idx=f[:,::-1,0].ravel()
 batches.setdefault((g,mat),[]).append(np.column_stack([pos[idx],norm[idx],pos[idx,1:]]))
def enc(a,t):return base64.b64encode(a.astype(t).tobytes()).decode()
model=dict(parts=[],materials={},textures={})
for group,(parent,center) in origins.items():
 meshes=[]
 offset=np.array(center)-origins[parent][1] if parent else center
 model['parts'].append(dict(name=group,parent=parent,position=list(map(float,offset)),meshes=meshes))
 for (g,mat),batch in batches.items():
  if group!=g:continue
  vertices=np.vstack(batch).round(5)
  # SketchUp exports both sides. Three renders these materials double-sided.
  _,points=np.unique(vertices[:,:3],axis=0,return_inverse=True)
  triangles=np.sort(points.reshape(-1,3),axis=1)
  _,keep=np.unique(triangles,axis=0,return_index=True)
  faces=vertices.reshape(-1,3,8)[keep]
  data,idx=np.unique(faces.reshape(-1,8),axis=0,return_inverse=True)
  if mat=='Tyre':
   ang=np.pi/12
   print(g,'park offset',np.min(data[:,1]*np.cos(ang)-data[:,0]*np.sin(ang))+center[1]*np.cos(ang))
  if mat.startswith('Mirror'):print(mat,idx.size)
  metal=mat in ('Metal','Case','Frame','Rim')
  model['materials'][mat]=dict(color=[((colors[mat]>>i&255)/255)**2.2 for i in (16,8,0)],roughness=.32 if metal or mat=='Paint' else .71,metalness=.55 if metal else .04)
  meshes.append(dict(material=mat,positions=enc(data[:,:3],'<f4'),normals=enc(np.round(data[:,3:6]*32767),'<i2'),indices=enc(idx,'<u4'),uvs=enc(data[:,6:],'<f4')))
print('triangles',sum(len(m['indices'])//16 for p in model['parts'] for m in p['meshes']))
Path('src/assets/biz-model.json').write_text(json.dumps(model,separators=(',',':')))
