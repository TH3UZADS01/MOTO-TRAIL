-- Apply after 027. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>12', 'jsonb_array_length(v->''list'')>13'),
    ('public.moto_finance_before_driver(jsonb)', $$'ktm450','harley'$$, $$'ktm450','harley','xj6'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"xj6":17.3'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"xj6":38000'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"xj6":[4500,1350,1440,2600],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'harley','gsx750'$$, $$'harley','xj6','gsx750'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"xj6":17.3'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"xj6":2.5'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('xj6',13.00846913002,13.17330246335,14.16230246335),('sahara',6.57092422819$$)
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
  updated := replace(definition, '"harley"]', '"harley", "xj6"]');
  if updated=definition or strpos(updated,'<= 12)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 12)','<= 13)');
end
$snapshot$;
commit;
