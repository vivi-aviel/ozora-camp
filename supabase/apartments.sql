-- Apartments (accommodation from local owners). Bookings are closed by Aviel; owner gets cash on arrival day.
create table if not exists public.apt_bookings (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default upper(substr(encode(gen_random_bytes(4),'hex'),1,6)),
  rental_slug text not null references public.rentals(slug),
  guest_name text not null, email text, phone text, lang text not null default 'en',
  check_in date not null, check_out date not null, guests int not null check (guests between 1 and 20),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  guest_price numeric, owner_price numeric, cur text not null default 'HUF',
  terms_version text, terms_accepted_at timestamptz,
  paid_at timestamptz, paid_amount numeric, owner_paid_at timestamptz, owner_paid_amount numeric,
  app_token text not null default encode(gen_random_bytes(24),'hex'),
  notes text, created_at timestamptz not null default now(),
  check (check_out > check_in));
alter table public.apt_bookings enable row level security;
create policy admin_all on public.apt_bookings for all to authenticated using (is_admin()) with check (is_admin());
alter table public.rentals add column if not exists drive_min int;          -- public: minutes by car to the festival gate
alter table public.rental_costs add column if not exists address text;      -- private: exact address, only in the confirmation email

-- Website request (public) and busy dates
-- submit_apt_request(p_slug,p_name,p_email,p_phone,p_lang,p_check_in,p_check_out,p_guests,p_note,p_terms_version) -> {ref}
-- apt_busy(p_slug) -> confirmed ranges
-- admin push: trigger admin_notify_apt on insert (admin-notify handles table apt_bookings)
alter table public.apt_bookings add column if not exists confirm_sent_at timestamptz;
