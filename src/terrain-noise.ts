// Fixed world seed. Hash lattice coordinates directly so streaming order,
// including on opposite sides of a chunk boundary, never changes the terrain.
function sample(i:number,j:number){
 let h=Math.imul(i,0x1f1f1f1f)^Math.imul(j,0x6c8e9cf5)^0x4d544c;
 h=Math.imul(h^(h>>>16),0x7feb352d);
 h=Math.imul(h^(h>>>15),0x846ca68b);
 return (h^(h>>>16))/2147483648;
}

// Continuous value noise in [-1,1], with zero slope across lattice knots.
export function terrainNoise(x:number,z:number){
 const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
 const a=u*u*(3-2*u),b=v*v*(3-2*v);
 const north=sample(i,j)*(1-a)+sample(i+1,j)*a;
 const south=sample(i,j+1)*(1-a)+sample(i+1,j+1)*a;
 return north*(1-b)+south*b;
}
