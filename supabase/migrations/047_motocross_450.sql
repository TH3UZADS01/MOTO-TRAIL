-- Apply after 046. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_finance_before_tickets(jsonb)', 'jsonb_array_length(v->''list'')>17', 'jsonb_array_length(v->''list'')>19'),
    ('public.moto_finance_before_driver(jsonb)', $$'xj6','r15','biz'$$, $$'xj6','r15','biz','yz450f','crf450r'$$),
    ('moto_private.oil_interval(text,text)', '"xj6":500', '"xj6":500,"yz450f":200,"crf450r":200'),
    ('moto_private.ride_valid(text,jsonb,jsonb,numeric,numeric,numeric)', '"xj6":700', '"xj6":700,"yz450f":400,"crf450r":400'),
    ('moto_private.carrier_valid(jsonb)', $$'r15','xj6'$$, $$'r15','xj6','yz450f','crf450r'$$),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"yz450f":6.2,"crf450r":6.3'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"yz450f":30000,"crf450r":30000'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"yz450f":[2700,900,960,1625],"crf450r":[2700,900,960,1625],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'tiger800','gsx750'$$, $$'tiger800','yz450f','crf450r','gsx750'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"yz450f":6.2,"crf450r":6.3'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"yz450f":2,"crf450r":2'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('yz450f',8.42716618211,8.53096618211,9.15376618211),('crf450r',8.42716618211,8.53096618211,9.15376618211),('sahara',6.57092422819$$)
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
  updated := replace(definition, '"tiger800"]', '"tiger800", "yz450f", "crf450r"]');
  if updated=definition or strpos(updated,'<= 17)')=0 then
    raise exception 'Unexpected vehicle list in valid_snapshot';
  end if;
  alter table public.moto_progress drop constraint valid_snapshot;
  execute 'alter table public.moto_progress add constraint valid_snapshot '||
    replace(updated,'<= 17)','<= 19)');
end
$snapshot$;
commit;
