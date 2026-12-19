-- Apply after 019. Existing accounts do not need a data migration.
begin;
-- Keep the function OID used by the valid_snapshot constraint.
do $migration$
begin
 execute replace(pg_get_functiondef('public.moto_valid_finance(jsonb)'::regprocedure),
   'FUNCTION public.moto_valid_finance(', 'FUNCTION public.moto_finance_before_tickets(');
end $migration$;
revoke all on function public.moto_finance_before_tickets(jsonb) from public,anon;
grant execute on function public.moto_finance_before_tickets(jsonb) to authenticated;
create or replace function public.moto_valid_finance(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 tickets jsonb:=c#>'{finance,tickets}';
 t jsonb;
 last_time bigint:=1000000000000000;
begin
 if tickets is not null then
  if jsonb_typeof(tickets)<>'array' or jsonb_array_length(tickets)=0 then return false;end if;
  for t in select value from jsonb_array_elements(tickets) loop
   if not (jsonb_typeof(t)='object' and t-array['time','road','bike','limit','speed','mobile','paid']='{}'
    and jsonb_typeof(t->'time')='number' and t->>'time'~'^[0-9]{1,15}$' and (t->>'time')::bigint<last_time
    and jsonb_typeof(t->'road')='string' and length(t->>'road') between 1 and 100
    and t->>'bike' in ('gsx750','twister','africaTwin','r1200gs','pop','cub','urban','cg150','sahara','ktm450','harley')
    and jsonb_typeof(t->'mobile')='boolean' and t->'limit' in ('40','60','80','100')
    and jsonb_typeof(t->'speed')='number' and t->>'speed'~'^[0-9]{2,3}$'
    and (t->>'speed')::int>(t->>'limit')::int+5
    and (not (t?'paid') or t->'paid' in ('8000','10000','16000','20000','36000','45000'))
   ) is true then return false;end if;
   last_time:=(t->>'time')::bigint;
  end loop;
 end if;
 return public.moto_finance_before_tickets(c #- '{finance,tickets}');
exception when data_exception then return false;
end $$;

alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_before_tickets;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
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
   cost:=case when ((t->>'speed')::int-5)*10<=(t->>'limit')::int*12 then 10000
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
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
