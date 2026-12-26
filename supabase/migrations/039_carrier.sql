begin;
create function public.moto_carrier_version() returns int language sql immutable set search_path='' as $$select 1$$;
revoke all on function public.moto_carrier_version() from public,anon;
grant execute on function public.moto_carrier_version() to authenticated;

create function moto_private.carrier_total(b jsonb) returns bigint language sql immutable set search_path='' as $$
 select coalesce(sum((e->>'amount')::bigint),0) from jsonb_array_elements(b->'expenses') e
$$;
create function moto_private.carrier_valid(s jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare c jsonb:=s->'carrier'; w jsonb; t jsonb; b jsonb; e jsonb; a jsonb;
begin
 if c is null then return true; end if;
 if jsonb_typeof(c)<>'object' or not (s?'finance') or not (c ?& array['name','color','auto','paid','day','used','xp','book','crew'])
 or c-array['name','color','auto','paid','day','used','xp','book','closed','crew']<>'{}'
 or jsonb_typeof(c->'name')<>'string' or length(trim(c->>'name'))=0 or c->>'name'!~'^[[:alpha:]0-9 .&''-]{1,24}$'
 or jsonb_typeof(c->'color')<>'string' or c->>'color'!~'^#[0-9a-fA-F]{6}$'
 or jsonb_typeof(c->'auto')<>'boolean' or jsonb_typeof(c->'paid')<>'boolean'
 or not moto_private.mx_integer(c->'day',0,98999999) or jsonb_array_length(c->'crew')>2
 or (select count(distinct v->>'who') from jsonb_array_elements(c->'crew') v)<>jsonb_array_length(c->'crew')
 or (select count(distinct v->>'bike') from jsonb_array_elements(c->'crew') v)<>jsonb_array_length(c->'crew') then return false;end if;
 for w in select value from jsonb_array_elements(c->'crew') loop
  if w-array['who','bike','trip']<>'{}' or not moto_private.mx_integer(w->'who',0,4)
   or (s->'owned'?(w->>'bike')) is not true then return false;end if;
  t:=w->'trip';
  if t is not null and (not (t ?& array['id','gross','km','due','event']) or t-array['id','gross','km','due','event']<>'{}'
   or jsonb_typeof(t->'id')<>'string' or length(t->>'id') not between 1 and 64
   or not moto_private.mx_integer(t->'gross',1,5000000) or jsonb_typeof(t->'km')<>'number'
   or (t->>'km')::numeric<=0 or (t->>'km')::numeric>200 or jsonb_typeof(t->'due')<>'number'
   or t->>'due'!~'^[0-9]{1,15}$' or coalesce(t->>'event','') not in ('normal','pneu','chuva','gorjeta')) then return false;end if;
 end loop;
 for b in select value from jsonb_each(c) where key in ('book','closed') loop
  if not (b ?& array['month','expenses','count','sales','fees']) or b-array['month','expenses','count','sales','fees']<>'{}'
   or coalesce(b->>'month','')!~'^[0-9]{4}-(0[1-9]|1[012])$' or jsonb_array_length(b->'expenses')>4000 then return false;end if;
  for a in select unnest(array[c->'xp',c->'used',b->'sales',b->'count',b->'fees']) loop
   if jsonb_array_length(a)<>5 or exists(select from jsonb_array_elements(a) n where jsonb_typeof(n)<>'number'
    or n::text!~'^[0-9]{1,12}$' or (a=c->'used' and n::numeric>3)) then return false;end if;
  end loop;
  for e in select value from jsonb_array_elements(b->'expenses') loop
   if e-array['who','bike','day','item','amount']<>'{}' or not moto_private.mx_integer(e->'who',0,4)
    or not moto_private.mx_integer(e->'amount',1,99999999) or not moto_private.mx_integer(e->'day',0,98999999)
    or coalesce(e->>'bike','') not in ('pop','biz','cg150','urban','cub','caloi','r15','xj6','twister','harley','gsx750','ktm450','sahara','africaTwin','r1200gs')
    or coalesce(e->>'item','') not in ('Gasolina','Junta','Vela','Óleo','Bateria','Pneus','Freios','Motor','Suspensão') then return false;end if;
  end loop;
 end loop;
 return true;
exception when others then return false;
end $$;

-- Only a previously saved, due trip can generate a credit. Mask that bike for the
-- personal riding budget, which counts only distance ridden by the player.
alter function moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb) rename to settle_before_carrier;
create function moto_private.settle_maintenance(owner uuid,saved timestamptz,prior jsonb,doc jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 a jsonb:=prior#>'{data,career}'; b jsonb:=doc#>'{data,career}';
 x jsonb:=a->'carrier'; y jsonb:=b->'carrier'; w jsonb; v jsonb; t jsonb; i int; id text;
 clock_ms bigint:=(b#>>'{finance,time}')::bigint; d int:=clock_ms/3600000;
 mon text:=to_char(date '2026-01-01'+d,'YYYY-MM');
 zeros jsonb:='[0,0,0,0,0]'; xp jsonb:=x->'xp'; used jsonb:=x->'used';
 oldbook jsonb:=x->'book'; bill jsonb:=x->'closed'; paid boolean:=(x->>'paid')::boolean;
 lv int; gross bigint; fee bigint; credit bigint:=0; debit bigint:=0; changed boolean:=false;
 clean jsonb:=b-'carrier'; orig jsonb:=a-'carrier'; entry jsonb; n int; added int:=0;
begin
 if not moto_private.carrier_valid(b) then return null;end if;
 if op->>'kind'<>'carrier' then
  if x is distinct from y and (op->>'kind'<>'repossession' or x-'crew' is distinct from y-'crew'
   or not ((x->'crew') @> (y->'crew'))) then return null;end if;
  return moto_private.settle_before_carrier(owner,saved,prior#-'{data,career,carrier}',doc#-'{data,career,carrier}',op,listing);
 end if;
 if y is null or x is not distinct from y or clock_ms is null or (a#>'{finance,time}') is distinct from (b#>'{finance,time}') then return null;end if;
 if x is null then
  if coalesce((a->>'completedFreights')::int,0)<30 or jsonb_array_length(a->'owned')<3
    or y->'crew'<>'[]' or y->'xp'<>zeros or y->'used'<>zeros or (y->>'day')::int<>d
    or y?'closed' or y->>'paid'<>'true' or y->>'auto'<>'false' then return null;end if;
  xp:=zeros;used:=zeros;paid:=true;
 elsif x->'name'<>y->'name' or x->'color'<>y->'color' then return null;
 end if;
 if oldbook is null or oldbook->>'month'<>mon then
  if moto_private.carrier_total(oldbook)>0 then
   if paid then bill:=oldbook;else bill:=jsonb_set(bill,'{expenses}',(bill->'expenses')||(oldbook->'expenses'));end if;
   paid:=false;
  end if;
  oldbook:=jsonb_build_object('month',mon,'sales',zeros,'fees',zeros,'count',zeros,'expenses','[]'::jsonb);
 end if;
 if bill is distinct from y->'closed' then return null;end if;
 if not paid and y->>'paid'='true' then debit:=moto_private.carrier_total(bill);
 elsif paid<>(y->>'paid')::boolean then return null;end if;
 for w in select value from jsonb_array_elements(x->'crew') where value?'trip' loop
  i:=(w->>'who')::int;id:=w->>'bike';t:=w->'trip';
  select value into v from jsonb_array_elements(y->'crew') where value->>'who'=i::text;
  if v=w then continue;end if;
  if v is distinct from w-'trip' or (t->>'due')::bigint>clock_ms then return null;end if;
  lv:=least(5,1+i+(xp->>i)::int/8);
  gross:=(t->>'gross')::bigint;fee:=round(gross*(30+lv*5)/100.0);
  if t->>'event'='gorjeta' then gross:=gross+round(gross*.05);end if;
  credit:=credit+gross-fee;
  xp:=jsonb_set(xp,array[i::text],to_jsonb((xp->>i)::int+1));
  oldbook:=jsonb_set(oldbook,array['sales',i::text],to_jsonb((oldbook#>>array['sales',i::text])::bigint+gross));
  oldbook:=jsonb_set(oldbook,array['fees',i::text],to_jsonb((oldbook#>>array['fees',i::text])::bigint+fee));
  oldbook:=jsonb_set(oldbook,array['count',i::text],to_jsonb((oldbook#>>array['count',i::text])::int+1));
  if abs((b#>>array['garage',id,'km'])::numeric-coalesce((a#>>array['garage',id,'km'])::numeric,0)-(t->>'km')::numeric)>1e-7
   or (b#>array['garage',id])-array['km','maintenance','motor','freios','pneus','forkCondition'] is distinct from
      (a#>array['garage',id])-array['km','maintenance','motor','freios','pneus','forkCondition'] then return null;end if;
  clean:=jsonb_set(clean,'{garage}',(clean->'garage')-id); orig:=jsonb_set(orig,'{garage}',(orig->'garage')-id);
  clean:=jsonb_set(clean,'{tanks}',coalesce(clean->'tanks','{}')-id);orig:=jsonb_set(orig,'{tanks}',coalesce(orig->'tanks','{}')-id);
 end loop;
 for w in select value from jsonb_array_elements(y->'crew') where value?'trip' loop
  if x->'crew' @> jsonb_build_array(w) then continue;end if;
  if not paid or not (x->'crew' @> jsonb_build_array(w-'trip')) then return null;end if;
  i:=(w->>'who')::int;t:=w->'trip';lv:=least(5,1+i+(xp->>i)::int/8);
  if (t->>'gross')::numeric>greatest(17500,((t->>'km')::numeric*250+65)*100)
    or (t->>'due')::bigint<clock_ms+floor((90+180*(t->>'km')::numeric)*(1-.08*(lv-1)))*1000 then return null;end if;
  if not changed and (x->>'day')::int<>d then used:=zeros;end if;
  changed:=true;
  used:=jsonb_set(used,array[i::text],to_jsonb((used->>i)::int+1));
 end loop;
 if xp<>y->'xp' or used<>y->'used' or (y->>'day')::int<>(case when changed or x is null then d else (x->>'day')::int end)
  or (select sum(value::int) from jsonb_array_elements(used))>6 then return null;end if;
 n:=jsonb_array_length(oldbook->'expenses');
 for entry in select value from jsonb_array_elements(y#>'{book,expenses}') with ordinality e(value,idx) where idx>n loop
  added:=added+1;
  if credit=0 or added>40 or (entry->>'day')::int<>d or not exists(select from jsonb_array_elements(x->'crew') z
    where z?'trip' and z->'who'=entry->'who' and z->'bike'=entry->'bike') then return null;end if;
  oldbook:=jsonb_set(oldbook,'{expenses}',(oldbook->'expenses')||entry);
 end loop;
 if oldbook<>y->'book' or abs((b->>'money')::numeric-(a->>'money')::numeric-credit/100.0)>1e-8
  or (a#>>'{finance,bank}')::bigint-(b#>>'{finance,bank}')::bigint<>debit
  or (clean#-'{finance,bank}')-'money' is distinct from (orig#-'{finance,bank}')-'money' then return null;end if;
 return (a->>'money')::numeric+credit/100.0;
end $$;

do $migration$
declare def text; needle text;
begin
 select pg_get_constraintdef(oid) into strict def from pg_constraint
 where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
 needle:='''motocross''::text';
 if strpos(def,needle)=0 then raise exception 'Unexpected career allowlist';end if;
 execute 'alter table public.moto_progress drop constraint valid_snapshot, add constraint valid_snapshot '||
 replace(def,needle,needle||',''carrier''::text');
 def:=pg_get_functiondef('public.moto_valid_data(jsonb)'::regprocedure);
 needle:='if not moto_private.valid_maintenance(c) then return false; end if;';
 if strpos(def,needle)=0 then raise exception 'Unexpected validator';end if;
 execute replace(def,needle,needle||' if not moto_private.carrier_valid(c) then return false; end if;');
 def:=pg_get_functiondef('public.moto_commit(uuid,uuid,bigint,uuid,jsonb,jsonb,boolean)'::regprocedure);
 needle:=' if p_operation is null';
 if strpos(def,needle)=0 then raise exception 'Unexpected commit';end if;
 execute replace(def,needle,$commit$
 if p_document#>'{data,career,carrier}' is null and head.document#>'{data,career,carrier}' is not null and kind<>'carrier' then
  p_document:=jsonb_set(p_document,'{data,career,carrier}',head.document#>'{data,career,carrier}');
 end if;
 if p_operation is null$commit$);
 def:=pg_get_functiondef('public.moto_replace_progress(uuid,uuid,bigint,jsonb)'::regprocedure);
 needle:='return query select * from public.moto_replace_before_sunday';
 if strpos(def,needle)=0 then raise exception 'Unexpected replace';end if;
 execute replace(def,needle,$replace$
 if p_document#>'{data,career,carrier}' is null and prior#>'{data,career,carrier}' is not null then
  p_document:=jsonb_set(p_document,'{data,career,carrier}',prior#>'{data,career,carrier}');
 end if;
 if p_document#>'{data,career,carrier}' is distinct from prior#>'{data,career,carrier}' then
  raise exception 'Transportadora divergente.' using errcode='23514';
 end if;
 return query select * from public.moto_replace_before_sunday$replace$);
end $migration$;
revoke all on all functions in schema moto_private from public,anon,authenticated;
commit;
