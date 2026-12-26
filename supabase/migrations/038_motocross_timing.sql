begin;

create or replace function public.moto_motocross_version() returns int
language sql immutable set search_path='' as $$select 2$$;

-- Keep the Solo calculation in step with motocross-results.mjs.
create or replace function moto_private.mx_regional(day int,ms int) returns jsonb
language sql immutable set search_path='' as $$
 with riders as (
  select name, base*1000+((day::bigint*37+i*173+day%19*i*43)%601-300)*10 as time
  from (values (0,'Caio Barreto',114),(1,'Luana Reis',119),(2,'Davi Santana',126),
   (3,'Bia Marques',135),(4,'Pedro Nunes',145),(5,'Rafaela Lima',158)) r(i,name,base)
 )
 select jsonb_build_object(
  'rank',case when ms is null then 0 else 1+(select count(*) from riders where time<=ms) end,
  'winner',case when ms<(select min(time) from riders)
   then jsonb_build_object('day',day,'name','Você','ms',ms)
   else (select jsonb_build_object('day',day,'name',name,'ms',time) from riders order by time,name limit 1) end
 );
$$;

-- The ranking in an online receipt was already settled by the room.
-- Accept receipts earned against either timetable during deployment.
do $migration$
declare
 def text:=pg_get_functiondef('moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)'::regprocedure);
 rank_guard text:='if not found or receipt.rank<rank then return null;end if;';
 payout_guard text:='if delta>maximum then return null;end if;';
begin
 if strpos(def,rank_guard)>0 and strpos(def,payout_guard)>0 then
  execute replace(replace(def,rank_guard,'if not found then return null;end if;'),payout_guard,'');
 elsif strpos(def,rank_guard)>0 or strpos(def,payout_guard)>0 or strpos(def,'case receipt.rank when 0 then 0')=0 then
  raise exception 'Unexpected motocross settlement. Check migration 037.';
 end if;
end $migration$;

commit;
