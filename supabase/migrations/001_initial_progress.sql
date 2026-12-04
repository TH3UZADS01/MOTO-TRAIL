begin;

-- Imported economies are snapshots of local play. Only the server may ever
-- promote one to an authoritative balance in a future migration.
create table public.moto_progress (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  document jsonb not null,
  progress_id uuid generated always as ((document->>'progressId')::uuid) stored not null unique,
  linked_at timestamptz not null default now(),
  provenance text not null default 'local_unverified' check (provenance = 'local_unverified'),
  constraint valid_snapshot check ((
    jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 262144
    and document - array['version','progressId','updatedAt','revision','data'] = '{}'::jsonb
    and document->'version' = '1'::jsonb
    and jsonb_typeof(document->'updatedAt') = 'string'
    and (document->>'updatedAt')::timestamptz is not null
    and jsonb_typeof(document->'revision') = 'number'
    and (document->>'revision') ~ '^[0-9]{1,16}$'
    and jsonb_typeof(document->'data') = 'object'
    and (document->'data') - array['career','settings','colors','dirt','explored','caramelos','soloPosition','nickname'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career}') = 'object'
    and (document#>'{data,career}') - array['money','owned','garage','pet','cubUnlocked','tanks','completedTrips','expedition','market'] = '{}'::jsonb
    and jsonb_typeof(document#>'{data,career,money}') = 'number'
    and (document#>>'{data,career,money}')::numeric between 0 and 9007199254740991
    and jsonb_typeof(document#>'{data,career,garage}') = 'object'
    and jsonb_array_length(document#>'{data,career,owned}') between 1 and 10
    and (document#>'{data,career,owned}') <@ '["gsx750","twister","africaTwin","r1200gs","pop","cub","urban","caloi","cg150","sahara"]'::jsonb
  ) is true)
);

alter table public.moto_progress enable row level security;
revoke all on public.moto_progress from public, anon, authenticated;
grant select, insert (owner_id, document) on public.moto_progress to authenticated;
create policy read_own on public.moto_progress for select to authenticated
  using (owner_id = (select auth.uid()));
create policy link_own on public.moto_progress for insert to authenticated
  with check (owner_id = (select auth.uid()) and coalesce((select auth.jwt())->>'email','') <> ''
              and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false');
commit;
