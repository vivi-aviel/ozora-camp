-- Katalin's "available / back at" status, and pre-order reminders for Katalin.
-- Run once in the Supabase SQL editor (after rooms_admin_push.sql). Safe to run again.
-- Existing notifications are not changed; this only adds two new reminder kinds.

-- ---------- Katalin's status ----------
create or replace function public.set_staff_status(p_available boolean, p_back_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'not staff'; end if;
  insert into public.app_settings (key, value, updated_at)
  values ('katalin_status', jsonb_build_object('available', p_available, 'back_at', p_back_at, 'updated_at', now()), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
grant execute on function public.set_staff_status(boolean, timestamptz) to authenticated;

-- guest state now carries Katalin's status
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
    'katalin', (select value from public.app_settings where key = 'katalin_status'),
    'info', jsonb_build_object('wifi_name', info->'wifi_name', 'wifi_pass', info->'wifi_pass', 'katalin_phone', info->'katalin_phone', 'aviel_phone', info->'aviel_phone', 'huf_per_eur', info->'huf_per_eur', 'text', info->coalesce(nullif(g.lang,'hu'),'en'))
  ) into v;
  return v;
end $$;

-- ---------- pre-order reminders ----------
alter table public.room_orders add column if not exists pre_soon_at timestamptz;
alter table public.room_orders add column if not exists pre_unseen_at timestamptz;

create or replace function public.push_escalations()
returns void language plpgsql security definer set search_path = public as $$
declare o public.room_orders;
begin
  -- order Katalin has not seen for 15 minutes (one reminder per order)
  for o in select * from public.room_orders
    where kind <> 'emergency' and status = 'sent' and seen_at is null and admin_late_at is null
      and created_at < now() - interval '15 minutes' and created_at > now() - interval '1 day'
  loop
    insert into public.push_events (kind, payload) values ('late', to_jsonb(o));
    update public.room_orders set admin_late_at = now() where id = o.id;
  end loop;
  -- emergency Katalin has not acknowledged for 3 minutes
  for o in select * from public.room_orders
    where kind = 'emergency' and status <> 'cancelled' and seen_at is null and admin_em_at is null
      and created_at < now() - interval '3 minutes' and created_at > now() - interval '1 day'
  loop
    insert into public.push_events (kind, payload) values ('em_late', to_jsonb(o));
    update public.room_orders set admin_em_at = now() where id = o.id;
  end loop;
  -- pre-order: reminder to Katalin one hour before the time the guest asked for
  for o in select * from public.room_orders
    where scheduled_for is not null and status in ('sent','in_progress') and pre_soon_at is null
      and scheduled_for > now() and scheduled_for <= now() + interval '1 hour'
      and created_at < scheduled_for - interval '1 hour'
  loop
    insert into public.push_events (kind, payload) values ('pre_soon', to_jsonb(o));
    update public.room_orders set pre_soon_at = now() where id = o.id;
  end loop;
  -- pre-order Katalin has not marked as seen for 2 hours
  for o in select * from public.room_orders
    where scheduled_for is not null and status = 'sent' and seen_at is null and pre_unseen_at is null
      and created_at < now() - interval '2 hours' and created_at > now() - interval '3 days'
  loop
    insert into public.push_events (kind, payload) values ('pre_unseen', to_jsonb(o));
    update public.room_orders set pre_unseen_at = now() where id = o.id;
  end loop;
  delete from public.push_events where created_at < now() - interval '7 days';
end $$;
revoke execute on function public.push_escalations() from public, anon, authenticated;
