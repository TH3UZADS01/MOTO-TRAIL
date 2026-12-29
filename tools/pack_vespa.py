"""Pack Lokeig's Vespa GLB. Run with Python, NumPy and Pillow from the project root."""
import sys,struct,json,io,base64
from pathlib import Path
import numpy as np
from PIL import Image

data=Path(sys.argv[1]).read_bytes()
size=struct.unpack_from('<I',data,12)[0]
g=json.loads(data[20:20+size]); b=data[28+size:]

def enc(a):return base64.b64encode(a).decode()
textures={}
images=[]
for index in [0,3]:
 view=g['bufferViews'][g['images'][g['textures'][index]['source']]['bufferView']]
 start=view['byteOffset']
 img=Image.open(io.BytesIO(b[start:start+view['byteLength']])).convert('RGB')
 images.append(img)
def atlas(img):
 buf=io.BytesIO()
 img.save(buf,'JPEG',quality=91)
 return 'data:image/jpeg;base64,'+enc(buf.getvalue())
# Neutralize yellow enamel for the existing paint picker, keeping wear, decals and trim.
pixels=np.asarray(images[0]).copy()
r,green,blue=pixels.astype(float).transpose(2,0,1)
yellow=(r>green)&(green>blue*1.5)&(r>65)
pixels[yellow]=r[yellow,None]
textures['Paint']=atlas(Image.fromarray(pixels))
textures['Wheel']=atlas(images[1])
layout={'Body':(None,[0,0,0]),'Steering':('Body',[0,.82,.252]),
 'FrontSuspension':('Steering',[0,0,0]),'RearSuspension':('Body',[0,0,0]),
 'RearWheel':('Body',[0,.221,-.56]),'FrontWheel':('Steering',[0,-.599,.308])}
parts={k:dict(name=k,parent=p,position=pos,meshes=[]) for k,(p,pos) in layout.items()}
materials={};batches={}
# Straighten the posed wheel and bars independently using their transverse axes.
def straighten(axis):
 axis=np.asarray(axis,dtype=float);axis/=np.linalg.norm(axis)
 x,y,z=np.cross(axis,[0,1,0]);K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
 return np.eye(3)+K+K@K/(1+axis[1])
fork=straighten([-.4462,.8719,-.202])
bar=straighten([-191,252,-83])
def read(i,d):
 a=g['accessors'][i];w=g['bufferViews'][a['bufferView']]
 t=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']])
 return np.ndarray((a['count'],d),t,b,offset=w.get('byteOffset',0)+a.get('byteOffset',0),strides=(w.get('byteStride',d*t.itemsize),t.itemsize))
def pieces(v,f):
 parent=list(range(len(v)))
 def root(i):
  while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
  return i
 seen={}
 for i,k in enumerate(v.round(3)):
  parent[i]=seen.setdefault(tuple(k),i)
 for i,j,k in f:parent[root(i)]=root(j);parent[root(k)]=root(j)
 groups={}
 for i,t in enumerate(f):groups.setdefault(root(t[0]),[]).append(i)
 return sorted(groups.values(),key=lambda ids:min(ids))
for j,mesh in enumerate(g['meshes']):
 p=mesh['primitives'][0];at=p['attributes']
 v=read(at['POSITION'],3);n=read(at['NORMAL'],3);uv=read(at['TEXCOORD_0'],2);f=read(p['indices'],1).reshape(-1,3)
 for i,ids in enumerate(pieces(v,f)):
  tri=f[ids]; points=v[tri.flatten()]
  group='Body';mat='Paint';R=np.eye(3);pivot=np.zeros(3)
  if j==0 and i in (2,3,4,43,49,50,52,56):continue # game stand, plate and animated levers
  if j==0 and i in (7,8):mat='Seat'
  if j==0 and i in (5,6):mat='TailLens'
  if j==0 and 9<=i<=42:mat='Frame'
  if j==1:
   mat='Wheel'
   group='RearWheel' if i<=2 else 'RearSuspension' if i<15 else 'FrontWheel' if i<=17 else 'FrontSuspension'
  if (j==1 and i>=15) or (j==0 and i in (44,45)):
   R=fork;pivot=np.array([215,4.45,567])
   if j==0:group='FrontSuspension'
  if (j==0 and i>=46) or j>=2:
   group='Steering';R=bar;pivot=np.array([225,4.45,562])
   if j==0 and i in (53,54,55):mat='Mirror'
   if j==0 and i in (47,48):mat='Grip'
   if j==0 and i==51:mat='Dash'
   if j==2 and i==0:mat='Headlamp'
   if j==2 and i==1 or j==3:continue # dial cover and internal bulb
  w=(points-pivot)@R.T+pivot
  if R is bar:w[:,1]-=2
  if R is fork:w[:,1]+=2
  pos=w[:,[1,2,0]]-[4.45,0,31.5]
  pos*=.00146
  pos[:,2]-=np.clip(pos[:,2]/.35,-1,1)*.0306
  # Localize every component in its parent frame, including the fork offset.
  parent=group
  while parent:
   parent,offset=layout[parent]
   pos-=offset
  norms=(n[tri.flatten()]@R.T)[:,[1,2,0]]
  batches.setdefault((group,mat),[]).append(np.c_[pos,norms,uv[tri.flatten()]])
for (group,mat),arrays in batches.items():
 color={'Seat':[.024,.021,.019],'Grip':[.023]*3,'Headlamp':[.8,.76,.59],'Mirror':[.49]*3,
  'TailLens':[.63,.013,.005],'Dash':[.014]*3,'Frame':[.15]*3}.get(mat,[1]*3)
 materials[mat]=dict(color=color,metalness=.58 if mat=='Mirror' else .09,roughness=.49)
 a,ix=np.unique(np.vstack(arrays).astype('<f4'),axis=0,return_inverse=True)
 parts[group]['meshes'].append(dict(material=mat,positions=enc(a[:,:3].tobytes()),normals=enc(np.rint(a[:,3:6]*32767).astype('<i2').tobytes()),uvs=enc(a[:,6:].tobytes()) if mat in textures else '',indices=enc(ix.astype('<u4').tobytes())))
model=dict(parts=list(parts.values()),materials=materials,textures=textures)
Path('src/assets/vespa-model.json').write_text(json.dumps(model,separators=(',',':')))
