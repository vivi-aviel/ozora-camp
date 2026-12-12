-- Service owners (motorhomes, apartments, ...) and their rental units.
-- Named "rentals" so it does not touch the camp rooms table "units".
-- Customer prices are public; owner prices and owner contact details are private (admin + server only).

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,                 -- shown in Agreement A (legal name)
  email text not null,                -- requests and signed contracts go here (never shown to customers)
  phone text,                         -- given to the customer only at pickup
  lang text not null default 'en' check (lang in ('hu','en','he')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.rentals (
  slug text primary key,              -- used in links, e.g. 'big', 'small'
  kind text not null default 'motorhome' check (kind in ('motorhome','apartment')),
  provider_id uuid not null references public.providers(id),
  name_he text not null,
  name_en text not null,
  name_hu text,
  capacity int not null default 2,
  owner_name text not null,           -- public: the lessor's name printed in Agreement A
  price jsonb not null,               -- public customer price: {day, clean, gas, legs:{camp,bud,air}, deposit}
  active boolean not null default true,
  sort int not null default 0
);

create table if not exists public.rental_costs (
  slug text primary key references public.rentals(slug) on delete cascade,
  owner_price jsonb not null          -- private owner price: {day, fixed, legs:{camp,bud,air}}
);

alter table public.providers enable row level security;
alter table public.rentals enable row level security;
alter table public.rental_costs enable row level security;

grant select on public.rentals to anon, authenticated;
grant select, insert, update, delete on public.providers, public.rentals, public.rental_costs to authenticated;
grant select, insert, update, delete on public.providers, public.rentals, public.rental_costs to service_role;

drop policy if exists rentals_public_read on public.rentals;
create policy rentals_public_read on public.rentals for select to anon, authenticated using (active or public.is_admin());
drop policy if exists rentals_admin on public.rentals;
create policy rentals_admin on public.rentals for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists providers_admin on public.providers;
create policy providers_admin on public.providers for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists rental_costs_admin on public.rental_costs;
create policy rental_costs_admin on public.rental_costs for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Seed: József and his two motorhomes (prices as today). Safe to run more than once.
do $$
declare v_id uuid;
begin
  select id into v_id from public.providers where email = 'foglalas.lakoauto@gmail.com';
  if v_id is null then
    insert into public.providers (name, email, phone, lang, notes)
    values ('Vidák József', 'foglalas.lakoauto@gmail.com', '+36 20 267 5200', 'hu', 'Owner contract signed 25 Nov 2026')
    returning id into v_id;
  end if;
  insert into public.rentals (slug, kind, provider_id, name_he, name_en, name_hu, capacity, owner_name, price, sort) values
    ('big', 'motorhome', v_id, 'קרוואן גדול – Fiat Ducato', 'Large motorhome – Fiat Ducato', 'Nagy lakóautó – Fiat Ducato', 6, 'Vidák József, Hungary',
     '{"day":360,"clean":150,"gas":50,"legs":{"camp":100,"bud":200,"air":200},"deposit":1500}', 1),
    ('small', 'motorhome', v_id, 'קרוואן קומפקטי – Citroën Jumper', 'Compact motorhome – Citroën Jumper', 'Kompakt lakóautó – Citroën Jumper', 3, 'Vidák József, Hungary',
     '{"day":360,"clean":150,"gas":50,"legs":{"camp":100,"bud":200,"air":200},"deposit":1500}', 2)
  on conflict (slug) do nothing;
  insert into public.rental_costs (slug, owner_price) values
    ('big',   '{"day":200,"fixed":200,"legs":{"camp":100,"bud":200,"air":200}}'),
    ('small', '{"day":200,"fixed":200,"legs":{"camp":100,"bud":200,"air":200}}')
  on conflict (slug) do nothing;
end $$;
