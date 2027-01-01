export const mirrorDonors:readonly ['pop','cub','urban','caloi','biz','twister','xj6','harley','gsx750','r15','africaTwin','r1200gs','xt660r','tiger660','tiger800'];
export type MirrorChoice=typeof mirrorDonors[number]|"none";
export function validMirror(value:unknown):value is MirrorChoice;
export const finishes:readonly ['fosco','brilho','metalico','perolizado','cromado'];
export const colors:readonly ['wheel','tank','fairing','frame','seat','thread','spring','ink'];
export const choices:{
 screen:['clear','smoke','high','sport']; guards:['on','none']; barEnds:['pcx']; gps:['on'];
 graphics:['race','rally','number','bolt'];carbon:['tank','fairing','both'];
 lamp:['white','yellow','ice'];wheels:['spokes','alloy'];saddles:['on'];
 tankBag:['on'];topCase:['plastic','aluminium']; baggage:['pack','roll'];can:['on'];
};
export type Kit=Partial<Record<typeof colors[number],string>&{[K in keyof typeof choices]:typeof choices[K][number]}>;
export function validKit(v:unknown,bike?:string):v is Kit;
