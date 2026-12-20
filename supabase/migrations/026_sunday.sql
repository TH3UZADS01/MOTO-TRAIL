-- Apply after 025, before publishing the client. Keep history, leases and RLS.
begin;
do $migration$
declare prior text;
begin
 select pg_get_constraintdef(oid) into strict prior from pg_constraint
 where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
 if strpos(prior,'''market''::text')=0 then raise exception 'Check migrations through 025'; end if;
 alter table public.moto_progress drop constraint valid_snapshot;
 execute 'alter table public.moto_progress add constraint valid_snapshot '||
  replace(prior,'''market''::text','''market''::text, ''sunday''::text');
end
$migration$;

-- Also covers imports via moto_replace_progress and first links of offline saves.
create function moto_private.guard_sunday() returns trigger language plpgsql set search_path='' as $$
declare a jsonb:=old.document#>'{data,career,sunday}'; b jsonb:=new.document#>'{data,career,sunday}';
 n int:=(b->>'step')::int;
begin
 if a is not distinct from b then return new; end if;
 if (jsonb_typeof(b)='object' and b-array['step','paused','metres','paint','souvenir']='{}'
  and jsonb_typeof(b->'step')='number' and n between 0 and 16
  and jsonb_typeof(b->'paused')='boolean' and (n<16 or b->'paused'='false')
  and (b?'paint')=(n>=8) and (n<8 or b->>'paint'~'^#[0-9a-fA-F]{6}$')
  and (not b?'souvenir' or (n>=8 and b->'souvenir'='true'))
  and (not b?'metres' or (n in (10,12) and jsonb_typeof(b->'metres')='number' and b->>'metres'~'^[1-9][0-9]{0,6}$'))
  and n>=coalesce((a->>'step')::int,-1)
  and (a->'paint' is null or b->'paint'=a->'paint')
  and (a->'souvenir' is null or b->'souvenir'='true')
  and (a->'step' is distinct from b->'step' or coalesce((b->>'metres')::int,0)>=coalesce((a->>'metres')::int,0))
 ) is not true then raise check_violation; end if;
 return new;
end $$;
revoke all on function moto_private.guard_sunday() from public,anon,authenticated;
create trigger guard_sunday before insert or update of document on public.moto_progress
 for each row execute function moto_private.guard_sunday();

alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_before_sunday;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 a jsonb:=previous#>'{career,sunday}'; b jsonb:=proposed#>'{career,sunday}';
 i int:=coalesce((a->>'step')::int,-1); n int:=(b->>'step')::int;
 bonus numeric:=0;
begin
 if a is distinct from b then
  if op->>'kind' is distinct from 'sunday' or n is null or n not in (i,i+1)
    or (n<>i and (a->'paused'='true' or b->'paused'='true'))
    or (a->'souvenir' is distinct from b->'souvenir' and (i<>8 or n<>8))
    or (i<>n and b?'metres') then return null; end if;
  bonus:=case when n=i then 0 when n=4 then 150 when n=16 then 250 else 0 end;
  proposed:=jsonb_set(proposed,'{career,money}',to_jsonb((proposed#>>'{career,money}')::numeric-bonus));
  op:='{"kind":"checkpoint"}';
 elsif op->>'kind'='sunday' then return null;
 end if;
 return bonus+moto_private.settled_before_sunday(previous#-'{career,sunday}',proposed#-'{career,sunday}',op,listing);
end $$;
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
-- Whole-save imports cannot create story receipts. Use the existing transactional
-- replay RPC when the selected branch contains new steps. Initial links still use INSERT.
alter function public.moto_replace_progress(uuid,uuid,bigint,jsonb) rename to moto_replace_before_sunday;
revoke all on function public.moto_replace_before_sunday(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
create function public.moto_replace_progress(p_owner uuid,p_device uuid,p_expected bigint,p_document jsonb)
returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
declare prior jsonb;
begin
 perform moto_private.require_writer(p_owner,p_device);
 select document into strict prior from public.moto_progress where owner_id=p_owner for update;
 if prior#>'{data,career,sunday,step}' is distinct from p_document#>'{data,career,sunday,step}'
 then raise check_violation; end if;
 return query select * from public.moto_replace_before_sunday(p_owner,p_device,p_expected,p_document);
end $$;
revoke all on function public.moto_replace_progress(uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.moto_replace_progress(uuid,uuid,bigint,jsonb) to authenticated;
commit;
