-- Competition tickets follow the rider, including on a borrowed race bike.
-- Other tickets retain the vehicle ownership check.
begin;
do $migration$
declare
 change record;
 definition text;
begin
 for change in select * from (values
  ('public.moto_finance_before_driver(jsonb)',
   $$t->>'violation' in ('patrol','wheelie','escape','suspended','outside')$$,
   $$t->>'violation' in ('patrol','wheelie','escape','suspended','outside')
     or (t->>'violation'='competition' and t->>'bike' in ('ktm450','yz450f','crf450r') and t->'mobile'='true'::jsonb)$$),
  ('moto_private.settled_before_driver(jsonb,jsonb,jsonb,jsonb)',
   $$or not ((previous#>'{career,owned}')?(t->>'bike'))$$,
   $$or (t->>'violation' is distinct from 'competition' and not ((previous#>'{career,owned}')?(t->>'bike')))$$),
  ('moto_private.settled_before_driver(jsonb,jsonb,jsonb,jsonb)',
   $$when t->>'violation'='wheelie' then 35000$$,
   $$when t->>'violation' in ('wheelie','competition') then 35000$$),
  ('moto_private.settled_before_sunday(jsonb,jsonb,jsonb,jsonb)',
   $$when ticket->>'violation'='wheelie' then 7$$,
   $$when ticket->>'violation' in ('wheelie','competition') then 7$$)
 ) as patches(signature,original,updated)
 loop
  definition:=pg_get_functiondef(change.signature::regprocedure);
  if strpos(definition,change.original)=0 or strpos(definition,change.updated)>0 then
   raise exception 'Unexpected ticket validator in %',change.signature;
  end if;
  execute replace(definition,change.original,change.updated);
 end loop;
end
$migration$;
commit;
