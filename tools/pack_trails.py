"""Run from the project root with the directory containing both SketchUp COLLADA exports as argument. Requires numpy."""
from pathlib import Path
import xml.etree.ElementTree as E
import numpy as np, sys, json, base64, collections

def enc(a):return base64.b64encode(a.tobytes()).decode()
for name,file in [('xt660r','xt660r'),('tiger800','TRIUMPH+TIGER+800')]:
 root=E.parse(Path(sys.argv[1])/(file+'.zip')).getroot()
 for x in root.iter():x.tag=x.tag.split('}')[-1]
 ids={'#'+x.get('id'):x for x in root.iter() if x.get('id')}
 pieces=[]
 def visit(node,M):
  if node.find('matrix') is not None:M=M@np.fromstring(node.findtext('matrix'),sep=' ').reshape(4,4)
  for n in node.findall('node'):visit(n,M)
  for n in node.findall('instance_node'):visit(ids[n.get('url')],M)
  for g in node.findall('instance_geometry'):
   mesh=ids[g.get('url')].find('mesh')
   mats={m.get('symbol'):m.get('target') for m in g.findall('.//instance_material')}
   for t in mesh.findall('triangles'):
    a=np.fromstring(t.findtext('p'),sep=' ',dtype=int).reshape(-1,len(t.findall('input')))
    p,n=[np.fromstring(s.text,sep=' ').reshape(-1,3) for s in mesh.findall('source/float_array')[:2]]
    p=p[a[:,0]]@M[:3,:3].T+M[:3,3]
    n=n[a[:,-1]]@np.linalg.inv(M[:3,:3])
    pieces.append((mats[t.get('material')][1:],p,n))
 visit(root.find('.//visual_scene'),np.eye(4))
 cols={}
 for m in root.iter('material'):
  eff=ids[m.find('instance_effect').get('url')]
  cols[m.get('id')]=[round(float(v)*255) for v in eff.findtext('.//diffuse/color','0 0 0').split()[:3]]
 colors=cols
 xt=name=="xt660r"
 rear,front,base=(-4.29,58.53,1.505) if xt else (-74.12,-14.12,1.53)
 scale=base/(front-rear)
 mid=(front+rear)/2
 steer=np.array([0,1,.40])
 pivots=dict(Body=np.zeros(3),Steering=steer,UpperFork=steer,FrontSuspension=steer,RearWheel=np.array([0,.32,-base/2]),FrontWheel=np.array([0,.35,base/2]))
 parents=dict(Body=None,Steering='Body',UpperFork='Steering',FrontSuspension='Steering',RearWheel='Body',FrontWheel='Steering')
 if xt:
  pivots['RearSuspension']=np.zeros(3)
  parents['RearSuspension']='Body'
  # X extents in SketchUp inches of the chain pins, side plates and rollers.
  # The sprocket occupies the same radial band, but has different face planes.
  chain_planes={(-3.33,-2.55),(-3.33,-3.33),(-2.55,-2.55),
                (-2.77,-2.68),(-2.68,-2.68),(-3.20,-3.11),(-3.20,-3.20),(-3.11,-2.77)}
 groups=collections.defaultdict(list)
 data=dict(materials={},textures={},parts=[])
 seen=set()
 for mat,p,n in sorted(pieces,key=lambda t:t[0]=='ID12'):
  if not xt:
   key=(len(p),*np.round(p.min(0),5),*np.round(p.max(0),5))
   if mat=='ID12' and key in seen:continue
   seen.add(key)
  x,y,h=p.T
  X,Y,H=p.mean(0)
  if not xt and Y < -46 and H > 52:continue
  side=abs(X-(.65 if xt else -20.08))
  part='Body'
  for f,axle,cy,r in [(False,rear,13.115 if xt else 14.34,14.1 if xt else 13.7),(True,front,13.715 if xt else 14.12,15.4 if xt else 14.2)]:
   if np.hypot(y-axle,h-cy).max()<r and side<(3.4 if f else 4.6):
    part='FrontWheel' if f else 'RearWheel'
  if part=='Body':
   fork=Y-front+(H-14)*.44
   if not xt and mat=='ID1736' and len(p)==480 and -25<Y<-21 and h.max()>40:part='UpperFork'
   elif H<34 and abs(fork)<4.4 and abs(Y-front)<12 and side<5.8:part='FrontSuspension'
   elif xt and ((Y>43 and H>30) or (H>42 and Y>33 and (side>5 or H>45)) or (abs(fork)<3 and H>32)):part='Steering'
   elif not xt and ((H>44 and Y<-26 and Y>-41) or (abs(fork)<2.8 and H<40 and side<5)):part='Steering'
  color=colors[mat]
  if xt and mat=='ID20' and (round(float(x.min()),2),round(float(x.max()),2)) in chain_planes:
   part,mat='RearSuspension','Chain'
  elif not xt and side<2.5 and -41<Y<-36 and 44<H<45.6 and mat in ('ID3814','ID4128'):
   # The filler cap is behind the ignition barrel, fixed to the tank.
   part,mat='Body',('FuelCap' if mat=='ID4128' else 'FuelCapRing')
  elif mat==('ID11810' if xt else 'ID4186'):mat='Paint'
  elif mat==('ID26184' if xt else 'ID8496') and Y<rear:mat='TailLens'
  elif (xt and mat=='ID15088' and Y>46) or (not xt and mat=='ID7930'):mat='Headlamp'
  # Tiger's actual windscreen shares ID12 with opaque parts, including the tyres.
  elif (xt and mat=='ID14518') or (not xt and mat=='ID12' and h.max()>58 and Y>-30):mat='Glass'
  elif H>50 and side>8:mat='Mirror'
  elif mat==('ID8' if xt else 'ID12') and rear<Y<mid and H>30 and side<3:mat='Seat'
  elif mat==('ID20' if xt else 'ID10282'):mat='Metal'
  c=np.maximum(np.array(color),32)/255
  if mat=='Paint' and xt:c=np.array([.04,.35,.85])
  if mat=='Headlamp':c=np.array([.9,.94,.98])
  data['materials'].setdefault(mat,dict(color=list(c**2.2),roughness=.32 if c.mean()>.4 else .65,metalness=.65 if mat in ('Metal','Chain') else .12))
  pos=np.stack([x-(.65 if xt else -20.08),h+(.22 if xt else -.72)+(y-rear)/(front-rear)*(.69 if xt else .72),y-mid],1)*scale
  pos[:,0]*=-1
  if part.endswith('Wheel'):
   # Keep each axle circular and centred as it rotates.
   f=part=='FrontWheel'
   cy=(13.715 if f else 13.115) if xt else (14.12 if f else 14.34)
   radius=(15.08 if f else 13.8) if xt else (14.12 if f else 13.62)
   wheelScale=pivots[part][1]/radius
   pos[:,1]=(h-cy)*wheelScale+pivots[part][1]
   pos[:,2]=(y-(front if f else rear))*wheelScale+pivots[part][2]
  normal=n[:,[0,2,1]].copy();normal[:,0]*=-1
  normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-6)
  groups[part,mat].append(np.hstack([pos,normal]))
 for part,pivot in pivots.items():
  parent=parents[part]
  meshes=[]
  for (group,mat),arrays in groups.items():
   if part!=group:continue
   a=np.vstack(arrays)
   if part.endswith('Wheel'):
    a[:,0]+=(.005 if not xt and part=='FrontWheel' else 0)
   a[:,:3]-=pivot
   a,idx=np.unique(a.round(5),axis=0,return_inverse=True)
   meshes.append(dict(material=mat,positions=enc(a[:,:3].astype('<f4')),normals=enc((a[:,3:]*32767).astype('<i2')),uvs='',indices=enc(idx.astype('<u4'))))
  print(name,part,[m['material'] for m in meshes])
  data['parts'].append(dict(name=part,parent=parent,position=list(pivot-pivots.get(parent,0)),meshes=meshes))
 Path('src/assets/'+name+'-model.json').write_text(json.dumps(data,separators=(',',':')))
