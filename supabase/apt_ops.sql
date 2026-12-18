-- Apartments app, part 2: everything Katalin has in the rooms app, for the owners (no food, no cleaning, no laundry).
-- Requests for the apartment (towels, toilet paper, blanket, pillow, other) with progress, pre-requests with a time,
-- check-out ("I'm leaving"), owner available / away, emergency repeat until "Láttam", supply alert to Aviel,
-- reminder (nudge) from Aviel, automatic welcome message on arrival day and check-out reminder on departure day.

create table if not exists public.apt_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.apt_bookings(id) on delete cascade,
  provider_id uuid not null,
  kind text not null default 'items' check (kind in ('items','checkout')),
  items jsonb not null default '[]'::jsonb,           -- [{key, qty}]
  note text, note_tr jsonb not null default '{}'::jsonb, lang text,
  scheduled_for timestamptz,
  status text not null default 'sent' check (status in ('sent','in_progress','ready','cancelled')),
  seen_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  admin_late_at timestamptz, pre_soon_at timestamptz);
create index if not exists apt_requests_b on public.apt_requests (booking_id, created_at);

create table if not exists public.apt_host_status (
  provider_id uuid primary key references public.providers(id) on delete cascade,
  available boolean not null default true, back_at timestamptz, updated_at timestamptz not null default now());

create table if not exists public.apt_auto_log (booking_id uuid not null, kind text not null, created_at timestamptz not null default now(), primary key (booking_id, kind));

alter table public.apt_issues add column if not exists em_repeats int not null default 0;
alter table public.apt_issues add column if not exists em_last_at timestamptz;
alter table public.apt_issues add column if not exists em_late_at timestamptz;

do $$ declare t text; begin
  foreach t in array array['apt_requests','apt_host_status','apt_auto_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop; end $$;

-- ---------- guest ----------
create or replace function public.apt_guest_request(p_b uuid, p_k text, p_kind text, p_items jsonb, p_note text, p_lang text, p_tr jsonb, p_scheduled timestamptz) returns text
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings; it jsonb; v_items jsonb := '[]'::jsonb; v_note text := nullif(left(trim(coalesce(p_note,'')),1000),'');
begin
  b := public._apt_guest(p_b, p_k);
  if b.id is null or b.status <> 'confirmed' then raise exception 'not found'; end if;
  if p_kind not in ('items','checkout') then raise exception 'bad kind'; end if;
  if (select count(*) from public.apt_requests where booking_id = b.id and created_at > now() - interval '10 minutes') >= 8 then raise exception 'slow down'; end if;
  if p_kind = 'items' then
    for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
      if (it->>'key') not in ('towels','toilet_paper','blanket','pillow','other') then raise exception 'bad item'; end if;
      v_items := v_items || jsonb_build_array(jsonb_build_object('key', it->>'key', 'qty', greatest(1, least(coalesce((it->>'qty')::int,1), 10))));
    end loop;
    if jsonb_array_length(v_items) = 0 then raise exception 'empty'; end if;
  end if;
  if v_note is not null and public.apt_any_contact(v_note, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (b.id, public._apt_provider(b.rental_slug), 'guest', v_note);
    return 'blocked';
  end if;
  insert into public.apt_requests (booking_id, provider_id, kind, items, note, note_tr, lang, scheduled_for)
  values (b.id, public._apt_provider(b.rental_slug), p_kind, v_items, v_note, coalesce(p_tr,'{}'::jsonb), left(coalesce(p_lang,b.lang),5),
          case when p_kind = 'items' and p_scheduled > now() and p_scheduled < now() + interval '30 days' then p_scheduled end);
  return 'ok';
end $$;

create or replace function public.apt_guest_cancel(p_b uuid, p_k text, p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then raise exception 'not found'; end if;
  update public.apt_requests set status = 'cancelled', updated_at = now() where id = p_id and booking_id = b.id and status = 'sent';
end $$;

-- guest state: add requests and the owner's availability
create or replace function public.apt_guest_extra(p_b uuid, p_k text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare b public.apt_bookings; v_p uuid;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null or b.status <> 'confirmed' then return '{}'::jsonb; end if;
  v_p := public._apt_provider(b.rental_slug);
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'items', r.items, 'note', r.note, 'lang', r.lang, 'tr', r.note_tr, 'scheduled_for', r.scheduled_for, 'status', r.status, 'seen', r.seen_at, 'at', r.created_at, 'updated_at', r.updated_at) order by r.created_at)
       from public.apt_requests r where r.booking_id = b.id), '[]'::jsonb),
    'host_status', (select jsonb_build_object('available', s.available, 'back_at', s.back_at) from public.apt_host_status s where s.provider_id = v_p));
end $$;

-- ---------- host ----------
create or replace function public.apt_host_extra(p_p uuid, p_k text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'booking_id', r.booking_id, 'kind', r.kind, 'items', r.items, 'note', r.note, 'lang', r.lang, 'tr', r.note_tr, 'scheduled_for', r.scheduled_for, 'status', r.status, 'seen', r.seen_at, 'at', r.created_at, 'updated_at', r.updated_at) order by r.created_at)
       from public.apt_requests r where r.provider_id = v_p and r.created_at > now() - interval '30 days'), '[]'::jsonb),
    'status', (select jsonb_build_object('available', s.available, 'back_at', s.back_at) from public.apt_host_status s where s.provider_id = v_p));
end $$;

create or replace function public.apt_host_request(p_p uuid, p_k text, p_id uuid, p_status text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  if p_status = 'seen' then
    update public.apt_requests set seen_at = coalesce(seen_at, now()) where id = p_id and provider_id = v_p;
  elsif p_status in ('in_progress','ready','cancelled') then
    update public.apt_requests set status = p_status, seen_at = coalesce(seen_at, now()), updated_at = now() where id = p_id and provider_id = v_p;
  else raise exception 'bad status'; end if;
end $$;

create or replace function public.apt_host_set_status(p_p uuid, p_k text, p_available boolean, p_back_at timestamptz) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  insert into public.apt_host_status (provider_id, available, back_at, updated_at) values (v_p, p_available, case when p_available then null else p_back_at end, now())
  on conflict (provider_id) do update set available = excluded.available, back_at = excluded.back_at, updated_at = now();
end $$;

-- "Láttam" on an emergency (stops the repeating alert)
create or replace function public.apt_host_ack(p_p uuid, p_k text, p_issue uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  update public.apt_issues set host_seen_at = coalesce(host_seen_at, now()) where id = p_issue and provider_id = v_p;
end $$;

create or replace function public.apt_host_supply(p_p uuid, p_k text, p_items text[], p_note text, p_note_he text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  if coalesce(array_length(p_items,1),0) = 0 and coalesce(trim(p_note),'') = '' then raise exception 'empty'; end if;
  insert into public.apt_events (kind, payload) values ('supply', jsonb_build_object('provider_id', v_p, 'items', to_jsonb(coalesce(p_items,'{}'::text[])), 'note', left(coalesce(p_note,''),500), 'note_he', left(coalesce(p_note_he,''),500)));
end $$;

-- opening the guest's chat no longer counts as "seen" for an emergency: the owner must press "Láttam"
create or replace function public.apt_host_seen(p_p uuid, p_k text, p_booking uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then return; end if;
  if p_booking is null then
    update public.apt_messages set seen_host_at = now() where provider_id = v_p and channel = 'host_admin' and sender = 'admin' and seen_host_at is null;
  else
    update public.apt_messages set seen_host_at = now() where provider_id = v_p and booking_id = p_booking and channel = 'main' and sender <> 'host' and seen_host_at is null;
    update public.apt_issues set host_seen_at = now() where provider_id = v_p and booking_id = p_booking and host_seen_at is null and key <> 'emergency';
    update public.apt_requests set seen_at = now() where provider_id = v_p and booking_id = p_booking and seen_at is null;
  end if;
end $$;

-- ---------- admin ----------
create or replace function public.apt_admin_nudge(p_request uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare r public.apt_requests;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into r from public.apt_requests where id = p_request; if r.id is null then raise exception 'not found'; end if;
  insert into public.apt_events (kind, payload) values ('nudge', to_jsonb(r));
end $$;

revoke all on function public.apt_guest_request(uuid,text,text,jsonb,text,text,jsonb,timestamptz), public.apt_guest_cancel(uuid,text,uuid), public.apt_guest_extra(uuid,text),
  public.apt_host_extra(uuid,text), public.apt_host_request(uuid,text,uuid,text), public.apt_host_set_status(uuid,text,boolean,timestamptz),
  public.apt_host_ack(uuid,text,uuid), public.apt_host_supply(uuid,text,text[],text,text), public.apt_admin_nudge(uuid) from public;
grant execute on function public.apt_guest_request(uuid,text,text,jsonb,text,text,jsonb,timestamptz), public.apt_guest_cancel(uuid,text,uuid), public.apt_guest_extra(uuid,text),
  public.apt_host_extra(uuid,text), public.apt_host_request(uuid,text,uuid,text), public.apt_host_set_status(uuid,text,boolean,timestamptz),
  public.apt_host_ack(uuid,text,uuid), public.apt_host_supply(uuid,text,text[],text,text) to anon, authenticated;
grant execute on function public.apt_admin_nudge(uuid) to authenticated;

-- ---------- automatic messages (welcome on arrival day, check-out reminder on departure day) ----------
create or replace function public._apt_auto_messages() returns void
language plpgsql security definer set search_path to 'public' as $$
declare b record; v_p uuid; h int := extract(hour from (now() at time zone 'Europe/Budapest')); d date := (now() at time zone 'Europe/Budapest')::date;
  v_addr text; e record; w jsonb; c jsonb; L text;
begin
  -- welcome: arrival day from 10:00 (or right away if the booking is confirmed later that day)
  if h >= 10 then
    for b in select x.* from public.apt_bookings x where x.status = 'confirmed' and x.check_in = d
        and not exists (select 1 from public.apt_auto_log l where l.booking_id = x.id and l.kind = 'welcome') loop
      v_p := public._apt_provider(b.rental_slug);
      select address into v_addr from public.rental_costs where slug = b.rental_slug;
      select * into e from public.apt_info where rental_slug = b.rental_slug;
      w := jsonb_build_object(
        'he', 'ברוכים הבאים! 👋' || coalesce(E'\n📍 ' || v_addr, '') || coalesce(E'\n🔑 ' || coalesce(case when e.entry_lang = 'he' then e.entry end, e.entry_tr->>'he'), '') || E'\nכל שאלה – כתבו כאן, בעל הבית מקבל הכל בהונגרית.',
        'en', 'Welcome! 👋' || coalesce(E'\n📍 ' || v_addr, '') || coalesce(E'\n🔑 ' || coalesce(e.entry_tr->>'en', case when e.entry_lang = 'en' then e.entry end), '') || E'\nAny question – write here, your host gets it translated.',
        'es', '¡Bienvenidos! 👋' || coalesce(E'\n📍 ' || v_addr, '') || coalesce(E'\n🔑 ' || coalesce(e.entry_tr->>'es', e.entry_tr->>'en'), '') || E'\nCualquier pregunta – escribid aquí, el anfitrión lo recibe traducido.',
        'hu', 'Isten hozott! 👋' || coalesce(E'\n📍 ' || v_addr, '') || coalesce(E'\n🔑 ' || coalesce(case when e.entry_lang = 'hu' then e.entry end, e.entry_tr->>'hu'), '') || E'\nBármi kérdés – írjatok ide.');
      L := case when b.lang in ('he','en','es','hu') then b.lang else 'en' end;
      insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, seen_admin_at)
      values (b.id, v_p, 'main', 'admin', w->>L, L, w - L, now());
      insert into public.apt_auto_log (booking_id, kind) values (b.id, 'welcome') on conflict do nothing;
    end loop;
  end if;
  -- check-out reminder: departure day from 08:00
  if h >= 8 then
    for b in select x.* from public.apt_bookings x where x.status = 'confirmed' and x.check_out = d
        and not exists (select 1 from public.apt_auto_log l where l.booking_id = x.id and l.kind = 'checkout') loop
      v_p := public._apt_provider(b.rental_slug);
      c := jsonb_build_object(
        'he', 'בוקר טוב! היום יום העזיבה 🧳 כשאתם יוצאים, לחצו באפליקציה על "אני עוזב/ת" כדי שבעל הבית יידע. נסיעה טובה!',
        'en', 'Good morning! Today is check-out day 🧳 When you leave, tap "I''m leaving" in the app so your host knows. Safe travels!',
        'es', '¡Buenos días! Hoy es el día de salida 🧳 Cuando os vayáis, pulsad "Me voy" en la app para que el anfitrión lo sepa. ¡Buen viaje!',
        'hu', 'Jó reggelt! Ma van a kijelentkezés napja 🧳 Ha elmentek, nyomjátok meg az appban a „Elmegyek” gombot. Jó utat!');
      L := case when b.lang in ('he','en','es','hu') then b.lang else 'en' end;
      insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, seen_admin_at)
      values (b.id, v_p, 'main', 'admin', c->>L, L, c - L, now());
      insert into public.apt_auto_log (booking_id, kind) values (b.id, 'checkout') on conflict do nothing;
    end loop;
  end if;
end $$;
revoke all on function public._apt_auto_messages() from public, anon, authenticated;

-- ---------- escalations (every minute) ----------
create or replace function public.apt_escalations() returns void
language plpgsql security definer set search_path to 'public' as $$
declare i public.apt_issues; m public.apt_messages; r public.apt_requests; h int := extract(hour from (now() at time zone 'Europe/Budapest'));
begin
  -- urgent problem: owner did not answer or fix it within 30 minutes (any hour)
  for i in select * from public.apt_issues x where x.urgent and x.status = 'open' and x.admin_alerted_at is null and x.key <> 'emergency'
      and x.created_at < now() - interval '30 minutes' and x.created_at > now() - interval '2 days'
      and not exists (select 1 from public.apt_messages y where y.booking_id = x.booking_id and y.channel = 'main' and y.sender = 'host' and y.created_at > x.created_at) loop
    insert into public.apt_events (kind, payload) values ('issue_late', to_jsonb(i));
    update public.apt_issues set admin_alerted_at = now() where id = i.id;
  end loop;
  -- emergency not acknowledged ("Láttam"): alert the owner again every minute, up to 10 times
  for i in select * from public.apt_issues x where x.key = 'emergency' and x.status = 'open' and x.host_seen_at is null and x.em_repeats < 10
      and x.created_at < now() - interval '50 seconds' and x.created_at > now() - interval '1 day'
      and (x.em_last_at is null or x.em_last_at < now() - interval '50 seconds') loop
    insert into public.apt_events (kind, payload) values ('em_repeat', to_jsonb(i) || jsonb_build_object('n', i.em_repeats + 1));
    update public.apt_issues set em_repeats = em_repeats + 1, em_last_at = now() where id = i.id;
  end loop;
  -- emergency not acknowledged for 3 minutes: tell Aviel
  for i in select * from public.apt_issues x where x.key = 'emergency' and x.status = 'open' and x.host_seen_at is null and x.em_late_at is null
      and x.created_at < now() - interval '3 minutes' and x.created_at > now() - interval '1 day' loop
    insert into public.apt_events (kind, payload) values ('em_late', to_jsonb(i));
    update public.apt_issues set em_late_at = now() where id = i.id;
  end loop;
  -- request the owner has not seen for 15 minutes (not a pre-request for later)
  for r in select * from public.apt_requests x where x.status = 'sent' and x.seen_at is null and x.admin_late_at is null
      and (x.scheduled_for is null or x.scheduled_for < now() + interval '1 hour')
      and greatest(x.created_at, coalesce(x.scheduled_for - interval '1 hour', x.created_at)) < now() - interval '15 minutes'
      and x.created_at > now() - interval '2 days' loop
    insert into public.apt_events (kind, payload) values ('req_late', to_jsonb(r));
    update public.apt_requests set admin_late_at = now() where id = r.id;
  end loop;
  -- pre-request: remind the owner one hour before
  for r in select * from public.apt_requests x where x.scheduled_for is not null and x.status in ('sent','in_progress') and x.pre_soon_at is null
      and x.scheduled_for > now() and x.scheduled_for <= now() + interval '1 hour' and x.created_at < x.scheduled_for - interval '1 hour' loop
    insert into public.apt_events (kind, payload) values ('pre_soon', to_jsonb(r));
    update public.apt_requests set pre_soon_at = now() where id = r.id;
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
      insert into public.apt_alert_log (msg_id) select z.id from public.apt_messages z where z.booking_id = m.booking_id and z.channel = 'main' and z.sender = 'guest' and z.created_at > m.created_at on conflict do nothing;
    end loop;
  end if;
  perform public._apt_auto_messages();
  delete from public.apt_events where created_at < now() - interval '14 days';
end $$;
revoke all on function public.apt_escalations() from public, anon, authenticated;

-- push for requests
drop trigger if exists apt_req_ins on public.apt_requests;
create trigger apt_req_ins after insert on public.apt_requests for each row execute function public.apt_notify();
drop trigger if exists apt_req_upd on public.apt_requests;
create trigger apt_req_upd after update of status on public.apt_requests for each row when (old.status is distinct from new.status) execute function public.apt_notify();
do $$ begin
  begin execute 'alter publication supabase_realtime add table public.apt_requests'; exception when duplicate_object then null; end;
end $$;
