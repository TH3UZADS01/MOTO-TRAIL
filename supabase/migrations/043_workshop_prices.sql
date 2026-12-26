-- Apply after 042. Prices in centavos, kept in sync with src/workshop-prices.json.
begin;
create or replace function moto_private.visual_cost(old_gear jsonb,new_gear jsonb)
returns numeric language plpgsql immutable set search_path='' as $cost$
declare
 catalog constant jsonb:=$catalog${
 "remove":1500,
 "color":5310, "rimColor":3500, "boxColor":4500,
 "finish":{"fosco":7500,"brilho":6500,"metalico":12500,"perolizado":18000,"cromado":32000},
 "mirrors":{"none":1500,"pop":5500,"cub":6000,"urban":4500,"caloi":4000,"biz":7000,"twister":9500,"xj6":14500,"harley":22000,"gsx750":25000,"r15":16000,"africaTwin":23000,"r1200gs":28000,"xt660r":13500,"tiger800":21000},
 "tank":8500, "fairing":11000, "frame":13500, "wheel":9000,
 "seat":7500, "thread":2500, "spring":3500, "ink":3000,
 "screen":{"clear":12000,"smoke":15500,"high":23000,"sport":19000},
 "guards":14500, "barEnds":6500, "gps":35000,
 "graphics":{"race":8500,"rally":9000,"number":4500,"bolt":6000},
 "carbon":{"tank":21000,"fairing":29000,"both":45000},
 "lamp":{"white":8500,"yellow":7000,"ice":11500},
 "wheels":{"spokes":62000,"alloy":85000},
 "saddles":49000, "tankBag":17500,
 "topCase":{"plastic":18000,"aluminium":42000},
 "baggage":{"pack":11000,"roll":9500}, "can":6500
}$catalog$;
 k text; price jsonb; prev text; chosen text; cents integer:=0; amount integer;
begin
 for k,price in select key,value from jsonb_each(catalog-'remove') loop
  if k in ('color','rimColor','boxColor','finish','mirrors') then
   prev:=old_gear->>k; chosen:=new_gear->>k;
  else
   prev:=old_gear->'kit'->>k; chosen:=new_gear->'kit'->>k;
  end if;
  if lower(prev) is not distinct from lower(chosen) then continue; end if;
  amount:=case when chosen is null then (catalog->>'remove')::integer
               when jsonb_typeof(price)='object' then (price->>chosen)::integer
               else price::integer end;
  if amount is null then return null; end if;
  cents:=cents+amount;
 end loop;
 return cents/100.0;
end
$cost$;
revoke all on function moto_private.visual_cost(jsonb,jsonb) from public,anon,authenticated;

-- Compute the charge before settled_life strips the validated cosmetic fields.
-- Overwrite any amount sent by the client. Keep the ownership and balance checks.
do $migration$
declare
 life text:=pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 payment text:=replace(pg_get_functiondef('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'::regprocedure),chr(13),'');
 marker text:=$m$elsif kind='paint' then$m$;
 original text:=$m$if coalesce(n->>'color','')!~'^#[0-9a-fA-F]{6}$' then return null;end if;
  cost:=53.10;garage:=jsonb_set(garage,array[id],g||jsonb_build_object('color',n->'color'));$m$;
begin
 if strpos(life,'moto_private.visual_cost(')>0 and strpos(payment,'visualCost')>0 then return; end if;
 original:=replace(original,chr(13),'');
 if strpos(life,marker)=0 or strpos(life,'workshop_kit')=0 or strpos(life,'tiger800')=0 or strpos(payment,original)=0 then
  raise exception 'Check workshop migrations through 042';
 end if;
 execute replace(life,marker,marker||$new$
  fee:=moto_private.visual_cost(a#>array['garage',op->>'bike'],style);
  if fee is null or fee<=0 then return null; end if;
  action:=jsonb_set(op,'{visualCost}',to_jsonb(fee));
 $new$);
 execute replace(payment,original,$new$
  cost:=(op->>'visualCost')::numeric;
  if n?'color' then
   if coalesce(n->>'color','')!~'^#[0-9a-fA-F]{6}$' then return null; end if;
   garage:=jsonb_set(garage,array[id],g||jsonb_build_object('color',n->'color'));
  end if;
 $new$);
end
$migration$;
commit;
