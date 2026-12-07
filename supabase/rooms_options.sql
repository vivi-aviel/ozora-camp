-- Add-ons (תוספות לבחירה) for menu items.
-- Run once in the Supabase SQL editor. Safe to run more than once.
-- Adds menu_items.options and updates room_state and room_order.

alter table public.menu_items
  add column if not exists options jsonb not null default '[]'::jsonb;

-- ---------- guest: state (now includes add-ons per menu item) ----------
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
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'category', m.category,
        'he', m.name_he,
        'en', m.name_en,
        'es', m.name_es,
        'hu', m.name_hu,
        'eur', m.price_eur,
        'huf', m.price_huf,
        'available', m.available,
        'options', m.options
      ) order by m.category, m.sort, m.name_he)
      from public.menu_items m where m.active
    ), '[]'),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'subtype', o.subtype, 'items', o.items, 'note', o.note, 'scheduled_for', o.scheduled_for, 'status', o.status, 'eur', o.total_eur, 'huf', o.total_huf, 'edited', o.edited_by_staff, 'orig_eur', o.orig_total_eur, 'orig_huf', o.orig_total_huf, 'seen', o.seen_at is not null, 'by', (select name from public.room_guests b where b.id = o.guest_id), 'created_at', o.created_at) order by o.created_at desc) from public.room_orders o where o.stay_id = g.stay_id), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', mm.id, 'sender', mm.sender, 'by', (select name from public.room_guests b where b.id = mm.guest_id), 'body', mm.body, 'lang', mm.lang, 'tr', mm.tr, 'created_at', mm.created_at) order by mm.created_at) from (select * from public.room_messages where stay_id = g.stay_id order by created_at desc limit 200) mm), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'currency', p.currency, 'created_at', p.created_at) order by p.created_at) from public.room_payments p where p.stay_id = g.stay_id), '[]'),
    'info', jsonb_build_object('wifi_name', info->'wifi_name', 'wifi_pass', info->'wifi_pass', 'katalin_phone', info->'katalin_phone', 'aviel_phone', info->'aviel_phone', 'huf_per_eur', info->'huf_per_eur', 'text', info->coalesce(nullif(g.lang,'hu'),'en'))
  ) into v;
  return v;
end $$;

-- ---------- guest: place an order (menu lines can carry add-on keys; price is taken from the database) ----------
create or replace function public.room_order(p_token uuid, p_kind text, p_items jsonb, p_scheduled timestamptz, p_note text, p_note_tr jsonb, p_subtype text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.room_guests; v_items jsonb := '[]'::jsonb; it jsonb; m public.menu_items; q int; e numeric := 0; h int := 0; v_id uuid;
  kk text; opt jsonb; v_eur numeric; v_huf int; v_names jsonb;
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
      v_eur := m.price_eur;
      v_huf := m.price_huf;
      v_names := '[]'::jsonb;
      for kk in select t.v from jsonb_array_elements_text(coalesce(it->'opts','[]'::jsonb)) as t(v) loop
        select x.value into opt from jsonb_array_elements(coalesce(m.options,'[]'::jsonb)) as x(value) where x.value->>'key' = kk;
        if opt is null then raise exception 'bad option'; end if;
        v_eur := v_eur + (opt->>'eur')::numeric;
        v_huf := v_huf + (opt->>'huf')::int;
        v_names := v_names || jsonb_build_array(jsonb_build_object('he', opt->>'he', 'en', opt->>'en', 'es', opt->>'es', 'hu', opt->>'hu'));
      end loop;
      v_items := v_items || jsonb_build_array(jsonb_build_object('id', m.id, 'he', m.name_he, 'en', m.name_en, 'es', m.name_es, 'hu', m.name_hu, 'qty', q, 'eur', v_eur, 'huf', v_huf, 'opts', v_names, 'out', false));
      e := e + v_eur * q;
      h := h + v_huf * q;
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
