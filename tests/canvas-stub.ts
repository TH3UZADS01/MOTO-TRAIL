// Geometry tests only need the Canvas2D operations used to paint sign textures.
export const context={
 fillStyle:'',strokeStyle:'',lineWidth:0,font:'',textAlign:'',
 fillRect(){},strokeRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},
 roundRect(){},arc(){},clip(){},createLinearGradient(){return {addColorStop(){}}},
 closePath(){},fill(){},stroke(){},quadraticCurveTo(){},translate(){},rotate(){}
};
