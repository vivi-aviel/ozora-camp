-- Motorhome booking requests from the website, waiting for the owner's decision.
create table if not exists public.rv_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null,
  token text not null,
  data jsonb not null,
  status text not null default 'new',
  owner_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.rv_requests enable row level security;
revoke all on public.rv_requests from anon, authenticated;
grant select on public.rv_requests to authenticated;
drop policy if exists rv_requests_admin on public.rv_requests;
create policy rv_requests_admin on public.rv_requests
  for select to authenticated using (public.is_admin());
