-- Apply after 013. Keep vehicle equipment, fuel and finance checks in their original functions.
begin;
create or replace function public.moto_valid_finance(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare f jsonb:=c->'finance'; k text; v jsonb; m text;
begin
 if f?'parking' then
  v:=f->'parking';
  if jsonb_typeof(v)<>'object' or v-array['stored','list','receipt']<>'{}'
   or jsonb_typeof(v->'stored') is distinct from 'boolean' or jsonb_typeof(v->'list') is distinct from 'array'
   or jsonb_array_length(v->'list')>11 then return false;end if;
  if exists(select 1 from jsonb_array_elements(v->'list') p
    where not (c->'owned' ? (p->>'id')) or p->>'id' is null)
   or exists(select 1 from jsonb_array_elements(v->'list') p group by p->>'id' having count(*)>1)
   or exists(select 1 from jsonb_array_elements(v->'list') p where p?'home'
    group by p->>'home',p->>'slot' having count(*)>1) then return false;end if;
  f:=f-'parking';
 end if;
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
     or jsonb_typeof(v)<>'object' or not (v ?& array['amount','left','due']) or v-array['amount','left','due','auto']<>'{}'
     or (v?'auto' and v->'auto' <> 'true'::jsonb)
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


alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_before_parking;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 old jsonb:=previous#>'{career,finance,parking}';
 next_parking jsonb:=proposed#>'{career,finance,parking}';
 receipt jsonb:=next_parking->'receipt';
 amount numeric;
begin
 if op->>'kind'='parking' then
  if next_parking is null or not public.moto_valid_finance(proposed->'career') then return null;end if;
  if receipt is distinct from old->'receipt' then
   if receipt is null or jsonb_typeof(receipt->'amount') is distinct from 'number'
    or (receipt->>'amount')!~'^[0-9]{2,3}$' or length(coalesce(receipt->>'key',''))<>36 then return null;end if;
   amount:=(previous#>>'{career,money}')::numeric-(receipt->>'amount')::numeric;
   if amount<0 then return null;end if;
   previous:=jsonb_set(previous,'{career,money}',to_jsonb(amount));
  end if;
  op:='{"kind":"checkpoint"}';
 elsif old is distinct from next_parking and op->>'kind' not in ('sell','repossession') then return null;
 end if;
 return moto_private.settled_before_parking(previous #- '{career,finance,parking}',
  proposed #- '{career,finance,parking}',op,listing);
end $$;
revoke all on function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
