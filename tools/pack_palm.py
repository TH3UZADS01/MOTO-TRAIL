"""Run python tools/pack_palm.py path/to/stylized_palm_tree.glb from the project root."""
import io, json, struct, sys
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

uv = np.frombuffer(buffer(1),'<f4').reshape(-1,2)
faces = np.frombuffer(buffer(0),'<u4').reshape(-1,3)
pos = np.frombuffer(buffer(2),'<f4').reshape(-1,3)[:len(uv)]
assert len(pos)==317 and len(faces)==376
# Align the roots with the original collider and bury them slightly on slopes.
pos = (pos-[2.13,0,-2.73])*.013 - [0,.25,0]
image = Image.open(io.BytesIO(buffer(4))).convert('RGBA')
# Keep the trunk, end caps and every frond. Each frond has nine UV rows.
mid = faces[(uv[faces,0]<.32).all(1)].tolist()
for start in range(35,305,27):
    rows = (uv[start:start+27,1].argsort()+start).reshape(9,3)
    rows = np.take_along_axis(rows,uv[rows,0].argsort(1),axis=1)
    # Retain the wide outer edges and the narrow petiole at the base.
    rows = rows[[0,2,4,6,8]][:,[0,2]]
    for (a,b),(c,d) in zip(rows,rows[1:]):
        mid.extend([[a,b,d],[a,d,c]])

# One padded texture for the model and both crossed planes.
atlas = Image.new('RGBA',(768,512))
atlas.paste(image.resize((504,504),Image.Resampling.LANCZOS),(4,4))
for axis in (0,2):
    view = project(pos,[(faces,np.asarray(image),uv)],axis)
    atlas.paste(view.resize((240,240),Image.Resampling.LANCZOS),(520,8+axis*128))
atlas.save('public/models/palm.png',optimize=True)
packed = dict(position=pos.flatten().round(4).tolist(),
              uv=((uv*504+4)/[768,512]).flatten().round(6).tolist(),
              near=faces.flatten().tolist(),mid=np.array(mid).flatten().tolist())
Path('src/assets/palm.json').write_text(json.dumps(packed,separators=(',',':')))
print(len(faces),len(mid),4)
