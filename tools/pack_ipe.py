"""Pack anime_tree_2.glb into shared geometry and an alpha atlas for the game.
Run from project root with python tools/pack_ipe.py path/to/anime_tree_2.glb
"""
import io, json, struct, subprocess, sys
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

uv = np.frombuffer(buffer(1), '<f4').reshape(-1, 2)
faces = np.frombuffer(buffer(0), '<u4').reshape(-1, 3)
pos = np.frombuffer(buffer(2), '<f4').reshape(-1, 3)[:len(uv)]
assert len(pos) == 947 and len(faces) == 904
# Rotate Z-up into the game, bury the roots and match the old crown height.
pos = pos[:, [0,2,1]] * [4.2,4,-4.2] - [0,.32,0]
leaf = uv[:,0] > .5
wood = faces[~leaf[faces[:,0]]]
canopy = faces[leaf[faces[:,0]]]
# Weld the bark UV seams before simplifying. Preserve every foliage card.
_, first, remap = np.unique(pos, axis=0, return_index=True, return_inverse=True)
js = """
import {MeshoptSimplifier as m} from 'meshoptimizer';
import {readFileSync} from 'node:fs';
await m.ready;
const [p,f]=JSON.parse(readFileSync(0,'utf8'));
const [idx]=m.simplify(new Uint32Array(f),new Float32Array(p),3,144*3,.05);
console.log(JSON.stringify(Array.from(idx)));
"""
result = subprocess.check_output(['node','--input-type=module','-e',js],
    input=json.dumps([pos[first].flatten().tolist(),remap.flatten()[wood].flatten().tolist()]).encode())
mid = first[json.loads(result)].reshape(-1,3)
# Top left holds the original leaf cutout, top right the bark mask.
# Bake two orthogonal silhouettes for the distant crossed planes.
alpha = np.asarray(Image.open(io.BytesIO(buffer(3))).convert('RGBA'))[512:,512:,3]
atlas = np.zeros((1024,1024,4),dtype=np.uint8)
atlas[:512,:512,3] = alpha
atlas[128:384,640:896] = [255,0,0,255]
for axis in (0,2):
    tile = atlas[512:,axis*256:axis*256+512]
    depth = np.full((512,512),-np.inf)
    for f in faces:
        x,y = ((pos[f][:,[axis,1]] * [1,-1] + [6,11.5])*512/12).T
        a,b,c = x
        d,e,g = y
        det = (b-a)*(g-d)-(c-a)*(e-d)
        if abs(det)<1e-6: continue
        Y,X = np.mgrid[max(0,int(y.min())):min(512,int(y.max()+1)),max(0,int(x.min())):min(512,int(x.max()+1))]
        u = ((X-a)*(g-d)-(Y-d)*(c-a))/det
        v = ((Y-d)*(b-a)-(X-a)*(e-d))/det
        z = np.stack([1-u-v,u,v],-1)
        h = z @ pos[f,2-axis]
        keep = (z.min(-1)>=0)&(h>depth[Y,X])
        if leaf[f[0]]:
            s,t = np.clip((z @ uv[f]*1024-512).astype(int),0,511).transpose(2,0,1)
            keep &= alpha[t,s]>160
        yy,xx = Y[keep],X[keep]
        depth[yy,xx] = h[keep]
        tile[yy,xx] = [0 if leaf[f[0]] else 255,0,0,255]
# Leave transparent gutters between the tiles even on coarse mip levels.
for x in (0,512):
    tile = atlas[512:,x:x+512]
    inset = Image.fromarray(tile).resize((464,464), Image.Resampling.LANCZOS)
    tile[:] = 0
    tile[24:-24,24:-24] = np.asarray(inset)
Image.fromarray(atlas).resize((512,512),Image.Resampling.LANCZOS).save('public/models/ipe.png',optimize=True)
coords = np.where(leaf[:,None],uv-.5,[.75,.25])
packed = dict(position=pos.flatten().round(4).tolist(),uv=coords.flatten().round(5).astype(float).round(5).tolist(),
              near=faces.flatten().tolist(),mid=np.vstack([mid,canopy]).flatten().tolist())
Path('src/assets/ipe.json').write_text(json.dumps(packed,separators=(',',':')))
print(len(faces),len(mid)+len(canopy),4)
