"""Pack YZ450F and CRF450R GLBs in that order. Requires NumPy and meshoptimizer 0.24 on NODE_PATH."""
import sys,json,struct,base64
from pathlib import Path
import numpy as np

def read(path):
 b=Path(path).read_bytes()
 end=20+struct.unpack_from('<I',b,12)[0]
 g=json.loads(b[20:end])
 def raw(i):
  v=g['bufferViews'][i];start=end+8+v.get('byteOffset',0)
  return b[start:start+v['byteLength']]
 def arr(i):
  a=g['accessors'][i]
  return np.frombuffer(raw(a['bufferView']),{5126:'<f4',5125:'<u4',5121:'u1',5123:'<u2'}[a['componentType']],count=a['count']*{'MAT4':16,'VEC4':4,'VEC2':2,'VEC3':3,'SCALAR':1}[a['type']],offset=a.get('byteOffset',0)).reshape(a['count'],-1)
 meshes={};transforms={}
 def walk(i,m):
  node=g['nodes'][i]
  if i!=0:
   x,y,z,w=node.get('rotation',[0,0,0,1])
   K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
   a=np.eye(4);a[:3,:3]=(np.eye(3)+2*(K@K+w*K))*node.get('scale',[1]*3)
   a[:3,3]=node.get('translation',[0]*3)
   m=m@np.array(node.get('matrix',a.T)).reshape(4,4).T
  transforms[i]=m
  if 'mesh' in node:
   k=node['mesh'];p=g['meshes'][k]['primitives'][0];att=p['attributes']
   v=arr(att['POSITION'])@m[:3,:3].T+m[:3,3]
   n=arr(att['NORMAL'])@np.linalg.inv(m[:3,:3])
   meshes[k]=(g['materials'][p['material']]['name'],v,n,arr(att['TEXCOORD_0']),arr(p['indices']).reshape(-1,3))
  for c in node.get('children',[]):walk(c,m)
 walk(0,np.eye(4))
 skin=g['skins'][0]
 mats=np.array([transforms[j] for j in skin['joints']])@arr(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
 for k in [5,6]:
  att=g['meshes'][k]['primitives'][0]['attributes']
  m=(mats[arr(att['JOINTS_0'])]*arr(att['WEIGHTS_0'])[:,:,None,None]).sum(1)
  name,v,n,uv,idx=meshes[k]
  for dest,key in [(v,'POSITION'),(n,'NORMAL')]:
   dest[:]=np.einsum('ijk,ik->ij',m[:,:3,:3],arr(att[key]))
  v+=m[:,:3,3]
 return g,meshes,raw
import subprocess
def enc(x,fmt):return base64.b64encode(x.astype(fmt).tobytes()).decode()
models={}
for key,path in zip(['yz450f','crf450r'],sys.argv[1:]):
 g,mm,raw=read(path)
 mats={};texts={}
 for mat in g['materials']:
  name=mat['name']
  p=mat.get('pbrMetallicRoughness',{})
  color=np.maximum(.009,p.get('baseColorFactor',[1,1,1])[:3]).tolist()
  metal=name in ['RIMS','brakes','METAL','FORK','FORK_LOWERS','EXHAUST_SHINE','EXHAUST_FLAT']
  mats[name]=dict(color=color,roughness=.46 if metal else .64,metalness=.43 if metal else .025)
  if 'baseColorTexture' in p:
   image=g['images'][g['textures'][p['baseColorTexture']['index']]['source']]
   url='/models/'+key+'-'+name+'.png'
   Path('public'+url).write_bytes(raw(image['bufferView']))
   texts[name]=url
 models[key]=dict(materials=mats,textures=texts)
 if key=='yz450f':original=mm
 else:
  for i in mm:assert np.allclose(mm[i][1],original[i][1],atol=.00001)
origins={'Body':(None,[0,0,0]),'Steering':('Body',[0,1.09,.325]),
 'RearWheel':('Body',[0,.335,-.74]),'FrontWheel':('Steering',[0,.35,.74]),
 'RearSuspension':('Body',[0,0,0]),'FrontSuspension':('Steering',[0,1.09,.325])}
parts={k:dict(name=k,parent=p,position=(np.array(v)-(origins[p][1] if p else np.zeros(3))).tolist(),meshes=[]) for k,(p,v) in origins.items()}
batches={}
for i,(name,v,n,uv,f) in sorted(mm.items()):
 xyz=v[:,[0,2,1]]*[1,1,-1]+[0,.017,-.022]
 norm=n[:,[0,2,1]]*[1,1,-1]
 norm/=np.maximum(1e-10,np.linalg.norm(norm,axis=1)[:,None])
 part='Body'
 if i in (7,8,9):part='FrontWheel'
 elif i in (25,26,27,28):part='RearWheel'
 elif 10<=i<=15:part='FrontSuspension'
 elif 16<=i<=24 or i<4:part='Steering'
 elif 29<=i<=36 or i==79:part='RearSuspension'
 groups=[(part,f)]
 if i in (5,6):
  front=xyz[f,2].mean(1)>0
  groups=[('Steering',f[front]),('Body',f[~front])]
 for part,idx in groups:
  batches.setdefault((part,name),[]).append((xyz-origins[part][1],norm,uv,idx))
jobs=[]
for (part,name),group in batches.items():
 offset=0;tris=[]
 for v,n,uv,idx in group:
  tris.append(idx+offset);offset+=len(v)
 pos,norm,uv=[np.concatenate(x) for x in list(zip(*group))[:3]]
 idx=np.concatenate(tris)
 jobs.append(dict(p=enc(pos,'<f4'),i=enc(idx,'<u4'),ratio=.56 if name in ['TIRE','RIMS','FENDERS','SHROUDS','NUMBERPLATES'] else .28))
 batches[part,name]=(pos,norm,uv)
js="""const {MeshoptSimplifier:m}=require('meshoptimizer');
m.ready.then(()=>console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(j=>{
function bytes(x){return Uint8Array.from(Buffer.from(x,'base64')).buffer}
const i=new Uint32Array(bytes(j.i)),p=new Float32Array(bytes(j.p));
const [idx]=m.simplify(i,p,3,Math.floor(i.length*j.ratio/3)*3,.004,['ErrorAbsolute']);
return Buffer.from(idx.buffer,idx.byteOffset,idx.byteLength).toString('base64')
}))))"""
results=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(jobs).encode()))
total=0
for ((part,name),(v,n,uv)),data in zip(batches.items(),results):
 idx=np.frombuffer(base64.b64decode(data),dtype='<u4')
 used,idx=np.unique(idx,return_inverse=True);total+=len(idx)//3
 parts[part]['meshes'].append(dict(material=name,positions=enc(v[used],'<f4'),normals=enc(n[used]*32767,'<i2'),uvs=enc(uv[used],'<f4') if name in models['crf450r']['textures'] else '',indices=enc(idx,'<u4')))
print(total)
Path('src/assets/mx450-model.json').write_text(json.dumps(dict(parts=list(parts.values()),**models),separators=(',',':')))
