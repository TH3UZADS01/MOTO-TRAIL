// Material palettes retain the old identifiers for saved colors and footwear.
export const outfits = {
 couro:{top:0x302726,trim:0x9d7955,pants:0x303643,shoes:0x27282c},
 baggy:{top:0x292931,trim:0x90929d,pants:0x505055,shoes:0x27282c},
 redbull:{top:0x414e60,trim:0x29323f,pants:0x303643,shoes:0x27282c},
 moletom:{top:0x26252a,trim:0xf3f5fc,pants:0x303643,shoes:0x27282c},
 bobojaco:{top:0x292931,trim:0x90929d,pants:0x303643,shoes:0x27282c},
 original: {top:0x506e5f, trim:0xe0cba1, pants:0x364c62, shoes:0x684430},
 cria: {top:0xf6f1e6, trim:0xf6bd39, pants:0x242329, shoes:0xf7f8fc},
 trilheiro: {top:0x1646b5, trim:0xc8f141, pants:0x142340, shoes:0xe3e6de},
 viajeiro: {top:0xc79961, trim:0x383e39, pants:0x515b42, shoes:0x422f26},
 esportivo: {top:0xcf2228, trim:0xfff5df, pants:0x202127, shoes:0x222127},
 casual: {top:0x4189ab, trim:0xeee5d4, pants:0x6285a3, shoes:0xf4f0e5},
 motoboy: {top:0xf36020, trim:0xe5eeee, pants:0x242e39, shoes:0x272b32}
} as const;
export type Outfit = keyof typeof outfits;
export function outfitId(value:unknown):Outfit {
 return typeof value==='string' && Object.hasOwn(outfits,value) ? value as Outfit : 'original';
}

export const helmets={
 storm:{shell:0xf4f4f6,decal:0xf32e25},
 jet:{shell:0xf5f5f4,decal:0xdf172a},
 open:{shell:0xebddbc,decal:0xb6633e},
 full:{shell:0x25272c,decal:0xd71c2e},
 trail:{shell:0x8d9294,decal:0xd3ed38}
};
export const jordanColors={shoes:0xc61b33,shoeTrim:0x18171c};
export function isSneaker(id:unknown):id is 'airforce'|'jordan'{return id==='airforce'||id==='jordan'}
export const airForceColors={shoes:0xf5f6fa,shoeTrim:0x16161b};
export const clothingKeys=['top','trim','pants','shoes','shoeTrim','gloves'] as const;
export const helmetKeys=['shell','decal'] as const;
export type RiderColors=Partial<Record<typeof clothingKeys[number]|typeof helmetKeys[number],number>>;
export type ColorBook=Partial<Record<PieceId|keyof typeof helmets,RiderColors>>;
type Selection={parts:Parts;fullFace:boolean;trailHelmet:boolean;jetHelmet?:boolean;stormHelmet?:boolean;riderColors:ColorBook};
export function helmetId(s:Selection){return s.jetHelmet?'jet':s.trailHelmet?'trail':s.stormHelmet?'storm':s.fullFace?'full':'open'}
export function selectHelmet(s:Selection,id:string){
 s.jetHelmet=id==='jet';s.trailHelmet=id==='trail';s.stormHelmet=id==='storm';s.fullFace=id==='full'||s.stormHelmet;
}
export function activeColors(s:Selection):RiderColors{
 const result={...s.riderColors[helmetId(s)]};
 for(const k of clothingKeys){
  const v=s.riderColors[sourceFor(s,k)]?.[k];
  if(v!==undefined)result[k]=v;
 }
 return result;
}
export function normalizeColors(raw:unknown):ColorBook{
 const book:ColorBook={};
 if(!raw||typeof raw!=='object')return book;
 for(const id of Object.keys({...outfits,curto:true,airforce:true,jordan:true,...helmets}) as (keyof ColorBook)[]){
  const entry=(raw as ColorBook)[id];
  if(!entry||typeof entry!=='object')continue;
  for(const k of Object.hasOwn(helmets,id)?helmetKeys:clothingKeys){
   if(k==='shoeTrim'&&!isSneaker(id))continue;
   const v=entry[k];
   if(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=0xffffff)(book[id]??={})[k]=v;
  }
 }
 return book;
}

export const partKeys=['top','pants','shoes','gloves'] as const;
export type PieceId=Outfit|'curto'|'airforce'|'jordan';
export const backpacks={
 none:'Sem mochila',small:'Pequena',medium:'Média',large:'Grande',motoboy:'Entregador',viajeiro:'Viajeiro'
} as const;
export type Backpack=keyof typeof backpacks;
export const backpackCapacity:Record<Backpack,number>={none:8,small:10,medium:12,viajeiro:14,large:16,motoboy:20};
export type Parts=Partial<Record<typeof partKeys[number],PieceId>> & {backpack?:Backpack;hair?:'loose'};
export function equipBackpack(parts:Parts,pack:Backpack,used:number){
 if(!Object.hasOwn(backpacks,pack)||used>backpackCapacity[pack])return false;
 parts.backpack=pack;
 return true;
}
export function backpackFor(parts:Parts):Backpack{
 const id=parts.backpack;
 if(id===undefined&&(parts.top==='motoboy'||parts.top==='viajeiro'))return parts.top;
 return typeof id==='string'&&Object.hasOwn(backpacks,id)?id:'none';
}
export const choices={
 top:{original:'Jaqueta normal',motoboy:'Jaqueta Motoboy',viajeiro:'Jaqueta Viajeiro',bobojaco:'Bobojaco',moletom:'Moletom esportivo',redbull:'Moletom Red Bull',casual:'Camisa casual',cria:'Camisa oversized',esportivo:'Camisa esportiva',couro:'Jaqueta de couro'},
 pants:{original:'Calça',baggy:'Calça baggy',cria:'Shorts longos',curto:'Shorts curtos'},
 shoes:{cria:'Chinelo',casual:'Tênis',airforce:'Air Force',jordan:'Air Jordan',original:'Botas'},
 gloves:{original:'Com luvas',casual:'Sem luvas'}
} as const;

// Convert saved sets and old mixed pieces into independent selections.
export function clothingSettings(raw:unknown,legacy:unknown,female:boolean,colors:unknown){
 const parts:Parts={},riderColors=normalizeColors(colors);
 const old=outfitId(legacy);
 for(const key of partKeys){
  const saved=raw&&typeof raw==='object'?(raw as Parts)[key]:undefined;
  const id=isSneaker(saved)&&key==='shoes'?saved:saved==='curto'&&key==='pants'?'curto':outfitId(saved??old);
  let value:PieceId=id;
  if(key==='pants'&&id==='curto'&&!female)value='cria';
  else if(key==='gloves')value=id==='cria'||id==='casual'?'casual':'original';
  else if(!Object.hasOwn(choices[key],id))value=key==='top'?'casual':'original';
  if(value!==id&&id!=='curto'&&riderColors[id]?.[key]!==undefined){
   (riderColors[value]??={})[key]=riderColors[id]![key];
  }
  parts[key]=value;
 }
 parts.backpack=backpackFor({top:parts.top,backpack:(raw as Parts|null)?.backpack});
 if((raw as Parts|null)?.hair==='loose')parts.hair='loose';
 return {parts,riderColors};
}
export function sourceFor(s:Pick<Selection,'parts'>,slot:typeof clothingKeys[number]){
 return s.parts[slot==='trim'?'top':slot==='shoeTrim'?'shoes':slot]??'original';
}

export const skinTones=[
 {name:'Claro',color:0xefbc98,lip:0xb46f5d},
 {name:'Médio',color:0xb97d55,lip:0x915638},
 {name:'Marrom',color:0x885033,lip:0x603324},
 {name:'Escuro',color:0x502d22,lip:0x321c1b}
] as const;
export function skinToneIndex(value:unknown){
 return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<skinTones.length?value:1;
}
