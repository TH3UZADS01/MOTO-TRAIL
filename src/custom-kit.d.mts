export const finishes:readonly ['fosco','brilho','metalico','perolizado','cromado'];
export const colors:readonly ['wheel','tank','fairing','frame','seat','thread','spring','ink'];
export const choices:{
 screen:['clear','smoke','high','sport']; guards:['on']; barEnds:['pcx']; gps:['on'];
 graphics:['race','rally','number','bolt'];carbon:['tank','fairing','both'];
 lamp:['white','yellow','ice'];wheels:['spokes','alloy'];saddles:['on'];
 tankBag:['on'];topCase:['plastic','aluminium']; baggage:['pack','roll'];can:['on'];
};
export type Kit=Partial<Record<typeof colors[number],string>&{[K in keyof typeof choices]:typeof choices[K][number]}>;
export function validKit(v:unknown):v is Kit;
