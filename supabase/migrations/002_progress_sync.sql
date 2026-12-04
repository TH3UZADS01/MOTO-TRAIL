begin;
alter table public.moto_progress add column cloud_revision bigint not null default 1,
  add column saved_at timestamptz;
update public.moto_progress set saved_at=linked_at;
alter table public.moto_progress alter column saved_at set default now(),
  alter column saved_at set not null;

create table public.moto_progress_history (
 owner_id uuid references auth.users(id) on delete cascade,
 cloud_revision bigint not null, saved_at timestamptz not null, document jsonb not null,
 primary key(owner_id,cloud_revision)
);
alter table public.moto_progress_history enable row level security;
revoke all on public.moto_progress_history from public, anon, authenticated;
insert into public.moto_progress_history select owner_id,cloud_revision,saved_at,document from public.moto_progress;

alter table public.moto_progress drop constraint valid_snapshot;
alter table public.moto_progress add constraint valid_snapshot check ((
    jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 262144
    and document - array['version','progressId','updatedAt','revision','data'] = '{}'::jsonb
    and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'updatedAt') = 'string'
    and (document->>'updatedAt')::timestamptz is not null
    and jsonb_typeof(document->'revision') = 'number'
    and (document->>'revision') ~ '^[0-9]{1,16}$'
    and jsonb_typeof(document->'data') = 'object'
    and (document->'data') - array['career','settings','colors','dirt','explored','caramelos','soloPosition','nickname'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career}') = 'object'
    and (document#>'{data,career}') - array['money','owned','garage','pet','cubUnlocked','tanks','completedTrips','completedFreights','expedition','market'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career,money}') = 'number'
    and (document#>>'{data,career,money}')::numeric between 0 and 9007199254740991
    and jsonb_typeof(document#>'{data,career,garage}') = 'object'
    and jsonb_array_length(document#>'{data,career,owned}') between 1 and 10
    and (document#>'{data,career,owned}') <@ '["gsx750","twister","africaTwin","r1200gs","pop","cub","urban","caloi","cg150","sahara"]'::jsonb
  ) is true);
alter table public.moto_progress add constraint freight_stat_valid check (
 octet_length(document::text)<=262144 and
 (document#>'{data,career,completedFreights}' is null or
 (jsonb_typeof(document#>'{data,career,completedFreights}')='number' and
  (document#>>'{data,career,completedFreights}') ~ '^[0-9]{1,15}$')));

create function public.moto_valid_data(d jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 c jsonb:=d->'career'; gear jsonb; coord text; position jsonb:=d->'soloPosition'; v text; field text;
 tanks jsonb:='{"gsx750":17,"twister":14.1,"africaTwin":18.8,"r1200gs":20,"pop":4.2,"cub":3.7,"urban":3,"caloi":2.7,"cg150":14,"sahara":13.8}';
begin
 if jsonb_typeof(d->'explored') is distinct from 'array' or jsonb_typeof(d->'colors') is distinct from 'object'
 or jsonb_typeof(d->'dirt') is distinct from 'object' or jsonb_typeof(d#>'{caramelos,found}') is distinct from 'array'
 or jsonb_typeof(d#>'{caramelos,discovered}') is distinct from 'array' then return false; end if;
 if (c?'tanks' and jsonb_typeof(c->'tanks')<>'object') or (d?'settings' and jsonb_typeof(d->'settings')<>'object')
 or (d?'nickname' and (jsonb_typeof(d->'nickname')<>'string' or length(d->>'nickname')>20)) then return false; end if;
 if jsonb_array_length(c->'owned')<>(select count(distinct id) from jsonb_array_elements_text(c->'owned') id) then return false; end if;
 if c?'completedTrips' and (jsonb_typeof(c->'completedTrips')<>'array' or
  not (c->'completedTrips' <@ '["vila","interior","travessia"]'::jsonb)) then return false; end if;
 for v,gear in select * from jsonb_each(c->'tanks') loop
  if not (tanks?v) or jsonb_typeof(gear)<>'number' or (gear::text)::numeric not between 0 and (tanks->>v)::numeric then return false; end if;
 end loop;
 for v,gear in select * from jsonb_each(c->'garage') loop
  if not (tanks?v) or jsonb_typeof(gear)<>'object' then return false; end if;
  foreach field in array array['motor','freios','pneus','forkCondition'] loop
   if gear?field and (jsonb_typeof(gear->field)<>'number' or (gear->>field)::numeric not between 0 and 100) then return false; end if;
  end loop;
  if gear?'km' and (jsonb_typeof(gear->'km')<>'number' or (gear->>'km')::numeric<0) then return false; end if;
 end loop;
 if position is not null then
  if jsonb_typeof(position)<>'object' or not coalesce(tanks ? (position->>'id'),false) or
   position-array['id','bx','by','bz','bh','x','y','z','side','walking','engineRunning']<>'{}'::jsonb then return false; end if;
  foreach coord in array array['bx','bz','x','z'] loop
   if jsonb_typeof(position->coord) is distinct from 'number' or abs((position->>coord)::numeric)>=39970 then return false; end if;
  end loop;
 end if;
 return true;
end $$;
alter table public.moto_progress add constraint valid_progress_data check(public.moto_valid_data(document->'data')) not valid;

create function public.save_moto_progress(p_owner uuid,p_expected bigint,p_document jsonb,p_preferences_only boolean)
returns setof public.moto_progress
language plpgsql security definer set search_path='' as $$
declare head public.moto_progress;
begin
 if auth.uid() is null or p_owner is distinct from auth.uid() then
  raise exception 'Conta inválida' using errcode='42501';
 end if;
 select * into strict head from public.moto_progress where owner_id=p_owner for update;
 -- Repeating a request whose response was lost only returns its acknowledgment.
 if head.document=p_document then return next head; return; end if;
 if head.cloud_revision is distinct from p_expected then
  raise exception 'Revisão divergente' using errcode='40001';
 end if;
 if p_document->>'progressId' is distinct from head.document->>'progressId'
 or (p_document->>'revision')::bigint <= (head.document->>'revision')::bigint
 or not (coalesce(p_document#>'{data,career,completedTrips}','[]'::jsonb)
     @> coalesce(head.document#>'{data,career,completedTrips}','[]'::jsonb))
 or coalesce((p_document#>>'{data,career,completedFreights}')::bigint,0)
    <coalesce((head.document#>>'{data,career,completedFreights}')::bigint,0)
 then raise exception 'Progresso incompatível' using errcode='23514'; end if;
 if p_preferences_only is not false and
   (p_document->'data') - array['settings','nickname'] is distinct from
   (head.document->'data') - array['settings','nickname']
 then raise exception 'Conflito protegido' using errcode='23514'; end if;
 -- Every credit in the existing game comes from a delivery, expedition or sale.
 -- A used-bike round trip may change the listings while leaving ownership identical.
 if (p_document#>>'{data,career,money}')::numeric > (head.document#>>'{data,career,money}')::numeric
 and coalesce(p_document#>>'{data,career,completedFreights}','0')=coalesce(head.document#>>'{data,career,completedFreights}','0')
 and coalesce(head.document#>'{data,career,completedTrips}','[]'::jsonb) @> coalesce(p_document#>'{data,career,completedTrips}','[]'::jsonb)
 and (p_document#>'{data,career,owned}') @> (head.document#>'{data,career,owned}')
 and p_document#>'{data,career,market,list}' is not distinct from head.document#>'{data,career,market,list}'
 then raise exception 'Crédito sem atividade correspondente' using errcode='23514'; end if;
 insert into public.moto_progress_history values(head.owner_id,head.cloud_revision,head.saved_at,head.document)
 on conflict do nothing;
 update public.moto_progress set document=p_document,saved_at=clock_timestamp(),cloud_revision=head.cloud_revision+1
 where owner_id=p_owner returning * into head;
 delete from public.moto_progress_history where owner_id=p_owner and cloud_revision<head.cloud_revision-5;
 return next head;
end $$;
revoke all on function public.save_moto_progress(uuid,bigint,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.save_moto_progress(uuid,bigint,jsonb,boolean) to authenticated;
commit;
