-- Read receipts (✓ / ✓✓) for the rooms chat.
-- Run once in the Supabase SQL editor. Safe to run more than once.
-- Push notifications are not affected: the push trigger fires only on new messages, not on updates.

alter table public.room_messages add column if not exists read_at timestamptz;

-- ---------- guest: state (messages now say whether they were read) ----------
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
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', mm.id, 'sender', mm.sender, 'by', (select name from public.room_guests b where b.id = mm.guest_id), 'body', mm.body, 'lang', mm.lang, 'tr', mm.tr, 'created_at', mm.created_at, 'read', mm.read_at is not null) order by mm.created_at) from (select * from public.room_messages where stay_id = g.stay_id order by created_at desc limit 200) mm), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'currency', p.currency, 'created_at', p.created_at) order by p.created_at) from public.room_payments p where p.stay_id = g.stay_id), '[]'),
    'info', jsonb_build_object('wifi_name', info->'wifi_name', 'wifi_pass', info->'wifi_pass', 'katalin_phone', info->'katalin_phone', 'aviel_phone', info->'aviel_phone', 'huf_per_eur', info->'huf_per_eur', 'text', info->coalesce(nullif(g.lang,'hu'),'en'))
  ) into v;
  return v;
end $$;

-- ---------- guest: mark messages from Katalin / Aviel / the system as read ----------
create or replace function public.room_read(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g public.room_guests;
begin
  g := public._guest(p_token);
  if g.id is null then return; end if;
  update public.room_messages set read_at = now()
   where stay_id = g.stay_id and sender <> 'guest' and read_at is null;
end $$;
grant execute on function public.room_read(uuid) to anon, authenticated;
