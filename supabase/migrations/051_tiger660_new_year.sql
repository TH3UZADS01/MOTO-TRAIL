-- The first Tiger Sport release was committed at 16:25:07 in Brasília.
-- Freeze eligibility independently of save files, writer devices and later sales.
begin;
create table moto_private.tiger660_new_year (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 claimed_at timestamptz
);
alter table moto_private.tiger660_new_year enable row level security;
revoke all on moto_private.tiger660_new_year from public,anon,authenticated;
insert into moto_private.tiger660_new_year(owner_id)
 select id from auth.users
 where created_at < timestamptz '2027-01-01 16:25:07-03' and not is_anonymous;

create function public.moto_claim_tiger660(p_device uuid,p_expected bigint)
returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 head public.moto_progress;
 career jsonb;
 stamp timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from moto_private.tiger660_new_year where owner_id=uid and claimed_at is null) then return; end if;
 perform moto_private.require_writer(uid,p_device);
 select * into strict head from public.moto_progress where owner_id=uid for update;
 if head.cloud_revision is distinct from p_expected then raise serialization_failure; end if;
 update moto_private.tiger660_new_year set claimed_at=stamp where owner_id=uid and claimed_at is null;
 if not found then return; end if;
 career:=head.document#>'{data,career}';
 -- Preserve an existing bike (including its equipment) and consume the entitlement.
 if career->'owned' ? 'tiger660' then return; end if;
 career:=jsonb_set(career,'{owned}',(career->'owned')||'["tiger660"]'::jsonb);
 career:=jsonb_set(career,'{garage}',coalesce(career->'garage','{}'::jsonb)||
   '{"tiger660":{"box":false,"tyre":"original","motor":100,"freios":100,"pneus":100,"km":0}}'::jsonb);
 insert into public.moto_progress_history(owner_id,cloud_revision,saved_at,document)
 values(uid,head.cloud_revision,head.saved_at,head.document) on conflict do nothing;
 update public.moto_progress set
  document=jsonb_set(head.document,'{data,career}',career)||jsonb_build_object(
   'revision',(head.document->>'revision')::bigint+1,
   'updatedAt',to_char(stamp at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  cloud_revision=head.cloud_revision+1,saved_at=stamp
 where owner_id=uid returning * into head;
 delete from public.moto_progress_history where owner_id=uid and cloud_revision<head.cloud_revision-5;
 return next head;
end $$;
revoke all on function public.moto_claim_tiger660(uuid,bigint) from public,anon;
grant execute on function public.moto_claim_tiger660(uuid,bigint) to authenticated;
commit;
