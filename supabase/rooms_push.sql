-- Push notifications for the rooms app (guests, Katalin, Aviel).
-- Run once in the Supabase SQL editor, AFTER rooms.sql and rooms_options.sql.
-- Replace REPLACE_WITH_HOOK_SECRET (same value as the HOOK_SECRET function secret) before running.

create extension if not exists pg_net;

-- ---------- devices that accept notifications ----------
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  role text not null check (role in ('guest','staff')),
  stay_id uuid,
  lang text not null default 'he',
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
-- the Edge Function reads and cleans this table
grant select, delete on public.push_subscriptions to service_role;

-- ---------- guest saves this device (guest token is checked) ----------
create or replace function public.push_save_guest(p_token uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.room_guests;
begin
  g := public._guest(p_token);
  if g.id is null then raise exception 'not in room'; end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, role, stay_id, lang)
  values (p_endpoint, p_p256dh, p_auth, 'guest', g.stay_id, g.lang)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, role = 'guest',
        stay_id = excluded.stay_id, lang = excluded.lang;
end $$;

-- ---------- Katalin / Aviel save this device (staff login is checked) ----------
create or replace function public.push_save_staff(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'not staff'; end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, role)
  values (p_endpoint, p_p256dh, p_auth, 'staff')
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, role = 'staff', stay_id = null;
end $$;

grant execute on function public.push_save_guest(uuid, text, text, text) to anon, authenticated;
grant execute on function public.push_save_staff(text, text, text) to authenticated;

-- ---------- database changes -> Edge Function ----------
create or replace function public.push_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/rooms-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', 'REPLACE_WITH_HOOK_SECRET'),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'record', to_jsonb(new), 'old', to_jsonb(old))
  );
  return new;
end $$;

drop trigger if exists push_orders_ins on public.room_orders;
create trigger push_orders_ins after insert on public.room_orders
  for each row execute function public.push_notify();

drop trigger if exists push_orders_upd on public.room_orders;
create trigger push_orders_upd after update of status on public.room_orders
  for each row when (old.status is distinct from new.status)
  execute function public.push_notify();

drop trigger if exists push_msgs_ins on public.room_messages;
create trigger push_msgs_ins after insert on public.room_messages
  for each row execute function public.push_notify();
