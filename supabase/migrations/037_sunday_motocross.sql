begin;

create function public.moto_motocross_version() returns int
language sql immutable set search_path='' as $$select 1$$;
revoke all on function public.moto_motocross_version() from public,anon;
grant execute on function public.moto_motocross_version() to authenticated;

create function moto_private.mx_integer(n jsonb,low bigint,high bigint) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(n)='number' and n::text~'^[0-9]{1,9}$'
  then n::bigint between low and high else false end;
$$;
create function moto_private.mx_sunday(day jsonb) returns boolean
language sql immutable set search_path='' as $$
 select case when moto_private.mx_integer(day,0,98999999) then day::bigint%7=3 else false end;
$$;
create function moto_private.mx_valid(m jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare e jsonb:=m->'entry'; w jsonb:=m->'winner';
begin
 if m is null then return true; end if;
 if jsonb_typeof(m)<>'object' or m='{}' or m-array['soloDay','onlineDay','entry','trophy','winner']<>'{}'
  or (m?'soloDay' and not moto_private.mx_sunday(m->'soloDay'))
  or (m?'onlineDay' and not moto_private.mx_sunday(m->'onlineDay'))
  or (m?'trophy' and m->'trophy'<>'true') then return false;end if;
 if e is not null then
  if jsonb_typeof(e)<>'object' or e-array['day','ms','room','key']<>'{}'
   or not moto_private.mx_sunday(e->'day')
   or (e?'ms' and not moto_private.mx_integer(e->'ms',95000,1200000)) then return false;end if;
  if e?'room' then
   if e->'day' is distinct from m->'onlineDay' or coalesce(e->>'room','')!~'^[0-9a-f]{32}$'
    or coalesce(e->>'key','')!~'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false;end if;
  elsif e?'key' or e->'day' is distinct from m->'soloDay' then return false;end if;
 end if;
 if w is not null and (jsonb_typeof(w)<>'object' or w-array['day','name','ms']<>'{}'
  or not moto_private.mx_sunday(w->'day') or w->'day' is distinct from m->'soloDay'
  or jsonb_typeof(w->'name') is distinct from 'string' or length(trim(w->>'name')) not between 1 and 24
  or not moto_private.mx_integer(w->'ms',95000,1200000)) then return false;end if;
 return true;
end $$;

-- Same regional times and tie order as motocross-results.mjs. A room can
-- only lower the payout compared with the regional field.
create function moto_private.mx_regional(day int,ms int) returns jsonb
language sql immutable set search_path='' as $$
 with riders as (
  select name, base*1000+((day::bigint*37+i*173+day%19*i*43)%601-300)*10 as time
  from (values (0,'Caio Barreto',174),(1,'Luana Reis',186),(2,'Davi Santana',197),
   (3,'Bia Marques',209),(4,'Pedro Nunes',222),(5,'Rafaela Lima',238)) r(i,name,base)
 )
 select jsonb_build_object(
  'rank',case when ms is null then 0 else 1+(select count(*) from riders where time<=ms) end,
  'winner',case when ms<(select min(time) from riders)
   then jsonb_build_object('day',day,'name','Você','ms',ms)
   else (select jsonb_build_object('day',day,'name',name,'ms',time) from riders order by time,name limit 1) end
 );
$$;

create table moto_private.motocross_results(
 claim uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 room text not null,
 day int not null,
 ms int,
 rank int not null check(rank between 0 and 22),
 consumed boolean not null default false
);
alter table moto_private.motocross_results enable row level security;
revoke all on moto_private.motocross_results from public,anon,authenticated;

create function public.moto_register_motocross_result(p_claim uuid,p_owner uuid,p_room text,p_day int,p_ms int,p_rank int)
returns boolean language plpgsql security definer set search_path='' as $$
declare entry jsonb;
begin
 if p_claim is null or p_owner is null or coalesce(p_room,'')!~'^[0-9a-f]{32}$'
  or not moto_private.mx_sunday(to_jsonb(p_day)) or p_day>=floor((extract(epoch from clock_timestamp())*1000+2800000)/3600000)
  or p_rank is null or p_rank not between 0 and 22 or (p_rank=0) is distinct from (p_ms is null)
  or (p_ms is not null and p_ms not between 95000 and 1200000) then return false;end if;
 if exists(select from moto_private.motocross_results where claim=p_claim) then
  return exists(select from moto_private.motocross_results where claim=p_claim and owner_id=p_owner
   and room=p_room and day=p_day and ms is not distinct from p_ms and rank=p_rank);
 end if;
 select document#>'{data,career,motocross,entry}' into entry from public.moto_progress where owner_id=p_owner;
 if entry->>'key' is distinct from p_claim::text or entry->>'room' is distinct from p_room or
  (entry->>'day')::int is distinct from p_day then return false;end if;
 insert into moto_private.motocross_results(claim,owner_id,room,day,ms,rank)
 values(p_claim,p_owner,p_room,p_day,p_ms,p_rank)
 on conflict(claim) do nothing;
 return exists(select from moto_private.motocross_results where claim=p_claim and owner_id=p_owner
  and room=p_room and day=p_day and ms is not distinct from p_ms and rank=p_rank);
end $$;
revoke all on function public.moto_register_motocross_result(uuid,uuid,text,int,int,int) from public,anon,authenticated;
grant execute on function public.moto_register_motocross_result(uuid,uuid,text,int,int,int) to service_role;

alter function moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb) rename to settle_before_motocross;
create function moto_private.settle_maintenance(owner uuid,saved timestamptz,prior jsonb,doc jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 a jsonb:=prior#>'{data,career,motocross}'; b jsonb:=doc#>'{data,career,motocross}';
 old_entry jsonb:=a->'entry'; next_entry jsonb:=b->'entry';
 kind text:=op->>'kind'; race_day int; field text;
 expected jsonb; regional jsonb; rank int; maximum int; delta numeric;
 receipt moto_private.motocross_results;
 old_money numeric:=(prior#>>'{data,career,money}')::numeric;
 solo_day int:=coalesce(floor((doc#>>'{data,career,finance,time}')::numeric/3600000),0);
 online_day int:=floor((extract(epoch from clock_timestamp())*1000+2800000)/3600000);
begin
 if not moto_private.mx_valid(b) then return null; end if;
 if a is not distinct from b then
  if kind in ('motocross_enter','motocross_lap','motocross_finish') then return null;end if;
  return moto_private.settle_before_motocross(owner,saved,prior#-'{data,career,motocross}',doc#-'{data,career,motocross}',op,listing);
 end if;
 if kind='motocross_enter' then
  if old_entry is not null or next_entry is null or next_entry?'ms' then return null;end if;
  race_day:=(next_entry->>'day')::int;
  field:=case when next_entry?'room' then 'onlineDay' else 'soloDay' end;
  if race_day<=coalesce((a->>field)::int,-1) or
   (field='onlineDay' and race_day>online_day) or (field='soloDay' and race_day<>solo_day) then return null;end if;
  expected:=coalesce(a,'{}')||jsonb_build_object(field,race_day,'entry',next_entry);
  if field='soloDay' then expected:=expected-'winner';end if;
  delta:=case when a?'soloDay' or a?'onlineDay' then -50 else 0 end;
 elsif kind='motocross_lap' then
  if old_entry is null or next_entry is null or not next_entry?'ms' or
   (next_entry->>'ms')::int>=coalesce((old_entry->>'ms')::int,1200001) then return null;end if;
  expected:=jsonb_set(a,'{entry,ms}',next_entry->'ms');
  delta:=0;
 elsif kind='motocross_finish' then
  if old_entry is null or next_entry is not null then return null;end if;
  race_day:=(old_entry->>'day')::int;
  if race_day>=(case when old_entry?'room' then online_day else solo_day end) then return null;end if;
  regional:=moto_private.mx_regional(race_day,(old_entry->>'ms')::int);
  rank:=(regional->>'rank')::int;
  maximum:=case rank when 0 then 0 when 1 then 800 when 2 then 400 when 3 then 200 else 50 end;
  expected:=a-'entry';
  if old_entry?'room' then
   select * into receipt from moto_private.motocross_results
    where claim=(old_entry->>'key')::uuid and owner_id=owner and room=old_entry->>'room' and day=race_day
     and ms is not distinct from (old_entry->>'ms')::int and not consumed for update;
   if not found or receipt.rank<rank then return null;end if;
   delta:=case receipt.rank when 0 then 0 when 1 then 800 when 2 then 400 when 3 then 200 else 50 end;
   if delta>maximum then return null;end if;
  else
   delta:=maximum;
   expected:=expected||jsonb_build_object('winner',regional->'winner');
  end if;
  if delta=800 then expected:=expected||'{"trophy":true}';end if;
 else return null;end if;
 if b is distinct from expected or old_money+delta<0 or abs((doc#>>'{data,career,money}')::numeric-old_money-delta)>1e-8 then return null;end if;
 if receipt.claim is not null then update moto_private.motocross_results set consumed=true where claim=receipt.claim;end if;
 return moto_private.settle_before_motocross(owner,saved,prior#-'{data,career,motocross}',
  jsonb_set(doc#-'{data,career,motocross}','{data,career,money}',to_jsonb(old_money)),'{"kind":"checkpoint"}',null)+delta;
end $$;

do $migration$
declare def text; needle text;
begin
 select pg_get_constraintdef(oid) into strict def from pg_constraint
 where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
 needle:='''completedTrips''::text';
 if strpos(def,needle)=0 then raise exception 'Unexpected career allowlist';end if;
 execute 'alter table public.moto_progress drop constraint valid_snapshot, add constraint valid_snapshot '||
 replace(def,needle,needle||',''motocross''::text');

 def:=pg_get_functiondef('public.moto_valid_data(jsonb)'::regprocedure);
 needle:='if not moto_private.valid_maintenance(c) then return false; end if;';
 if strpos(def,needle)=0 then raise exception 'Unexpected data validator';end if;
 execute replace(def,needle,needle||E'\n if not moto_private.mx_valid(d#>''{career,motocross}'') then return false; end if;');

 -- Older clients omit the new projection. Keep the accepted record before
 -- checking receipts, preference updates or explicit save replacement.
 def:=pg_get_functiondef('public.moto_commit(uuid,uuid,bigint,uuid,jsonb,jsonb,boolean)'::regprocedure);
 needle:=' if p_operation is null';
 if strpos(def,needle)=0 then raise exception 'Unexpected commit validator';end if;
 execute replace(def,needle,$commit$
 if p_document#>'{data,career,motocross}' is null and head.document#>'{data,career,motocross}' is not null
  and kind not in ('motocross_enter','motocross_lap','motocross_finish') then
  p_document:=jsonb_set(p_document,'{data,career,motocross}',head.document#>'{data,career,motocross}');
 end if;
 if p_operation is null$commit$);

 def:=pg_get_functiondef('public.moto_replace_progress(uuid,uuid,bigint,jsonb)'::regprocedure);
 needle:='return query select * from public.moto_replace_before_sunday';
 if strpos(def,needle)=0 then raise exception 'Unexpected replacement validator';end if;
 execute replace(def,needle,$replace$
 if p_document#>'{data,career,motocross}' is null and prior#>'{data,career,motocross}' is not null then
  p_document:=jsonb_set(p_document,'{data,career,motocross}',prior#>'{data,career,motocross}');
 end if;
 if p_document#>'{data,career,motocross}' is distinct from prior#>'{data,career,motocross}' then
  raise exception 'Resultado do motocross divergente. Recupere pelo histórico.' using errcode='23514';
 end if;
 return query select * from public.moto_replace_before_sunday$replace$);
end $migration$;
revoke all on all functions in schema moto_private from public,anon,authenticated;
commit;
