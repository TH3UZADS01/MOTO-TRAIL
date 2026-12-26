-- New Cub awards require the same 40 places as the client. Anonymous markers
-- and service IDs in explored do not count. Existing awards are untouched.
begin;
do $migration$
declare
  body text := pg_get_functiondef('moto_private.settled_life(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
  marker text := $$"Complexo Off-road"]$$;
  updated text := $$"Complexo Off-road","Costa da Brisa"]$$;
begin
  if strpos(body,updated)>0 then return; end if;
  if strpos(body,'Costa da Brisa')>0 or array_length(string_to_array(body,marker),1) is distinct from 2 then
    raise exception 'Unexpected Cub reward list. Check migrations through 034.';
  end if;
  execute replace(body,marker,updated);
end
$migration$;
commit;
