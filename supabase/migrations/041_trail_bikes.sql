-- Apply after 040. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>15', 'jsonb_array_length(v->''list'')>17'),
    ('public.moto_finance_before_driver(jsonb)', $$'xj6','r15','biz'$$, $$'xj6','r15','biz','xt660r','tiger800'$$),
    ('moto_private.oil_interval(text,text)', '"xj6":500', '"xj6":500,"xt660r":400,"tiger800":500'),
    ('moto_private.ride_valid(text,jsonb,jsonb,numeric,numeric,numeric)', '"xj6":700', '"xj6":700,"xt660r":600,"tiger800":700'),
    ('moto_private.carrier_valid(jsonb)', $$'r15','xj6'$$, $$'r15','xj6','xt660r','tiger800'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"xt660r":15,"tiger800":19'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"xt660r":32000,"tiger800":49000'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"xt660r":[3600,900,960,1950],"tiger800":[4500,1350,1440,2600],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'r15','biz','gsx750'$$, $$'r15','biz','xt660r','tiger800','gsx750'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"xt660r":15,"tiger800":19'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"xt660r":2,"tiger800":2.5'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('xt660r',9.74405577137,9.87621940774,10.66920122592),('tiger800',13.00846913002,13.17330246335,14.16230246335),('sahara',6.57092422819$$)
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
  updated := replace(definition, '"biz"]', '"biz", "xt660r", "tiger800"]');
  if updated=definition or strpos(updated,'<= 15)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 15)','<= 17)');
end
$snapshot$;
commit;
