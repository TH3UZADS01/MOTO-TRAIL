-- Apply after 021. Existing radar tickets remain valid without a violation field.
begin;
create or replace function public.moto_finance_before_driver(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 tickets jsonb:=c#>'{finance,tickets}';
 t jsonb;
 last_time bigint:=1000000000000000;
begin
 if tickets is not null then
  if jsonb_typeof(tickets)<>'array' or jsonb_array_length(tickets)=0 then return false;end if;
  for t in select value from jsonb_array_elements(tickets) loop
   if not (jsonb_typeof(t)='object' and t-array['time','road','bike','limit','speed','mobile','paid','violation']='{}'
    and jsonb_typeof(t->'time')='number' and t->>'time'~'^[0-9]{1,15}$' and (t->>'time')::bigint<last_time
    and jsonb_typeof(t->'road')='string' and length(t->>'road') between 1 and 100
    and t->>'bike' in ('gsx750','twister','africaTwin','r1200gs','pop','cub','urban','cg150','sahara','ktm450','harley')
    and jsonb_typeof(t->'mobile')='boolean' and t->'limit' in ('40','60','80','100')
    and jsonb_typeof(t->'speed')='number' and t->>'speed'~'^[0-9]{1,3}$'
    and (not (t?'violation') or t->>'violation' in ('patrol','wheelie','escape','suspended','outside'))
    and (coalesce(t->>'violation','patrol')<>'patrol' or (t->>'speed')::int>(t->>'limit')::int+5)
    and (not (t?'paid') or t->'paid' in ('8000','10000','16000','20000','36000','45000','35000','28000','150000','120000','200000','160000','9600','12000'))
   ) is true then return false;end if;
   last_time:=(t->>'time')::bigint;
  end loop;
 end if;
 return public.moto_finance_before_tickets(c #- '{finance,tickets}');
exception when data_exception then return false;
end $$;

create or replace function public.moto_valid_finance(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare d jsonb:=c#>'{finance,driver}';
begin
 if d is not null and (jsonb_typeof(d)='object' and d-array['issued','points','until','passed']='{}'
  and (not (d?'passed') or (d->'passed'='true' and d->>'issued'<>'-1'))
  and jsonb_typeof(d->'issued')='number' and d->>'issued'~'^(-1|[0-9]{1,8})$'
  and jsonb_typeof(d->'points')='number' and d->>'points'~'^[0-9]{1,2}$' and (d->>'points')::int<=49
  and jsonb_typeof(d->'until')='number' and d->>'until'~'^[0-9]{1,8}$'
  and ((d->>'points')::int>=40)=((d->>'until')::int>0)
  and (d->>'issued'<>'-1' or d->>'points'='0')) is not true then return false;end if;
 return public.moto_finance_before_driver(c #- '{finance,driver}');
exception when data_exception then return false;
end $$;

create or replace function moto_private.settled_before_driver(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 prior jsonb:=coalesce(previous#>'{career,finance,tickets}','[]');
 tickets jsonb:=coalesce(proposed#>'{career,finance,tickets}','[]');
 t jsonb;
 expected jsonb;
 cost int;
 cents bigint;
 clock_ms bigint:=(proposed#>>'{career,finance,time}')::bigint;
begin
 if op->>'kind' in ('speeding','finePayment') then
  if not public.moto_valid_finance(proposed->'career') or clock_ms is null then return null;end if;
  if op->>'kind'='speeding' then
   t:=tickets->0;
   if t is null or t?'paid' or (tickets-0)<>prior
    or not ((previous#>'{career,owned}')?(t->>'bike'))
    or (t->>'time')::bigint not between clock_ms and clock_ms+21000 then return null;end if;
  else
   select value into t from jsonb_array_elements(prior) where value->>'time'=op->>'field';
   if t is null or t?'paid' then return null;end if;
   cost:=case when t->>'violation'='escape' then 150000
              when t->>'violation'='outside' then 12000
              when t->>'violation'='suspended' then 200000
              when t->>'violation'='wheelie' then 35000
              when ((t->>'speed')::int-5)*10<=(t->>'limit')::int*12 then 10000
              when ((t->>'speed')::int-5)*10<=(t->>'limit')::int*15 then 20000 else 45000 end;
   if clock_ms/3600000 < (t->>'time')::bigint/3600000+14 then cost:=cost*8/10;end if;
   cents:=(previous#>>'{career,finance,bank}')::bigint-cost;
   if cents is null or cents<0 then return null;end if;
   select jsonb_agg(item order by n) into expected from (
    select item,n,count(*) filter(where item?'paid') over(order by n) as receipts from (
     select case when v=t then v||jsonb_build_object('paid',cost) else v end item,n
     from jsonb_array_elements(prior) with ordinality as entries(v,n)
    ) changed
   ) ranked where not (item?'paid') or receipts<=20;
   if tickets is distinct from expected then return null;end if;
   previous:=jsonb_set(previous,'{career,finance,bank}',to_jsonb(cents));
  end if;
  op:='{"kind":"checkpoint"}';
 elsif prior is distinct from tickets then return null;
 end if;
 return moto_private.settled_before_tickets(previous #- '{career,finance,tickets}',
   proposed #- '{career,finance,tickets}',op,listing);
end $$;
create or replace function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 old_driver jsonb:=previous#>'{career,finance,driver}';
 new_driver jsonb:=proposed#>'{career,finance,driver}';
 expected jsonb:=old_driver;
 -- Only an approval on the new course grants a license. Preserve old snapshots.
 issued int:=case when old_driver->'passed'='true' then (old_driver->>'issued')::int else -1 end;
 expiry int:=coalesce((old_driver->>'until')::int,0);
 d int:=(proposed#>>'{career,finance,time}')::bigint/3600000;
 ticket jsonb:=proposed#>'{career,finance,tickets,0}';
 points int;
 balance numeric;
begin
 if op->>'kind'='license' then
  if d is null then return null;end if;
  if issued=-1 then
   balance:=(previous#>>'{career,money}')::numeric-800;
   if balance<0 then return null;end if;
   previous:=jsonb_set(previous,'{career,money}',to_jsonb(balance));
   issued:=d;
  elsif expiry<=d then return null;
  end if;
  expected:=jsonb_build_object('issued',issued,'points',0,'until',0,'passed',true);
  op:='{"kind":"checkpoint"}';
 elsif op->>'kind'='speeding' and ticket->>'violation'='suspended' then
  if expiry<=d or issued<0 then return null;end if;
 elsif op->>'kind'='speeding' and issued>=0 and expiry<=d then
  points:=case when expiry>0 then 0 else coalesce((old_driver->>'points')::int,0) end;
  points:=points+case when ticket->>'violation'='escape' then 10
                       when ticket->>'violation'='outside' then 4
                       when ticket->>'violation'='wheelie' then 7
                       when ((ticket->>'speed')::int-5)*10<=(ticket->>'limit')::int*12 then 3
                       when ((ticket->>'speed')::int-5)*10<=(ticket->>'limit')::int*15 then 5 else 7 end;
  expected:=jsonb_build_object('issued',issued,'passed',true,'points',points,'until',
    case when points>=40 then (ticket->>'time')::bigint/3600000+7 else 0 end);
 end if;
 if expected is distinct from new_driver then return null;end if;
 return moto_private.settled_before_driver(previous #- '{career,finance,driver}',
   proposed #- '{career,finance,driver}',op,listing);
end $$;
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
