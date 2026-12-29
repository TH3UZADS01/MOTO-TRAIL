"""Pack the supplied SketchUp ML+125.zip into the game's imported bike format."""
import sys, zipfile, json, base64
from pathlib import Path
from xml.etree import ElementTree as ET
from collections import defaultdict
import numpy as np

def read_model(z):
    doc=ET.fromstring(z.read('model.dae'))
    for e in doc.iter(): e.tag=e.tag.split('}')[-1]
    refs={'#'+e.get('id'):e for e in doc.iter() if e.get('id')}
    colors={}
    for mat in doc.findall('.//material'):
        diffuse=refs[mat.find('instance_effect').get('url')].find('.//diffuse/color')
        colors[mat.get('name')]=[float(x) for x in diffuse.text.split()[:3]] if diffuse is not None else [1]*3
    blocks=[]
    def walk(node,world,path):
        matrix=node.find('matrix')
        if matrix is not None:world=world@np.fromstring(matrix.text,sep=' ').reshape(4,4)
        path=path+'/'+node.get('id','-')[2:]
        for inst in node.findall('instance_geometry'):
            g=refs[inst.get('url')].find('mesh')
            labels={i.get('symbol'):refs[i.get('target')].get('name') for i in inst.findall('.//instance_material')}
            for tr in g.findall('triangles'):
                idx=np.fromstring(tr.findtext('p'),sep=' ',dtype=int).reshape(-1,1+max(int(i.get('offset')) for i in tr.findall('input')))
                data={}
                for i in tr.findall('input'):
                    src=refs[i.get('source')]
                    for inp in src.findall('input') if src.tag=='vertices' else [i]:
                        arr=refs[inp.get('source')]
                        v=np.fromstring(arr.findtext('float_array'),sep=' ').reshape(-1,int(arr.find('.//accessor').get('stride','1')))
                        data[inp.get('semantic')]=v[idx[:,int(i.get('offset'))]]
                r=world[:3,:3]
                p=(data['POSITION']@r.T+world[:3,3])*.0254
                n=data['NORMAL']@np.linalg.pinv(r)
                n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
                uv=data.get('TEXCOORD',np.zeros((len(p),2)))[:,:2]
                a=np.column_stack((p,n,uv)).astype('f').reshape(-1,3,8)
                blocks.append((path,labels[tr.get('material')],a if np.linalg.det(r)>0 else a[:,::-1]))
        for child in node.findall('node'):walk(child,world,path)
        for link in node.findall('instance_node'):walk(refs[link.get('url')],world,path)
    walk(doc.find('.//visual_scene/node'),np.eye(4),'')
    return colors,blocks

# SketchUp node ids in the supplied ML. Keep the fork sliders and swingarm
# separate from the rotating wheels. X in the source points forwards.
def part(path,mat,xyz):
    if path.startswith('//3/1174/1370'):
        if path.startswith(('//3/1174/1370/1414','//3/1174/1370/3392')):return 'RearWheel'
        if not path.startswith('//3/1174/1370/3683'):return 'RearSuspension'
    if path.startswith('//3/1174/10009'):
        if '/10019/' in path or '/11403' in path:return 'FrontWheel'
        if '/10828/' in path and xyz[:,2].max()<.66:return 'FrontSuspension'
        return 'Steering'
    if path.startswith('//3/12256'):return 'FrontSuspension'
    if path=='/' or path.startswith(('//3/4','//3/221','//12457','//12543','//12629','//12881','//13019')):return 'Steering'
    return 'Body'

def pack(z,colors,blocks):
    layout={'Body':(None,[0,0,0]),'Steering':('Body',[0,.9,.305]),
      'FrontSuspension':('Steering',[0,0,0]),'RearSuspension':('Body',[0,0,0]),
      'RearWheel':('Body',[0,.304,-.652]),'FrontWheel':('Steering',[0,-.596,.347])}
    parts={k:dict(name=k,parent=p,position=pos,meshes=[]) for k,(p,pos) in layout.items()}
    textures={}; materials={}; groups=defaultdict(list)
    # SketchUp sometimes exports the back of the very same surface in a
    # second material. Prefer the visible face over its coincident backing.
    seen=set()
    priority=['ADESIVO_TANQUE','FAROL_TEXTURA','SETA_TEXTURA','PAINEL_1','PAINEL_2','PAINEL_3',
              'PINTURA_TANQUE_3','PINTURA_TANQUE_2','LANTERNA_TRASEIRA','CROMADO']
    for path,m,a in sorted(blocks,key=lambda b:priority.index(b[1]) if b[1] in priority else len(priority)):
        # The game supplies a live plate; omit the static number and detached
        # construction copies outside the assembled motorcycle.
        if path.startswith('//12431') or m=='LENTE_FAROL_E_PAINEL':continue
        if np.abs(a[:,:,:3]).max()>3:continue
        bounds=(path,len(a),a[:,:,:3].min((0,1)).tobytes(),a[:,:,:3].max((0,1)).tobytes())
        if bounds in seen:continue
        seen.add(bounds)
        g=part(path,m,a[:,:,:3].reshape(-1,3))
        name={'PINTURA_TANQUE_4':'Paint','FAROL_TEXTURA':'Headlamp','LANTERNA_TRASEIRA':'TailLens'}.get(m,m)
        if path.startswith(('//12543','//12629')):name='Mirror'
        if name not in materials:
            metal=m in ('CROMADO','ALUMINIO','RODAS')
            color=np.array(colors[m])**2.2
            if m=='CROMADO':color[:]=.62
            if m=='ALUMINIO':color[:]=.29
            if m=='PNEU':color[:]=.014
            if name=='Paint':color[:]=1
            materials[name]=dict(color=color.tolist(),roughness=.32 if metal or name=='Paint' else .68,metalness=.39 if metal else .03)
            for f in z.namelist():
                if Path(f).stem!=m:continue
                ext=Path(f).suffix
                mime='png' if ext=='.png' else 'jpeg'
                textures[name]='data:image/'+mime+';base64,'+base64.b64encode(z.read(f)).decode()
        v=a[:,:,[1,2,0,4,5,3,6,7]].copy()
        if name in ('PINTURA_TANQUE_2','PINTURA_TANQUE_3','ADESIVO_TANQUE'):
            v[:,:,0]+=v[:,:,3]*{'PINTURA_TANQUE_2':.001,'PINTURA_TANQUE_3':.0015,'ADESIVO_TANQUE':.002}[name]
        v[:,:,:3]+=[1.712,0,-.956]
        if g=='FrontWheel':v[:,:,:3]+=[.00455,-.00459,0]
        q=g
        while q:
            q,offset=layout[q]
            v[:,:,:3]-=offset
        groups[g,name].append(v)
    enc=lambda a:base64.b64encode(a.tobytes()).decode()
    for (g,name),arr in sorted(groups.items()):
        a=np.concatenate(arr).reshape(-1,8)
        uv=name in textures
        # Weld coincident SketchUp corners; retain UV splits for decals.
        grid=.00001 if uv or name.startswith("PINTURA_TANQUE_") else .003 if name in ('PINTURA_PRETA','ALUMINIO') else .0012
        key=np.rint(a[:,:3]/grid).astype('i')
        if uv:key=np.c_[key,np.rint(a[:,6:]*1e5).astype('i')]
        _,ids,idx=np.unique(key,axis=0,return_index=True,return_inverse=True)
        v=a[ids].copy()
        idx=idx.ravel()
        for j in range(3,6):v[:,j]=np.bincount(idx,weights=a[:,j])
        length=np.linalg.norm(v[:,3:6],axis=1)
        v[length<1e-4,3:6]=a[ids[length<1e-4],3:6]
        v[:,3:6]/=np.maximum(np.linalg.norm(v[:,3:6],axis=1,keepdims=True),1e-8)
        tri=idx.reshape(-1,3)
        tri=tri[(tri!=np.roll(tri,1,axis=1)).all(axis=1)]
        tri=tri[np.unique(np.sort(tri,axis=1),axis=0,return_index=True)[1]]
        if not len(tri):continue
        parts[g]['meshes'].append(dict(material=name,positions=enc(v[:,:3]),normals=enc(np.rint(v[:,3:6]*32767).astype('<i2')),
            uvs=enc(v[:,6:]) if uv else '',indices=enc(tri.astype('<u4'))))
    return dict(parts=list(parts.values()),materials=materials,textures=textures)

# Use the project's meshoptimizer package offline, never in the game loop.
simplify="""
const {MeshoptSimplifier:s}=require('meshoptimizer'),fs=require('fs');
s.ready.then(()=>{
 s.useExperimentalFeatures=true;
 const model=JSON.parse(fs.readFileSync(0,'utf8'));
 for(const part of model.parts)for(const m of part.meshes){
  const data=k=>Uint8Array.from(Buffer.from(m[k],'base64')).buffer;
  let ix=new Uint32Array(data('indices'));
  if(!m.uvs&&ix.length>900){
   const ratio=m.material==='PNEU'?.14:m.material==='PINTURA_PRETA'?.095:.19;
   ix=s.simplify(ix,new Float32Array(data('positions')),3,Math.floor(ix.length*ratio/3)*3,.006,['Prune'])[0];
  }
  const [remap,count]=s.compactMesh(ix);
  for(const [k,size] of [['positions',12],['normals',6],['uvs',8]]){
   if(!m[k])continue;
   const old=Buffer.from(m[k],'base64'),out=Buffer.alloc(count*size);
   remap.forEach((j,i)=>{if(j<count)old.copy(out,j*size,i*size,(i+1)*size)});
   m[k]=out.toString('base64');
  }
  m.indices=Buffer.from(ix.buffer,ix.byteOffset,ix.byteLength).toString('base64');
 }
 fs.writeFileSync('src/assets/ml125-model.json',JSON.stringify(model));
});
"""
if __name__=='__main__':
    import subprocess
    with zipfile.ZipFile(sys.argv[1]) as z:
        model=pack(z,*read_model(z))
    subprocess.run(['node','-e',simplify],input=json.dumps(model).encode(),check=True)
