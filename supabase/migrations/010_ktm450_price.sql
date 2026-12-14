-- Preserve existing loan schedules. New offers use the updated catalog.
begin;
create or replace function moto_private.price(id text) returns numeric
language sql immutable set search_path='' as $$
 select ('{"pop":0,"cub":12000,"caloi":2478,"urban":8673,"cg150":16107,"sahara":30975,"ktm450":30000,"gsx750":49560,"twister":21240,"africaTwin":74340,"r1200gs":76700}'::jsonb->>id)::numeric;
$$;

-- Refresh cached offers that still include the old KTM price.
update moto_private.used_market set expires_at=now()
where listings @> '[{"vehicle":"ktm450"}]'::jsonb and expires_at>now();
commit;
