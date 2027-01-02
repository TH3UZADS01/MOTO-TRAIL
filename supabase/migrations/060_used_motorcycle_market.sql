-- Only new batches get the updated prices. Existing offers remain valid until expiry.
begin;
create or replace function public.moto_used_market(p_device uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); batch moto_private.used_market; career jsonb; unlocked boolean;
 v text; slot int:=1; km int; wear int[]; fault int; gear jsonb; cost numeric;
 starts int[]:=array[350,1301,2801,6501,16001];
 ends int[]:=array[1300,2800,6500,16000,52000];
 palette text[]:=array['#234c91','#b72d32','#eebf29','#e5e5db','#242932','#41836b','#df793b','#864e9d'];
begin
 perform moto_private.require_writer(uid,p_device);
 select document#>'{data,career}' into strict career from public.moto_progress where owner_id=uid for update;
 unlocked:=coalesce(career->'completedTrips' ? 'travessia',false);
 select * into batch from moto_private.used_market where owner_id=uid;
 if not found or batch.expires_at<=clock_timestamp() then
  batch.expires_at:=clock_timestamp()+interval '30 minutes';
  batch.listings:='[]';
  for v in
   with available as (
    select id,random() as draw from unnest(array['caloi','urban','cg150','sahara','ktm450','harley',
     'xj6','r15','biz','xt660r','tiger800','saveiro','tiger660','yz450f','crf450r','gsx750','twister','africaTwin','r1200gs']) id
    where not (career->'owned'?id) and (id<>'harley' or unlocked)
   )
   select id from available
   order by (id=(select id from available order by
     case when id in ('biz','cg150') then 0
          when id in ('sahara','tiger660','africaTwin','r1200gs','r15','twister') then 1 else 2 end,
     draw limit 1)) desc,random()
   limit 5
  loop
   km:=starts[slot]+floor(random()*(ends[slot]-starts[slot]+1));
   wear:=array[65+floor(random()*33),65+floor(random()*33),65+floor(random()*33)]::int[];
   fault:=1+floor(random()*3);
   wear[fault]:=15+floor(random()*28);
   if slot in (1,2,5) then wear[1+fault%3]:=30+floor(random()*26);end if;
   gear:=jsonb_build_object('km',km,'motor',wear[1],'freios',wear[2],'pneus',wear[3]);
   cost:=ceil(moto_private.resale_base(v,gear)*1.025);
   batch.listings:=batch.listings||jsonb_build_array(gear||jsonb_build_object(
    'id',gen_random_uuid(),'vehicle',v,'color',palette[1+floor(random()*8)::int],'price',cost));
   slot:=slot+1;
  end loop;
  insert into moto_private.used_market values(uid,batch.expires_at,batch.listings) on conflict(owner_id)
   do update set expires_at=excluded.expires_at,listings=excluded.listings;
 end if;
 if not unlocked then
  select coalesce(jsonb_agg(item order by pos),'[]'::jsonb) into batch.listings
  from jsonb_array_elements(batch.listings) with ordinality as l(item,pos)
  where item->>'vehicle'<>'harley';
 end if;
 return jsonb_build_object('pricing',4,'until',floor(extract(epoch from batch.expires_at)*1000),'list',batch.listings);
end $$;
commit;
