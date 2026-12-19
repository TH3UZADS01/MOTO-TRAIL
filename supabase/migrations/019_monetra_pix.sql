-- Fictional game currency only. Public handles never expose login IDs or emails.
begin;
create table moto_private.pix_keys(
 owner_id uuid primary key references public.moto_progress(owner_id) on delete cascade,
 handle text unique not null default ('MT-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)))
);
create table moto_private.pix_payments(
 id uuid primary key,
 sender text not null, recipient text not null check(sender<>recipient),
 cents bigint not null check(cents between 1 and 999999999999999),
 sent timestamptz not null default clock_timestamp(), collected timestamptz
);
create index pix_outgoing on moto_private.pix_payments(sender,sent desc);
create index pix_incoming on moto_private.pix_payments(recipient,sent desc);
alter table moto_private.pix_keys enable row level security;
alter table moto_private.pix_payments enable row level security;
revoke all on moto_private.pix_keys,moto_private.pix_payments from public,anon,authenticated;
create function moto_private.issue_pix() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into moto_private.pix_keys(owner_id) values(new.owner_id) on conflict(owner_id) do nothing;
 return new;
end $$;
revoke all on function moto_private.issue_pix() from public,anon,authenticated;
create trigger issue_pix after insert on public.moto_progress for each row execute function moto_private.issue_pix();
insert into moto_private.pix_keys(owner_id) select owner_id from public.moto_progress on conflict(owner_id) do nothing;

create function public.moto_pix(p_device uuid,p_expected bigint,p_operation uuid,p_mode text,p_key text,p_cents bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); head public.moto_progress; mine text; who text; history jsonb;
 balance bigint; available bigint; delta bigint:=0; stamp timestamptz:=clock_timestamp();
begin
 perform moto_private.require_writer(uid,p_device);
 select * into strict head from public.moto_progress where owner_id=uid for update;
 if head.cloud_revision is distinct from p_expected then raise serialization_failure; end if;
 select handle into strict mine from moto_private.pix_keys where owner_id=uid;
 balance:=coalesce((head.document#>>'{data,career,finance,bank}')::bigint,0);
 -- Imported saves are unverified. Each confirmed delivery unlocks R$175 of
 -- transfer capacity. Received funds can be forwarded, never counted twice.
 select count(*)*17500 into available from moto_private.deliveries where owner_id=uid;
 available:=available+coalesce((select sum(cents) from moto_private.pix_payments where recipient=mine and collected is not null),0)
                     -coalesce((select sum(cents) from moto_private.pix_payments where sender=mine),0);
 if p_mode in ('lookup','send') then
  select coalesce(nullif(left(p.document#>>'{data,nickname}',32),''),'Piloto') into who
  from moto_private.pix_keys k join public.moto_progress p using(owner_id) where k.handle=p_key and k.owner_id<>uid;
  if who is null then raise exception 'Chave inválida' using errcode='MT404'; end if;
  if p_cents is null or p_cents<1 or p_cents>least(balance,available) then raise check_violation; end if;
  if p_mode='send' then
   insert into moto_private.pix_payments(id,sender,recipient,cents) values(p_operation,mine,p_key,p_cents);
   delta:=-p_cents;
  end if;
 elsif p_mode='open' then
  -- Never write into another player's save while they may be riding offline.
  with incoming as (
   update moto_private.pix_payments set collected=stamp where recipient=mine and collected is null returning cents
  ) select coalesce(sum(cents),0) into delta from incoming;
 else raise check_violation;
 end if;
 if delta<>0 then
  if balance+delta not between 0 and 999999999999999 or head.document#>'{data,career,finance,bank}' is null
  then raise check_violation;end if;
  insert into public.moto_progress_history values(uid,head.cloud_revision,head.saved_at,head.document) on conflict do nothing;
  update public.moto_progress set
   document=jsonb_set(document,'{data,career,finance,bank}',to_jsonb(balance+delta))||
    jsonb_build_object('revision',(document->>'revision')::bigint+1,'updatedAt',stamp),
   cloud_revision=cloud_revision+1,saved_at=stamp where owner_id=uid returning * into head;
  insert into moto_private.receipts values(uid,p_operation,head.cloud_revision,'pix');
  delete from public.moto_progress_history where owner_id=uid and cloud_revision<head.cloud_revision-5;
 end if;
 select coalesce(jsonb_agg(r order by r.sent desc),'[]') into history from (
  select id,sent,case when sender=mine then recipient else sender end as handle,
   case when sender=mine then -cents else cents end as amount,collected is not null as received
  from moto_private.pix_payments where sender=mine or (recipient=mine and collected is not null)
  order by sent desc limit 10
 ) r;
 return jsonb_build_object('key',mine,'name',who,'history',history,'delta',delta,
  'limit',least(balance+delta,available+delta),'document',head.document,'saved_at',head.saved_at,'cloud_revision',head.cloud_revision);
end $$;
revoke all on function public.moto_pix(uuid,bigint,uuid,text,text,bigint) from public,anon;
grant execute on function public.moto_pix(uuid,bigint,uuid,text,text,bigint) to authenticated;
commit;
