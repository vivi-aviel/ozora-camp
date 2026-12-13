-- Guest app 2027: menu photos, and the camp chat between guests (SOS alerts everyone).
-- Run once in the Supabase SQL editor. Safe to run again. Existing notifications are not changed.

-- ---------- menu photos ----------
alter table public.menu_items add column if not exists photo_url text;
insert into storage.buckets (id, name, public) values ('menu', 'menu', true) on conflict (id) do nothing;
drop policy if exists menu_photos_insert on storage.objects;
create policy menu_photos_insert on storage.objects for insert to authenticated with check (bucket_id = 'menu' and public.is_admin());
drop policy if exists menu_photos_update on storage.objects;
create policy menu_photos_update on storage.objects for update to authenticated using (bucket_id = 'menu' and public.is_admin());
drop policy if exists menu_photos_delete on storage.objects;
create policy menu_photos_delete on storage.objects for delete to authenticated using (bucket_id = 'menu' and public.is_admin());

-- guest state now carries the menu photo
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
        'options', m.options,
        'photo', m.photo_url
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

-- ---------- camp chat ----------
create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  stay_id uuid not null references public.room_stays(id) on delete cascade,
  guest_id uuid references public.room_guests(id) on delete set null,
  unit_id text not null,
  name text not null,
  lang text not null default 'en',
  body text not null,
  tr jsonb not null default '{}',
  tag text,
  sos boolean not null default false,
  helpers jsonb not null default '[]',
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists community_messages_created on public.community_messages (created_at desc);
alter table public.community_messages enable row level security;
revoke all on public.community_messages from anon;
grant select, update on public.community_messages to authenticated;
drop policy if exists community_staff_read on public.community_messages;
create policy community_staff_read on public.community_messages for select to authenticated using (public.is_staff());
drop policy if exists community_staff_update on public.community_messages;
create policy community_staff_update on public.community_messages for update to authenticated using (public.is_staff()) with check (public.is_staff());

create or replace function public.community_list(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g public.room_guests;
begin
  g := public._guest(p_token);
  if g.id is null then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'unit', c.unit_id, 'lang', c.lang, 'body', c.body, 'tr', c.tr,
      'tag', c.tag, 'sos', c.sos, 'helpers', c.helpers, 'mine', c.stay_id = g.stay_id, 'created_at', c.created_at
    ) order by c.created_at)
    from (select * from public.community_messages
           where not removed and created_at > now() - interval '7 days'
           order by created_at desc limit 200) c), '[]');
end $$;

create or replace function public.community_post(p_token uuid, p_body text, p_lang text, p_tr jsonb, p_tag text)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.room_guests; v_id uuid;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not a guest'; end if;
  if coalesce(length(trim(p_body)), 0) = 0 or length(p_body) > 1000 then raise exception 'bad message'; end if;
  if (select count(*) from public.community_messages where guest_id = g.id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too many messages';
  end if;
  insert into public.community_messages (stay_id, guest_id, unit_id, name, lang, body, tr, tag, sos)
  values (g.stay_id, g.id, g.unit_id, g.name, coalesce(p_lang, 'en'), trim(p_body), coalesce(p_tr, '{}'),
          nullif(p_tag, ''), coalesce(p_tag = 'stuck', false))
  returning id into v_id;
  delete from public.community_messages where created_at < now() - interval '7 days';
  return v_id;
end $$;

create or replace function public.community_help(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g public.room_guests;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not a guest'; end if;
  update public.community_messages
     set helpers = helpers || jsonb_build_array(jsonb_build_object('id', g.id, 'name', g.name))
   where id = p_id and sos and not removed
     and not exists (select 1 from jsonb_array_elements(helpers) h where h->>'id' = g.id::text);
end $$;

revoke all on function public.community_list(uuid), public.community_post(uuid, text, text, jsonb, text), public.community_help(uuid, uuid) from public;
grant execute on function public.community_list(uuid), public.community_post(uuid, text, text, jsonb, text), public.community_help(uuid, uuid) to anon, authenticated;

-- SOS ("I'm stuck") -> notification to every guest in the camp, Katalin and Aviel
drop trigger if exists push_community_sos on public.community_messages;
create trigger push_community_sos after insert on public.community_messages
  for each row when (new.sos) execute function public.push_notify();
alter publication supabase_realtime add table public.community_messages;
