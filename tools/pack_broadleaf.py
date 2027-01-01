"""Run python tools/pack_broadleaf.py path/to/jabami_anime_tree_v3.glb from the project root."""
import io, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from tree_projection import project

data = Path(sys.argv[1]).read_bytes()
size = struct.unpack_from('<I', data, 12)[0]
doc = json.loads(data[20:20+size])

def buffer(i):
    view = doc['bufferViews'][i]
    start = 28 + size + view.get('byteOffset', 0)
    return data[start:start+view['byteLength']]

def read(i, width):
    a = doc['accessors'][i]
    return np.frombuffer(buffer(a['bufferView']), '<u4' if a['componentType']==5125 else '<f4',
                         count=a['count']*width, offset=a.get('byteOffset',0)).reshape(-1,width)

# One padded atlas for bark, three layers of foliage and two distant projections.
atlas = Image.new('RGBA',(768,512))
def tile(i, image, coords):
    offset = np.array([i%3,i//3])*256+10
    atlas.paste(image.resize((236,236), Image.Resampling.LANCZOS), tuple(offset))
    return (coords*236+offset)/[768,512]

vertices, uvs, faces, textures = [], [], [], []
for i in range(4):
    p = read(4*i,3)[:,[0,2,1]]*[.016,.0146,-.016]-[0,.32,0]
    f = read(4*i+3,1).reshape(-1,3)
    uv = read(4*i+2,2).copy()
    image = Image.open(io.BytesIO(buffer(i+3))).convert('RGBA')
    if i==0:
        # Bake the original repeating UVs before packing.
        uv = (uv+[1,0])/[1,6]
        bark = np.asarray(image).astype(float)
        bark[:,:,:3] *= [.66,.49,.38]
        image = Image.fromarray(np.tile(bark.astype('uint8'),(6,1,1)))
    else:
        uv[:,1] += 1 if i<3 else .0058437
        alpha = image.getchannel('A')
        image = Image.new('RGBA',image.size,['','#62ad48','#306735','#8ac653'][i])
        image.putalpha(alpha)
    textures.append(np.asarray(image))
    uvs.append(tile(i,image,np.clip(uv,0,1)))
    faces.append(f+sum(map(len,vertices)))
    vertices.append(p)
pos = np.vstack(vertices)
assert len(pos)==1674
# Simplify the welded wood, dropping the smallest accent leaves at medium range.
_, first, remap = np.unique(vertices[0],axis=0,return_index=True,return_inverse=True)
js = """
import {MeshoptSimplifier as m} from 'meshoptimizer';
import {readFileSync} from 'node:fs';
await m.ready;
const [p,f]=JSON.parse(readFileSync(0,'utf8'));
const [idx]=m.simplify(new Uint32Array(f),new Float32Array(p),3,124*3,.05);
console.log(JSON.stringify(Array.from(idx)));
"""
result = subprocess.check_output(['node','--input-type=module','-e',js],
    input=json.dumps([pos[first].flatten().tolist(),remap.flatten()[faces[0]].flatten().tolist()]).encode())
mid = first[json.loads(result)].reshape(-1,3)
uvs = np.vstack(uvs)
# Rasterize the complete tree twice with a depth buffer for the crossed planes.
layers = [(layer,textures[i],(uvs*[768,512]-[i%3*256+10,i//3*256+10])/236)
          for i,layer in enumerate(faces)]
for axis in (0,2):
    tile(4+axis//2,project(pos,layers,axis),np.zeros(2))
atlas.save('public/models/broadleaf.png', optimize=True)
packed = dict(position=pos.flatten().round(4).tolist(),uv=uvs.flatten().round(5).tolist(),
              near=np.vstack(faces).flatten().tolist(),mid=np.vstack([mid,faces[1],faces[2]]).flatten().tolist())
Path('src/assets/broadleaf.json').write_text(json.dumps(packed,separators=(',',':')))
print(len(packed['near'])//3,len(packed['mid'])//3,4)
