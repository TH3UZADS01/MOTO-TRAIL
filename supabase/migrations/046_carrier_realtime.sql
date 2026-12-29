begin;

-- Keep existing receipts valid. A legacy trip may acquire a deadline once,
-- using only the time remaining at the last checkpoint.
do $migration$
declare
 valid text:=pg_get_functiondef('moto_private.carrier_valid(jsonb)'::regprocedure);
 def text:=pg_get_functiondef('moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 fields text:=$q$t-array['id','gross','km','due','event']<>'{}'$q$;
 credit text:=$q$if v is distinct from w-'trip' or (t->>'due')::bigint>clock_ms then return null;end if;$q$;
 dispatch text:=$q$if not paid or not (x->'crew' @> jsonb_build_array(w-'trip')) then return null;end if;$q$;
begin
 if strpos(valid,fields)=0 or strpos(def,credit)=0 or strpos(def,dispatch)=0 then
  raise exception 'Unexpected carrier validator. Check migrations 039 and 040.';
 end if;
 execute replace(valid,fields,$q$t-array['id','gross','km','due','event','realDue']<>'{}'
   or (t?'realDue' and (jsonb_typeof(t->'realDue')<>'number' or t->>'realDue'!~'^[1-9][0-9]{0,14}$'))$q$);

 def:=replace(def,credit,$q$if not (t?'realDue') and v#-'{trip,realDue}'=w
    and (v#>>'{trip,realDue}')::bigint=floor(extract(epoch from (prior->>'updatedAt')::timestamptz)*1000)
      +greatest(0,(t->>'due')::bigint-clock_ms) then continue;end if;
  if v is distinct from w-'trip' or ((t->>'due')::bigint>clock_ms and
    (not (t?'realDue') or (t->>'realDue')::bigint>extract(epoch from clock_timestamp())*1000)) then return null;end if;$q$);

 -- Offline operations can be uploaded together. Check the original dispatch
 -- timestamp, allowing the local save to finish serializing after dispatch.
 execute replace(def,dispatch,$q$if w#>'{trip,realDue}' is not null and x->'crew' @> jsonb_build_array(w#-'{trip,realDue}') then continue;end if;
  if not paid or not (x->'crew' @> jsonb_build_array(w-'trip')) then return null;end if;
  t:=w->'trip';
  if t?'realDue' and (t->>'realDue')::bigint <
    floor(extract(epoch from (doc->>'updatedAt')::timestamptz)*1000)-2000
    +(t->>'due')::bigint-clock_ms then return null;end if;
  $q$);
end $migration$;

create or replace function public.moto_carrier_version() returns int
language sql immutable set search_path='' as $$select 3$$;

commit;
