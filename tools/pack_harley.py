"""Pack the user-supplied Harley-Davidson 2015 GLB into the game's articulated mesh format."""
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
        meshes[name]=(pos,normal,array(att['TEXCOORD_0']) if 'TEXCOORD_0' in att else np.zeros((len(pos),2)),array(p['indices']).reshape(-1,3))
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
rims=hubs('tire')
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


# Remove the parking lean and straighten the raked front assembly around its axle.
scale=1.525/front[2]
glass=meshes['spdglass'][0]
gaugeCenter=center(glass)
gaugeExtent=np.ptp(glass,axis=0)/2+.015/scale
origins={
    'Body':(None,[0,0,0]),'Steering':('Body',[0,.86,.401]),
    'Speedometer':('Body',gaugeCenter*scale+[0,.297,-.7625]),
    'RearWheel':('Body',[0,.297,-.7625]),'FrontWheel':('Steering',[0,.312,.7625]),
    'RearSuspension':('Body',[0,0,0]),'FrontSuspension':('Steering',[0,.86,.401])
}

def classify(k,w):
    x,y,z=center(w)
    # The game animates its own side stand.
    if k=='chrome' and x>.18 and w[:,1].min()<-.31:return
    if k=='wingblackmate':return  # invisible duplicate of the painted front fender
    # Keep the bezel, dial and needle with the tank, even above the steering cutoff.
    if np.all(np.abs(w-gaugeCenter)<=gaugeExtent):return 'Speedometer'
    if k in ('seat','brakelight'):return 'Body'
    if k=='body_color':return 'FrontSuspension' if z>1.45 else 'Body'
    if k=='texture1gloss' and z>1.55 and y<.42:return 'FrontSuspension'  # caliper
    if k=='chrome' and np.ptp(w[:,2])>1:return 'Body'  # exhaust
    local=(w-front)@straight if z>.9 else w
    radius=np.linalg.norm(local[:,1:],axis=1).max()
    if k in ('tire','brakedisc') or (radius<.318 and abs(local[:,0]).max()<.14):
        return 'FrontWheel' if z>.9 else 'RearWheel'
    if z>1.55 and y<.42:return 'FrontSuspension'
    if z>1.39 or (y>.76 and z>.88) or k in ('Mirror','headlight'):return 'Steering'
    if z<.39 and y<.18 and w[:,1].max()<.36:return 'RearSuspension'
    return 'Body'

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

    name={'headlight':'Headlamp','brakelight':'TailLens'}.get(k,k)
    p=mat.get('pbrMetallicRoughness',{})
    color=np.maximum(.014,p.get('baseColorFactor',[1,1,1])[:3]).tolist()
    metal=k in ('chrome','Mirror','texture3aluminium','brakedisc','black_chrome')
    if k=='chrome':color=[.64,.65,.67]
    model['materials'][name]=dict(color=color,roughness=.23 if metal else p.get('roughnessFactor',.55),metalness=.56 if metal else .06)
    if 'baseColorTexture' in p:
        image=g['images'][g['textures'][p['baseColorTexture']['index']]['source']]
        view=g['bufferViews'][image['bufferView']]
        start=end+8+view.get('byteOffset',0)
        url='/models/harley-'+('dial.png' if image['mimeType']=='image/png' else 'body.jpg')
        Path('public'+url).write_bytes(raw[start:start+view['byteLength']])
        model['textures'][name]=url
    batches={}
    for f in components(v,faces):
        part=classify(k,v[f.flatten()])
        if part:batches.setdefault(part,[]).append(f)
    for part,fs in batches.items():
        ix,idx=np.unique(np.vstack(fs),return_inverse=True)
        pos,normal=v[ix],n[ix]
        if part in ('FrontWheel','FrontSuspension','Steering'):
            pos=(pos-front)@straight*scale+origins['FrontWheel'][1]
            normal=normal@straight
        else:pos=pos*scale+origins['RearWheel'][1]
        print(part,k,bounds(pos))
        normal/=np.maximum(1e-10,np.linalg.norm(normal,axis=1,keepdims=True))
        parts[part]['meshes'].append(dict(material=name,positions=encode(pos-origins[part][1],'<f4'),
            normals=encode(np.round(normal*32767),'<i2'),indices=encode(idx,'<u4'),uvs=encode(uv[ix],'<f4')))
Path('src/assets/harley-model.json').write_text(json.dumps(model,separators=(',',':')))
