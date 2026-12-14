-- Apply after 016. Extend the installed catalogs without replacing ledger rules or grants.
begin;
do $migration$
declare
  change record;
  definition text;
begin
  for change in select * from (values
    ('public.moto_valid_finance(jsonb)', 'jsonb_array_length(v->''list'')>11', 'jsonb_array_length(v->''list'')>12'),
    ('public.moto_valid_data(jsonb)', '"sahara":13.8', '"sahara":13.8,"harley":7.9'),
    ('moto_private.price(text)', '"sahara":30975', '"sahara":30975,"harley":42000'),
    ('moto_private.service_prices(text)', '"sahara":[1980', '"harley":[4500,1350,1440,2600],"sahara":[1980'),
    ('public.moto_used_market(uuid)', $$'ktm450','gsx750'$$, $$'ktm450','harley','gsx750'$$),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":13.8', '"sahara":13.8,"harley":7.9'),
    ('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)', '"sahara":1.6', '"sahara":1.6,"harley":2.5'),
    ('moto_private.delivery_pay(text,integer,numeric)', $$('sahara',6.57092422819$$,
     $$('harley',12.94321699934,13.10805033267,14.09705033267),('sahara',6.57092422819$$)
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

alter table public.moto_progress drop constraint valid_snapshot;
alter table public.moto_progress add constraint valid_snapshot check ((
    jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 262144
    and document - array['version','progressId','updatedAt','revision','data'] = '{}'::jsonb
    and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'updatedAt') = 'string'
    and (document->>'updatedAt')::timestamptz is not null
    and jsonb_typeof(document->'revision') = 'number'
    and (document->>'revision') ~ '^[0-9]{1,16}$'
    and jsonb_typeof(document->'data') = 'object'
    and (document->'data') - array['career','settings','colors','dirt','clothingDirt','explored','caramelos','soloPosition','nickname'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career}') = 'object'
    and (document#>'{data,career}') - array['money','owned','garage','pet','cubUnlocked','tanks','completedTrips','completedFreights','finance','homes','sleepHours','needs','expedition','market'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career,money}') = 'number'
    and (document#>>'{data,career,money}')::numeric between 0 and 9007199254740991
    and jsonb_typeof(document#>'{data,career,garage}') = 'object'
    and jsonb_array_length(document#>'{data,career,owned}') between 1 and 12
    and (document#>'{data,career,owned}') <@ '["gsx750","twister","africaTwin","r1200gs","pop","cub","urban","caloi","cg150","sahara","ktm450","harley"]'::jsonb
    and public.moto_valid_finance(document#>'{data,career}')
    and public.moto_valid_life(document->'data')
  ) is true);
commit;
