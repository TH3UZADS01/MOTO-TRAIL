-- Explicit whole-save import. Never issue delivery credits or Pix receipts for imported data.
begin;
create function public.moto_replace_progress(p_owner uuid,p_device uuid,p_expected bigint,p_document jsonb)
returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
declare
 head public.moto_progress;
begin
 perform moto_private.require_writer(p_owner,p_device);
 select * into strict head from public.moto_progress where owner_id=p_owner for update;
 if head.cloud_revision is distinct from p_expected then raise serialization_failure; end if;
 if p_document->>'progressId' is distinct from head.document->>'progressId'
    or octet_length(p_document::text)>262144
    or (p_document->>'revision')::bigint<=(head.document->>'revision')::bigint
    or (p_document->>'revision')::bigint>=9007199254740991
 then raise check_violation; end if;

 insert into public.moto_progress_history(owner_id,cloud_revision,saved_at,document)
 values(p_owner,head.cloud_revision,head.saved_at,head.document) on conflict do nothing;
 -- The table's valid_snapshot constraint validates the entire import atomically.
 update public.moto_progress set document=p_document,cloud_revision=head.cloud_revision+1,
  saved_at=clock_timestamp() where owner_id=p_owner returning * into head;
 -- Never carry delivery distance across branches. Keep all receipts and Pix limits.
 update moto_private.delivery_progress set km=0,cargo='{}',legacy_until=null where owner_id=p_owner;
 delete from public.moto_progress_history where owner_id=p_owner and cloud_revision<head.cloud_revision-5;
 return next head;
end $$;
revoke all on function public.moto_replace_progress(uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.moto_replace_progress(uuid,uuid,bigint,jsonb) to authenticated;
commit;
