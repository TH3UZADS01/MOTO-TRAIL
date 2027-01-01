"""Pack the three selected variants with python tools/pack_cactus.py path/to/cactus__pack.glb."""
import subprocess
from tree_projection import project
import io, json, struct, sys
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

def model(n):
    mesh = next(m for m in doc['meshes'] if m['name'].startswith(f'cactus_{n}_'))
    part = mesh['primitives'][0]
    attr = part['attributes']
    pos = read(attr['POSITION'],3)[:,[0,2,1]]*[1,1,-1]
    uv = read(attr['TEXCOORD_0'],2)
    faces = read(part['indices'],1).reshape(-1,3)
    mat = doc['materials'][part['material']]
    index = mat['extensions']['KHR_materials_pbrSpecularGlossiness']['diffuseTexture']['index']
    view = doc['images'][doc['textures'][index]['source']]['bufferView']
    image = Image.open(io.BytesIO(buffer(view))).convert('RGBA')
    return pos,uv,faces,image


# Simplify without welding UV seams so that the painted vertical ribs survive.
simplify = """
import {MeshoptSimplifier as m} from 'meshoptimizer';
import {readFileSync} from 'node:fs';
await m.ready;
const [p,f]=JSON.parse(readFileSync(0,'utf8'));
const [idx]=m.simplify(new Uint32Array(f),new Float32Array(p),3,3*Math.round(f.length/9),.045);
console.log(JSON.stringify(Array.from(idx)));
"""
packed = []
for n in (2,5,9):
    pos,uv,faces,image = model(n)
    # Normalize to the same 10 m projection frame used by the tree renderer.
    pos = pos*(9.35/pos[:,1].max()) - [0,.32,0]
    mid = json.loads(subprocess.check_output(['node','--input-type=module','-e',simplify],
        input=json.dumps([pos.flatten().tolist(),faces.flatten().tolist()]).encode()))
    atlas = Image.new('RGBA',(384,256))
    atlas.paste(image.resize((252,252),Image.Resampling.LANCZOS),(2,2))
    for axis in (0,2):
        view = project(pos,[(faces,np.asarray(image),uv)],axis)
        atlas.paste(view.resize((120,120),Image.Resampling.LANCZOS),(260,4+axis*64))
    atlas.save(f'public/models/cactus-{n}.png',optimize=True)
    packed.append(dict(variant=n,position=pos.flatten().round(4).tolist(),
                       uv=((uv*252+2)/[384,256]).flatten().round(6).tolist(),
                       near=faces.flatten().tolist(),mid=mid))
    print(n,len(faces),len(mid)//3,4)
Path('src/assets/cactus.json').write_text(json.dumps(packed,separators=(',',':')))
