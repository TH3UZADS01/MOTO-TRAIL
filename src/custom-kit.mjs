export const mirrorDonors=['pop','cub','urban','caloi','biz','twister','xj6','harley','gsx750','r15','africaTwin','r1200gs','xt660r','tiger660','tiger800'];
export const validMirror=value=>value==="none"||mirrorDonors.includes(value);
export const finishes=['fosco','brilho','metalico','perolizado','cromado'];
export const colors=['wheel','tank','fairing','frame','seat','thread','spring','ink'];
export const choices={
 screen:['clear','smoke','high','sport'], guards:['on','none'], barEnds:['pcx'], gps:['on'],
 graphics:['race','rally','number','bolt'],carbon:['tank','fairing','both'],
 lamp:['white','yellow','ice'],wheels:['spokes','alloy'],saddles:['on'],
 tankBag:['on'],topCase:['plastic','aluminium'], baggage:['pack','roll'],can:['on']
};
export function validKit(v,bike){
 if(bike==='tiger660'&&(v?.barEnds!==undefined||v?.guards==='on'))return false;
 if(bike&&bike!=='tiger660'&&v?.guards==='none')return false;
 return v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([k,x])=>
  typeof x==='string'&&(colors.includes(k)?/^#[0-9a-f]{6}$/i.test(x):Object.hasOwn(choices,k)&&choices[k].includes(x)));
}
