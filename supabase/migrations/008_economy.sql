-- Apply after 007. Keep its late-fee and repossession checks as the outer layer.
-- Existing installments and leases are paid at their contracted amounts.
begin;
do $$ begin
 if to_regprocedure('moto_private.settled_finance(jsonb,jsonb,jsonb,jsonb)') is null
 then raise exception 'Apply 007_overdue_loans.sql first';end if;
end $$;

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
     if k!~'^[1-6]$' or v-array['due','amount']<>'{}' or not (v ?& array['due','amount'])
      or (v->'due')::text!~'^[1-9][0-9]{0,9}$'
      or v->'amount' is distinct from ('[0,12000,18000,30000,24000,36000,75000]'::jsonb->(k::int))
      then return false;end if;
    elsif v::text!~'^[0-9]{1,10}$' then return false;end if;
    if m='insurance' then
     if not (c->'owned'?k) then return false;end if;
    elsif not (m='bills' and k='0') and (k!~'^[1-6]$' or not (coalesce(c->'homes','[]') @> jsonb_build_array(k::int)))
     then return false;
    end if;
   end if;
  end loop;
 end loop;
 return true;
exception when data_exception then return false;
end $$;

-- 70% of former delivery and expedition rates. Keep receipt and mileage checks.
create or replace function moto_private.delivery_pay(bike text,cargo int,km numeric) returns numeric
language sql immutable set search_path='' as $$
 select greatest(175,round(0.70*(km*(165+case cargo when 0 then 2*small_load-medium_load when 1 then small_load when 2 then medium_load when 8 then large_load end)+8*cargo)))
 from (values
 ('sahara',6.57092422819,6.64640215922,7.09926974543),
 ('cg150',4.11345800687,4.15831984898,4.42749090161),
 ('pop',3.28082972961,3.31524126807,3.52171049884),
 ('cub',3.38501908049,3.42061408049,3.63418408049),
 ('urban',3.79612501402,3.83681334735,4.08094334735),
 ('caloi',2.40762661821,2.42939161821,2.55998161821),
 ('gsx750',13.7835177745,13.9632011078,15.0413011078),
 ('twister',6.21543637452,6.28760637452,6.72062637452),
 ('r1200gs',17.4590756626,17.6965256626,19.1212256626),
 ('africaTwin',16.8821276801,17.1044394448,18.4383100331)
 ) rates(id,small_load,medium_load,large_load)
 where id=bike and cargo in (0,1,2,8) and km>0;
$$;

create or replace function moto_private.settled_life(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 uid uuid:=auth.uid(); kind text:=op->>'kind'; a jsonb:=previous->'career'; b jsonb:=proposed->'career';
 checked jsonb:=previous; action jsonb:=op; result numeric; reward numeric:=0;
 traveled numeric:=moto_private.ridden_km(a,b); available numeric; cutoff timestamptz;
 delivery jsonb:=op->'delivery'; bike text:=delivery->>'vehicle'; route numeric; base_pay numeric;
 trip text; tour jsonb:=a->'expedition'; pets jsonb:=proposed#>'{caramelos,found}';
 old_found jsonb:=previous#>'{caramelos,found}'; required_places jsonb;
 old_homes jsonb:=coalesce(a->'homes','[]'); new_homes jsonb:=coalesce(b->'homes','[]');
 n jsonb:=b->'needs'; house text; k text; inc int; units int:=0; fee numeric;
 spent numeric:=(a->>'money')::numeric-(b->>'money')::numeric;
 style jsonb:=b#>array['garage',op->>'bike'];
begin
 if not public.moto_valid_life(proposed) or not (new_homes @> old_homes) then return null;end if;
 if kind='home' then
  if jsonb_array_length(new_homes)<>jsonb_array_length(old_homes)+1 then return null;end if;
  select v into house from jsonb_array_elements_text(new_homes) v where not (old_homes @> jsonb_build_array(v::int));
  fee:=case house when '1' then 12000 when '2' then 18000 when '3' then 30000
   when '4' then 24000 when '5' then 36000 when '6' then 75000 end;
 elsif not (old_homes @> new_homes) then return null;
 elsif kind='supply' then
  if n->>'enabled' is distinct from 'true' or round(spent) not in (4,6,16) then return null;end if;
  fee:=round(spent);
 elsif kind='blackout' then
  if n->>'enabled' is distinct from 'true' or coalesce((a#>>'{needs,energy}')::numeric,100)>1
   or not (n @> '{"food":10,"water":10,"energy":100}') then return null;end if;
  fee:=least(1000,(a->>'money')::numeric);
 end if;
 foreach k in array array['water','meal','coffee'] loop
  inc:=coalesce((n#>>array['bag',k])::int,0)-coalesce((a#>>array['needs','bag',k])::int,0);
  if inc>0 then
   units:=units+inc;
   if units>1 or kind<>'supply' or fee is distinct from (case k when 'water' then 4 when 'meal' then 16 else 6 end)
   then return null;end if;
  end if;
 end loop;
 -- Settle new expenses before delegating vehicle and balance checks to 003.
 if kind in ('home','supply','blackout') then
  if fee is null or (a->>'money')::numeric<fee or abs(spent-fee)>0.00000001 then return null;end if;
  a:=jsonb_set(a,'{money}',to_jsonb((a->>'money')::numeric-fee));
  action:='{"kind":"checkpoint"}';
 elsif kind='paint' then
  if style is null or (style?'finish' and coalesce(style->>'finish','') not in ('brilho','metalico','fosco')) then return null;end if;
  foreach k in array array['rimColor','boxColor','finish'] loop
   if k<>'finish' and style?k and coalesce(style->>k,'')!~'^#[0-9a-fA-F]{6}$' then return null;end if;
   a:=a #- array['garage',op->>'bike',k];
   b:=b #- array['garage',op->>'bike',k];
  end loop;
 end if;
 a:=a-array['homes','sleepHours','needs']; b:=b-array['homes','sleepHours','needs'];
 checked:=jsonb_set(checked,'{career}',a);
 proposed:=jsonb_set(proposed,'{career}',b);
 if kind='freight' then
  if (b->>'completedFreights')::bigint is distinct from coalesce((a->>'completedFreights')::bigint,0)+1
  then return null;end if;
  reward:=round((b->>'money')::numeric-(a->>'money')::numeric);
  select km,legacy_until into available,cutoff from moto_private.delivery_progress where owner_id=uid;
  available:=coalesce(available,0)+traveled;
  if reward is null or reward<175 then return null;end if;
  if delivery is null then
   -- A fila antiga só contém o contador e a diferença em reais inteiros.
   -- Limita a recuperação ao trajeto já salvo, com margem para atalhos.
   if cutoff is null or available<=0 or reward>round((250+2*185*least(available,500))*1.25)
    or not exists(select from public.moto_progress p where p.owner_id=uid
      and (p.document->>'updatedAt')::timestamptz<=cutoff)
   then return null;end if;
  else
   route:=(delivery->>'referenceKm')::numeric;
   if bike is null or not (a->'owned'?bike) or delivery->>'id' is null
    or route is null or route<=0 or route>500 or route>2*available+1
   then return null;end if;
   base_pay:=moto_private.delivery_pay(bike,(delivery->>'load')::int,route);
   -- Use o mesmo arredondamento de Math.round sobre o produto em ponto flutuante.
   if base_pay is null or not exists(
    select from (values ('freight',1,5,array[1,2,8]),('taxi',1.25,2,array[0]),
     ('food',1.15,3,array[1]),('mail',1.3,2,array[1]),('mechanic',1.4,2,array[2]),
     ('guide',1.45,2,array[0])) f(profession,mult,max_bonus,loads)
    cross join lateral generate_series(0,f.max_bonus) bonus
    where (delivery->>'profession' is null or delivery->>'profession'=f.profession)
     and (delivery->>'load')::int=any(f.loads)
     and floor(floor(base_pay::float8*f.mult::float8+0.5::float8)*(1+bonus*.05)::float8+0.5::float8)=reward
   ) then return null;end if;
   insert into moto_private.deliveries values(uid,(delivery->>'id')::uuid) on conflict do nothing;
   if not found then return null;end if;
  end if;
  a:=jsonb_set(a,'{completedFreights}',b->'completedFreights');
 elsif kind='expedition' then
  trip:=tour->>'id';
  if trip is null or tour->>'paused' is distinct from 'false' or b?'expedition'
   or coalesce(a->'completedTrips','[]')?trip
   or b->'completedTrips' is distinct from (coalesce(a->'completedTrips','[]')||to_jsonb(trip))
   or (tour->>'next')::int is distinct from (case trip when 'vila' then 2 when 'interior' then 4 when 'travessia' then 7 end)
  then return null;end if;
  reward:=case trip when 'vila' then 532.35 when 'interior' then 668.85
   when 'travessia' then case when tour->>'expanded'='true' then 7630.35 else 2211.30 end end;
  if reward is null then return null;end if;
  a:=jsonb_set(a,'{completedTrips}',b->'completedTrips');
 elsif kind='discovery' then
  if pets is distinct from old_found then
   if not (pets @> old_found and pets <@ '["caramelo-1","caramelo-2","caramelo-3","caramelo-4","caramelo-5"]'::jsonb)
    or jsonb_array_length(pets)<>jsonb_array_length(old_found)+1
    or jsonb_array_length(pets)<>(select count(distinct v) from jsonb_array_elements_text(pets) v)
    or not (proposed#>'{caramelos,discovered}' @> pets) then return null;end if;
   checked:=jsonb_set(checked,'{caramelos,found}',pets);
  elsif b->>'cubUnlocked'='true' and coalesce(a->>'cubUnlocked','false')='false' then
   required_places:='["Vila do Ipê","Santa Aurora","Vila das Araucárias","Porto do Sol","São Bento da Capela",
    "Posto do Ipê","Posto Aurora","Posto da Serra","Posto Boa Vista","Posto do Sol","Posto Trevo do Poente",
    "Posto Alto do Cobre","Posto das Palmeiras","Posto São Bento","Posto dos Tropeiros","Mirante da Serra Azul",
    "Mirante do Lago","Praia da Brisa","Mirante do Poente","Mirante dos Cotovelos","Fazenda Boa Vista",
    "Camping do Lago","Cachoeira","Sítio do Milharal","Fazenda das Pedras","São Bento do Horizonte",
    "Zona Rural do Horizonte","Sítio do Feijão","Fazenda Angico","Comunidade do Milho Verde","Serra das Águias",
    "Acampamento da Campina","Mirante do Alto da Pedra","Barragem do Horizonte","Prainha das Caraíbas",
    "Vila dos Pescadores","Ferrovia Abandonada","Armazém da Linha","Complexo Off-road"]';
   if not (previous->'explored' @> required_places and proposed->'explored' @> required_places)
    or a->'owned'?'cub' then return null;end if;
   a:=jsonb_set(a,'{owned}',(a->'owned')||'["cub"]')||'{"cubUnlocked":true}';
   a:=jsonb_set(a,'{garage,cub}','{"box":false,"tyre":"original","motor":100,"freios":100,"pneus":100,"km":0}');
  else return null;
  end if;
 end if;
 if kind in ('freight','expedition','discovery') then
  a:=jsonb_set(a,'{money}',to_jsonb((a->>'money')::numeric+reward));
  checked:=jsonb_set(checked,'{career}',a);
  action:='{"kind":"checkpoint"}';
 end if;
 result:=moto_private.settled_purchase(checked,proposed,action,listing);
 if result is null then return null;end if;
 if traveled>0 or kind='freight' then
  insert into moto_private.delivery_progress as d(owner_id,km)
   values(uid,case when kind='freight' then 0 else traveled end)
   on conflict(owner_id) do update set
    km=case when kind='freight' then 0 else d.km+excluded.km end,
    legacy_until=case when kind='freight' and delivery is not null then null else d.legacy_until end;
 end if;
 return result;
end $$;

-- New credit uses 5% per week. New rent is 1% of the price in reais, paid in cents.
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
   if k!~'^[1-6]$' or not (homes @> jsonb_build_array(k::int)) then return null;end if;
   price:=(prices->>k::int)::numeric;
   due:=coalesce(old#>>array['leases',k,'due'],old#>>array['leases',k])::int;
   if due is null then
    expected:=jsonb_set(expected,array['leases',k],jsonb_build_object('due',d+7,'amount',price));
   elsif due<=d then
    bank:=bank+coalesce((old#>>array['leases',k,'amount'])::bigint,round(price*1.5));
    expected:=expected #- array['leases',k];
   else return null;end if;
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

revoke all on function moto_private.delivery_pay(text,int,numeric),
 moto_private.settled_life(jsonb,jsonb,jsonb,jsonb),
 moto_private.settled_finance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
