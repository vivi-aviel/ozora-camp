-- Triggers that call the admin-notify Edge Function (push to Aviel) on website activity.
create or replace function public.admin_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_TABLE_NAME = 'bookings' then
    if coalesce(new.source, '') <> 'website' then return new; end if;
  elsif TG_TABLE_NAME = 'rv_requests' and TG_OP = 'UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  perform net.http_post(
    url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/admin-notify',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'id', new.id)
  );
  return new;
end $$;
revoke execute on function public.admin_notify() from public, anon, authenticated;

drop trigger if exists admin_notify_bookings on public.bookings;
create trigger admin_notify_bookings after insert on public.bookings for each row execute function public.admin_notify();
drop trigger if exists admin_notify_rvreq_ins on public.rv_requests;
create trigger admin_notify_rvreq_ins after insert on public.rv_requests for each row execute function public.admin_notify();
drop trigger if exists admin_notify_rvreq_upd on public.rv_requests;
create trigger admin_notify_rvreq_upd after update of status on public.rv_requests for each row execute function public.admin_notify();
drop trigger if exists admin_notify_contracts on public.rv_contracts;
create trigger admin_notify_contracts after insert on public.rv_contracts for each row execute function public.admin_notify();

-- the function reads these with the server key
grant select on public.bookings, public.rv_requests, public.rv_contracts, public.push_subscriptions to service_role;
grant delete on public.push_subscriptions to service_role;
