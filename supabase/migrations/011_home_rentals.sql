-- Apply after 010. Keep existing contracts, billing and credit terms.
begin;
create or replace function public.moto_valid_finance(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare f jsonb:=c->'finance'; k text; v jsonb; m text;
begin
 if f is null then return true;end if;
 if jsonb_typeof(f)<>'object' or f-array['bank','time','loans','insurance','bills','leases']<>'{}'
  or not (f ?& array['bank','time','loans','insurance','bills','leases']) then return false;end if;
 foreach k in array array['bank','time'] loop
  if jsonb_typeof(f->k)<>'number' or (f->>k)!~'^[0-9]{1,15}$' then return false;end if;
 end loop;
 foreach m in array array['loans','insurance','bills','leases'] loop
  if jsonb_typeof(f->m)<>'object' then return false;end if;
  for k,v in select * from jsonb_each(f->m) loop
   if m='loans' then
    if not (c->'owned'?k or (k~'^home[1-6]$' and coalesce(c->'homes','[]') @> jsonb_build_array(right(k,1)::int)))
     or jsonb_typeof(v)<>'object' or not (v ?& array['amount','left','due']) or v-array['amount','left','due']<>'{}'
     or (v->'amount')::text!~'^[1-9][0-9]{0,9}$' or (v->'left')::text!~'^([1-9]|1[0-2])$'
     or (v->'due')::text!~'^[0-9]{1,10}$' then return false;end if;
   else
    -- Existing leases retain the original numeric due date. New leases lock the quoted cents.
    if m='leases' and jsonb_typeof(v)='object' then
     if k!~'^[0-6]$' or v-array['due','amount']<>'{}' or not (v ?& array['due','amount'])
      or (v->'due')::text!~'^[1-9][0-9]{0,9}$'
      or v->'amount' is distinct from ('[10000,12000,18000,30000,24000,36000,75000]'::jsonb->(k::int))
      then return false;end if;
    elsif v::text!~'^[0-9]{1,10}$' then return false;end if;
    if m='insurance' then
     if not (c->'owned'?k) then return false;end if;
    elsif not (k='0' and (m='bills' or (m='leases' and jsonb_typeof(v)='object'))) and (k!~'^[1-6]$' or not (coalesce(c->'homes','[]') @> jsonb_build_array(k::int)))
     then return false;
    end if;
   end if;
  end loop;
 end loop;
 -- The starter home is implicit. Require at least one unleased property.
 return not (f->'leases'?'0') or exists (
  select 1 from jsonb_array_elements_text(coalesce(c->'homes','[]')) as h(id)
  where id ~ '^[1-6]$' and not (f->'leases'?id)
 );
exception when data_exception then return false;
end $$;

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
 if kind in ('transfer','loans','insurance','leases','bills') then
  act:='{"kind":"checkpoint"}';
  if kind='transfer' then
   delta:=(f->>'bank')::bigint-bank;
   bank:=bank+delta;balance:=balance-delta/100.0;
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
  elsif kind='bills' then
   due:=coalesce((old#>>array['bills',k])::int,7);
   if due>d+7 or (k<>'0' and not (homes @> jsonb_build_array(k::int))) then return null;end if;
   bank:=bank-6000;
   expected:=jsonb_set(expected,array['bills',k],to_jsonb(due+7));
  else
   if k is null or k!~'^[0-6]$' or (k<>'0' and not (homes @> jsonb_build_array(k::int))) then return null;end if;
   price:=case when k='0' then 10000 else (prices->>k::int)::numeric end;
   due:=coalesce(old#>>array['leases',k,'due'],old#>>array['leases',k])::int;
   if due is null then
    expected:=jsonb_set(expected,array['leases',k],jsonb_build_object('due',d+7,'amount',price));
   else
    -- Early eviction frees the home without paying any part of the rent.
    if due<=d then
     bank:=bank+coalesce((old#>>array['leases',k,'amount'])::bigint,round(price*1.5));
    end if;
    expected:=expected #- array['leases',k];
   end if;
  end if;
 elsif kind in ('home','buy') then
  if kind='home' then
   select v into k from jsonb_array_elements_text(b->'homes') v where not (homes @> jsonb_build_array(v::int));
   if k is null then return null;end if;
   expected:=jsonb_set(expected,array['bills',k],to_jsonb(d+7));
   price:=(prices->>k::int)::numeric;k:='home'||k;
  else k:=id;price:=moto_private.price(id);end if;
  loan:=f#>array['loans',k];
  if loan is not null then
   n:=(loan->>'left')::int;
   if n not in (4,8,12) or price<=0 or old->'loans'?k
    or exists(select from jsonb_each(old->'loans') l where (l.value->>'due')::int<d)
    or exists(select from jsonb_array_elements_text(homes||'[0]'::jsonb) h where coalesce((old#>>array['bills',h])::int,7)<d)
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
