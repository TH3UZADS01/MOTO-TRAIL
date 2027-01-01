"""Run python tools/pack_shrubs.py path/to/arbustos-bush.glb from the project root."""
from tree_projection import project
import io, json, struct, sys, subprocess
from pathlib import Path
import numpy as np
from PIL import Image

data = Path(sys.argv[1]).read_bytes()
size = struct.unpack_from('<I', data, 12)[0]
doc = json.loads(data[20:20+size])

def buffer(i):
    view = doc['bufferViews'][i]
    start = 28 + size + view.get('byteOffset', 0)
    return data[start:start+view['byteLength']]

def read(i, width):
    a = doc['accessors'][i]
    return np.frombuffer(buffer(a['bufferView']), {5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],
                         count=a['count']*width, offset=a.get('byteOffset',0)).reshape(-1,width)

image = Image.open(io.BytesIO(buffer(doc['images'][0]['bufferView']))).convert('RGBA')
def model(n):
    part = doc['meshes'][n-1]['primitives'][0]
    attr = part['attributes']
    pos = read(attr['POSITION'],3).astype(float)
    uv = read(attr['TEXCOORD_0'],2)
    faces = read(part['indices'],1).reshape(-1,3)
    return pos,uv,faces

# Preserve the inner green volume behind gaps in the leaves.
simplify = """
import {MeshoptSimplifier as m} from 'meshoptimizer';
import {readFileSync} from 'node:fs';
await m.ready;
const [p,f]=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(Array.from(m.simplify(new Uint32Array(f),new Float32Array(p),3,64*3,.1)[0])));
"""

def pack(variant):
    p,u,f = model(variant*2+1)
    core,_,tri = model(variant*2+2)
    core_faces = json.loads(subprocess.check_output(['node','--input-type=module','-e',simplify],
        input=json.dumps([core.flatten().tolist(),tri.flatten().tolist()]).encode()))
    # Each leaf uses two bent strips. Join their outer corners into a single quad.
    leaves,flowers = [],[]
    for strip in f.reshape(-1,12):
        ids = np.unique(strip)
        if len(ids)==8:
            flowers.extend(strip.reshape(-1,3))
            continue
        assert len(ids)==6
        rows = ids[u[ids,1].argsort()].reshape(3,2)
        rows = np.take_along_axis(rows,u[rows,0].argsort(1),axis=1)
        a,b = rows[0]
        c,d = rows[2]
        leaves.append([a,b,d,c])
    # Deterministic spatial sampling retains coverage on all sides.
    leaves = np.array(leaves)
    centers = p[leaves].mean(1)
    dist = np.full(len(centers),np.inf)
    index = centers[:,1].argmax()
    keep = []
    for _ in range(256):
        keep.append(index)
        dist = np.minimum(dist,((centers-centers[index])**2).sum(1))
        index = dist.argmax()
    cards = leaves[keep]
    near = cards[:,[0,1,2,0,2,3]].reshape(-1,3)
    if flowers:
        near = np.vstack([near,flowers])
    near = np.vstack([near,np.array(core_faces).reshape(-1,3)+len(p)])
    used,indices = np.unique(near.flatten(),return_inverse=True)
    pos = np.vstack([p,core])[used]
    pos = pos*[9.1/np.ptp(p[:,0]),8.7/p[:,1].max(),9.1/np.ptp(p[:,0])] - [0,.36,0]
    coords = np.vstack([u,np.tile([.25,.75],(len(core),1))])[used]
    atlas = Image.new('RGBA',(768,512))
    atlas.paste((38,96,16,255),(140,332,244,436))
    atlas.paste(image,(0,0))
    coords[used<len(p)] *= [512/768,.5]
    # Project the original, full density foliage, including blossoms.
    full = np.vstack([p,core])*[9.1/np.ptp(p[:,0]),8.7/p[:,1].max(),9.1/np.ptp(p[:,0])] - [0,.36,0]
    layers = [(f,np.asarray(image),u),(tri+len(p),np.array([[[38,96,16,255]]]),np.zeros((len(full),2)))]
    for axis in (0,2):
        view = project(full,layers,axis)
        tile = Image.new('RGBA',(256,256))
        tile.paste(view.resize((240,240),Image.Resampling.LANCZOS),(8,8))
        atlas.paste(tile,(512,axis*128))
    atlas.save(f'public/models/shrub-{variant}.webp',quality=92,method=6)
    idx = indices.flatten().tolist()
    # The middle level combines outer leaves with the baked interior.
    print(variant,len(f)+len(tri),len(idx)//3,80*2+4,4,pos.min(0),pos.max(0))
    return dict(variant=variant,position=pos.flatten().round(4).tolist(),
                uv=coords.flatten().round(6).tolist(),near=idx,mid=idx[:80*6])

Path('src/assets/shrubs.json').write_text(json.dumps([pack(i) for i in (0,2,3)],separators=(',',':')))
