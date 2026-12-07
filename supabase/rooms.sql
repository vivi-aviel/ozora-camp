-- NOTE: add-ons (תוספות) were added later: run supabase/rooms_options.sql after this file.
-- =====================================================================
-- Ozora Camp – rooms app (guest / Katalin / admin)
-- Run once in Supabase → SQL Editor. Safe to run again.
-- =====================================================================

-- ---------- staff (Katalin) ----------
create table if not exists public.staff (
  user_id uuid primary key,
  name text not null default 'Katalin',
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
revoke all on public.staff from anon;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid())
      or exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_staff() to anon, authenticated;

drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select to authenticated using (public.is_staff());
drop policy if exists staff_admin on public.staff;
create policy staff_admin on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- settings (info for guests, phones, exchange rate) ----------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon;
drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to authenticated using (public.is_staff());
drop policy if exists settings_admin on public.app_settings;
create policy settings_admin on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (key, value) values ('room_info', jsonb_build_object(
  'katalin_phone', '',
  'aviel_phone', '972526821668',
  'huf_per_eur', 400,
  'wifi_name', '',
  'wifi_pass', '',
  'he', jsonb_build_object('festival','⁦10–12⁩ דקות נסיעה מהפסטיבל.','hot_water','מים חמים 24/7 בכל המתחם.','fan','מאוורר בכל חדר. אין מזגן – הלילות קרירים.','shop','ליד המתחם: מאפייה, תחנת דלק, מסעדה וסופרמרקט.','checkout','צ׳ק־אאוט עד השעה 12:00.','visitors','אין להכניס למתחם מי שלא הזמין חדר – כולל קרובים, שכנים וחברים, גם לא כדי להתקלח. מי שמזמין אותם לא יורשה לחזור.','taxi','מוניות והסעות לפסטיבל – בקשו מקטלין דרך האפליקציה.'),
  'en', jsonb_build_object('festival','10–12 minutes drive to the festival.','hot_water','Hot water 24/7 across the site.','fan','A fan in every room. No A/C – the nights are cool.','shop','Near the camp: bakery, petrol station, restaurant and supermarket.','checkout','Check-out by 12:00.','visitors','Guests without a booked room – including relatives, neighbours and friends – may not enter, not even to shower. Whoever invites them will not be allowed back.','taxi','Taxis and festival shuttles – ask Katalin in the app.'),
  'es', jsonb_build_object('festival','A 10–12 minutos en coche del festival.','hot_water','Agua caliente 24/7 en todo el camping.','fan','Ventilador en cada habitación. Sin aire acondicionado – las noches son frescas.','shop','Cerca del camping: panadería, gasolinera, restaurante y supermercado.','checkout','Salida hasta las 12:00.','visitors','No pueden entrar personas sin habitación reservada – tampoco familiares, vecinos o amigos, ni siquiera para ducharse. Quien las invite no podrá volver.','taxi','Taxis y traslados al festival: pídeselo a Katalin en la app.')
)) on conflict (key) do nothing;

-- ---------- menu ----------
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'food' check (category in ('food','drink','snack','extra')),
  name_he text not null,
  name_en text not null default '',
  name_es text not null default '',
  name_hu text not null default '',
  price_eur numeric(10,2) not null default 0,
  price_huf integer not null default 0,
  available boolean not null default true,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.menu_items enable row level security;
revoke all on public.menu_items from anon;
drop policy if exists menu_staff_read on public.menu_items;
create policy menu_staff_read on public.menu_items for select to authenticated using (public.is_staff());
drop policy if exists menu_staff_upd on public.menu_items;
create policy menu_staff_upd on public.menu_items for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists menu_admin on public.menu_items;
create policy menu_admin on public.menu_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- stays (one per group of guests in a unit; reset = close) ----------
create table if not exists public.room_stays (
  id uuid primary key default gen_random_uuid(),
  unit_id text not null references public.units(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  pay_status text not null default 'owing' check (pay_status in ('owing','partial','paid')),
  checkout_requested_at timestamptz
);
create unique index if not exists room_stays_open on public.room_stays(unit_id) where ended_at is null;

create table if not exists public.room_guests (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.room_stays(id) on delete cascade,
  unit_id text not null,
  token uuid not null unique default gen_random_uuid(),
  name text not null,
  people integer not null default 1,
  phone text not null,
  lang text not null default 'he' check (lang in ('he','en','es','hu')),
  removed boolean not null default false,
  seen_by_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- orders & requests ----------
-- kind: menu | laundry | room | checkout | interest | emergency
-- status: sent | in_progress | ready | cancelled | out_of_stock
create table if not exists public.room_orders (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.room_stays(id) on delete cascade,
  unit_id text not null,
  guest_id uuid references public.room_guests(id) on delete set null,
  kind text not null check (kind in ('menu','laundry','room','checkout','interest','emergency')),
  subtype text,
  items jsonb not null default '[]'::jsonb,
  scheduled_for timestamptz,
  note text,
  note_tr jsonb not null default '{}'::jsonb,
  status text not null default 'sent' check (status in ('sent','in_progress','ready','cancelled','out_of_stock')),
  total_eur numeric(10,2) not null default 0,
  total_huf integer not null default 0,
  orig_total_eur numeric(10,2),
  orig_total_huf integer,
  edited_by_staff boolean not null default false,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists room_orders_stay on public.room_orders(stay_id);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.room_stays(id) on delete cascade,
  unit_id text not null,
  guest_id uuid references public.room_guests(id) on delete set null,
  sender text not null check (sender in ('guest','staff','admin','system')),
  lang text not null default 'he',
  body text not null,
  tr jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists room_messages_stay on public.room_messages(stay_id);

create table if not exists public.room_payments (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.room_stays(id) on delete cascade,
  amount numeric(12,2) not null,
  currency text not null check (currency in ('EUR','HUF')),
  method text,
  note text,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['room_stays','room_guests','room_orders','room_messages','room_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists %I on public.%I', t||'_staff', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t||'_staff', t);
  end loop;
end $$;
grant select, insert, update, delete on public.menu_items, public.room_stays, public.room_guests, public.room_orders, public.room_messages, public.room_payments, public.app_settings, public.staff to authenticated;

-- ---------- helpers ----------
create or replace function public._guest(p_token uuid)
returns public.room_guests language sql stable security definer set search_path = public as $$
  select g.* from public.room_guests g join public.room_stays s on s.id = g.stay_id
   where g.token = p_token and not g.removed and s.ended_at is null;
$$;
revoke all on function public._guest(uuid) from public, anon, authenticated;

-- ---------- guest: join a room (QR) ----------
create or replace function public.room_join(p_unit text, p_name text, p_people int, p_phone text, p_lang text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_stay uuid; v_token uuid;
begin
  if not exists (select 1 from public.units where id = p_unit) then raise exception 'bad room'; end if;
  if coalesce(length(trim(p_name)),0) = 0 or coalesce(length(trim(p_phone)),0) < 6 then raise exception 'missing'; end if;
  select id into v_stay from public.room_stays where unit_id = p_unit and ended_at is null;
  if v_stay is null then
    insert into public.room_stays (unit_id) values (p_unit) returning id into v_stay;
  end if;
  if (select count(*) from public.room_guests where stay_id = v_stay) >= 20 then raise exception 'too many'; end if;
  insert into public.room_guests (stay_id, unit_id, name, people, phone, lang)
  values (v_stay, p_unit, left(trim(p_name),80), greatest(1, least(coalesce(p_people,1), 12)), left(trim(p_phone),40),
          case when p_lang in ('he','en','es','hu') then p_lang else 'en' end)
  returning token into v_token;
  return v_token;
end $$;

-- ---------- guest: everything the guest screen needs ----------
create or replace function public.room_state(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g public.room_guests; v jsonb; info jsonb;
begin
  g := public._guest(p_token);
  if g.id is null then return jsonb_build_object('ok', false); end if;
  select value into info from public.app_settings where key = 'room_info';
  select jsonb_build_object(
    'ok', true,
    'now', now(),
    'me', jsonb_build_object('id', g.id, 'name', g.name, 'lang', g.lang, 'people', g.people),
    'unit', (select jsonb_build_object('id', u.id, 'name', u.name, 'type', u.type) from public.units u where u.id = g.unit_id),
    'stay', (select jsonb_build_object('id', s.id, 'pay_status', s.pay_status, 'checkout_requested_at', s.checkout_requested_at) from public.room_stays s where s.id = g.stay_id),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.created_at) from public.room_guests x where x.stay_id = g.stay_id and not x.removed), '[]'),
    'menu', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'category', m.category, 'he', m.name_he, 'en', m.name_en, 'es', m.name_es, 'hu', m.name_hu, 'eur', m.price_eur, 'huf', m.price_huf, 'available', m.available) order by m.category, m.sort, m.name_he) from public.menu_items m where m.active), '[]'),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'subtype', o.subtype, 'items', o.items, 'note', o.note, 'scheduled_for', o.scheduled_for, 'status', o.status, 'eur', o.total_eur, 'huf', o.total_huf, 'edited', o.edited_by_staff, 'orig_eur', o.orig_total_eur, 'orig_huf', o.orig_total_huf, 'seen', o.seen_at is not null, 'by', (select name from public.room_guests b where b.id = o.guest_id), 'created_at', o.created_at) order by o.created_at desc) from public.room_orders o where o.stay_id = g.stay_id), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', mm.id, 'sender', mm.sender, 'by', (select name from public.room_guests b where b.id = mm.guest_id), 'body', mm.body, 'lang', mm.lang, 'tr', mm.tr, 'created_at', mm.created_at) order by mm.created_at) from (select * from public.room_messages where stay_id = g.stay_id order by created_at desc limit 200) mm), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'currency', p.currency, 'created_at', p.created_at) order by p.created_at) from public.room_payments p where p.stay_id = g.stay_id), '[]'),
    'info', jsonb_build_object('wifi_name', info->'wifi_name', 'wifi_pass', info->'wifi_pass', 'katalin_phone', info->'katalin_phone', 'aviel_phone', info->'aviel_phone', 'huf_per_eur', info->'huf_per_eur', 'text', info->coalesce(nullif(g.lang,'hu'),'en'))
  ) into v;
  return v;
end $$;

-- ---------- guest: place an order / request ----------
create or replace function public.room_order(p_token uuid, p_kind text, p_items jsonb, p_scheduled timestamptz, p_note text, p_note_tr jsonb, p_subtype text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.room_guests; v_items jsonb := '[]'::jsonb; it jsonb; m public.menu_items; q int; e numeric := 0; h int := 0; v_id uuid;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not in room'; end if;
  if p_kind not in ('menu','laundry','room','checkout','interest','emergency') then raise exception 'bad kind'; end if;
  if (select count(*) from public.room_orders where guest_id = g.id and created_at > now() - interval '1 minute') >= 10 then raise exception 'slow down'; end if;
  if p_kind = 'menu' then
    for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
      select * into m from public.menu_items where id = (it->>'id')::uuid and active and available;
      if m.id is null then raise exception 'item unavailable'; end if;
      q := greatest(1, least(coalesce((it->>'qty')::int,1), 50));
      v_items := v_items || jsonb_build_array(jsonb_build_object('id', m.id, 'he', m.name_he, 'en', m.name_en, 'es', m.name_es, 'hu', m.name_hu, 'qty', q, 'eur', m.price_eur, 'huf', m.price_huf, 'out', false));
      e := e + m.price_eur * q; h := h + m.price_huf * q;
    end loop;
    if jsonb_array_length(v_items) = 0 then raise exception 'empty'; end if;
  elsif p_kind = 'room' then
    -- items: [{"key":"towels","qty":2}] keys are fixed in the app
    for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
      if (it->>'key') not in ('toilet_paper','towels','blanket','sheets','cleaning','other') then raise exception 'bad item'; end if;
      v_items := v_items || jsonb_build_array(jsonb_build_object('key', it->>'key', 'qty', greatest(1, least(coalesce((it->>'qty')::int,1), 20))));
    end loop;
    if jsonb_array_length(v_items) = 0 then raise exception 'empty'; end if;
  end if;
  if p_kind = 'checkout' then
    update public.room_stays set checkout_requested_at = now() where id = g.stay_id;
  end if;
  insert into public.room_orders (stay_id, unit_id, guest_id, kind, subtype, items, scheduled_for, note, note_tr, total_eur, total_huf)
  values (g.stay_id, g.unit_id, g.id, p_kind, left(p_subtype,40), v_items,
          case when p_scheduled > now() - interval '5 minutes' and p_scheduled < now() + interval '30 days' then p_scheduled end,
          nullif(left(trim(coalesce(p_note,'')),1000),''), coalesce(p_note_tr,'{}'::jsonb), e, h)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- guest: cancel within 2 minutes, only before Katalin starts ----------
create or replace function public.room_cancel(p_token uuid, p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare g public.room_guests; n int;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not in room'; end if;
  update public.room_orders set status = 'cancelled', updated_at = now()
   where id = p_order and stay_id = g.stay_id and status = 'sent' and kind <> 'emergency'
     and created_at > now() - interval '2 minutes';
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- ---------- guest: chat message ----------
create or replace function public.room_message(p_token uuid, p_body text, p_lang text, p_tr jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.room_guests; v_id uuid;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not in room'; end if;
  if coalesce(length(trim(p_body)),0) = 0 then raise exception 'empty'; end if;
  if (select count(*) from public.room_messages where guest_id = g.id and created_at > now() - interval '1 minute') >= 15 then raise exception 'slow down'; end if;
  insert into public.room_messages (stay_id, unit_id, guest_id, sender, lang, body, tr)
  values (g.stay_id, g.unit_id, g.id, 'guest', coalesce(p_lang, g.lang), left(trim(p_body), 2000), coalesce(p_tr,'{}'::jsonb))
  returning id into v_id;
  return v_id;
end $$;

-- ---------- guest: change own language ----------
create or replace function public.room_set_lang(p_token uuid, p_lang text)
returns void language sql security definer set search_path = public as $$
  update public.room_guests set lang = p_lang where token = p_token and p_lang in ('he','en','es','hu');
$$;

-- ---------- staff: reset a room (archive; everything stays in the database) ----------
create or replace function public.room_reset(p_unit text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.room_stays set ended_at = now() where unit_id = p_unit and ended_at is null;
end $$;

revoke all on function public.room_join(text,text,int,text,text), public.room_state(uuid), public.room_order(uuid,text,jsonb,timestamptz,text,jsonb,text),
  public.room_cancel(uuid,uuid), public.room_message(uuid,text,text,jsonb), public.room_set_lang(uuid,text), public.room_reset(text) from public;
grant execute on function public.room_join(text,text,int,text,text), public.room_state(uuid), public.room_order(uuid,text,jsonb,timestamptz,text,jsonb,text),
  public.room_cancel(uuid,uuid), public.room_message(uuid,text,text,jsonb), public.room_set_lang(uuid,text) to anon, authenticated;
grant execute on function public.room_reset(text) to authenticated;

-- ---------- live updates for Katalin's and Aviel's screens ----------
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['room_orders','room_messages','room_guests','room_stays','menu_items'] loop
      begin execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null; end;
    end loop;
  end if;
end $$;
