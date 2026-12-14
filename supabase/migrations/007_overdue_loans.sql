-- Apply once after 006_finance.sql. No change to existing balances or dates.
begin;
do $$ begin
 if to_regprocedure('public.moto_valid_finance(jsonb)') is null then raise exception 'Apply migration 006 first';end if;
end $$;

alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_finance;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 c jsonb:=previous->'career'; f jsonb:=c->'finance'; kind text:=op->>'kind';
 id text:=op->>'field'; loan jsonb; day_no int:=(f->>'time')::bigint/3600000;
 bank bigint:=(f->>'bank')::bigint; owned jsonb:=c->'owned'; removed boolean:=false;
begin
 if kind='repossession' then
  -- Remove all overdue bikes together, never using the dealership resale credit.
  for id in select jsonb_array_elements_text(c->'owned') loop
   loan:=f#>array['loans',id];
   if day_no>(loan->>'due')::int+14 then
    removed:=true;
    owned:=owned-id;
    c:=c #- array['garage',id] #- array['finance','loans',id] #- array['finance','insurance',id];
   end if;
  end loop;
  if not removed then return null;end if;
  if jsonb_array_length(owned)=0 then
   owned:='["pop"]';
   c:=jsonb_set(c,'{garage,pop}','{"box":false,"tyre":"original","motor":100,"freios":100,"pneus":100,"km":0}');
  end if;
  c:=jsonb_set(c,'{owned}',owned);
  if c->'finance' is distinct from proposed#>'{career,finance}' then return null;end if;
  return moto_private.settled_finance(jsonb_set(previous,'{career}',c),proposed,'{"kind":"checkpoint"}',null);
 elsif kind='loans' then
  loan:=f#>array['loans',id];
  if loan is null or (f->'time') is distinct from proposed#>'{career,finance,time}' then return null;end if;
  if day_no>(loan->>'due')::int then
   if owned?id and day_no>(loan->>'due')::int+14 then return null;end if;
   -- The regular payment, next due date and remaining count are checked by 006.
   bank:=bank-round((loan->>'amount')::numeric*2/100);
   if bank<0 then return null;end if;
   previous:=jsonb_set(previous,'{career,finance,bank}',to_jsonb(bank));
  end if;
 end if;
 return moto_private.settled_finance(previous,proposed,op,listing);
end $$;
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
