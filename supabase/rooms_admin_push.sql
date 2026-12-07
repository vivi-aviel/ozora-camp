-- Notifications for Aviel (admin), in Hebrew. Run once in the Supabase SQL editor. Safe to run again.
-- Aviel gets: emergency, checkout request, new guest, an order Katalin has not seen for 15 minutes,
-- and an emergency Katalin has not acknowledged for 3 minutes.
-- Katalin's and the guests' notifications are not changed.

-- ---------- devices: a third kind, 'admin' ----------
alter table public.push_subscriptions drop constraint if exists push_subscriptions_role_check;
alter table public.push_subscriptions add constraint push_subscriptions_role_check check (role in ('guest','staff','admin'));

create or replace function public.push_save_admin(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, role, lang)
  values (p_endpoint, p_p256dh, p_auth, 'admin', 'he')
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, role = 'admin', stay_id = null, lang = 'he';
end $$;
grant execute on function public.push_save_admin(text, text, text) to authenticated;

-- ---------- new guest -> notify (same sender as the other triggers) ----------
drop trigger if exists push_guests_ins on public.room_guests;
create trigger push_guests_ins after insert on public.room_guests
  for each row execute function public.push_notify();

-- ---------- reminders that come from time passing ----------
alter table public.room_orders add column if not exists admin_late_at timestamptz;
alter table public.room_orders add column if not exists admin_em_at timestamptz;

create table if not exists public.push_events (
  id bigserial primary key,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_events enable row level security;
revoke all on public.push_events from anon, authenticated;

drop trigger if exists push_events_ins on public.push_events;
create trigger push_events_ins after insert on public.push_events
  for each row execute function public.push_notify();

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
  delete from public.push_events where created_at < now() - interval '7 days';
end $$;
revoke execute on function public.push_escalations() from public, anon, authenticated;

-- ---------- run the check every minute ----------
create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname = 'rooms-escalations';
select cron.schedule('rooms-escalations', '* * * * *', 'select public.push_escalations()');
