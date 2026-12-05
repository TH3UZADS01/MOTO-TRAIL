begin;

-- Internal receipt and lease tables are accessible only through the checked RPCs.
create schema if not exists moto_private;
revoke all on schema moto_private from public, anon, authenticated;
create table moto_private.writers (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 device uuid not null, login uuid not null, expires_at timestamptz not null,
 window_start timestamptz not null default now(), writes integer not null default 0
);
create index writers_expiration on moto_private.writers(expires_at);
create table moto_private.receipts (
 owner_id uuid references public.moto_progress(owner_id) on delete cascade,
 operation uuid not null, revision bigint not null, kind text not null,
 primary key(owner_id,operation), unique(owner_id,revision)
);
alter table moto_private.writers enable row level security;
alter table moto_private.receipts enable row level security;

create function moto_private.require_login() returns uuid language plpgsql stable set search_path='' as $$
declare login_id uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if not exists(select from auth.sessions s where s.id=login_id and s.user_id=auth.uid())
 then raise exception 'Sessão expirada' using errcode='MT403';end if;
 return login_id;
end $$;

create function public.moto_claim_writer(p_device uuid,p_takeover boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); login_id uuid:=moto_private.require_login();
begin
 if uid is null or login_id is null or p_device is null then raise insufficient_privilege; end if;
 -- Reclaim expired rows in bounded batches; skip leases in use by another transaction.
 delete from moto_private.writers where owner_id in (
  select owner_id from moto_private.writers where expires_at<clock_timestamp()-interval '1 day'
  order by expires_at limit 8 for update skip locked
 );
 insert into moto_private.writers as w(owner_id,device,login,expires_at)
 values(uid,p_device,login_id,clock_timestamp()+interval '150 seconds')
 on conflict(owner_id) do update set device=excluded.device,login=excluded.login,expires_at=excluded.expires_at
 where (w.device=excluded.device and w.login=excluded.login) or w.expires_at<=clock_timestamp() or p_takeover is true;
 return found;
end $$;

create function public.moto_release_writer(p_device uuid) returns void
language sql security definer set search_path='' as $$
 update moto_private.writers set expires_at=clock_timestamp() where owner_id=auth.uid() and device=p_device
 and login=(auth.jwt()->>'session_id')::uuid;
$$;

create function moto_private.require_writer(uid uuid, device_id uuid) returns void
language plpgsql set search_path='' as $$
declare w moto_private.writers;login_id uuid:=moto_private.require_login();
begin
 select * into w from moto_private.writers where owner_id=uid for update;
 if uid is distinct from auth.uid() or not found or w.device is distinct from device_id
 or w.login is distinct from login_id or w.expires_at<=clock_timestamp()
 then raise exception 'Autorização de escrita encerrada' using errcode='MT401'; end if;
 if w.window_start+interval '1 minute'<=clock_timestamp() then
  update moto_private.writers set window_start=clock_timestamp(),writes=1 where owner_id=uid;
 elsif w.writes>=90 then raise exception 'Aguarde' using errcode='MT429';
 else update moto_private.writers set writes=w.writes+1 where owner_id=uid; end if;
end $$;

revoke insert(owner_id,document) on public.moto_progress from authenticated;
drop policy link_own on public.moto_progress;
revoke execute on function public.save_moto_progress(uuid,bigint,jsonb,boolean) from authenticated;
create function public.moto_link_progress(p_owner uuid,p_device uuid,p_document jsonb)
returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
begin
 perform moto_private.require_writer(p_owner,p_device);
 if coalesce(auth.jwt()->>'email','')='' or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
 then raise insufficient_privilege; end if;
 return query insert into public.moto_progress(owner_id,document) values(p_owner,p_document) returning *;
end $$;

create function moto_private.price(id text) returns numeric language sql immutable as $$
 select ('{"pop":0,"cub":12000,"caloi":2478,"urban":8673,"cg150":16107,"sahara":30975,"gsx750":49560,"twister":21240,"africaTwin":74340,"r1200gs":76700}'::jsonb->>id)::numeric;
$$;
create function moto_private.service_prices(id text) returns jsonb language sql immutable as $$
 select '{"pop":[900,450,480,650],"cub":[945,472.5,480,715],"caloi":[405,360,360,390],"urban":[1035,495,528,747.5],"cg150":[1125,517.5,552,780],"twister":[1890,765,792,1170],"sahara":[1980,742.5,816,1365],"gsx750":[4950,1440,1488,2470],"africaTwin":[6300,2025,1728,3575],"r1200gs":[6750,2025,1728,3575]}'::jsonb->id;
$$;
create function moto_private.resale(id text,gear jsonb) returns numeric language plpgsql immutable set search_path='' as $$
declare km numeric:=coalesce((gear->>'km')::numeric,0); bounds int[]:=array[0,100,500,1000,2500,5000,10000];
 loss numeric[]:=array[.15,.20,.25,.30,.40,.50,.60]; depreciation numeric:=.60; i integer;
 parts text[]:=array['motor','freios','pneus','forkCondition']; cost numeric; total numeric:=0; weighted numeric:=0;
begin
 for i in 2..7 loop
  if km<=bounds[i] then depreciation:=loss[i-1]+(km-bounds[i-1])*(loss[i]-loss[i-1])/(bounds[i]-bounds[i-1]);exit;end if;
 end loop;
 for i in 1..4 loop
  cost:=(moto_private.service_prices(id)->>(i-1))::numeric;
  total:=total+cost;weighted:=weighted+cost*coalesce((gear->>parts[i])::numeric,100);
 end loop;
 return round(moto_private.price(id)*(1-depreciation)*(.5+.5*weighted/(100*total)));
end $$;

-- A single active batch per account, priced by the same catalog as the local dealership.
create table moto_private.used_market (
 owner_id uuid primary key references public.moto_progress(owner_id) on delete cascade,
 expires_at timestamptz not null, listings jsonb not null
);
alter table moto_private.used_market enable row level security;
create function public.moto_used_market(p_device uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); batch moto_private.used_market; owned jsonb; v text;
 km int; motor int; brakes int; tyres int; cost numeric;
 palette text[]:=array['#234c91','#b72d32','#eebf29','#e5e5db','#242932','#41836b','#df793b','#864e9d'];
begin
 perform moto_private.require_writer(uid,p_device);
 select * into batch from moto_private.used_market where owner_id=uid;
 if not found or batch.expires_at<=clock_timestamp() then
  select document#>'{data,career,owned}' into strict owned from public.moto_progress where owner_id=uid;
  batch.expires_at:=clock_timestamp()+interval '30 minutes';batch.listings:='[]';
  for v in select id from unnest(array['caloi','urban','cg150','sahara','gsx750','twister','africaTwin','r1200gs']) id
    where not (owned?id) order by random() limit 3 loop
   km:=1400+floor(random()*50601);motor:=45+floor(random()*50);brakes:=45+floor(random()*50);tyres:=45+floor(random()*50);
   cost:=round(round(moto_private.price(v)/1.18*(.43+.38*(motor+brakes+tyres)/300-.10*km/52000))*118)/100;
   batch.listings:=batch.listings||jsonb_build_object('id',gen_random_uuid(),'vehicle',v,'km',km,'motor',motor,
    'freios',brakes,'pneus',tyres,'color',palette[1+floor(random()*8)::int],'price',cost);
  end loop;
  insert into moto_private.used_market values(uid,batch.expires_at,batch.listings) on conflict(owner_id)
   do update set expires_at=excluded.expires_at,listings=excluded.listings;
 end if;
 return jsonb_build_object('pricing',3,'until',floor(extract(epoch from batch.expires_at)*1000),'list',batch.listings);
end $$;
revoke all on function public.moto_used_market(uuid) from public,anon;
grant execute on function public.moto_used_market(uuid) to authenticated;

-- A ride checkpoint can consume fuel, accumulate mileage or wear parts. Only a priced operation
-- may improve a component or add property. Missing legacy levels use the game's factory defaults.
create function moto_private.settled_balance(previous jsonb, proposed jsonb, op jsonb, listing jsonb) returns numeric
language plpgsql immutable set search_path='' as $$
declare a jsonb:=previous->'career'; b jsonb:=proposed->'career'; id text:=op->>'bike'; kind text:=op->>'kind';
 garage jsonb:=a->'garage'; owned jsonb:=a->'owned'; tanks jsonb:=coalesce(a->'tanks','{}');
 default_gear jsonb:='{"box":false,"tyre":"original","motor":100,"freios":100,"pneus":100}';
 caps jsonb:='{"gsx750":17,"twister":14.1,"africaTwin":18.8,"r1200gs":20,"pop":4.2,"cub":3.7,"urban":3,"caloi":2.7,"cg150":14,"sahara":13.8}';
 fields text[]:=array['motor','freios','pneus','forkCondition']; field text:=op->>'field'; v text;
 g jsonb:=coalesce(garage->id,default_gear); n jsonb:=b#>array['garage',id]; gear jsonb; nextgear jsonb;
 cost numeric:=0; change numeric; level numeric; prior numeric; balance numeric:=(a->>'money')::numeric;
 prep jsonb; part text; slot text; rate numeric; factors jsonb:='{"gsx750":2.4,"twister":1.6,"africaTwin":2.9,"r1200gs":3,"pop":1,"cub":1,"urban":0.85,"caloi":0.65,"cg150":1.25,"sahara":1.6}';
begin
 if a-array['owned','garage','tanks','money','pet','market','expedition'] is distinct from
    b-array['owned','garage','tanks','money','pet','market','expedition']
 or previous->'colors' is distinct from proposed->'colors'
 or previous#>'{caramelos,found}' is distinct from proposed#>'{caramelos,found}' then return null; end if;
 if kind<>'checkpoint' and (id is null or not (caps?id) or (kind not in ('buy','used') and not (owned?id))) then return null; end if;
 case kind
 when 'checkpoint' then null;
 when 'buy' then
  if owned?id or (id='cub' and not coalesce((a->>'cubUnlocked')::boolean,false)) then return null;end if;
  cost:=moto_private.price(id);owned:=owned||to_jsonb(id);garage:=jsonb_set(garage,array[id],default_gear||'{"km":0}');
 when 'used' then
  if listing is null or listing->>'vehicle' is distinct from id or owned?id then return null;end if;
  cost:=(listing->>'price')::numeric;owned:=owned||to_jsonb(id);
  garage:=jsonb_set(garage,array[id],default_gear||(listing-array['id','vehicle','price']));
 when 'sell' then
  if jsonb_array_length(owned)<=1 or id=coalesce(previous#>>'{settings,vehicle}','pop') then return null;end if;
  cost:=-moto_private.resale(id,g); owned:=owned-id;garage:=garage-id;
 when 'fuel' then
  level:=(b#>>array['tanks',id])::numeric;
  prior:=coalesce((tanks->>id)::numeric,(caps->>id)::numeric);
  -- Fuel.buy may checkpoint consumption and refuel in the same local commit.
  change:=(op->>'liters')::numeric;
  if change is null or change<=0 or change>(caps->>id)::numeric or level is null or level>prior+change+0.000000001
     or level+1.0/700<change then return null;end if;
  cost:=ceil(change*700-0.00000001)/100; tanks:=jsonb_set(tanks,array[id],to_jsonb(level));
 when 'rescue' then
  level:=(b#>>array['tanks',id])::numeric;
  if coalesce((tanks->>id)::numeric,(caps->>id)::numeric)>.01 or level is null or level not between 0 and .700000001 then return null; end if;
  tanks:=jsonb_set(tanks,array[id],to_jsonb(level));
 when 'repair' then
  if array_position(fields,field) is null then return null;end if;
  change:=(n->>field)::numeric-coalesce((g->>field)::numeric,100);
  if change is null or change<=0 then return null;end if;
  cost:=round((moto_private.service_prices(id)->>(array_position(fields,field)-1))::numeric*change)/100;
  garage:=jsonb_set(garage,array[id],jsonb_set(g,array[field],n->field));
 when 'box' then
  if g->'box'<>'false' then return null;end if;
  cost:=743.40;garage:=jsonb_set(garage,array[id],g||'{"box":true}');
 when 'paint' then
  if coalesce(n->>'color','')!~'^#[0-9a-fA-F]{6}$' then return null;end if;
  cost:=53.10;garage:=jsonb_set(garage,array[id],g||jsonb_build_object('color',n->'color'));
 when 'tyre' then
  if coalesce(n->>'tyre','') not in ('trilha','pista') or n->'tyre'=g->'tyre' then return null;end if;
  cost:=371.70;garage:=jsonb_set(garage,array[id],g||jsonb_build_object('tyre',n->'tyre','pneus',100));
 when 'part' then
  slot:=op->>'field';part:=n#>>array['prep',slot];
  if slot is null or slot not in ('engine','damper','brakes','suspension','gearing') then return null;end if;
  prep:=coalesce(g->'prep','{"engine":"original","gearing":"original","suspension":"original","brakes":"original","bought":[]}');
  select price into rate from (values('damper','sport',80),('damper','reinforced',110),('engine','cam',140),
    ('brakes','improved',95),('suspension','trail',110),('suspension','road',110),('gearing','long',80),('gearing','short',80)) p(s,k,price)
    where s=slot and k=part;
  if part is null or (rate is null and part<>'original') then return null;end if;
  if part<>'original' and not ((prep->'bought')?part) then
   cost:=round(round(rate*(factors->>id)::numeric)*3.5*118)/100;
   prep:=jsonb_set(prep,'{bought}',(prep->'bought')||to_jsonb(part));
  end if;
  garage:=jsonb_set(garage,array[id],g||jsonb_build_object('prep',jsonb_set(prep,array[slot],to_jsonb(part))));
 else return null;
 end case;
 if proposed#>>'{settings,vehicle}' is not null and not (owned?(proposed#>>'{settings,vehicle}')) then return null;end if;
 if cost is null or balance<cost or abs((b->>'money')::numeric-(balance-cost))>0.00000001 or
 not ((b->'owned') @> owned and owned @> (b->'owned')) then return null;end if;
 for v in select jsonb_object_keys(garage) union select jsonb_object_keys(b->'garage') loop
  gear:=coalesce(garage->v,default_gear);nextgear:=b#>array['garage',v];
  if nextgear is null or (not (owned?v) and not (garage?v)) or gear-(fields||array['km']) is distinct from nextgear-(fields||array['km'])
   or coalesce((nextgear->>'km')::numeric,0)<coalesce((gear->>'km')::numeric,0) then return null;end if;
  foreach field in array fields loop
   if coalesce((nextgear->>field)::numeric,100)>coalesce((gear->>field)::numeric,100) then return null;end if;
  end loop;
 end loop;
 for v in select jsonb_object_keys(caps) loop
  if coalesce((b#>>array['tanks',v])::numeric,(caps->>v)::numeric)>
    coalesce((tanks->>v)::numeric,(caps->>v)::numeric)+0.000000001 then return null;end if;
 end loop;
 return balance-cost;
end $$;

create function public.moto_commit(p_owner uuid,p_device uuid,p_expected bigint,p_operation uuid,p_action jsonb,p_document jsonb,p_preferences_only boolean)
returns setof public.moto_progress language plpgsql security definer set search_path='' as $$
declare head public.moto_progress; kind text:=p_action->>'kind'; settled numeric; listing jsonb;
begin
 perform moto_private.require_writer(p_owner,p_device);
 select * into strict head from public.moto_progress where owner_id=p_owner for update;
 if p_operation is null or octet_length(p_document::text)>262144 or octet_length(p_action::text)>512 then raise check_violation;end if;
 if exists(select from moto_private.receipts where owner_id=p_owner and operation=p_operation) then
  if head.document=jsonb_set(p_document,'{data,career,money}',head.document#>'{data,career,money}') and
   abs((p_document#>>'{data,career,money}')::numeric-(head.document#>>'{data,career,money}')::numeric)<=0.00000001
  then return next head;return;end if;
  raise exception 'Operação já processada' using errcode='40001';
 end if;
 if head.cloud_revision is distinct from p_expected then raise serialization_failure;end if;
 if kind='used' then
  select item into listing from moto_private.used_market m cross join lateral jsonb_array_elements(m.listings) item
   where m.owner_id=p_owner and m.expires_at>clock_timestamp() and item->>'id'=p_action->>'listing';
 end if;
 settled:=moto_private.settled_balance(head.document->'data',p_document->'data',p_action,listing);
 if p_document->>'progressId' is distinct from head.document->>'progressId'
 or (p_document->>'revision')::bigint<=(head.document->>'revision')::bigint
 or (p_preferences_only and (p_document->'data')-array['settings','nickname'] is distinct from (head.document->'data')-array['settings','nickname'])
 or settled is null
 then raise check_violation;end if;
 if kind='used' then
  update moto_private.used_market set listings=(select coalesce(jsonb_agg(item),'[]') from jsonb_array_elements(listings) item where item<>listing)
   where owner_id=p_owner;
 end if;
 insert into public.moto_progress_history values(head.owner_id,head.cloud_revision,head.saved_at,head.document) on conflict do nothing;
 update public.moto_progress set document=jsonb_set(p_document,'{data,career,money}',to_jsonb(settled)),saved_at=clock_timestamp(),cloud_revision=head.cloud_revision+1
 where owner_id=p_owner returning * into head;
 delete from moto_private.receipts where owner_id=p_owner and receipts.kind='checkpoint' and revision<head.cloud_revision-128;
 insert into moto_private.receipts values(p_owner,p_operation,head.cloud_revision,kind);
 delete from public.moto_progress_history where owner_id=p_owner and cloud_revision<head.cloud_revision-5;
 return next head;
end $$;
revoke all on all functions in schema moto_private from public,anon,authenticated;
revoke all on function public.moto_claim_writer(uuid,boolean),public.moto_release_writer(uuid),public.moto_link_progress(uuid,uuid,jsonb),public.moto_commit(uuid,uuid,bigint,uuid,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.moto_claim_writer(uuid,boolean),public.moto_release_writer(uuid),public.moto_link_progress(uuid,uuid,jsonb),public.moto_commit(uuid,uuid,bigint,uuid,jsonb,jsonb,boolean) to authenticated;
commit;
