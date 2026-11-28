import {Ride} from '../src/riding';
import {vehicles} from '../src/vehicles';
for(const handling of ['arcade','simcade'] as const)for(const realistic of [false,true]){
 const r=new Ride();r.spec=vehicles.find(v=>v.id==='gsx750')!;r.setHandlingMode(handling);r.contact=()=>{r.pitch=0};r.sampleContact=()=> 'asfalto';
 let elapsed=0;const times:Record<string,number>={};
 while(elapsed<45&&r.speed*3.6<298.5&&!r.fallen){r.x=-310;r.z=0;r.step(1/60,1,0,0,[],false,1,true,realistic);elapsed+=1/60;for(const kmh of [100,150,200,250,298.5])if(r.speed*3.6>=kmh&&times[kmh]===undefined)times[kmh]=Number(elapsed.toFixed(3));}
 console.log({handling,realistic,times,fallen:r.fallen,speed:r.speed*3.6,rpm:r.engine.rpm,gear:r.gear,slip:r.rearContact.slipRatio});
}
