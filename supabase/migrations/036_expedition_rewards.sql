-- Check the Harley purchase against the expedition history already accepted
-- by the server. Existing ownership, pricing and expedition payments are unchanged.
begin;

do $migration$
declare
  body text;
  needle text;
begin
  body := pg_get_functiondef('moto_private.settled_purchase(jsonb,jsonb,jsonb,jsonb)'::regprocedure);
  needle := ' case kind';
  if array_length(string_to_array(body,needle),1) is distinct from 2 then
    raise exception 'Unexpected purchase validator. Check migrations through 035.';
  end if;
  execute replace(body,needle,$purchase$
 if kind in ('buy','used') and id='harley'
    and not coalesce(a->'completedTrips' ? 'travessia',false) then return null; end if;
 case kind$purchase$);

  body := pg_get_functiondef('public.moto_used_market(uuid)'::regprocedure);
  needle := ' select * into batch from moto_private.used_market';
  if strpos(body,needle)=0 then
    raise exception 'Unexpected used market. Check migrations through 035.';
  end if;
  body := replace(body,'km int; motor int;', 'harley_unlocked boolean; km int; motor int;');
  body := replace(body,needle,$market$
 select coalesce(document#>'{data,career,completedTrips}' ? 'travessia',false)
 into strict harley_unlocked from public.moto_progress where owner_id=uid;
 select * into batch from moto_private.used_market$market$);
  needle := 'where not (owned?id) order by random()';
  if strpos(body,needle)=0 then
    raise exception 'Unexpected used market filter.';
  end if;
  body := replace(body,needle,'where not (owned?id) and (id<>''harley'' or harley_unlocked) order by random()');
  needle := ' return jsonb_build_object(''pricing'',3,';
  if strpos(body,needle)=0 then
    raise exception 'Unexpected used market response.';
  end if;
  execute replace(body,needle,$response$
 if not harley_unlocked then
  select coalesce(jsonb_agg(entry order by pos),'[]'::jsonb) into batch.listings
  from jsonb_array_elements(batch.listings) with ordinality as l(entry,pos)
  where entry->>'vehicle'<>'harley';
 end if;
 return jsonb_build_object('pricing',3,$response$);
end $migration$;

commit;
