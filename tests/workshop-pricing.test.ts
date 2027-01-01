import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {factory,prices,type Career} from '../src/career';
import {choices,colors,finishes,mirrorDonors} from '../src/custom-kit.mjs';
import catalog from '../src/workshop-prices.json';
import {installVisual,workshopQuote} from '../src/workshop-pricing';

test('every workshop option has a positive price matching the cloud catalog',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/050_tiger_sport_660.sql',import.meta.url),'utf8');
 assert.deepEqual(JSON.parse(sql.split('$catalog$')[1]),catalog);
 assert.equal(catalog.color,Math.round(prices.paint*100));
 for(const key of colors)assert.ok(catalog[key]>0);
 for(const [key,values] of Object.entries({...choices,finish:finishes,mirrors:[...mirrorDonors,'none']})){
  const entry=catalog[key as keyof typeof catalog];
  for(const value of values)assert.ok((typeof entry==='number'?entry:(entry as Record<string,number>)[value])>0,key+' '+value);
 }
});

test('quotes only changes and charges once per replaced part',()=>{
 const before={color:'#ff00AA',mirrors:'pop',kit:{gps:'on',screen:'clear'}} as const;
 const after={color:'#ff00aa',mirrors:'tiger800',kit:{screen:'smoke',gps:'on'}} as const;
 assert.equal(workshopQuote(before,before).total,0);
 const quote=workshopQuote(before,after);
 assert.deepEqual(quote.lines.map(l=>l.price),[210,155]);
 assert.equal(quote.total,365);
 assert.equal(workshopQuote(after,{color:after.color,mirrors:'none'}).total,45);
 assert.equal(workshopQuote({},{color:'#123456',finish:'metalico',kit:{wheels:'alloy'}}).total,1028.10);
});

test('insufficient funds and stale quotes leave the bike and balance intact',()=>{
 const gear=factory();
 const state:Career={money:99,owned:['pop'],garage:{pop:gear},pet:false,job:null,cooldowns:[]};
 const style={kit:{gps:'on'}} as const;
 assert.throws(()=>installVisual(state,gear,style,350),/Saldo/);
 assert.throws(()=>installVisual(state,gear,style,53.10),/orçamento/);
 assert.deepEqual(gear,factory());assert.equal(state.money,99);
 state.money=365;
 installVisual(state,gear,style,350);
 assert.equal(state.money,15);assert.equal(gear.color,undefined);
 assert.throws(()=>installVisual(state,gear,style,350));
 installVisual(state,gear,{},15);
 assert.equal(state.money,0);assert.deepEqual(gear,factory());
});
