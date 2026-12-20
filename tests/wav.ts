import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export function checkWav(name:string,channels:number,rate:number,seam?:number){
 const b=readFileSync(`public/audio/${name}.wav`);
 assert.equal(b.toString('ascii',0,4),'RIFF',name);
 assert.equal(b.toString('ascii',8,12),'WAVE',name);
 assert.equal(b.readUInt32LE(4)+8,b.length,name);
 const stride=channels*2;
 let format=false,data:Buffer|undefined;
 // LIST and other optional chunks can precede or follow the PCM frames.
 for(let i=12;i<b.length;){
  const tag=b.toString('ascii',i,i+4),size=b.readUInt32LE(i+4),start=i+8;
  assert.ok(start+size<=b.length,name);
  if(tag==='fmt '){
   assert.ok(size>=16,name);
   assert.equal(b.readUInt16LE(start),1,name);
   assert.equal(b.readUInt16LE(start+2),channels,name);
   assert.equal(b.readUInt32LE(start+4),rate,name);
   assert.equal(b.readUInt16LE(start+12),stride,name);
   assert.equal(b.readUInt16LE(start+14),16,name);
   format=true;
  }
  if(tag==='data')data=b.subarray(start,start+size);
  i=start+size+(size%2);
 }
 assert.ok(format&&data&&data.length>=stride*2&&data.length%stride===0,name);
 for(let ch=0;ch<stride;ch+=2){
  let peak=0;
  for(let i=ch;i<data.length;i+=stride)peak=Math.max(peak,Math.abs(data.readInt16LE(i)));
  assert.ok(peak>1000&&peak<30000,`${name} peak ${peak}`);
  const jump=Math.abs(data.readInt16LE(ch)-data.readInt16LE(data.length-stride+ch));
  if(seam!==undefined)assert.ok(jump<seam,`${name} channel ${ch/2} loop jump ${jump}`);
 }
 return b.length;
}
