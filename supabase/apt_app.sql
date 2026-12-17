-- Apartments app (apt.html guest, host.html owner, admin/apts.html Aviel).
-- Separate from the rooms app: own tables, own push function (apt-push), own cron job.
-- Guest and owner talk only through the app; contact details are blocked; Aviel sees everything.
-- All tables: RLS on, only admin can read directly; guests and owners go through security definer RPCs with their token.

-- ---------- tables ----------
create table if not exists public.apt_host_access (
  token text primary key default encode(gen_random_bytes(24),'hex'),
  provider_id uuid not null references public.providers(id) on delete cascade,
  label text not null default 'owner',          -- owner / rep
  revoked boolean not null default false,
  created_at timestamptz not null default now());

create table if not exists public.apt_info (       -- entry instructions per apartment (address stays in rental_costs)
  rental_slug text primary key references public.rentals(slug) on delete cascade,
  entry text, entry_lang text not null default 'he', entry_tr jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now());

create table if not exists public.apt_issues (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.apt_bookings(id) on delete cascade,
  provider_id uuid not null,
  key text not null check (key in ('no_entry','no_water','no_power','no_hot_water','leak','danger','other','emergency')),
  urgent boolean not null default false,
  note text, note_tr jsonb not null default '{}'::jsonb, lang text,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  host_seen_at timestamptz, resolved_at timestamptz, resolved_by text, admin_alerted_at timestamptz);

create table if not exists public.apt_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.apt_bookings(id) on delete cascade,   -- null for the host_admin channel
  provider_id uuid not null,
  channel text not null check (channel in ('main','guest_admin','host_admin')),
  sender text not null check (sender in ('guest','host','admin')),
  body text not null, lang text, tr jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  seen_guest_at timestamptz, seen_host_at timestamptz, seen_admin_at timestamptz);
create index if not exists apt_messages_b on public.apt_messages (booking_id, created_at);
create index if not exists apt_messages_p on public.apt_messages (provider_id, created_at);

create table if not exists public.apt_blocked (     -- attempts to share contact details (never delivered)
  id uuid primary key default gen_random_uuid(),
  booking_id uuid, provider_id uuid, sender text, body text, created_at timestamptz not null default now());

create table if not exists public.apt_push_subs (
  endpoint text primary key, p256dh text not null, auth text not null,
  role text not null check (role in ('guest','host','admin')),
  booking_id uuid, provider_id uuid, lang text, created_at timestamptz not null default now());

create table if not exists public.apt_events (      -- escalations -> apt-push
  id bigint generated always as identity primary key, kind text not null, payload jsonb, created_at timestamptz not null default now());
create table if not exists public.apt_alert_log (msg_id uuid primary key, created_at timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['apt_host_access','apt_info','apt_issues','apt_messages','apt_blocked','apt_push_subs','apt_events','apt_alert_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop; end $$;

-- ---------- contact blocking ----------
create or replace function public.apt_has_contact(p text) returns boolean
language plpgsql immutable set search_path to 'public' as $$
declare s text := lower(coalesce(p,'')); d text;
begin
  if s = '' then return false; end if;
  -- dates are fine (2026-12-17, 17.12.2026)
  s := regexp_replace(s, '\d{4}[-./]\d{1,2}[-./]\d{1,2}', ' ', 'g');
  s := regexp_replace(s, '\d{1,2}[-./]\d{1,2}[-./]\d{2,4}', ' ', 'g');
  -- phone: 7+ digits, also with spaces, dashes, dots, brackets between them
  for d in select m[1] from regexp_matches(s, '(\+?\d[\d \-\.\(\)/]{5,}\d)', 'g') as m loop
    if length(regexp_replace(d, '\D', '', 'g')) >= 7 then return true; end if;
  end loop;
  if s ~ '[a-z0-9._%+\-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.\-]+\.[a-z]{2,}' then return true; end if;
  if s ~ '(https?://|www\.|wa\.me|t\.me/|bit\.ly)' then return true; end if;
  if s ~ '[a-z0-9\-]{2,}\.(com|hu|net|org|io|me|co|il|es|info|app|link|ly|gl)\M' then return true; end if;
  if s ~ '(gmail|hotmail|yahoo|outlook|icloud|freemail|citromail|proton)' then return true; end if;
  -- apps and social networks (latin, hebrew)
  if s ~ '(whats ?app|watsap|watsapp|viber|telegram|signal app|facebook|messenger|instagram|tiktok|snapchat|skype|wechat|linkedin)' then return true; end if;
  if s ~ '\m(fb|insta|wa|wapp|tg|snap)\M' then return true; end if;
  if s ~ '(וואטסאפ|ווטסאפ|וואצאפ|ווצאפ|פייסבוק|אינסטגרם|אינסטה|טלגרם|ויבר|סנאפ|טיקטוק|מסנג׳ר|מסנג''ר|מסנג''ר)' then return true; end if;
  -- asking for / offering a phone, email or call outside the app
  if s ~ '(phone|mobile number|cell number|my number|your number|call me|text me|sms|e-?mail|mail me|contact me|reach me)' then return true; end if;
  if s ~ '(telefon|mobilszám|mobil szám|hívj|hívjon|felhív|hívlak|hívom|e-?mail|emailcím|sms|elérhetőség)' then return true; end if;
  if s ~ '(teléfono|telefono|número|numero de|llámame|llamame|correo|escríbeme al|mi celular|whatsapp)' then return true; end if;
  if s ~ '(טלפון|פלאפון|מספר שלך|המספר שלך|המספר שלי|תן לי מספר|תני לי מספר|תתקשר|תתקשרי|להתקשר|אתקשר|מייל|אימייל|אי מייל|סמס|הודעת sms)' then return true; end if;
  return false;
end $$;

create or replace function public.apt_any_contact(p_body text, p_tr jsonb) returns boolean
language sql immutable set search_path to 'public' as $$
  select public.apt_has_contact(p_body)
      or exists (select 1 from jsonb_each_text(coalesce(p_tr,'{}'::jsonb)) x where public.apt_has_contact(x.value));
$$;

-- ---------- helpers ----------
create or replace function public._apt_guest(p_b uuid, p_k text) returns public.apt_bookings
language sql stable security definer set search_path to 'public' as $$
  select * from public.apt_bookings where id = p_b and app_token = p_k and length(coalesce(p_k,'')) >= 20;
$$;
create or replace function public._apt_host(p_p uuid, p_k text) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select provider_id from public.apt_host_access where provider_id = p_p and token = p_k and not revoked and length(coalesce(p_k,'')) >= 20;
$$;
create or replace function public._apt_provider(p_slug text) returns uuid
language sql stable security definer set search_path to 'public' as $$ select provider_id from public.rentals where slug = p_slug; $$;
revoke all on function public._apt_guest(uuid,text), public._apt_host(uuid,text), public._apt_provider(text) from public, anon, authenticated;

-- ---------- guest ----------
create or replace function public.apt_guest_state(p_b uuid, p_k text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings; r public.rentals; v jsonb;
begin
  b := public._apt_guest(p_b, p_k);
  if b.id is null then raise exception 'not found'; end if;
  select * into r from public.rentals where slug = b.rental_slug;
  v := jsonb_build_object(
    'booking', jsonb_build_object('id', b.id, 'ref', b.ref, 'name', b.guest_name, 'lang', b.lang, 'check_in', b.check_in, 'check_out', b.check_out, 'guests', b.guests, 'status', b.status),
    'house', jsonb_build_object('slug', r.slug, 'he', r.name_he, 'en', r.name_en, 'hu', r.name_hu, 'host', regexp_replace(trim(coalesce(r.owner_name,'')), '^.*\s', ''), 'photo', (r.photos)[1], 'drive_min', r.drive_min));
  if b.status <> 'confirmed' then return v; end if;
  return v || jsonb_build_object(
    'address', (select address from public.rental_costs where slug = b.rental_slug),
    'entry', (select jsonb_build_object('text', entry, 'lang', entry_lang, 'tr', entry_tr) from public.apt_info where rental_slug = b.rental_slug),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'channel', m.channel, 'sender', m.sender, 'body', m.body, 'lang', m.lang, 'tr', m.tr, 'at', m.created_at, 'seen', case when m.sender = 'guest' then coalesce(m.seen_host_at, m.seen_admin_at) end) order by m.created_at)
       from public.apt_messages m where m.booking_id = b.id and m.channel in ('main','guest_admin')), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'key', i.key, 'urgent', i.urgent, 'note', i.note, 'lang', i.lang, 'tr', i.note_tr, 'status', i.status, 'at', i.created_at, 'seen', i.host_seen_at, 'resolved_at', i.resolved_at) order by i.created_at)
       from public.apt_issues i where i.booking_id = b.id), '[]'::jsonb));
end $$;

create or replace function public.apt_guest_send(p_b uuid, p_k text, p_channel text, p_body text, p_lang text, p_tr jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings; v_body text := left(trim(coalesce(p_body,'')), 1500);
begin
  b := public._apt_guest(p_b, p_k);
  if b.id is null or b.status <> 'confirmed' then raise exception 'not found'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  if p_channel not in ('main','guest_admin') then raise exception 'bad channel'; end if;
  if (select count(*) from public.apt_messages where booking_id = b.id and sender = 'guest' and created_at > now() - interval '10 minutes') >= 30 then raise exception 'slow down'; end if;
  if p_channel = 'main' and public.apt_any_contact(v_body, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (b.id, public._apt_provider(b.rental_slug), 'guest', v_body);
    return 'blocked';
  end if;
  insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr)
  values (b.id, public._apt_provider(b.rental_slug), p_channel, 'guest', v_body, left(coalesce(p_lang, b.lang),5), coalesce(p_tr,'{}'::jsonb));
  return 'ok';
end $$;

create or replace function public.apt_guest_issue(p_b uuid, p_k text, p_key text, p_note text, p_lang text, p_tr jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings; v_note text := nullif(left(trim(coalesce(p_note,'')), 1000), '');
begin
  b := public._apt_guest(p_b, p_k);
  if b.id is null or b.status <> 'confirmed' then raise exception 'not found'; end if;
  if p_key not in ('no_entry','no_water','no_power','no_hot_water','leak','danger','other','emergency') then raise exception 'bad key'; end if;
  if (select count(*) from public.apt_issues where booking_id = b.id and created_at > now() - interval '10 minutes') >= 6 then raise exception 'slow down'; end if;
  if v_note is not null and public.apt_any_contact(v_note, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (b.id, public._apt_provider(b.rental_slug), 'guest', v_note);
    return 'blocked';
  end if;
  insert into public.apt_issues (booking_id, provider_id, key, urgent, note, note_tr, lang)
  values (b.id, public._apt_provider(b.rental_slug), p_key, p_key in ('no_entry','no_water','no_power','leak','danger','emergency'), v_note, coalesce(p_tr,'{}'::jsonb), left(coalesce(p_lang, b.lang),5));
  return 'ok';
end $$;

create or replace function public.apt_guest_read(p_b uuid, p_k text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then return; end if;
  update public.apt_messages set seen_guest_at = now() where booking_id = b.id and sender <> 'guest' and seen_guest_at is null;
end $$;

create or replace function public.apt_guest_push(p_b uuid, p_k text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then raise exception 'not found'; end if;
  insert into public.apt_push_subs (endpoint, p256dh, auth, role, booking_id, provider_id, lang)
  values (p_endpoint, p_p256dh, p_auth, 'guest', b.id, public._apt_provider(b.rental_slug), b.lang)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, role = 'guest', booking_id = excluded.booking_id, provider_id = excluded.provider_id, lang = excluded.lang;
end $$;

-- ---------- host (owner / representative) ----------
create or replace function public.apt_host_state(p_p uuid, p_k text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k);
  if v_p is null then raise exception 'not found'; end if;
  return jsonb_build_object(
    'host', (select jsonb_build_object('id', id, 'name', name) from public.providers where id = v_p),
    'houses', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', coalesce(name_hu, name_en)) order by sort) from public.rentals where provider_id = v_p and kind = 'apartment'), '[]'::jsonb),
    'stays', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'ref', b.ref, 'slug', b.rental_slug, 'name', b.guest_name, 'lang', b.lang, 'check_in', b.check_in, 'check_out', b.check_out, 'guests', b.guests) order by b.check_in)
       from public.apt_bookings b join public.rentals r on r.slug = b.rental_slug
       where r.provider_id = v_p and b.status = 'confirmed' and b.check_out >= current_date - 14), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'booking_id', m.booking_id, 'channel', m.channel, 'sender', m.sender, 'body', m.body, 'lang', m.lang, 'tr', m.tr, 'at', m.created_at, 'seen', case when m.sender = 'host' then coalesce(m.seen_guest_at, m.seen_admin_at) end, 'read', m.seen_host_at) order by m.created_at)
       from public.apt_messages m where m.provider_id = v_p and m.channel in ('main','host_admin') and m.created_at > now() - interval '60 days'), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'booking_id', i.booking_id, 'key', i.key, 'urgent', i.urgent, 'note', i.note, 'lang', i.lang, 'tr', i.note_tr, 'status', i.status, 'at', i.created_at, 'seen', i.host_seen_at, 'resolved_at', i.resolved_at) order by i.created_at)
       from public.apt_issues i where i.provider_id = v_p and i.created_at > now() - interval '60 days'), '[]'::jsonb));
end $$;

create or replace function public.apt_host_send(p_p uuid, p_k text, p_booking uuid, p_body text, p_tr jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid; v_body text := left(trim(coalesce(p_body,'')), 1500);
begin
  v_p := public._apt_host(p_p, p_k);
  if v_p is null then raise exception 'not found'; end if;
  if v_body = '' then raise exception 'empty'; end if;
  if (select count(*) from public.apt_messages where provider_id = v_p and sender = 'host' and created_at > now() - interval '10 minutes') >= 40 then raise exception 'slow down'; end if;
  if p_booking is null then   -- private chat with Aviel
    insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr) values (null, v_p, 'host_admin', 'host', v_body, 'hu', coalesce(p_tr,'{}'::jsonb));
    return 'ok';
  end if;
  if not exists (select 1 from public.apt_bookings b join public.rentals r on r.slug = b.rental_slug where b.id = p_booking and r.provider_id = v_p and b.status = 'confirmed') then raise exception 'not found'; end if;
  if public.apt_any_contact(v_body, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (p_booking, v_p, 'host', v_body);
    return 'blocked';
  end if;
  insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr) values (p_booking, v_p, 'main', 'host', v_body, 'hu', coalesce(p_tr,'{}'::jsonb));
  update public.apt_issues set host_seen_at = coalesce(host_seen_at, now()) where booking_id = p_booking and status = 'open';
  return 'ok';
end $$;

create or replace function public.apt_host_seen(p_p uuid, p_k text, p_booking uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then return; end if;
  if p_booking is null then
    update public.apt_messages set seen_host_at = now() where provider_id = v_p and channel = 'host_admin' and sender = 'admin' and seen_host_at is null;
  else
    update public.apt_messages set seen_host_at = now() where provider_id = v_p and booking_id = p_booking and channel = 'main' and sender <> 'host' and seen_host_at is null;
    update public.apt_issues set host_seen_at = now() where provider_id = v_p and booking_id = p_booking and host_seen_at is null;
  end if;
end $$;

create or replace function public.apt_host_resolve(p_p uuid, p_k text, p_issue uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  update public.apt_issues set status = 'resolved', resolved_at = now(), resolved_by = 'host', host_seen_at = coalesce(host_seen_at, now())
   where id = p_issue and provider_id = v_p and status = 'open';
end $$;

create or replace function public.apt_host_push(p_p uuid, p_k text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  insert into public.apt_push_subs (endpoint, p256dh, auth, role, booking_id, provider_id, lang)
  values (p_endpoint, p_p256dh, p_auth, 'host', null, v_p, 'hu')
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, role = 'host', booking_id = null, provider_id = excluded.provider_id, lang = 'hu';
end $$;

-- ---------- admin (Aviel) ----------
create or replace function public.apt_admin_send(p_channel text, p_booking uuid, p_provider uuid, p_body text, p_tr jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid := p_provider;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_channel not in ('main','guest_admin','host_admin') then raise exception 'bad channel'; end if;
  if p_booking is not null then select r.provider_id into v_p from public.apt_bookings b join public.rentals r on r.slug = b.rental_slug where b.id = p_booking; end if;
  if v_p is null then raise exception 'no provider'; end if;
  insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, seen_admin_at)
  values (case when p_channel = 'host_admin' then null else p_booking end, v_p, p_channel, 'admin', left(trim(p_body),1500), 'he', coalesce(p_tr,'{}'::jsonb), now());
end $$;

create or replace function public.apt_admin_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.apt_push_subs (endpoint, p256dh, auth, role, lang) values (p_endpoint, p_p256dh, p_auth, 'admin', 'he')
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, role = 'admin', booking_id = null, provider_id = null, lang = 'he';
end $$;

-- grants: guests and owners have no login (anon); Aviel is authenticated
revoke all on function public.apt_guest_state(uuid,text), public.apt_guest_send(uuid,text,text,text,text,jsonb), public.apt_guest_issue(uuid,text,text,text,text,jsonb),
  public.apt_guest_read(uuid,text), public.apt_guest_push(uuid,text,text,text,text), public.apt_host_state(uuid,text), public.apt_host_send(uuid,text,uuid,text,jsonb),
  public.apt_host_seen(uuid,text,uuid), public.apt_host_resolve(uuid,text,uuid), public.apt_host_push(uuid,text,text,text,text),
  public.apt_admin_send(text,uuid,uuid,text,jsonb), public.apt_admin_push(text,text,text) from public;
grant execute on function public.apt_guest_state(uuid,text), public.apt_guest_send(uuid,text,text,text,text,jsonb), public.apt_guest_issue(uuid,text,text,text,text,jsonb),
  public.apt_guest_read(uuid,text), public.apt_guest_push(uuid,text,text,text,text), public.apt_host_state(uuid,text), public.apt_host_send(uuid,text,uuid,text,jsonb),
  public.apt_host_seen(uuid,text,uuid), public.apt_host_resolve(uuid,text,uuid), public.apt_host_push(uuid,text,text,text,text) to anon, authenticated;
grant execute on function public.apt_admin_send(text,uuid,uuid,text,jsonb), public.apt_admin_push(text,text,text) to authenticated;

-- ---------- escalation to Aviel (every minute) ----------
create or replace function public.apt_escalations() returns void
language plpgsql security definer set search_path to 'public' as $$
declare i public.apt_issues; m public.apt_messages; h int := extract(hour from (now() at time zone 'Europe/Budapest'));
begin
  -- urgent issue: owner did not answer or fix it within 30 minutes (any hour)
  for i in select * from public.apt_issues x where x.urgent and x.status = 'open' and x.admin_alerted_at is null and x.key <> 'emergency'
      and x.created_at < now() - interval '30 minutes' and x.created_at > now() - interval '2 days'
      and not exists (select 1 from public.apt_messages y where y.booking_id = x.booking_id and y.channel = 'main' and y.sender = 'host' and y.created_at > x.created_at) loop
    insert into public.apt_events (kind, payload) values ('issue_late', to_jsonb(i));
    update public.apt_issues set admin_alerted_at = now() where id = i.id;
  end loop;
  -- normal message: owner did not answer within 2 hours (alerts only 08:00-22:00 Budapest)
  if h >= 8 and h < 22 then
    for m in select distinct on (x.booking_id) x.* from public.apt_messages x
        where x.channel = 'main' and x.sender = 'guest' and x.created_at < now() - interval '2 hours' and x.created_at > now() - interval '3 days'
          and not exists (select 1 from public.apt_messages y where y.booking_id = x.booking_id and y.channel = 'main' and y.sender in ('host','admin') and y.created_at > x.created_at)
          and not exists (select 1 from public.apt_alert_log l where l.msg_id = x.id)
        order by x.booking_id, x.created_at loop
      insert into public.apt_events (kind, payload) values ('msg_late', to_jsonb(m));
      insert into public.apt_alert_log (msg_id) values (m.id) on conflict do nothing;
      -- one alert per unanswered run: mark the later guest messages of the same run too
      insert into public.apt_alert_log (msg_id) select z.id from public.apt_messages z where z.booking_id = m.booking_id and z.channel = 'main' and z.sender = 'guest' and z.created_at > m.created_at on conflict do nothing;
    end loop;
  end if;
  delete from public.apt_events where created_at < now() - interval '14 days';
end $$;
revoke all on function public.apt_escalations() from public, anon, authenticated;

-- ---------- push trigger -> apt-push edge function (same hook secret as rooms-push, copied from push_notify) ----------
do $$
declare d text; sec text;
begin
  d := pg_get_functiondef('public.push_notify()'::regprocedure);
  sec := substring(d from '''x-hook-secret'', ''([^'']+)''');
  if sec is null then raise exception 'hook secret not found'; end if;
  execute format($f$
    create or replace function public.apt_notify() returns trigger language plpgsql security definer set search_path = public as $b$
    begin
      perform net.http_post(
        url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/apt-push',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', %L),
        body := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'record', to_jsonb(new)));
      return new;
    end $b$;$f$, sec);
end $$;
drop trigger if exists apt_msg_ins on public.apt_messages;
create trigger apt_msg_ins after insert on public.apt_messages for each row execute function public.apt_notify();
drop trigger if exists apt_issue_ins on public.apt_issues;
create trigger apt_issue_ins after insert on public.apt_issues for each row execute function public.apt_notify();
drop trigger if exists apt_issue_upd on public.apt_issues;
create trigger apt_issue_upd after update of status on public.apt_issues for each row when (old.status is distinct from new.status) execute function public.apt_notify();
drop trigger if exists apt_blocked_ins on public.apt_blocked;
create trigger apt_blocked_ins after insert on public.apt_blocked for each row execute function public.apt_notify();
drop trigger if exists apt_events_ins on public.apt_events;
create trigger apt_events_ins after insert on public.apt_events for each row execute function public.apt_notify();

-- Aviel's admin page updates live
do $$ declare t text; begin
  foreach t in array array['apt_messages','apt_issues','apt_blocked'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;
  end loop; end $$;

select cron.unschedule('apt-escalations') where exists (select 1 from cron.job where jobname = 'apt-escalations');
select cron.schedule('apt-escalations', '* * * * *', 'select public.apt_escalations()');

-- table grants: guests/owners (anon) have none, they use the RPCs; Aviel (authenticated) is limited by the admin RLS policies
do $$ declare t text; begin
  foreach t in array array['apt_host_access','apt_info','apt_issues','apt_messages','apt_blocked','apt_push_subs','apt_events','apt_alert_log'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop; end $$;

-- Aviel's list of confirmed apartment bookings (apt_bookings itself is not changed)
create or replace function public.apt_admin_bookings() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'ref', ref, 'rental_slug', rental_slug, 'guest_name', guest_name, 'lang', lang, 'check_in', check_in, 'check_out', check_out, 'guests', guests, 'status', status, 'app_token', app_token) order by check_in)
    from public.apt_bookings where status = 'confirmed' and check_out >= current_date - 30), '[]'::jsonb);
end $$;
revoke all on function public.apt_admin_bookings() from public, anon;
grant execute on function public.apt_admin_bookings() to authenticated;
