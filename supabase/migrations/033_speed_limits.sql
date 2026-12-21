-- Apply after 032. Speed limits rose by 20 km/h (Estrada da Capela is 120),
-- so radar tickets may now carry a 120 limit. Old limits stay valid.
begin;
do $migration$
declare
  definition text;
  updated text;
begin
  definition := pg_get_functiondef('public.moto_finance_before_driver(jsonb)'::regprocedure);
  updated := replace(definition,
    $$t->'limit' in ('40','60','80','100')$$,
    $$t->'limit' in ('40','60','80','100','120')$$);
  if updated = definition then
    raise exception 'Unexpected ticket limit list in moto_finance_before_driver';
  end if;
  execute updated;
end
$migration$;
commit;
