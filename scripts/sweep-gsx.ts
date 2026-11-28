import {Ride} from '../src/riding';import {vehicles} from '../src/vehicles';
const spec=vehicles.find(v=>v.id==='gsx750')!;
for(const realistic of [false,true])for(const high of [.70,.72,.74,.76,.78,.8,.81,.82,.84]){
 spec.accelerationProfile!.simcade!.high[realistic?'realistic':'arcade']=high;
 const r=new Ride();r.spec=spec;r.setHandlingMode('simcade');r.contact=()=>{r.pitch=0};r.sampleContact=()=> 'asfalto';let elapsed=0,t100=0;
 while(elapsed<40&&r.speed*3.6<298.5&&!r.fallen){r.x=-310;r.z=0;r.step(1/60,1,0,0,[],false,1,true,realistic);elapsed+=1/60;if(!t100&&r.speed*3.6>=100)t100=elapsed;}
 console.log({realistic,high,t100:+t100.toFixed(3),total:+elapsed.toFixed(3),fallen:r.fallen});
}
