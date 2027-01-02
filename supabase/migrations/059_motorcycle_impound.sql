-- Keep the loan and vehicle intact. The flag survives partial catch-up payments.
begin;
do $migration$
declare
 validator regprocedure:=coalesce(to_regprocedure('public.moto_finance_before_tickets(jsonb)'),
                                 'public.moto_valid_finance(jsonb)'::regprocedure);
 def text:=pg_get_functiondef(validator);
begin
 if strpos(def,$old$array['amount','left','due','auto']<>'{}'$old$)=0 then
  raise exception 'Unexpected loan validator';
 end if;
 execute replace(def,$old$array['amount','left','due','auto']<>'{}'$old$,
  $new$array['amount','left','due','auto','impounded']<>'{}'
     or (v?'impounded' and (v->'impounded'<>'true'::jsonb or not (c->'owned'?k)
         or k in ('saveiro','caloi') or (f->>'time')::bigint/3600000 <= (v->>'due')::int))$new$);
end $migration$;

create or replace function moto_private.settled_before_parking(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 c jsonb:=previous->'career'; f jsonb:=c->'finance'; kind text:=op->>'kind';
 id text:=op->>'field'; loan jsonb; day_no int:=(f->>'time')::bigint/3600000;
 bank bigint:=(f->>'bank')::bigint; changed boolean:=false;
begin
 if kind='repossession' then
  for id in select jsonb_array_elements_text(c->'owned') loop
   loan:=f#>array['loans',id];
   if id not in ('saveiro','caloi') and day_no>(loan->>'due')::int and not (loan?'impounded')
      and proposed#>array['career','finance','loans',id,'impounded']='true'::jsonb then
    changed:=true;
    f:=jsonb_set(f,array['loans',id,'impounded'],'true');
   end if;
  end loop;
  if not changed or f is distinct from proposed#>'{career,finance}' then return null;end if;
  previous:=jsonb_set(previous,'{career,finance}',f);
  op:='{"kind":"checkpoint"}';
 elsif kind='loans' then
  loan:=f#>array['loans',id];
  if loan is null or (f->'time') is distinct from proposed#>'{career,finance,time}' then return null;end if;
  if day_no>(loan->>'due')::int then
   bank:=bank-round((loan->>'amount')::numeric*2/100);
   if bank<0 then return null;end if;
   previous:=jsonb_set(previous,'{career,finance,bank}',to_jsonb(bank));
   if day_no<=(loan->>'due')::int+7 then
    previous:=previous #- array['career','finance','loans',id,'impounded'];
   end if;
  end if;
 end if;
 return moto_private.settled_finance(previous,proposed,op,listing);
end $$;
commit;
