-- Apply after 029. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>14', 'jsonb_array_length(v->''list'')>15'),
    ('public.moto_finance_before_driver(jsonb)', $$'xj6','r15'$$, $$'xj6','r15','biz'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"biz":5.1'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"biz":10500'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"biz":[900,450,480,650],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'r15','gsx750'$$, $$'r15','biz','gsx750'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"biz":5.1'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"biz":1'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('biz',3.37878246716,3.41436246716,3.62784246716),('sahara',6.57092422819$$)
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
  updated := replace(definition, '"r15"]', '"r15", "biz"]');
  if updated=definition or strpos(updated,'<= 14)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 14)','<= 15)');
end
$snapshot$;
commit;
