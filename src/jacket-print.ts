import * as T from 'three';
import {profileKey} from './save-store';

const key='moto-trail-jacket-print';
let custom:{key:string;url:string;texture:T.Texture}|undefined;
let standard:T.CanvasTexture|undefined;

export function readJacketPrint(){
 try {
  const value=localStorage.getItem(profileKey(key));
  return value?.startsWith('data:image/jpeg;base64,')?value:undefined;
 } catch { return undefined }
}

export async function saveJacketPrint(file:File){
 const image=await createImageBitmap(file);
 try {
  const scale=Math.min(1,512/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d',{alpha:false})!;
  ctx.fillStyle='#28201f';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const jpeg=canvas.toDataURL('image/jpeg',.82);
  localStorage.setItem(profileKey(key),jpeg);
 } finally { image.close() }
}

export function clearJacketPrint(){
 localStorage.removeItem(profileKey(key));
}

export function localJacketTexture(onLoad?:()=>void){
 const storageKey=profileKey(key),url=readJacketPrint();
 if(custom?.key===storageKey&&custom.url===url)return custom.texture;
 custom?.texture.dispose();
 custom=undefined;
 if(!url)return;
 const texture=new T.TextureLoader().load(url,onLoad);
 texture.colorSpace=T.SRGBColorSpace;
 texture.userData.sharedAsset=true;
 custom={key:storageKey,url,texture};
 return texture;
}

export function defaultJacketTexture(){
 if(standard||typeof document==='undefined')return standard;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=256;
 const ink=canvas.getContext('2d')!;
 ink.fillStyle='#191b1b';
 ink.fillRect(0,0,256,256);
 ink.strokeStyle='#d6a866';
 ink.lineWidth=4;
 ink.strokeRect(9,9,238,238);
 ink.strokeRect(17,17,222,222);
 ink.fillStyle='#d38246';
 ink.beginPath();
 ink.arc(128,94,38,0,Math.PI*2);
 ink.fill();
 ink.fillStyle='#e6cb92';
 ink.beginPath();
 ink.moveTo(31,149);
 ink.lineTo(89,81);
 ink.lineTo(121,123);
 ink.lineTo(151,91);
 ink.lineTo(225,149);
 ink.closePath();
 ink.fill();
 ink.textAlign='center';
 ink.font='bold 26px sans-serif';
 ink.fillText('MOTO TRAIL',128,187);
 ink.font='bold 13px sans-serif';
 ink.fillText('VALE DO HORIZONTE',128,213);
 standard=new T.CanvasTexture(canvas);
 standard.colorSpace=T.SRGBColorSpace;
 standard.userData.sharedAsset=true;
 return standard;
}
