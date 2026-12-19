-- Apply after 020. A missing driver record is an existing category A license.
begin;
do $migration$
begin
 execute replace(pg_get_functiondef('public.moto_valid_finance(jsonb)'::regprocedure),
   'FUNCTION public.moto_valid_finance(', 'FUNCTION public.moto_finance_before_driver(');
end $migration$;
revoke all on function public.moto_finance_before_driver(jsonb) from public,anon;
grant execute on function public.moto_finance_before_driver(jsonb) to authenticated;
create or replace function public.moto_valid_finance(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare d jsonb:=c#>'{finance,driver}';
begin
 if d is not null and (jsonb_typeof(d)='object' and d-array['issued','points','until']='{}'
  and jsonb_typeof(d->'issued')='number' and d->>'issued'~'^(-1|[0-9]{1,8})$'
  and jsonb_typeof(d->'points')='number' and d->>'points'~'^[0-9]{1,2}$' and (d->>'points')::int<=46
  and jsonb_typeof(d->'until')='number' and d->>'until'~'^[0-9]{1,8}$'
  and ((d->>'points')::int>=40)=((d->>'until')::int>0)
  and (d->>'issued'<>'-1' or d->>'points'='0')) is not true then return false;end if;
 return public.moto_finance_before_driver(c #- '{finance,driver}');
exception when data_exception then return false;
end $$;

alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_before_driver;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 old_driver jsonb:=previous#>'{career,finance,driver}';
 new_driver jsonb:=proposed#>'{career,finance,driver}';
 expected jsonb:=old_driver;
 issued int:=coalesce((old_driver->>'issued')::int,0);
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
  expected:=jsonb_build_object('issued',issued,'points',0,'until',0);
  op:='{"kind":"checkpoint"}';
 elsif op->>'kind'='speeding' and issued>=0 and expiry<=d then
  points:=case when expiry>0 then 0 else coalesce((old_driver->>'points')::int,0) end;
  points:=points+case when ((ticket->>'speed')::int-5)*10<=(ticket->>'limit')::int*12 then 3
                       when ((ticket->>'speed')::int-5)*10<=(ticket->>'limit')::int*15 then 5 else 7 end;
  expected:=jsonb_build_object('issued',issued,'points',points,'until',
    case when points>=40 then (ticket->>'time')::bigint/3600000+7 else 0 end);
 end if;
 if expected is distinct from new_driver then return null;end if;
 return moto_private.settled_before_driver(previous #- '{career,finance,driver}',
   proposed #- '{career,finance,driver}',op,listing);
end $$;
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
