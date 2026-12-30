import * as T from 'three';

// Shared with the falling streaks so the dry patch stays aligned under roofs.
export const surfaceRain={
 rainTime:{value:0},rainRate:{value:0},rainLight:{value:1},
 rainRoof:{value:new T.Vector4(0,0,1,0)},rainExtent:{value:new T.Vector2()}
};

export const rainShader=`
 uniform float rainTime,rainRate,rainLight;
 uniform vec4 rainRoof;
 uniform vec2 rainExtent;
 bool exposedToRain(vec2 p){
   vec2 local=mat2(rainRoof.z,rainRoof.w,-rainRoof.w,rainRoof.z)*(p-rainRoof.xy);
   return any(greaterThanEqual(abs(local),rainExtent));
 }
 vec3 rainHash(vec2 cell){
   vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
   p+=dot(p,p.yxz+33.33);
   return fract((p.xxy+p.yzz)*p.zyx);
 }
`;

export const groundImpacts=`
 if(rainRate>.001 && length(vViewPosition)<18. && exposedToRain(roadPosition)){
   vec2 grid=roadPosition*3.5;
   vec2 cell=floor(grid);
   float phase=rainTime*2.+rainHash(cell).z;
   vec3 seed=rainHash(cell+floor(phase)*vec2(13.,29.));
   float age=fract(phase);
   vec2 delta=fract(grid)-.5-(seed.xy-.5)*.48;
   float r=length(delta);
   float aa=clamp(fwidth(r),.008,.12);
   float radius=.014+(.13+.093*seed.x)*age;
   float ring=1.-smoothstep(.002,.017+aa,abs(r-radius));
   ring*=.67+.33*delta.y/max(.001,r);
   float hit=(1.-smoothstep(.012,.045+aa,r))*(1.-smoothstep(.0,.22,age));
   float fade=(1.-smoothstep(5.,18.,length(vViewPosition)))*(1.-age)*(1.-age);
   float strength=fade*step(seed.z,rainRate)*min(1.,rainRate*5.)*rainLight;
   outgoingLight+=vec3(.68,.84,1.)*strength*
     (hit*.68+ring*(.26+.4*puddle-.16*earth)*(.025/(.025+aa)));
 }
`;

// Use the same metre-scaled part coordinates as grime. Each bead grows,
// catches a highlight and fades before another lands in a different spot.
export const bikeBeads=`
 const float dropOpacity=.60;
 float rainDistance=length(vViewPosition);
 if(rainRate>.001 && rainDistance<6. && exposedToRain(bikeRainXZ)){
   float facingSky=smoothstep(-.22,.62,dot(normal,viewMatrix[1].xyz));
   // Slice spheres with the real surface so curved tanks have no projection seams.
   vec3 grid=dirtPosition*90.;
   vec3 voxel=floor(grid);
   vec2 cell=voxel.xy+voxel.z*vec2(17.31,7.19);
   vec3 seed=rainHash(cell);
   float phase=rainTime*(.5+.25*step(.6,seed.z))+seed.x*17.;
   float age=fract(phase);
   vec3 drop=rainHash(cell+floor(phase)*vec2(7.,19.));
   float radius=(.14+.18*seed.y)*(.6+.4*smoothstep(0.,.12,age));
   vec3 p=fract(grid)-.5-(drop-.5)*(1.-2.*radius);
   float r=length(p);
   float aa=clamp(fwidth(r),.01,.17);
   float bead=1.-smoothstep(radius-aa,radius+aa,r);
   vec3 up=dFdy(grid);
   vec3 highlight=up*inversesqrt(max(dot(up,up),.000001));
   float glint=1.-smoothstep(.0,radius*.8+aa,length(p-radius*.36*highlight));
   float rim=smoothstep(radius*.62,radius,r)*bead;
   float visibility=dropOpacity*step(seed.z,rainRate)*min(1.,rainRate*5.)*facingSky
     *(1.-smoothstep(.7,1.,age))*(1.-smoothstep(2.2,6.,rainDistance));
   outgoingLight*=1.-.32*bead*visibility;
   outgoingLight+=vec3(.76,.9,1.)*rainLight*visibility*
     (glint*.75+rim*.105+bead*.46*(1.-smoothstep(.0,.08,age)));
 }
`;
