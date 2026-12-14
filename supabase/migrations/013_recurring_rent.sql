-- Apply after 012. Each lease earns rent for complete weeks until eviction.
begin;
create or replace function moto_private.settled_finance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 a jsonb:=previous->'career'; b jsonb:=proposed->'career'; f jsonb:=b->'finance';
 old jsonb:=coalesce(a->'finance','{"bank":0,"loans":{},"insurance":{},"leases":{},"bills":{}}');
 expected jsonb; act jsonb:=op; kind text:=op->>'kind'; id text:=op->>'bike'; k text:=op->>'field';
 homes jsonb:=coalesce(a->'homes','[]'); prices jsonb:='[0,12000,18000,30000,24000,36000,75000]';
 bank bigint:=(old->>'bank')::bigint; delta bigint; d int; due int; n int; loan jsonb;
 balance numeric:=(a->>'money')::numeric; price numeric; credit numeric; amount bigint;
begin
 if f is null then
  if a?'finance' then return null;end if;
  return moto_private.settled_life(previous,proposed,op,listing);
 end if;
 if not public.moto_valid_finance(b) or (f->>'time')::bigint<coalesce((old->>'time')::bigint,0) then return null;end if;
 d:=(f->>'time')::bigint/3600000;
 expected:=jsonb_set(old,'{time}',f->'time');
 if kind in ('transfer','loans','insurance','leases','autopay') then
  act:='{"kind":"checkpoint"}';
  if kind='transfer' then
   delta:=(f->>'bank')::bigint-bank;
   bank:=bank+delta;balance:=balance-delta/100.0;
  elsif kind='autopay' then
   loan:=old#>array['loans',k];
   if loan is null then return null;end if;
   if loan?'auto' then expected:=expected #- array['loans',k,'auto'];
   else expected:=jsonb_set(expected,array['loans',k,'auto'],'true'::jsonb);end if;
  elsif kind='loans' then
   loan:=old#>array['loans',k];
   if loan is null then return null;end if;
   bank:=bank-(loan->>'amount')::bigint;
   n:=(loan->>'left')::int-1;
   if n=0 then expected:=expected #- array['loans',k];
   else expected:=jsonb_set(expected,array['loans',k],loan||jsonb_build_object('left',n,'due',(loan->>'due')::int+7));end if;
  elsif kind='insurance' then
   if not (a->'owned'?k) or (old#>>array['insurance',k])::int>d then return null;end if;
   bank:=bank-12000;
   expected:=jsonb_set(expected,array['insurance',k],to_jsonb(d+7));
  else
   if k is null or k!~'^[0-6]$' or (k<>'0' and not (homes @> jsonb_build_array(k::int))) then return null;end if;
   price:=case when k='0' then 10000 else (prices->>k::int)::numeric end;
   due:=coalesce(old#>>array['leases',k,'due'],old#>>array['leases',k])::int;
   if due is null then
    expected:=jsonb_set(expected,array['leases',k],jsonb_build_object('due',d+7,'amount',price));
   else
    -- Derive the credit and the next date solely from the prior contract.
    n:=case when due<=d then 1+(d-due)/7 else 0 end;
    bank:=bank+n*coalesce((old#>>array['leases',k,'amount'])::bigint,round(price*1.5));
    if not (f->'leases'?k) then
     expected:=expected #- array['leases',k];
    elsif n=0 then return null;
    elsif jsonb_typeof(old#>array['leases',k])='number' then
     expected:=jsonb_set(expected,array['leases',k],to_jsonb(due+n*7));
    else
     expected:=jsonb_set(expected,array['leases',k,'due'],to_jsonb(due+n*7));
    end if;
   end if;
  end if;
 elsif kind in ('home','buy') then
  if kind='home' then
   select v into k from jsonb_array_elements_text(b->'homes') v where not (homes @> jsonb_build_array(v::int));
   if k is null then return null;end if;
   price:=(prices->>k::int)::numeric;k:='home'||k;
  else k:=id;price:=moto_private.price(id);end if;
  loan:=f#>array['loans',k];
  if loan is not null then
   n:=(loan->>'left')::int;
   if n not in (4,8,12) or price<=0 or old->'loans'?k
    or exists(select from jsonb_each(old->'loans') l where (l.value->>'due')::int<d)
    then return null;end if;
   credit:=price*100-round(price*20);
   amount:=round(credit*(100+5*n)/(100*n));
   expected:=jsonb_set(expected,array['loans',k],jsonb_build_object('amount',amount,'left',n,'due',d+7));
   balance:=balance+credit/100;
  end if;
 elsif kind='sell' then
  if old->'loans'?id then return null;end if;
  expected:=expected #- array['insurance',id];
 elsif kind='repair' and (old#>>array['insurance',id])::int>d then
  n:=array_position(array['motor','freios','pneus','forkCondition'],k);
  price:=round((moto_private.service_prices(id)->>(n-1))::numeric*
   ((b#>>array['garage',id,k])::numeric-coalesce((a#>>array['garage',id,k])::numeric,100)));
  balance:=balance+(price-round(price/2))/100;
 end if;
 if bank<0 or balance<0 or jsonb_set(expected,'{bank}',to_jsonb(bank)) is distinct from f then return null;end if;
 return moto_private.settled_life(jsonb_set(previous #- '{career,finance}','{career,money}',to_jsonb(balance)),
   proposed #- '{career,finance}',act,listing);
exception when data_exception then return null;
end $$;
commit;
