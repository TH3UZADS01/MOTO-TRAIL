-- Moto Trail · aplicar uma vez, depois de 003_writer_and_transactions.sql.
-- Não substitui saves. O cliente reenvia a fila autenticada pelo mesmo moto_commit.
begin;

-- A quilometragem de uma moto usada não é distância percorrida pelo comprador.
create function moto_private.ridden_km(a jsonb,b jsonb) returns numeric
language sql immutable set search_path='' as $$
 select coalesce(sum(greatest(0,coalesce((b#>>array['garage',v,'km'])::numeric,0)
                                     -coalesce((a#>>array['garage',v,'km'])::numeric,0))),0)
 from jsonb_array_elements_text(a->'owned') v where (b->'owned')?v;
$$;

create table moto_private.delivery_progress(
 owner_id uuid primary key references public.moto_progress(owner_id) on delete cascade,
 km numeric not null default 0,
 legacy_until timestamptz
);
create table moto_private.deliveries(
 owner_id uuid references public.moto_progress(owner_id) on delete cascade,
 delivery_id uuid not null,
 primary key(owner_id,delivery_id)
);
alter table moto_private.delivery_progress enable row level security;
alter table moto_private.deliveries enable row level security;
revoke all on moto_private.delivery_progress,moto_private.deliveries from public,anon,authenticated;

-- A versão 003 podia já ter confirmado o hodômetro e recusado só a entrega.
-- Somente contas existentes podem recuperar essas operações sem dados da rota.
insert into moto_private.delivery_progress(owner_id,km,legacy_until)
 select p.owner_id,moto_private.ridden_km(h.document#>'{data,career}',p.document#>'{data,career}'),now()
 from public.moto_progress p left join lateral (
  select document from public.moto_progress_history
  where owner_id=p.owner_id and coalesce(document#>>'{data,career,completedFreights}','0')
    =coalesce(p.document#>>'{data,career,completedFreights}','0')
  order by cloud_revision limit 1
 ) h on true;

-- Custos de operação de career.ts para cargas de 1, 2 e 8 litros.
create function moto_private.delivery_pay(bike text,cargo int,km numeric) returns numeric
language sql immutable set search_path='' as $$
 select greatest(250,round(km*(165+case cargo when 1 then small_load when 2 then medium_load when 8 then large_load end)+8*cargo))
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
 where id=bike and cargo in (1,2,8) and km>0;
$$;

-- Preserva a validação de compras, combustível, desgaste e garagem da 003.
-- moto_commit mantém o bloqueio da conta, revisão e recibo na mesma transação.
alter function moto_private.settled_balance(jsonb,jsonb,jsonb,jsonb) rename to settled_purchase;
create function moto_private.settled_balance(previous jsonb,proposed jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql volatile set search_path='' as $$
declare
 uid uuid:=auth.uid(); kind text:=op->>'kind'; a jsonb:=previous->'career'; b jsonb:=proposed->'career';
 checked jsonb:=previous; action jsonb:=op; result numeric; reward numeric:=0;
 traveled numeric:=moto_private.ridden_km(a,b); available numeric; cutoff timestamptz;
 delivery jsonb:=op->'delivery'; bike text:=delivery->>'vehicle'; route numeric; base_pay numeric;
 trip text; tour jsonb:=a->'expedition'; pets jsonb:=proposed#>'{caramelos,found}';
 old_found jsonb:=previous#>'{caramelos,found}'; required_places jsonb;
begin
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
    select from generate_series(0,5) as bonus
     where floor(base_pay::float8*(1+bonus*.05)::float8+0.5::float8)=reward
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
