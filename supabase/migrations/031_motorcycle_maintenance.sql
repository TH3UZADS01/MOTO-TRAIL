-- 031. Keep the existing writer lock, settlement chain, receipts and recovery RPC.
begin;
-- Do not grandfather unverifiable service receipts from a pre-031 client.
lock table public.moto_progress in share row exclusive mode;
do $preflight$
begin
 if exists(select from public.moto_progress p cross join lateral jsonb_each(p.document#>'{data,career,garage}') g
   where g.value?'maintenance') then
  raise exception 'Manutenção anterior à 031 encontrada. Revisar antes de migrar.';
 end if;
end $preflight$;
create function public.moto_maintenance_version() returns int language sql immutable as $$ select 31 $$;
revoke all on function public.moto_maintenance_version() from public,anon;
grant execute on function public.moto_maintenance_version() to authenticated;
create function moto_private.fresh(v text) returns jsonb language sql immutable as $$
 select jsonb_build_object('oilKm',0,'oilLevel',100,'oilType',case when v='caloi' then '2t' else 'semissintetico' end,
 'leak',false,'plugWear',0,'plugCleanings',0,'batteryCharge',100,'batteryHealth',100,'history','[]'::jsonb);
$$;

create function moto_private.oil_interval(v text,t text) returns numeric language sql immutable as $$
 select round(('{"pop":250,"biz":250,"cub":250,"urban":200,"cg150":300,"r15":350,"twister":400,"sahara":400,
 "ktm450":200,"xj6":500,"harley":500,"gsx750":450,"africaTwin":600,"r1200gs":600}'::jsonb->>v)::numeric*
 case t when 'mineral' then .7 when 'sintetico' then 1.4 else 1 end);
$$;

create function moto_private.part_price(v text,k text,shop boolean) returns numeric language plpgsql immutable as $$
declare scale numeric:=(moto_private.service_prices(v)->>0)::numeric/900; base numeric;
begin
 if scale is null then return null; end if;
 scale:=least(3,scale);
 if k='2t' and v='caloi' then return 15; end if;
 if k='plug' then base:=case when shop then 60 else 25 end;
 elsif k='battery' then base:=case when shop then 220 else 180 end;
 elsif v='caloi' then return null;
 elsif k='gasket' and shop then base:=157.5;
 else
  base:=('{"mineral":45,"semissintetico":60,"sintetico":85}'::jsonb->>regexp_replace(k,'^kit-',''))::numeric;
  base:=case when left(k,4)='kit-' then base+case when shop then 45 else 0 end else base*.6 end;
 end if;
 return round(scale*base,2);
end $$;

create function moto_private.valid_maintenance(c jsonb) returns boolean language plpgsql immutable as $$
declare v text; g jsonb; m jsonb; k text; h jsonb; n jsonb; grade boolean;
begin
 for v,g in select * from jsonb_each(c->'partsStock') loop
  if moto_private.price(v) is null or g='{}' then return false; end if;
  for k,n in select * from jsonb_each(g) loop
   if moto_private.part_price(v,k,false) is null or n::text !~ '^[1-9][0-9]{0,15}$' or n::numeric>9007199254740991 then return false; end if;
  end loop;
 end loop;
 for v,g in select * from jsonb_each(c->'garage') loop
  m:=g->'maintenance';
  if m is null then continue; end if;
  if not (c->'owned'?v) or jsonb_typeof(m)<>'object' or m-array(select jsonb_object_keys(moto_private.fresh(v)))<>'{}'
    or jsonb_typeof(m->'history') is distinct from 'array' or jsonb_array_length(m->'history')>16
    or jsonb_typeof(m->'leak') is distinct from 'boolean' or m->>'oilType' is null
    or moto_private.part_price(v,m->>'oilType',false) is null
    or (case when v='caloi' then m->>'oilType'<>'2t' or m->>'leak'='true' or m->>'oilKm'<>'0'
        else m->>'oilType' not in ('mineral','semissintetico','sintetico') end)
    or (m->>'batteryHealth')::numeric<25 or (m->>'batteryCharge')::numeric>(m->>'batteryHealth')::numeric
    or (m->>'oilKm')::numeric>coalesce((g->>'km')::numeric,0)
    or (m->'plugCleanings')::text !~ '^[0-9]{1,15}$' then return false; end if;
  foreach k in array array['oilKm','oilLevel','plugWear','plugCleanings','batteryCharge','batteryHealth'] loop
   if jsonb_typeof(m->k) is distinct from 'number' or (m->>k)::numeric<0 or
    (k not in ('oilKm','plugCleanings') and (m->>k)::numeric>100) then return false; end if;
  end loop;
  for h in select * from jsonb_array_elements(m->'history') loop
   k:=h->>'kind'; grade:=k in ('oilChange','oilTopUp');
   if k is null or k not in ('oilChange','oilTopUp','leakRepair','plugClean','plugReplace','batteryCharge','batteryReplace')
    or (v='caloi' and k in ('oilChange','leakRepair'))
    or h-array['kind','km','day','oilType']<>'{}' or (h?'oilType')<>grade
    or (grade and (h->>'oilType' is null or case when v='caloi' then h->>'oilType'<>'2t' else h->>'oilType' not in ('mineral','semissintetico','sintetico') end))
    or jsonb_typeof(h->'day') is distinct from 'number' or (h->'day')::text !~ '^[0-9]{1,8}$' or (h->>'day')::numeric>99000000
    or jsonb_typeof(h->'km') is distinct from 'number' or (h->>'km')::numeric not between 0 and coalesce((g->>'km')::numeric,0)
   then return false; end if;
  end loop;
 end loop;
 return true;
exception when others then return false;
end $$;

do $patch$
declare d text;
begin
 select pg_get_constraintdef(oid) into strict d from pg_constraint where conrelid='public.moto_progress'::regclass and conname='valid_snapshot';
 if strpos(d,'''garage''::text')=0 then raise exception 'Unexpected snapshot'; end if;
 alter table public.moto_progress drop constraint valid_snapshot;
 execute 'alter table public.moto_progress add constraint valid_snapshot '||replace(d,'''garage''::text, ''pet''','''garage''::text, ''partsStock''::text, ''pet''');
 d:=pg_get_functiondef('public.moto_valid_data(jsonb)'::regprocedure);
 if strpos(d,'begin')=0 then raise exception 'Unexpected validator'; end if;
 execute replace(d,'begin', 'begin
 if not moto_private.valid_maintenance(c) then return false; end if;');
end $patch$;

-- Reproduce the listing-id draws used by the preview. UUIDs are ASCII.
create function moto_private.draws(key text,seed bigint) returns float8[] language plpgsql immutable as $$
declare i int; a float8[]:='{}';
begin
 for i in 1..length(key) loop seed:=((seed # ascii(substr(key,i,1))::bigint)*16777619)%4294967296; end loop;
 for i in 1..4 loop
  seed:=(1664525*seed+1013904223)%4294967296;
  a:=array_append(a,seed::float8/4294967296);
 end loop;
 return a;
end $$;

create function moto_private.used_condition(v text,key text) returns jsonb language plpgsql immutable as $$
declare o float8[]:=moto_private.draws(key,2166136261); p float8[]:=moto_private.draws(key,1886156135);
 b float8[]:=moto_private.draws(key,1650553972); t text; health float8; wear float8; m jsonb:=moto_private.fresh(v);
begin
 if v='caloi' then m:=m||jsonb_build_object('oilLevel',20+o[1]*80);
 else
  t:=case when o[1]<.5 then 'mineral' when o[1]<.85 then 'semissintetico' else 'sintetico' end;
  m:=m||jsonb_build_object('oilType',t,'oilKm',moto_private.oil_interval(v,t)::float8*
   case when o[2]>=.5 and o[2]<.75 then 1+o[3]*.6 else o[3] end,'leak',o[2]>=.9,
   'oilLevel',case when o[2]>=.9 then 30+30*o[4] when o[2]>=.75 then 20+25*o[4] else 100-30*o[4] end);
 end if;
 wear:=(case when p[1]<.55 then 0 when p[1]<.8 then 30 else 60 end)+30*p[2];
 if v='caloi' then wear:=greatest(wear,(case when p[3]<.55 then 0 when p[3]<.8 then 30 else 60 end)+30*p[4]);end if;
 health:=case when b[1]<.6 then 80+20*b[2] when b[1]<.85 then 60+30*b[2] else 35+25*b[2] end;
 return m||jsonb_build_object('plugWear',wear,'batteryHealth',health,'batteryCharge',
  case when b[1]<.6 then 70+(health-70)*b[3] when b[1]<.85 then 20+30*b[3] else health end);
end $$;

-- Called by the existing public check constraint, including for authenticated reads.
alter function public.moto_valid_data(jsonb) security definer;

create function moto_private.book_bonus(v text,m jsonb) returns numeric language sql immutable as $$
 select case when m is null then 0 else
  case when m->>'leak'='false' and (m->>'oilLevel')::numeric>=35
    and (v='caloi' or (m->>'oilKm')::numeric<moto_private.oil_interval(v,m->>'oilType'))
    and (m->>'plugWear')::numeric<70 and (m->>'batteryHealth')::numeric>=60 then .02 else 0 end
  +.01*(select count(distinct case h->>'kind' when 'oilChange' then 'oil' when 'leakRepair' then 'oil'
    when 'oilTopUp' then case when v='caloi' then 'oil' end
    when 'plugReplace' then 'plug' when 'batteryReplace' then 'battery' end)
    from jsonb_array_elements(m->'history') h) end;
$$;
alter function moto_private.resale(text,jsonb) rename to resale_base;
create function moto_private.resale(id text,gear jsonb) returns numeric language sql immutable as $$
 select least(moto_private.price(id),round(moto_private.resale_base(id,gear)*(1+moto_private.book_bonus(id,gear->'maintenance'))));
$$;

-- Map stock deltas to a single exact document (including removal of empty keys).
create function moto_private.stock_delta(s jsonb,v text,k text,delta int) returns jsonb language plpgsql immutable as $$
declare n numeric:=coalesce((s#>>array[v,k])::numeric,0)+delta;
begin
 if n<0 or k is null then raise check_violation; end if;
 if n=0 then
  s:=s #- array[v,k];
  return case when s->v='{}' then s-v else s end;
 end if;
 return s||jsonb_build_object(v,coalesce(s->v,'{}')||jsonb_build_object(k,n));
end $$;

-- Compare generated values at JS precision. No tolerance on flags, types or logs.
create function moto_private.matches(m jsonb,expected jsonb) returns boolean language plpgsql immutable as $$
declare k text;
begin
 foreach k in array array['oilKm','oilLevel','plugWear','batteryCharge','batteryHealth'] loop
  if abs((m->>k)::numeric-(expected->>k)::numeric)>1e-9 then return false; end if;
  m:=m-k; expected:=expected-k;
 end loop;
 return m=expected;
end $$;

create function moto_private.ride_valid(v text,a jsonb,b jsonb,km numeric,seconds numeric,motor numeric)
returns boolean language plpgsql immutable as $$
declare
 age numeric:=(b->>'oilKm')::numeric-(a->>'oilKm')::numeric;
 loss numeric:=(a->>'oilLevel')::numeric-(b->>'oilLevel')::numeric;
 wear numeric:=(b->>'plugWear')::numeric-(a->>'plugWear')::numeric;
 health numeric:=(a->>'batteryHealth')::numeric-(b->>'batteryHealth')::numeric;
 charge numeric:=(b->>'batteryCharge')::numeric-(a->>'batteryCharge')::numeric;
 life numeric:=('{"pop":500,"biz":500,"cub":500,"urban":500,"cg150":550,"r15":650,"twister":650,"sahara":650,
 "ktm450":400,"xj6":700,"harley":700,"gsx750":700,"africaTwin":800,"r1200gs":800,"caloi":250}'::jsonb->>v)::numeric;
 rate numeric:=case when v='caloi' then .5 else 30/moto_private.oil_interval(v,a->>'oilType') end;
begin
 return a-array['oilKm','oilLevel','leak','plugWear','batteryCharge','batteryHealth']
       =b-array['oilKm','oilLevel','leak','plugWear','batteryCharge','batteryHealth']
  and km between 0 and seconds*.12
  and (a->'leak'=b->'leak' or (a->>'leak'='false' and km>0 and motor<35))
  and age>=0 and abs(age-case when v='caloi' then 0 else km end)<1e-7
  and loss>=0 and loss+1e-7>=least((a->>'oilLevel')::numeric,km*(rate+case when a->>'leak'='true' then .15 else 0 end))
  and loss<=1e-7+km*(case when v='caloi' then rate else rate*case when motor<50 then 3 else 2 end end+case when b->>'leak'='true' then .15 else 0 end)
  and wear>=0 and wear+1e-7>=least(100-(a->>'plugWear')::numeric,100*km/life)
  and wear<=1.0000001+seconds/120+floor(seconds/300)+km*case when v='caloi' then 300 else 150 end/life
  and health>=0 and health+1e-7>=least((a->>'batteryHealth')::numeric-25,km/500)
  and health<=km/500+2*(1+floor(seconds/48))+1e-7
  and charge<=seconds*case when km>0 then 2.5 else .5 end/60+1e-7
  and charge>=-5-10*seconds;
end $$;

-- Server time credit is spent once, even when many offline receipts arrive together.
create table moto_private.ride_time(
 owner_id uuid primary key references public.moto_progress on delete cascade,
 last_at timestamptz not null, remaining numeric not null, queued numeric not null
);
-- Only the privileged commit path maintains this clock. No client policies.
alter table moto_private.ride_time enable row level security;
revoke all on moto_private.ride_time from public,anon,authenticated;

create function moto_private.settle_maintenance(owner uuid,saved timestamptz,prior jsonb,doc jsonb,op jsonb,listing jsonb)
returns numeric language plpgsql security invoker set search_path='' as $$
declare
 a jsonb:=prior#>'{data,career}'; b jsonb:=doc#>'{data,career}';
 old_data jsonb:=prior->'data'; new_data jsonb:=doc->'data';
 stock jsonb:=coalesce(a->'partsStock','{}'); next_stock jsonb:=coalesce(b->'partsStock','{}');
 kind text:=op->>'kind'; target text:=op->>'bike'; k text:=op->>'field'; v text;
 service text:=('{"oil_change":"oilChange","oil_topup":"oilTopUp","leak_repair":"leakRepair","plug_clean":"plugClean","plug_replace":"plugReplace","battery_charge":"batteryCharge","battery_replace":"batteryReplace"}'::jsonb->>kind);
 cost numeric:=0; balance numeric:=(a->>'money')::numeric; shop boolean:=stock=next_stock;
 g jsonb; n jsonb; m jsonb; x jsonb; expected jsonb; h jsonb; log jsonb; day int; km numeric; count int; diff numeric;
 now_at timestamptz:=clock_timestamp(); budget numeric; queued numeric; spent numeric:=0; seconds numeric; dt numeric; changes int:=0;
begin
 if not moto_private.valid_maintenance(b) or kind is null then return null; end if;
 select remaining+extract(epoch from now_at-last_at),r.queued into budget,queued
 from moto_private.ride_time r where owner_id=owner;
 budget:=coalesce(budget,extract(epoch from now_at-saved)+3);
 dt:=greatest(0,extract(epoch from (doc->>'updatedAt')::timestamptz-(prior->>'updatedAt')::timestamptz));
 -- Carry time across adjacent fuel, dirt and wear saves.
 queued:=least(budget,coalesce(queued,3)+dt);
 seconds:=queued;
 day:=floor(coalesce((b#>>'{finance,time}')::numeric,0)/3600000);
 if kind='maintenance_buy' or service is not null then
  if target is null or not (a->'owned'?target) or a->'owned'<>b->'owned' then return null; end if;
  if kind='maintenance_buy' then
   cost:=moto_private.part_price(target,k,false);
   if cost is null then return null; end if;
   stock:=moto_private.stock_delta(stock,target,k,1);
  end if;
 end if;
 for v in select jsonb_array_elements_text(a->'owned') union select jsonb_array_elements_text(b->'owned') loop
  g:=a#>array['garage',v]; n:=b#>array['garage',v];
  m:=coalesce(g->'maintenance',moto_private.fresh(v)); x:=n->'maintenance';
  if not (a->'owned'?v) then
   if kind='used' then
    if listing is null or moto_private.matches(x,moto_private.used_condition(v,listing->>'id')) is not true then return null; end if;
   elsif x is not null then return null; end if;
  elsif not (b->'owned'?v) then
   if kind not in ('sell','repossession') then return null; end if;
  elsif x is null and g?'maintenance' then
   raise exception 'Manutenção ausente. Atualize o jogo.' using errcode='23514';
  elsif service is not null and (v=target or (kind='battery_charge' and x is distinct from g->'maintenance')) then
   if x is null or coalesce((g->>'km')::numeric,0)<>coalesce((n->>'km')::numeric,0) then return null; end if;
   changes:=changes+1;
   expected:=m;
   h:=jsonb_build_object('kind',service,'day',day,'km',coalesce((n->>'km')::numeric,0));
   k:=null;
   case kind
    when 'oil_change' then
     if v='caloi' then return null; end if;
     k:='kit-'||(x->>'oilType');
     expected:=m||jsonb_build_object('oilKm',0,'oilLevel',100,'oilType',x->>'oilType');
     h:=h||jsonb_build_object('oilType',x->>'oilType');
    when 'oil_topup' then
     if (m->>'oilLevel')::numeric>=100 then return null; end if;
     k:=m->>'oilType'; expected:=m||'{"oilLevel":100}'::jsonb;
     h:=h||jsonb_build_object('oilType',k);
    when 'leak_repair' then
     if m->>'leak'<>'true' then return null; end if;
     k:='gasket'; expected:=m||'{"leak":false}'::jsonb;
    when 'plug_clean' then
     if (m->>'plugWear')::numeric<=0 then return null; end if;
     count:=(m->>'plugCleanings')::int;
     diff:=(m->>'plugWear')::numeric*case count when 0 then .4 when 1 then .6 when 2 then .8 else .9 end;
     if abs(diff-(x->>'plugWear')::numeric)>1e-10 then return null; end if;
     expected:=m||jsonb_build_object('plugWear',x->'plugWear','plugCleanings',count+1);
    when 'plug_replace' then
     if (m->>'plugWear')::numeric=0 and (m->>'plugCleanings')::numeric=0 then return null; end if;
     k:='plug'; expected:=m||'{"plugWear":0,"plugCleanings":0}'::jsonb;
    when 'battery_charge' then
     if m->'batteryCharge'=m->'batteryHealth' then return null; end if;
     expected:=m||jsonb_build_object('batteryCharge',m->'batteryHealth');
    when 'battery_replace' then
     if (m->>'batteryCharge')::numeric=100 then return null; end if;
     k:='battery'; expected:=m||'{"batteryCharge":100,"batteryHealth":100}'::jsonb;
   end case;
   if k is not null then
    if shop then cost:=moto_private.part_price(v,k,true);
    else stock:=moto_private.stock_delta(stock,v,k,-1); end if;
   end if;
   log:=(m->'history')||h;
   if jsonb_array_length(log)>16 then log:=log-0; end if;
   if x is distinct from (expected||jsonb_build_object('history',log)) then return null; end if;
  elsif x is not null and (x<>m or g->'km' is distinct from n->'km') then
   km:=coalesce((n->>'km')::numeric,0)-coalesce((g->>'km')::numeric,0);
   if service is not null or kind='maintenance_buy' or moto_private.ride_valid(v,m,x,km,seconds,coalesce((n->>'motor')::numeric,100)) is not true then return null; end if;
   spent:=spent+greatest(km/.12,
    ((x->>'batteryCharge')::numeric-(m->>'batteryCharge')::numeric)*case when km>0 then 24 else 120 end,
    ((x->>'plugWear')::numeric-(m->>'plugWear')::numeric-1-km*1.2)*60);
  end if;
  -- Preserve the sold bike for the earlier resale calculation.
  if not (kind='sell' and v is not distinct from target) then
   old_data:=old_data #- array['career','garage',v,'maintenance'];
  end if;
  new_data:=new_data #- array['career','garage',v,'maintenance'];
 end loop;
 if cost is null or cost>balance or stock<>next_stock or (service is not null and changes=0)
  or (changes>1 and not coalesce((a#>>'{needs,energy}')::numeric<=15 and (b#>>'{needs,energy}')::numeric in (70,100) and jsonb_array_length(a->'homes')>0,false))
 then return null; end if;
 if service is not null or kind='maintenance_buy' then
  if abs((b->>'money')::numeric-(balance-cost))>1e-8 then return null; end if;
  new_data:=jsonb_set(new_data,'{career,money}',to_jsonb(balance));
  op:='{"kind":"checkpoint"}';
 end if;
 if spent>seconds+1e-6 then return null; end if;
 insert into moto_private.ride_time values(owner,now_at,greatest(0,budget-spent),least(10,greatest(0,queued-spent)))
 on conflict(owner_id) do update set last_at=excluded.last_at,remaining=excluded.remaining,queued=excluded.queued;
 return moto_private.settled_balance(old_data #- '{career,partsStock}',new_data #- '{career,partsStock}',op,listing)-cost;
end $$;

-- Preserve the maintenance projection verbatim across a whole-save replacement.
create function moto_private.book(c jsonb) returns jsonb language sql immutable as $$
 select jsonb_build_object('stock',coalesce(c->'partsStock','{}'),'bikes',
  (select jsonb_object_agg(key,value->'maintenance') from jsonb_each(c->'garage') where value?'maintenance'));
$$;

do $patch$
declare d text; needle text;
begin
 d:=pg_get_functiondef('public.moto_commit(uuid,uuid,bigint,uuid,jsonb,jsonb,boolean)'::regprocedure);
 needle:=$q$moto_private.settled_balance(head.document->'data',p_document->'data',p_action,listing)$q$;
 if strpos(d,needle)=0 then raise exception 'Unexpected commit'; end if;
 execute replace(d,needle,'moto_private.settle_maintenance(p_owner,head.saved_at,head.document,p_document,p_action,listing)');

 d:=pg_get_functiondef('public.moto_replace_progress(uuid,uuid,bigint,jsonb)'::regprocedure);
 needle:='return query select * from public.moto_replace_before_sunday';
 if strpos(d,needle)=0 then raise exception 'Unexpected replace'; end if;
 execute replace(d,needle,$q$if moto_private.book(prior#>'{data,career}')<>moto_private.book(p_document#>'{data,career}')
 then raise exception 'Manutenção divergente. Recupere pelo histórico.' using errcode='23514'; end if;
 $q$||needle);

 d:=pg_get_functiondef('public.moto_link_progress(uuid,uuid,jsonb)'::regprocedure);
 needle:='return query insert into public.moto_progress';
 if strpos(d,needle)=0 then raise exception 'Unexpected link'; end if;
 execute replace(d,needle,$q$if coalesce(p_document#>'{data,career,partsStock}','{}')<>'{}' or exists(
 select from jsonb_each(p_document#>'{data,career,garage}') g where g.value#>'{maintenance,history}'<>'[]'
 or (g.value#>>'{maintenance,plugCleanings}')::numeric>0)
 then raise exception 'Importação sem recibos de manutenção.' using errcode='23514'; end if;
 $q$||needle);
end $patch$;
revoke all on all functions in schema moto_private from public,anon,authenticated;
commit;
