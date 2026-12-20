import xml.etree.ElementTree as ET, numpy as np,sys
r=ET.parse(sys.argv[1]).getroot()
for x in r.iter():x.tag=x.tag.split('}')[-1]
refs={'#'+x.get('id'):x for x in r.iter() if x.get('id')}
def read(node,m=np.eye(4)):
 if node.find('matrix') is not None:m=m@np.fromstring(node.findtext('matrix'),sep=' ').reshape(4,4)
 for i in node.findall('instance_geometry'):
  mesh=refs[i.get('url')].find('mesh')
  t=mesh.find('triangles')
  if t is None:continue
  key=i.find(".//instance_material[@symbol='%s']"%t.get('material')).get('target')[1:]
  def vec(k):return np.fromstring(refs[mesh.find("vertices/input[@semantic='%s']"%k).get('source')].findtext('float_array'),sep=' ').reshape(-1,3)
  v=vec('POSITION')@m[:3,:3].T+m[:3,3]
  n=vec('NORMAL')@np.linalg.inv(m[:3,:3])
  f=np.fromstring(t.findtext('p'),dtype=int,sep=' ').reshape(-1,3)
  yield node.get('name'),key,v*.0254,n,f
 for child in node.findall('node'):yield from read(child,m)
 for i in node.findall('instance_node'):yield from read(refs[i.get('url')],m)
parts=list(read(r.find('.//visual_scene')))
def bounds(v):return np.round([*v.min(0),*v.max(0)],3)

import base64,json
from collections import defaultdict
from pathlib import Path

origins={
 'Body':(None,[0,0,0]), 'Steering':('Body',[0,.9,.45]),
 'RearWheel':('Body',[0,.303,-.729]), 'FrontWheel':('Steering',[0,.288,.729]),
 'FrontSuspension':('Steering',[0,.9,.45]), 'RearSuspension':('Body',[0,0,0])
}
palette={'ID160':0x25262a,'ID618':0xabb0b4,'ID28':0xffffff,'ID8':0xe12622,
 'ID1376':0xc79351,'ID4794':0x85868b,'ID3420':0xbad3e4,'ID4246':0xdae3eb,
 'ID4272':0xff9911,'ID11440':0xc50813,'Seat':0x19191b,'Frame':0x303137,'Paint':0xffffff,
 'Tyre':0x19191b,'Rim':0x303136,'Mirror':0x1c1c20,'MirrorGlass':0xa5bdcb,'Headlamp':0xe0efff,'TailLens':0xd1110c}
batches=defaultdict(list)
for a,b,v,n,f in parts:
 g={'wheel_front':'FrontWheel','wheel_rear':'RearWheel','forks_rear':'RearSuspension','mudguard':'FrontSuspension'}.get(a,'Steering' if a in ('farol','retrovisor','handlebars','tahook','forks_front') else 'Body')
 if a=='retrovisor':b='Mirror' if b=='ID160' else 'MirrorGlass'
 if a=='tanque':b={'ID160':'Seat','ID28':'Paint'}.get(b,b)
 if a=='chassis' and b=='ID160':b='Frame'
 if a=='farol' and b=='ID4246' and v[:,1].max()>1.365:b='Headlamp'
 if a=='rabeta' and b=='ID11440':b='TailLens'
 if a.startswith('wheel') and b=='ID160':b='Tyre' if np.ptp(v[:,2])>.49 else 'Rim'
 # Align the wheel contact patches without stretching the frame.
 p=np.column_stack([.6365-v[:,0],v[:,2]+.02-.013*np.clip((v[:,1]-.28)/.85,0,1),v[:,1]-.701])
 normal=np.column_stack([-n[:,0],n[:,2],n[:,1]])
 normal/=np.maximum(1e-10,np.linalg.norm(normal,axis=1,keepdims=True))
 batches[g,b].append(np.column_stack([p-origins[g][1],normal])[f.flatten()])
def enc(a,t):return base64.b64encode(a.astype(t).tobytes()).decode()
model=dict(materials={},textures={},parts=[])
for group,(parent,center) in origins.items():
 meshes=[]
 offset=np.array(center)-origins[parent][1] if parent else center
 model['parts'].append(dict(name=group,parent=parent,position=list(map(float,offset)),meshes=meshes))
 for (g,b),batch in batches.items():
  if group!=g:continue
  data,idx=np.unique(np.vstack(batch).round(5),axis=0,return_inverse=True)
  if b.startswith('Mirror'):print(b,idx.size)
  metal=b in ('Rim','Frame','ID618','ID1376','ID4794','MirrorGlass')
  model['materials'][b]=dict(color=[((palette[b]>>i&255)/255)**2.2 for i in (16,8,0)],roughness=.35 if metal or b=='Paint' else .72,metalness=.58 if metal else .04)
  meshes.append(dict(material=b,positions=enc(data[:,:3],'<f4'),normals=enc(np.round(data[:,3:]*32767),'<i2'),indices=enc(idx,'<u4'),uvs=enc(data[:,[2,1]],'<f4')))
Path('src/assets/xj6-model.json').write_text(json.dumps(model,separators=(',',':')))
