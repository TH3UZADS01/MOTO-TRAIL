-- Apply after 049. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>19', 'jsonb_array_length(v->''list'')>20'),
    ('public.moto_finance_before_driver(jsonb)', $$'xj6','r15','biz'$$, $$'xj6','r15','biz','tiger660'$$),
    ('moto_private.oil_interval(text,text)', '"xj6":500', '"xj6":500,"tiger660":500'),
    ('moto_private.ride_valid(text,jsonb,jsonb,numeric,numeric,numeric)', '"xj6":700', '"xj6":700,"tiger660":700'),
    ('moto_private.carrier_valid(jsonb)', $$'r15','xj6'$$, $$'r15','xj6','tiger660'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"tiger660":18.6'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"tiger660":62990'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"tiger660":[4500,1350,1440,2600],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'tiger800','yz450f'$$, $$'tiger800','tiger660','yz450f'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"tiger660":18.6'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"tiger660":2.5'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('tiger660',12.82958070027,12.99208070027,13.96708070027),('sahara',6.57092422819$$),
    ('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)', $$'xt660r','tiger800'$$, $$'xt660r','tiger660','tiger800'$$),
    ('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)', $$when k in ('guards','gps'$$,
      $$when k='guards' and op->>'bike'='tiger660' then style->'kit'->>k='none'
      when k='barEnds' and op->>'bike'='tiger660' then false
      when k in ('guards','gps'$$)
  ) as patches(signature, original, updated)
  loop
    definition := pg_get_functiondef(change.signature::regprocedure);
    if strpos(definition,change.original)=0 or strpos(definition,change.updated)>0 then
      raise exception 'Unexpected catalog in %', change.signature;
    end if;
    execute replace(definition,change.original,change.updated);
  end loop;
end
$migration$;

-- Preserve all installed snapshot checks, including story progression.
do $snapshot$
declare
  definition text;
  updated text;
begin
  select pg_get_constraintdef(oid) into strict definition from pg_constraint
   where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
  updated := replace(definition, '"crf450r"]', '"crf450r", "tiger660"]');
  if updated=definition or strpos(updated,'<= 19)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 19)','<= 20)');
end
$snapshot$;

create or replace function moto_private.visual_cost(old_gear jsonb,new_gear jsonb)
returns numeric language plpgsql immutable set search_path='' as $cost$
declare
 catalog constant jsonb:=$catalog${
 "remove":1500,
 "color":5310, "rimColor":3500, "boxColor":4500,
 "finish":{"fosco":7500,"brilho":6500,"metalico":12500,"perolizado":18000,"cromado":32000},
 "mirrors":{"none":1500,"pop":5500,"cub":6000,"urban":4500,"caloi":4000,"biz":7000,"twister":9500,"xj6":14500,"harley":22000,"gsx750":25000,"r15":16000,"africaTwin":23000,"r1200gs":28000,"xt660r":13500,"tiger660":21000,"tiger800":21000},
 "tank":8500, "fairing":11000, "frame":13500, "wheel":9000,
 "seat":7500, "thread":2500, "spring":3500, "ink":3000,
 "screen":{"clear":12000,"smoke":15500,"high":23000,"sport":19000},
 "guards":{"on":14500,"none":1500}, "barEnds":6500, "gps":35000,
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

commit;
