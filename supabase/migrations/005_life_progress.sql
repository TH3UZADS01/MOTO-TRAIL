-- Moto Trail Cloud. Apply once after 004_progress_rewards.sql.
-- No saves, receipts or queued revision IDs are replaced.
begin;
do $$ begin
 if to_regclass('moto_private.delivery_progress') is null then raise exception 'Apply 004_progress_rewards.sql first';end if;
end $$;

create or replace function public.moto_valid_life(d jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 c jsonb:=d->'career'; n jsonb:=c->'needs'; bag jsonb:=n->'bag'; k text; units int:=0;
begin
 if d?'clothingDirt' and (jsonb_typeof(d->'clothingDirt')<>'number' or (d->>'clothingDirt')::numeric not between 0 and 1) then return false;end if;
 if c?'sleepHours' and c->'sleepHours' not in ('0','6','12','18') then return false;end if;
 if c?'homes' and (jsonb_typeof(c->'homes')<>'array' or not (c->'homes' <@ '[1,2,3,4,5,6]'::jsonb)
     or jsonb_array_length(c->'homes')<>(select count(distinct v) from jsonb_array_elements(c->'homes') v)) then return false;end if;
 if n is null then return true;end if;
 if jsonb_typeof(n) is distinct from 'object' or jsonb_typeof(n->'enabled') is distinct from 'boolean'
  or n-array['enabled','food','water','energy','coffee','bag']<>'{}'::jsonb
  or jsonb_typeof(bag) is distinct from 'object' or bag-array['water','meal','coffee']<>'{}'::jsonb then return false;end if;
 foreach k in array array['food','water','energy','coffee'] loop
  if jsonb_typeof(n->k) is distinct from 'number' or (n->>k)::numeric not between 0 and (case when k='coffee' then 300 else 100 end)
  then return false;end if;
 end loop;
 foreach k in array array['water','meal','coffee'] loop
  if jsonb_typeof(bag->k) is distinct from 'number' or (bag->>k)!~'^[0-8]$' then return false;end if;
  units:=units+(bag->>k)::int;
 end loop;
 return units<=8;
exception when data_exception then return false;
end $$;
revoke all on function public.moto_valid_life(jsonb) from public,anon;
grant execute on function public.moto_valid_life(jsonb) to authenticated;

alter table public.moto_progress drop constraint valid_snapshot;
alter table public.moto_progress add constraint valid_snapshot check ((
    jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 262144
    and document - array['version','progressId','updatedAt','revision','data'] = '{}'::jsonb
    and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'updatedAt') = 'string'
    and (document->>'updatedAt')::timestamptz is not null
    and jsonb_typeof(document->'revision') = 'number'
    and (document->>'revision') ~ '^[0-9]{1,16}$'
    and jsonb_typeof(document->'data') = 'object'
    and (document->'data') - array['career','settings','colors','dirt','clothingDirt','explored','caramelos','soloPosition','nickname'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career}') = 'object'
    and (document#>'{data,career}') - array['money','owned','garage','pet','cubUnlocked','tanks','completedTrips','completedFreights','homes','sleepHours','needs','expedition','market'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career,money}') = 'number'
    and (document#>>'{data,career,money}')::numeric between 0 and 9007199254740991
    and jsonb_typeof(document#>'{data,career,garage}') = 'object'
    and jsonb_array_length(document#>'{data,career,owned}') between 1 and 10
    and (document#>'{data,career,owned}') <@ '["gsx750","twister","africaTwin","r1200gs","pop","cub","urban","caloi","cg150","sahara"]'::jsonb
    and public.moto_valid_life(document->'data')
  ) is true);

create or replace function moto_private.delivery_pay(bike text,cargo int,km numeric) returns numeric
language sql immutable set search_path='' as $$
 select greatest(250,round(km*(165+case cargo when 0 then 2*small_load-medium_load when 1 then small_load when 2 then medium_load when 8 then large_load end)+8*cargo))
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

create or replace function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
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
  if reward is null or reward<250 then return null;end if;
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
  reward:=case trip when 'vila' then 760.5 when 'interior' then 955.5
   when 'travessia' then case when tour->>'expanded'='true' then 10900.5 else 3159 end end;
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
revoke all on function moto_private.ridden_km(jsonb,jsonb),
 moto_private.delivery_pay(text,int,numeric),
 moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
commit;
