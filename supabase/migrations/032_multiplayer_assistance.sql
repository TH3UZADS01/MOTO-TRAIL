-- Apply after 031. The room server is the only issuer. Existing clients and
-- ordinary battery checkpoints continue through the 031 validator.
begin;

create table moto_private.battery_assists(
 transfer uuid not null,
 owner_id uuid not null references auth.users(id) on delete cascade,
 bike text not null,
 role text not null check(role in ('receive','donate')),
 issued_at timestamptz not null default clock_timestamp(),
 consumed_at timestamptz,
 primary key(transfer,owner_id),
 unique(transfer,role)
);
alter table moto_private.battery_assists enable row level security;
revoke all on moto_private.battery_assists from public,anon,authenticated;
create index battery_assists_recipient on moto_private.battery_assists(owner_id,issued_at desc) where role='receive';

create function public.moto_register_battery_assist(p_transfer uuid,p_moves jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare move jsonb; owner uuid; side text; model text; count_m integer; charge numeric;
begin
 if p_transfer is null or jsonb_typeof(p_moves) is distinct from 'array' then return false; end if;
 count_m:=jsonb_array_length(p_moves);
 if count_m not between 1 and 2 then return false; end if;
 if exists(select 1 from moto_private.battery_assists where transfer=p_transfer) then
  return (select jsonb_agg(jsonb_build_object('user',owner_id,'bike',bike,'role',role) order by role)
   from moto_private.battery_assists where transfer=p_transfer)
   =(select jsonb_agg(value order by value->>'role') from jsonb_array_elements(p_moves));
 end if;
 -- Order the identity locks to serialize cooldown checks across rooms.
 perform 1 from auth.users where id in (select (x->>'user')::uuid from jsonb_array_elements(p_moves) x)
 order by id for update;
 for move in select value from jsonb_array_elements(p_moves) loop
  owner:=(move->>'user')::uuid; side:=move->>'role'; model:=move->>'bike';
  if side not in ('receive','donate') or not exists(select 1 from public.moto_progress p
   where p.owner_id=owner and p.document#>'{data,career,owned}'?model) then return false; end if;
  select coalesce((p.document#>>array['data','career','garage',model,'maintenance','batteryCharge'])::numeric,100)
   into charge from public.moto_progress p where p.owner_id=owner;
  if side='receive' and charge>=15 or side='donate' and charge<=40 then return false; end if;
  if side='receive' and exists(select 1 from moto_private.battery_assists
    where owner_id=owner and role='receive' and issued_at>clock_timestamp()-interval '2 minutes')
   then return false; end if;
 end loop;
 delete from moto_private.battery_assists where issued_at<clock_timestamp()-interval '7 days';
 insert into moto_private.battery_assists(transfer,owner_id,bike,role)
 select p_transfer,(x->>'user')::uuid,x->>'bike',x->>'role' from jsonb_array_elements(p_moves) x;
 return true;
end $$;
revoke all on function public.moto_register_battery_assist(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.moto_register_battery_assist(uuid,jsonb) to service_role;

do $patch$
declare definition text;
begin
 select pg_get_constraintdef(oid) into strict definition from pg_constraint
 where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
 if strpos(definition,'''career''::text, ''settings''::text')=0 then raise exception 'Snapshot inesperado'; end if;
 alter table public.moto_progress drop constraint valid_snapshot;
 execute 'alter table public.moto_progress add constraint valid_snapshot '||
 replace(definition,'''career''::text, ''settings''::text','''career''::text, ''batteryAssists''::text, ''settings''::text');
end $patch$;

alter table public.moto_progress add constraint bounded_battery_assist_ids check (
 not ((document->'data')?'batteryAssists') or case
  when jsonb_typeof(document#>'{data,batteryAssists}')='array'
   then jsonb_array_length(document#>'{data,batteryAssists}')<=32
  else false end);

alter function moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb)
 rename to settle_before_assistance;

create function moto_private.settle_maintenance(owner uuid,saved timestamptz,prior jsonb,doc jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql security invoker set search_path='' as $$
declare grant_row moto_private.battery_assists; receipt text:=op->>'assist';
 book jsonb; current_charge numeric; target_charge numeric; result numeric;
 path text[]; before_ids jsonb:=coalesce(prior#>'{data,batteryAssists}','[]');
 ids jsonb:=coalesce(doc#>'{data,batteryAssists}','[]');
begin
 if receipt is not null then
  if op->>'kind'<>'checkpoint' or receipt !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return null; end if;
  if jsonb_array_length(before_ids)>=32 then before_ids:=before_ids-0; end if;
  if ids is distinct from before_ids||to_jsonb(receipt) then return null; end if;
  select * into grant_row from moto_private.battery_assists g where g.transfer=receipt::uuid
   and g.owner_id=owner and g.consumed_at is null and g.issued_at>clock_timestamp()-interval '7 days'
   for update;
  if not found then return null; end if;
  if not (prior#>'{data,career,owned}'?grant_row.bike) then return null; end if;
  path:=array['data','career','garage',grant_row.bike,'maintenance'];
  book:=coalesce(prior#>path,moto_private.fresh(grant_row.bike));
  current_charge:=(book->>'batteryCharge')::numeric;
  if grant_row.role='receive' then
   if current_charge>=15 then return null; end if;
   target_charge:=least(25,(book->>'batteryHealth')::numeric);
  else
   if current_charge<=40 then return null; end if;
   target_charge:=current_charge-5;
  end if;
  if abs((doc#>>(path||'batteryCharge'::text))::numeric-target_charge)>1e-8
   or (doc#>>(path||'batteryCharge'::text)) is null then return null; end if;
  -- Validate health, history and every other field through the normal 031
  -- checkpoint. Only the specific battery delta comes from the room receipt.
  prior:=jsonb_set(prior,path,book||jsonb_build_object('batteryCharge',
   (doc#>>(path||'batteryCharge'::text))::numeric));
 end if;
 result:=moto_private.settle_before_assistance(owner,saved,prior #- '{data,batteryAssists}',
  doc #- '{data,batteryAssists}',op-'assist',listing);
 if result is not null and receipt is not null then
  update moto_private.battery_assists set consumed_at=clock_timestamp()
   where transfer=grant_row.transfer and owner_id=owner;
 end if;
 return result;
end $$;
revoke all on function moto_private.settle_maintenance(uuid,timestamptz,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
