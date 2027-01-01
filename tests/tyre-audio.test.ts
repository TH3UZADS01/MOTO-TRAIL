import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WheelContact,type ContactSurface} from '../src/traction';
import {Drift} from '../src/drift';
import {tyreMix,type TyreState} from '../src/tyre-audio';

function state(surface:ContactSurface):TyreState{
 const wheel=()=>Object.assign(new WheelContact(),{surface,normalLoad:500});
 return {speed:15,frontContact:wheel(),rearContact:wheel(),fallen:false,
  frontBrakeSlip:0,burnoutSpeed:0,drift:new Drift()};
}
const silent={roll:0,dirt:0,slide:0};

test('gravel follows speed and contact, including crossing onto asphalt one wheel at a time',()=>{
 const ride=state('terra'),fast=tyreMix(ride);
 assert.ok(fast.roll>0);
 assert.equal(fast.dirt+fast.slide,0);
 ride.frontContact.surface='asfalto';
 assert.equal(tyreMix(ride).roll,fast.roll/2);
 ride.speed=3;
 assert.ok(tyreMix(ride).roll<fast.roll/2);
 ride.speed=0;
 assert.deepEqual(tyreMix(ride),silent);
});

test('a skid follows the sliding wheel and only ducks the corresponding gravel layer',()=>{
 const ride=state('asfalto');
 ride.frontContact.surface='terra';
 ride.rearContact.slipRatio=.05;
 const free=tyreMix(ride);
 assert.equal(free.slide,0);
 ride.drift.active=true;
 assert.deepEqual(tyreMix(ride),{...free,slide:1});
 ride.drift.active=false;
 ride.frontBrakeSlip=.85;
 const skid=tyreMix(ride);
 assert.ok(skid.roll<free.roll&&skid.dirt>0&&skid.slide===0);
 ride.frontBrakeSlip=0;
 ride.rearContact.lateralSlip=-.75;
 assert.equal(tyreMix(ride).slide,1);
});

test('grass keeps the dirt rolling and skid sounds across the transition',()=>{
 const ride=state('terra'),rolling=tyreMix(ride);
 ride.frontContact.surface='grama';
 assert.deepEqual(tyreMix(ride),rolling);
 ride.rearContact.surface='grama';
 assert.deepEqual(tyreMix(ride),rolling);
 ride.frontBrakeSlip=1;
 assert.deepEqual(tyreMix(ride),tyreMix({...state('terra'),frontBrakeSlip:1}));
 ride.frontBrakeSlip=0;
 ride.rearContact.surface='asfalto';
 assert.equal(tyreMix(ride).roll,rolling.roll/2);
});

test('rear burnout, lost contact, pause and falls',()=>{
 const ride=state('asfalto');
 ride.speed=0;ride.burnoutSpeed=12;
 assert.deepEqual(tyreMix(ride),{...silent,slide:1});
 ride.rearContact.surface='terra';
 assert.deepEqual(tyreMix(ride),{...silent,dirt:1});
 ride.rearContact.normalLoad=0;
 assert.deepEqual(tyreMix(ride),silent);
 assert.deepEqual(tyreMix(),silent);
 assert.deepEqual(tyreMix({...state('terra'),fallen:true}),silent);
 assert.deepEqual(tyreMix({...state('grama'),speed:0}),silent);
});
