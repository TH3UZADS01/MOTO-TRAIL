-- The ML keeps the urban garage slot and the liters already saved.
do $migration$
declare
  signature text;
  definition text;
begin
  foreach signature in array array[
    'public.moto_valid_data(jsonb)',
    'moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'
  ] loop
    definition := pg_get_functiondef(signature::regprocedure);
    if strpos(definition, '"urban":3,') = 0 then
      raise exception 'Missing urban tank capacity in %', signature;
    end if;
    execute replace(definition, '"urban":3,', '"urban":12,');
  end loop;
end
$migration$;
