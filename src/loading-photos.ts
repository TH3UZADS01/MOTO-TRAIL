export const photos=['gsx-caramelo','passeio-dupla','encontro-na-vila','horizonte',
 'grau','curva-litoral','r15-estrada','r15-noite'];

// Draw without replacement, even across short loading screens in the same tab.
export function photoSequence(saved='',random=Math.random){
 const used=new Set(saved.split(',').filter(name=>photos.includes(name)));
 return ()=>{
  let choices=photos.filter(name=>!used.has(name));
  if(!choices.length){
   const last=Array.from(used).pop();
   used.clear();
   choices=photos.filter(name=>name!==last);
  }
  const name=choices[Math.floor(random()*choices.length)];
  used.add(name);
  return {name,history:Array.from(used).join(',')};
 };
}
