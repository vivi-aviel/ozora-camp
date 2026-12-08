-- Emergency that Katalin has not acknowledged: alert her again every minute, up to 10 times,
-- until she presses "Láttam" (or the guest cancels). Run once in the Supabase SQL editor. Safe to run again.
-- Nothing else changes.

alter table public.room_orders add column if not exists em_repeats integer not null default 0;
alter table public.room_orders add column if not exists em_last_at timestamptz;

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
  -- emergency not acknowledged: alert Katalin again every minute, up to 10 times
  for o in select * from public.room_orders
    where kind = 'emergency' and status <> 'cancelled' and seen_at is null and em_repeats < 10
      and created_at < now() - interval '50 seconds' and created_at > now() - interval '1 day'
      and (em_last_at is null or em_last_at < now() - interval '50 seconds')
  loop
    insert into public.push_events (kind, payload) values ('em_repeat', to_jsonb(o) || jsonb_build_object('n', o.em_repeats + 1));
    update public.room_orders set em_repeats = em_repeats + 1, em_last_at = now() where id = o.id;
  end loop;
  delete from public.push_events where created_at < now() - interval '7 days';
end $$;
revoke execute on function public.push_escalations() from public, anon, authenticated;
