"""Run python tools/pack_rocks.py path/to/free_pack_-_rocks_stylized.glb from project root."""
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

# Keep UV seams. Only the index buffer changes with distance.
simplify = """
import {MeshoptSimplifier as m} from 'meshoptimizer';
import {readFileSync} from 'node:fs';
await m.ready;
const [p,f]=JSON.parse(readFileSync(0,'utf8'));
const positions=new Float32Array(p), faces=new Uint32Array(f);
const lod=(target,error)=>Array.from(m.simplify(faces,positions,3,target*3,error)[0]);
console.log(JSON.stringify([lod(Math.floor(f.length/9),.05),lod(12,.3)]));
"""
packed = []
for n in (1,2,4,5,7):
    pos,uv,faces=model(n)
    # The pack arranges models on a display grid. Recenter each individual stone.
    pos = 2*(pos-pos.min(0))/np.ptp(pos,axis=0)-1
    near=faces.flatten().tolist()
    mid,far=json.loads(subprocess.check_output(['node','--input-type=module','-e',simplify],
        input=json.dumps([pos.flatten().tolist(),near]).encode()))
    print(n,len(faces),len(mid)//3,len(far)//3)
    packed.append(dict(id=n,position=pos.flatten().round(5).tolist(),
                       uv=uv.flatten().astype(float).round(6).tolist(),near=near,mid=mid,far=far))
image.convert('RGB').save('public/models/rocks.webp',quality=91,method=6)
Path('src/assets/rocks.json').write_text(json.dumps(packed,separators=(',',':')))
