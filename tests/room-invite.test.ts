import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindRoomInvite} from '../src/room-invite';

test('pause shares only the current room, supports manual copying and clears stale invitations',async t=>{
 const elements=new Map<string,ReturnType<typeof element>>();
 function element(){
  return {hidden:true,value:'',textContent:'',selected:false,clicked:false,
   classList:{toggle(){}},addEventListener(){},getAttribute:()=> 'true',
   focus(){},select(){this.selected=true},click(){this.clicked=true},onclick:async()=>{}};
 }
 const el=(id:string)=>{
  if(!elements.has(id))elements.set(id,element());
  return elements.get(id)!;
 };
 const old=Object.getOwnPropertyDescriptor(globalThis,'location');
 const nav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 t.after(()=>{
  if(old)Object.defineProperty(globalThis,'location',old);else Reflect.deleteProperty(globalThis,'location');
  if(nav)Object.defineProperty(globalThis,'navigator',nav);else Reflect.deleteProperty(globalThis,'navigator');
 });
 Object.defineProperty(globalThis,'location',{configurable:true,value:{href:'https://example.org/game/?room=OLD&debug=1#private'}});
 let copied='';
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async(s:string)=>{copied=s}}}});
 const update=bindRoomInvite(id=>el(id) as unknown as HTMLElement);
 update('ABCD1234');
 assert.equal(el('settings-tab-room').hidden,false);
 assert.equal(el('pause-room-code').textContent,'ABCD1234');
 await el('pause-copy-invite').onclick();
 assert.equal(copied,'https://example.org/game/?room=ABCD1234');
 assert.equal(el('invite-link').value,copied);
 assert.match(el('pause-invite-status').textContent,/copiado/);
 update('DEADBEAF');
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}});
 await el('pause-copy-invite').onclick();
 assert.equal(el('pause-invite-link').selected,true);
 assert.equal(el('pause-invite-link').value,'https://example.org/game/?room=DEADBEAF');
 update('');
 assert.equal(el('settings-tab-room').hidden,true);
 assert.equal(el('settings-tab-graphics').clicked,true);
 assert.equal(el('pause-invite-link').value,'');
 assert.equal(el('invite-link').value,'');
});
