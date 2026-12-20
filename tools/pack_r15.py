"""Pack the SketchUp R15 archive for the imported motorcycle renderer."""
import base64,json,sys
from pathlib import Path
import zipfile,xml.etree.ElementTree as ET,numpy as np
z=zipfile.ZipFile(sys.argv[1])
r=ET.fromstring(z.read('model.dae'))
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

# The source uses an oversized frame and its front tyre sits lower than the rear.
scale=1.325/(4.12185-.6023)
origins={
 'Body':(None,[0,0,0]), 'Steering':('Body',[0,.80,.36]),
 'FrontWheel':('Steering',[0,.75765*scale,.6625]),
 'RearWheel':('Body',[0,.7851*scale,-.6625]),
 'FrontSuspension':('Steering',[0,.80,.36]), 'RearSuspension':('Body',[0,0,0])
}
groups={}
for group,names in {
 'FrontWheel':'group_17 group_18 group_20 group_22',
 'RearWheel':'group_1 group_2 group_3 bikedisc_r',
 'Steering':'handlebars misc_m forks_u group_14 group_12 group_13',
 'FrontSuspension':'forks_l group_15',
 'RearSuspension':'swingarm group_26'
}.items():
 for name in names.split():groups[name]=group
colors={'Paint':0x2045c7,'Frame':0x242630,'Seat':0x1c1d22,'Tyre':0x18191b,
 'Rim':0x173395,'Disc':0x979ba1,'Metal':0xb1b5be,'Carbon':0xffffff,
 'Rubber':0x191b20,'Case':0x34363c,'Gold':0x977135,'Indicator':0xf58a18,
 'Headlamp':0xd8eaff,
 'TailLens':0xd81518,'Glass':0x8897a8,'Windshield':0x434955}
def material(a,b,v):
 if a in ('group_17','group_2'):return 'Tyre'
 if a in ('group_3','group_18'):return 'Rim'
 if a in ('group_22','bikedisc_r','group_1'):return 'Disc'
 if a=='chassis':
  if v[:,1].mean()>2.7 and v[:,2].mean()>1.87:return 'Seat'
  return 'Frame'
 if a=='misc_i':return 'Seat'
 if a=='group_6':return 'Glass'
 if a=='group_25' and b=='#ID8295':return 'Windshield'
 if a=='misc_a':return 'Case'
 return {'#ID2437':'Paint','#ID914':'Headlamp','#ID16420':'TailLens','#ID16452':'Indicator',
         '#ID8358':'Gold','#ID1011':'Carbon','#ID484':'Metal','#ID1030':'Metal','#ID3291':'Metal',
         '#ID1193':'Case','#ID7612':'Metal','#ID4842':'Metal'}.get(b,'Rubber')

batches={}
for a,b,v,n,f,uv in parts:
 g=groups.get(a,'Body')
 mat=material(a,b,v)
 x,y,h=v.T
 lift=np.interp(y,[1.36,3.3367],[.0561,.022])
 pos=np.column_stack([x-.445,h+lift,2.362075-y])*scale-origins[g][1]
 norm=np.column_stack([n[:,0],n[:,2],-n[:,1]])
 norm/=np.maximum(1e-10,np.linalg.norm(norm,axis=1,keepdims=True))
 idx=f[:,:,0].ravel()
 tex=uv[f[:,:,1].ravel()] if uv is not None else pos[idx,1:]
 batches.setdefault((g,mat),[]).append(np.column_stack([pos[idx],norm[idx],tex]))
def enc(a,t):return base64.b64encode(a.astype(t).tobytes()).decode()
model=dict(parts=[],materials={},textures={'Carbon':'data:image/jpeg;base64,'+base64.b64encode(z.read('model/High-Quality-Carbon-Fiber-Texture-Pattern.jpg')).decode()})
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
  metal=mat in ('Metal','Disc','Frame','Gold','Rim')
  model['materials'][mat]=dict(color=[((colors[mat]>>i&255)/255)**2.2 for i in (16,8,0)],roughness=.32 if metal or mat=='Paint' else .71,metalness=.55 if metal else .04)
  meshes.append(dict(material=mat,positions=enc(data[:,:3],'<f4'),normals=enc(np.round(data[:,3:6]*32767),'<i2'),indices=enc(idx,'<u4'),uvs=enc(data[:,6:],'<f4')))
print('triangles',sum(len(m['indices'])//16 for p in model['parts'] for m in p['meshes']))
Path('src/assets/r15-model.json').write_text(json.dumps(model,separators=(',',':')))
