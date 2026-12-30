import * as T from 'three';
import type { Quality } from './graphics-quality';
import { LOCAL_BIKE_LAYER } from './rear-view-mirror';
import {surfaceRain} from './surface-rain';

type Roof = {x:number; z:number; angle:number;halfWidth?:number;halfDepth?:number};
const counts = {'ultra-baixo':1250, baixo:2400, medio:4300, alto:6400, personalizado:4300};

export function underRoof(roof: Roof, x:number, z:number) {
  const dx=x-roof.x, dz=z-roof.z, c=Math.cos(roof.angle), s=Math.sin(roof.angle);
  return Math.abs(dx*c-dz*s)<(roof.halfWidth??10) && Math.abs(dx*s+dz*c)<(roof.halfDepth??7);
}

// Both eyes (main camera and mirror) see the same world-space streaks.
// The shader wraps a fixed local volume instead of spawning objects per frame.
export class Rain {
  private clock={value:0};
  private amount={value:0};
  private extent={value:new T.Vector2(10,7)};
  private roof={value:new T.Vector4()};
  private scale={value:1};
  private light={value:1};
  private drops: T.LineSegments;
  private visor: T.Points;

  constructor(scene:T.Scene, private roofs:Roof[]) {
    const lines=new Float32Array(counts.alto*6);
    for(let i=0;i<lines.length;i+=6){
      for(let j=0;j<3;j++)lines[i+j]=lines[i+j+3]=Math.random();
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(lines,3));
    this.drops = new T.LineSegments(geometry,new T.ShaderMaterial({
      uniforms:{clock:this.clock,amount:this.amount,roof:this.roof,extent:this.extent,lightLevel:this.light},
      transparent:true, depthWrite:false, toneMapped:false,
      vertexShader:`
        uniform float clock, amount;
        uniform vec4 roof;
        uniform vec2 extent;
        varying float alpha;
        void main(){
          vec3 box=vec3(26.,16.,26.);
          vec3 velocity=vec3(1.625,-10.,.8125);
          vec3 offset=mod(position*box + velocity*clock - cameraPosition + box*.5, box)-box*.5;
          vec3 world=cameraPosition+offset;
          vec2 delta=world.xz-roof.xy;
          vec2 local=mat2(roof.z,roof.w,-roof.w,roof.z)*delta;
          float mask=step(extent.x,abs(local.x))+step(extent.y,abs(local.y));
          float edge=float(gl_VertexID % 2);
          vec3 p=world + velocity*edge*(.019 + .018*position.x);
          float d=length(offset);
          alpha=min(mask,1.)*smoothstep(.45,2.,d)*(1.-smoothstep(8.,13.,d))
            *(.19+.17*amount)*(1.-.62*edge);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float lightLevel;
        varying float alpha;
        void main(){
          gl_FragColor=vec4(vec3(.70,.84,.98)*lightLevel,alpha);
          #include <colorspace_fragment>
        }`
    }));
    this.drops.frustumCulled=false;
    this.drops.renderOrder=3;
    this.drops.userData.noShadow=true;
    const beads=new T.BufferGeometry();
    beads.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:3*130},()=>Math.random()),3));
    this.visor=new T.Points(beads,new T.ShaderMaterial({
      uniforms:{clock:this.clock,amount:this.amount,scale:this.scale,lightLevel:this.light},
      transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
      vertexShader:`
        uniform float clock,amount,scale;
        varying float alpha;
        void main(){
          float age=fract(clock*(.125 + floor(position.z*5.)*.03125)+position.z*31.);
          vec2 p=position.xy*2.-1.;
          p.y-=age*age*age*position.z*.4;
          float rim=smoothstep(.14,.85,length(p));
          alpha=(.14+.86*rim)*smoothstep(0.,.07,age)*(1.-smoothstep(.72,1.,age))*sqrt(amount);
          gl_Position=vec4(p,0.,1.);
          gl_PointSize=scale*(4.+14.*position.z*position.z)*(.72+.28*age);
        }`,
      fragmentShader:`
        varying float alpha;
        uniform float lightLevel;
        void main(){
          vec2 p=(gl_PointCoord-.5)*2.;
          p.x*=1.19;
          float r=length(p);
          if(r>1.)discard;
          float shine=1.-smoothstep(.06,.32,length(p-vec2(-.27,-.42)));
          float rim=smoothstep(.5,.9,r);
          vec3 col=mix(vec3(.014,.026,.048),vec3(.73,.89,1.)*lightLevel,
            clamp(shine + rim*smoothstep(-.15,.7,p.y),0.,1.));
          gl_FragColor=vec4(col,alpha*(.1+.51*rim+.8*shine)*(1.-smoothstep(.86,1.,r)));
          #include <colorspace_fragment>
        }`
    }));
    this.visor.layers.set(LOCAL_BIKE_LAYER);
    this.visor.frustumCulled=false;
    this.visor.renderOrder=1000;
    this.visor.userData.noShadow=true;
    this.visor.visible=this.drops.visible=false;
    scene.add(this.drops,this.visor);
  }

  exposure(x:number,z:number,rain:number){
    if(rain<=.03||this.roofs.some(roof=>underRoof(roof,x,z)))return 0;
    return rain;
  }

  update(timeMs:number,rain:number,daylight:number,camera:T.Camera,firstPerson:boolean,quality:Quality,height:number){
    surfaceRain.rainRate.value=rain;
    this.drops.visible=rain>.001;
    this.visor.visible=false;
    if(!this.drops.visible)return false;
    const {x,z}=camera.position;
    let roof:Roof|undefined,nearest=32**2;
    for(const candidate of this.roofs){
      const d=(candidate.x-x)**2+(candidate.z-z)**2;
      if(d<nearest){nearest=d;roof=candidate}
    }
    this.extent.value.set(roof?.halfWidth??10,roof?.halfDepth??7);
    if(roof)this.roof.value.set(roof.x,roof.z,Math.cos(roof.angle),Math.sin(roof.angle));
    else this.roof.value.set(x+100,z,1,0);
    const sheltered=!!roof && underRoof(roof,x,z);
    this.clock.value=(timeMs/1000)%256;
    this.amount.value=rain;
    this.light.value=.29+.71*daylight;
    surfaceRain.rainTime.value=this.clock.value;
    surfaceRain.rainLight.value=this.light.value;
    surfaceRain.rainRoof.value.copy(this.roof.value);
    surfaceRain.rainExtent.value.copy(this.extent.value);
    this.scale.value=Math.max(.65,height/800);
    this.drops.geometry.setDrawRange(0,2*Math.round(counts[quality]*rain));
    this.visor.visible=firstPerson&&!sheltered;
    this.visor.geometry.setDrawRange(0,Math.round(130*Math.sqrt(rain)));
    return sheltered;
  }
}
