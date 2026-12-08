insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nivo-renders', 'nivo-renders', false, 6291456, array['application/octet-stream'])
on conflict (id) do nothing;

drop policy if exists nivo_render_part_insert on storage.objects;
create policy nivo_render_part_insert on storage.objects for insert to authenticated
with check (bucket_id = 'nivo-renders' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists nivo_render_part_read on storage.objects;
create policy nivo_render_part_read on storage.objects for select to authenticated
using (bucket_id = 'nivo-renders' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.nivo_renders (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  filename text not null check (length(filename) > 0),
  mime text not null check (mime in ('image/png','video/mp4','application/zip')),
  bytes bigint not null check (bytes > 0),
  parts integer not null check (parts = ceil(bytes::numeric / 6291456)),
  created_at timestamptz not null default now()
);
create index if not exists nivo_renders_owner_created on public.nivo_renders(owner_id, created_at desc, id);
alter table public.nivo_renders enable row level security;
revoke all on public.nivo_renders from public, anon, authenticated;
grant select, insert on public.nivo_renders to authenticated;
drop policy if exists nivo_render_insert on public.nivo_renders;
create policy nivo_render_insert on public.nivo_renders for insert to authenticated
with check (owner_id = (select auth.uid()));
drop policy if exists nivo_render_read on public.nivo_renders;
create policy nivo_render_read on public.nivo_renders for select to authenticated
using (owner_id = (select auth.uid()));
