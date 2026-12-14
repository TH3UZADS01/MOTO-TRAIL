"""Pack the user-supplied KTM 450 EXC GLB into the game's articulated mesh format."""
import sys, struct, json, base64
from pathlib import Path
import numpy as np

raw=Path(sys.argv[1]).read_bytes()
end=20+struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:end])
def array(index):
    a=g['accessors'][index]
    view=g['bufferViews'][a['bufferView']]
    start=end+8+view.get('byteOffset',0)+a.get('byteOffset',0)
    dims={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
    dtype={5126:'<f4',5125:'<u4'}[a['componentType']]
    return np.frombuffer(raw,dtype,count=a['count']*dims,offset=start).reshape(-1,dims)
meshes={}
def walk(index,parent):
    node=g['nodes'][index]
    m=parent@np.array(node.get('matrix',np.eye(4))).reshape(4,4).T
    if 'mesh' in node:
        p=g['meshes'][node['mesh']]['primitives'][0]
        att=p['attributes']
        pos=array(att['POSITION'])@m[:3,:3].T+m[:3,3]
        normal=array(att['NORMAL'])@np.linalg.inv(m[:3,:3])
        name=g['materials'][p['material']]['name']
        meshes[name]=(pos,normal,array(att['TEXCOORD_0']),array(p['indices']).reshape(-1,3))
    for child in node.get('children',[]):walk(child,m)
walk(0,np.eye(4))
def bounds(v):return np.round([*v.min(0),*v.max(0)],3)
def axle(points):
    axis=np.linalg.eigh(np.cov(points.T))[1][:,0]
    axis*=np.sign(axis[0])
    return axis
def unit(v):return v/np.linalg.norm(v)
def hubs(k):
    v=meshes[k][0]
    return [v[v[:,2]<0],v[v[:,2]>0]]
rims=hubs('Rims')
x=axle(rims[0])
y=unit(np.cross([0,0,1],x))
basis=np.array([x,y,np.cross(x,y)]).T
def center(v):return (v.min(0)+v.max(0))/2
rear=center(rims[0]@basis)
a=axle(rims[1])@basis
def rotate(first,last):
    x,y,z=np.cross(first,last)
    K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
    return (np.eye(3)+K+K@K/(1+first@last)).T
straight=rotate(a,np.array([1.,0.,0.]))
front=center(rims[1]@basis@straight)@straight.T
for k,(v,n,uv,faces) in meshes.items():
    meshes[k]=(v@basis-rear,n@basis,uv,faces)
front-=rear
def components(v,faces):
    # Merge UV and normal seams for rigid part assignment.
    keys=np.unique(v.round(5),axis=0,return_inverse=True)[1].reshape(-1)
    tris=keys[faces]
    parent=np.arange(len(v))
    while True:
        new=parent.copy()
        ranks=parent[tris].min(1)
        for col in tris.T:np.minimum.at(new,col,ranks)
        new=new[new]
        if np.array_equal(new,parent):break
        parent=new
    ids=parent[tris[:,0]]
    for i in np.unique(ids):yield faces[ids==i]

origins={
    'Body':(None,[0,0,0]),'Steering':('Body',[0,1.09,.34]),
    'RearWheel':('Body',[0,.341,-.75]),'FrontWheel':('Steering',[0,.345,.75]),
    'RearSuspension':('Body',[0,0,0]),'FrontSuspension':('Steering',[0,1.09,.34])
}
def classify(k,w):
    _,y,z=center(w)
    low,high=w.min(0),w.max(0)
    # Remove extended side stand and foot.
    if k=='Dull_Aluminium' and low[1]<-.28 and low[2]>.4 and high[2]<.65:return
    if k=='Dark_Metal' and y<-.22 and .35<z<.70:return
    if k=='Dull_Aluminium' and len(w)==1744*3:return 'RearSuspension'
    local=(w-front)@straight if z>.8 else w
    if np.abs(local[:,0]).max()<=.084 and np.linalg.norm(local[:,1:],axis=1).max()<.31:
        return 'FrontWheel' if z>.8 else 'RearWheel'
    if k=='Glass' or z>1.09 or (y>.71 and z>.78) or (k=='Orange_Plastics' and len(w)==1870*3):
        return 'FrontSuspension' if z>1.18 and high[1]<.50 else 'Steering'
    return 'RearSuspension' if z<.22 and y<.18 else 'Body'

def encode(data,fmt):
    return base64.b64encode(data.astype(fmt).tobytes()).decode()
parts={}
for name,(parent,origin) in origins.items():
    offset=np.array(origin)-origins[parent][1] if parent else origin
    parts[name]=dict(name=name,parent=parent,position=list(map(float,offset)),meshes=[])
model=dict(materials={},textures={},parts=list(parts.values()))
for mat in g['materials']:
    k=mat['name']
    v,n,uv,faces=meshes[k]
    name={'Glass':'Headlamp','Red_Reflector':'TailLens'}.get(k,k)
    p=mat.get('pbrMetallicRoughness',{})
    color=np.maximum(.012,p.get('baseColorFactor',[1,1,1])[:3]).tolist()
    metal=k in ('Shiny_Aluminium','Dull_Aluminium','Steel','Chain','Exhaust','Rims','Dark_Metal')
    model['materials'][name]=dict(color=color,roughness=.38 if metal else .61,metalness=.52 if metal else .04)
    if 'baseColorTexture' in p:
        image=g['images'][g['textures'][p['baseColorTexture']['index']]['source']]
        view=g['bufferViews'][image['bufferView']]
        start=end+8+view.get('byteOffset',0)
        url='/models/ktm450-'+k+'.png'
        Path('public'+url).write_bytes(raw[start:start+view['byteLength']])
        model['textures'][name]=url
    batches={}
    if k in ('Tyres','Rims'):
        mask=v[faces,2].mean(1)>.8
        batches={'FrontWheel':[faces[mask]],'RearWheel':[faces[~mask]]}
    elif k=='Chain':batches={'RearSuspension':[faces]}
    elif k in ('Radiator','Fuel_Tank','Exhaust','Black_Seat','Orange_Metal'):batches={'Body':[faces]}
    else:
        for f in components(v,faces):
            part=classify(k,v[f.flatten()])
            if part:batches.setdefault(part,[]).append(f)
    for part,fs in batches.items():
        ix,idx=np.unique(np.vstack(fs),return_inverse=True)
        pos,normal=v[ix],n[ix]
        if part in ('FrontWheel','FrontSuspension','Steering'):
            pos=(pos-front)@straight+origins['FrontWheel'][1]
            normal=normal@straight
        else:pos=pos+origins['RearWheel'][1]
        print(part,k,bounds(pos))
        normal/=np.maximum(1e-10,np.linalg.norm(normal,axis=1,keepdims=True))
        parts[part]['meshes'].append(dict(material=name,positions=encode(pos-origins[part][1],'<f4'),
            normals=encode(np.round(normal*32767),'<i2'),indices=encode(idx,'<u4'),uvs=encode(uv[ix],'<f4')))
Path('src/assets/ktm450-model.json').write_text(json.dumps(model,separators=(',',':')))
