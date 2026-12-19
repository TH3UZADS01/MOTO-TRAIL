-- Resolve a branch atomically. Never import a balance or issue a reward outside moto_commit.
begin;
create function public.moto_resolve_progress(
 p_owner uuid,p_device uuid,p_expected bigint,p_steps jsonb
) returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
declare
 head public.moto_progress;
 step jsonb;
 before_revision bigint;
 op uuid;
begin
 perform moto_private.require_writer(p_owner,p_device);
 select * into strict head from public.moto_progress where owner_id=p_owner for update;
 if head.cloud_revision is distinct from p_expected then raise serialization_failure; end if;
 if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) not between 1 and 89
    or octet_length(p_steps::text)>4194304 then raise check_violation; end if;
 for step in select value from jsonb_array_elements(p_steps) loop
  op:=(step->>'id')::uuid;
  if op is null or jsonb_typeof(step->'document') is distinct from 'object'
     or jsonb_typeof(step#>'{action,kind}') is distinct from 'string'
     or exists(select from moto_private.receipts where owner_id=p_owner and operation=op)
  then raise check_violation; end if;
  before_revision:=head.cloud_revision;
  select * into strict head from public.moto_commit(
    p_owner,p_device,before_revision,op,step->'action',step->'document',false
  );
  if head.cloud_revision<>before_revision+1 then raise check_violation; end if;
 end loop;
 return next head;
end $$;
revoke all on function public.moto_resolve_progress(uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.moto_resolve_progress(uuid,uuid,bigint,jsonb) to authenticated;
commit;
