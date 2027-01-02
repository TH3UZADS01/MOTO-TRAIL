-- Apply after 054. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>20', 'jsonb_array_length(v->''list'')>21'),
    ('public.moto_finance_before_driver(jsonb)', $$'xj6','r15','biz'$$, $$'xj6','r15','biz','saveiro'$$),
    ('moto_private.oil_interval(text,text)', '"xj6":500', '"xj6":500,"saveiro":500'),
    ('moto_private.ride_valid(text,jsonb,jsonb,numeric,numeric,numeric)', '"xj6":700', '"xj6":700,"saveiro":700'),
    ('moto_private.carrier_valid(jsonb)', $$'r15','xj6'$$, $$'r15','xj6','saveiro'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"saveiro":55'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"saveiro":30000'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"saveiro":[4500,1350,1440,2600],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'tiger800','tiger660'$$, $$'tiger800','saveiro','tiger660'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"saveiro":55'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"saveiro":2.5'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('saveiro',13.74194798755,13.91717526028,14.96853889664),('sahara',6.57092422819$$)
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
  updated := replace(definition, '"tiger660"]', '"tiger660", "saveiro"]');
  if updated=definition or strpos(updated,'<= 20)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 20)','<= 21)');
end
$snapshot$;

commit;
