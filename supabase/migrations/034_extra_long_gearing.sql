-- Apply after 033. Keep the existing model factors, ownership checks and receipts.
begin;
do $migration$
declare
  body text := pg_get_functiondef('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
  marker text := $$('gearing','long',80)$$;
  extra text := $$('gearing','xlong',110)$$;
begin
  if strpos(body,extra)>0 then return; end if;
  if strpos(body,$$'xlong'$$)>0 or array_length(string_to_array(body,marker),1) is distinct from 2 then
    raise exception 'Unexpected workshop catalog. Check migrations through 033.';
  end if;
  execute replace(body,marker,marker||','||extra);
end
$migration$;
commit;
