import * as T from 'three';
import tree from './assets/ipe.json';

import {geometry,treeTexture,TreeBatch,type TreePose} from './tree-lod';
const near=geometry(tree.position,tree.uv,tree.near);
const mid=geometry(tree.position,tree.uv,tree.mid);
const far=geometry([
 -6,-.5,0, 6,-.5,0, 6,11.5,0, -6,11.5,0,
 0,-.5,-6, 0,-.5,6, 0,11.5,6, 0,11.5,-6
],[0,1,.5,1,.5,.5,0,.5, .5,1,1,1,1,.5,.5,.5].map(v=>v===0?24/1024:v===1?1000/1024:v),[0,1,2,0,2,3,4,5,6,4,6,7]);

let shared:T.MeshLambertMaterial;
function material(){
 if(shared)return shared;
 const map=treeTexture('/models/ipe.png');
 map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
 shared=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.32});
 // The red channel masks wood. Instance colours only tint the canopy.
 shared.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec4 ipe = texture2D(map,vMapUv);
   diffuseColor.a *= ipe.a;
  `).replace('#include <color_fragment>',`
   vec3 tip = vColor.b > .65 ? vec3(1.) :
     (vColor.b > .1 ? vec3(1.,.319,.578) : vec3(1.,.791,.098));
   vec3 petals = mix(vColor.rgb,tip,.36);
   diffuseColor.rgb *= mix(petals,vec3(.135,.067,.033),ipe.r);
  `);
 };
 return shared;
}

export class IpeBatch extends TreeBatch{
 constructor(trees:TreePose[]){
  super(trees.map(p=>({...p,angle:p.angle+p.x*.73+p.z*.41})),[near,mid,far],material());
  this.name='Ipês';
 }
}
