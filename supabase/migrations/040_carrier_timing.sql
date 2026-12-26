begin;

-- Only adjust the minimum for new dispatches. Saved due dates remain authoritative.
do $migration$
declare
 def text:=pg_get_functiondef('moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 old_min text:=$old$floor((90+180*(t->>'km')::numeric)*(1-.08*(lv-1)))$old$;
 new_min text:=$new$floor((t->>'km')::numeric*40*(120-3*lv)/100)$new$;
begin
 if strpos(def,old_min)=0 then raise exception 'Unexpected carrier timing. Check migration 039.';end if;
 execute replace(def,old_min,new_min);
end $migration$;

create or replace function public.moto_carrier_version() returns int
language sql immutable set search_path='' as $$select 2$$;

commit;
