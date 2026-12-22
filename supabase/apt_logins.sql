-- Apartments app logins:
--  * guest: QR per apartment (apt.html?d=<door code>) + booking ref or phone -> the current booking only
--    (from 2 days before arrival to 3 days after departure). The email link (apt.html?b=&k=) still works.
--  * host: phone + 4-digit PIN that Aviel sets.
--  * Aviel: username + password (username -> his Supabase email).
-- providers and apt_bookings are only read, never changed.

create table if not exists public.apt_doors (          -- one QR code per apartment
  rental_slug text primary key references public.rentals(slug) on delete cascade,
  code text not null unique default lower(encode(extensions.gen_random_bytes(6),'hex')),
  updated_at timestamptz not null default now());

create table if not exists public.apt_host_pins (       -- host PIN (hashed)
  provider_id uuid primary key references public.providers(id) on delete cascade,
  pin_hash text not null, updated_at timestamptz not null default now());

create table if not exists public.apt_login_fails (     -- brute-force brake
  id bigint generated always as identity primary key, k text not null, at timestamptz not null default now());
create index if not exists apt_login_fails_k on public.apt_login_fails (k, at);

create table if not exists public.admin_usernames (     -- Aviel's username -> his login email
  username text primary key, email text not null);

do $$ declare t text; begin
  foreach t in array array['apt_doors','apt_host_pins','apt_login_fails','admin_usernames'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop; end $$;

create or replace function public._apt_digits(p text) returns text language sql immutable as $$ select regexp_replace(coalesce(p,''), '\D', '', 'g') $$;
create or replace function public._apt_too_many(p_k text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select count(*) >= 8 from public.apt_login_fails where k = p_k and at > now() - interval '15 minutes' $$;
revoke all on function public._apt_too_many(text) from public, anon, authenticated;

-- guest: apartment QR + booking ref or phone
create or replace function public.apt_guest_door(p_code text, p_id text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_slug text; v_id text := upper(trim(coalesce(p_id,''))); v_d text := public._apt_digits(p_id); b public.apt_bookings;
begin
  delete from public.apt_login_fails where at < now() - interval '1 day';
  select rental_slug into v_slug from public.apt_doors where code = lower(trim(coalesce(p_code,'')));
  if v_slug is null then return jsonb_build_object('error', 'bad door'); end if;
  if public._apt_too_many('door:' || v_slug) then return jsonb_build_object('error', 'too many'); end if;
  select * into b from public.apt_bookings x
   where x.rental_slug = v_slug and x.status = 'confirmed'
     and current_date between x.check_in - 2 and x.check_out + 3
     and (upper(x.ref) = v_id or (length(v_d) >= 7 and right(public._apt_digits(x.phone), 9) = right(v_d, 9)))
   order by x.check_in limit 1;
  if b.id is null then
    insert into public.apt_login_fails (k) values ('door:' || v_slug);   -- kept: we return instead of raising
    return jsonb_build_object('error', 'no booking');
  end if;
  return jsonb_build_object('b', b.id, 'k', b.app_token);
end $$;

create or replace function public.apt_door_house(p_code text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('he', r.name_he, 'en', r.name_en, 'hu', r.name_hu)
  from public.apt_doors d join public.rentals r on r.slug = d.rental_slug where d.code = lower(trim(coalesce(p_code,'')));
$$;

-- host: phone + PIN -> a login token (same table as the links Aviel creates)
create or replace function public.apt_host_login(p_phone text, p_pin text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_d text := right(public._apt_digits(p_phone), 9); v_p uuid; v_tok text;
begin
  if length(v_d) < 7 then return jsonb_build_object('error', 'bad login'); end if;
  if public._apt_too_many('host:' || v_d) then return jsonb_build_object('error', 'too many'); end if;
  select p.id into v_p from public.providers p join public.apt_host_pins h on h.provider_id = p.id
   where right(public._apt_digits(p.phone), 9) = v_d and h.pin_hash = extensions.crypt(coalesce(p_pin,''), h.pin_hash)
     and exists (select 1 from public.rentals r where r.provider_id = p.id and r.kind = 'apartment')
   limit 1;
  if v_p is null then
    insert into public.apt_login_fails (k) values ('host:' || v_d);
    return jsonb_build_object('error', 'bad login');
  end if;
  insert into public.apt_host_access (provider_id, label) values (v_p, 'login') returning token into v_tok;
  return jsonb_build_object('p', v_p, 'k', v_tok);
end $$;

-- Aviel sets a host PIN (4-6 digits); old phone logins of that host stop working
create or replace function public.apt_admin_set_pin(p_provider uuid, p_pin text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if coalesce(p_pin,'') !~ '^\d{4,6}$' then raise exception 'pin 4-6 digits'; end if;
  insert into public.apt_host_pins (provider_id, pin_hash, updated_at) values (p_provider, extensions.crypt(p_pin, extensions.gen_salt('bf')), now())
  on conflict (provider_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  update public.apt_host_access set revoked = true where provider_id = p_provider and label = 'login';
end $$;

-- Aviel: username -> email for the normal Supabase password login
create or replace function public.admin_login_email(p_username text) returns text
language sql stable security definer set search_path to 'public' as $$
  select email from public.admin_usernames where username = lower(trim(coalesce(p_username,'')));
$$;

revoke all on function public.apt_guest_door(text,text), public.apt_door_house(text), public.apt_host_login(text,text), public.admin_login_email(text), public.apt_admin_set_pin(uuid,text) from public;
grant execute on function public.apt_guest_door(text,text), public.apt_door_house(text), public.apt_host_login(text,text), public.admin_login_email(text) to anon, authenticated;
grant execute on function public.apt_admin_set_pin(uuid,text) to authenticated;

-- every apartment gets a door code now (new apartments get one when Aviel opens the apartments page)
insert into public.apt_doors (rental_slug) select slug from public.rentals where kind = 'apartment' on conflict do nothing;

-- 2026-12-23: Aviel chooses the owner's login code himself: 4–20 letters/digits, not case-sensitive
-- (stored and compared in lower case, spaces trimmed). Phone login unchanged (last 9 digits).
create or replace function public.apt_admin_set_pin(p_provider uuid, p_pin text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare v text := lower(trim(coalesce(p_pin,'')));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if v !~ '^[a-z0-9]{4,20}$' then raise exception 'code 4-20 letters/digits'; end if;
  insert into public.apt_host_pins (provider_id, pin_hash, updated_at) values (p_provider, extensions.crypt(v, extensions.gen_salt('bf')), now())
    on conflict (provider_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  update public.apt_host_access set revoked = true where provider_id = p_provider and label = 'login';
end $function$;

create or replace function public.apt_host_login(p_phone text, p_pin text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_d text := right(public._apt_digits(p_phone), 9); v_p uuid; v_tok text; v_c text := lower(trim(coalesce(p_pin,'')));
begin
  if length(v_d) < 7 then return jsonb_build_object('error', 'bad login'); end if;
  if public._apt_too_many('host:' || v_d) then return jsonb_build_object('error', 'too many'); end if;
  select p.id into v_p from public.providers p join public.apt_host_pins h on h.provider_id = p.id
   where right(public._apt_digits(p.phone), 9) = v_d and h.pin_hash = extensions.crypt(v_c, h.pin_hash)
     and exists (select 1 from public.rentals r where r.provider_id = p.id) limit 1;
  if v_p is null then insert into public.apt_login_fails (k) values ('host:' || v_d); return jsonb_build_object('error', 'bad login'); end if;
  insert into public.apt_host_access (provider_id, label) values (v_p, 'login') returning token into v_tok;
  return jsonb_build_object('p', v_p, 'k', v_tok);
end $function$;

-- 2026-12-23 (Aviel's request via the site chat): keep the code readable for the owner's confirm-booking email.
-- pin_plain is readable ONLY by service_role; pages can read just provider_id and updated_at.
alter table public.apt_host_pins add column if not exists pin_plain text;
revoke all on public.apt_host_pins from anon, authenticated;
grant select (provider_id, updated_at) on public.apt_host_pins to authenticated;
grant select, insert, update, delete on public.apt_host_pins to service_role;

create or replace function public.apt_admin_set_pin(p_provider uuid, p_pin text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare v text := lower(trim(coalesce(p_pin,'')));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if v !~ '^[a-z0-9]{4,20}$' then raise exception 'code 4-20 letters/digits'; end if;
  insert into public.apt_host_pins (provider_id, pin_hash, pin_plain, updated_at) values (p_provider, extensions.crypt(v, extensions.gen_salt('bf')), v, now())
    on conflict (provider_id) do update set pin_hash = excluded.pin_hash, pin_plain = excluded.pin_plain, updated_at = now();
  update public.apt_host_access set revoked = true where provider_id = p_provider and label = 'login';
end $function$;
