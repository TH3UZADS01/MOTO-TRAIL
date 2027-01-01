-- Include signups through January 1 in Brasília. The first solo sync may be later.
-- Enrol at claim time, without hooks on Auth or changes to existing receipts.
begin;
do $migration$
declare
 definition text:=pg_get_functiondef('public.moto_claim_tiger660(uuid,bigint)'::regprocedure);
 original text:=$old$if not exists(select 1 from moto_private.tiger660_new_year where owner_id=uid and claimed_at is null) then return; end if;$old$;
 extended text:=$new$if uid is null then return; end if;
 if not exists(select 1 from moto_private.tiger660_new_year where owner_id=uid) then
  insert into moto_private.tiger660_new_year(owner_id)
   select id from auth.users
   where id=uid and not is_anonymous and created_at < timestamptz '2027-01-02 00:00:00-03'
   on conflict (owner_id) do nothing;
 end if;
 if not exists(select 1 from moto_private.tiger660_new_year where owner_id=uid and claimed_at is null) then return; end if;$new$;
begin
 if strpos(definition,extended)>0 then return; end if;
 if strpos(definition,original)=0 then raise exception 'Unexpected Tiger Sport claim function'; end if;
 execute replace(definition,original,extended);
end
$migration$;
commit;
