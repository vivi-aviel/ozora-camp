-- 1) Confirmation email to the customer after payment (calls the confirm-booking Edge Function)
create or replace function public.confirm_booking_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if TG_TABLE_NAME = 'rv_contracts' then
    if new.paid_at is null or new.confirm_sent_at is not null or old.paid_at is not null then return new; end if;
    perform net.http_post(url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/confirm-booking',
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('kind','rv','id',new.id));
  elsif TG_TABLE_NAME = 'bookings' then
    if new.status <> 'confirmed' or new.confirm_sent_at is not null or coalesce(new.source,'') <> 'website'
       or coalesce(new.email,'') = '' or old.status is not distinct from new.status then return new; end if;
    perform net.http_post(url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/confirm-booking',
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object('kind','booking','id',new.id));
  end if;
  return new;
end $$;
revoke execute on function public.confirm_booking_notify() from public, anon, authenticated;
drop trigger if exists confirm_rv_paid on public.rv_contracts;
create trigger confirm_rv_paid after update of paid_at on public.rv_contracts for each row execute function public.confirm_booking_notify();
drop trigger if exists confirm_booking_status on public.bookings;
create trigger confirm_booking_status after update of status on public.bookings for each row execute function public.confirm_booking_notify();

-- 2) Hourly reminders
select cron.unschedule('ozora-reminders') where exists (select 1 from cron.job where jobname = 'ozora-reminders');
select cron.schedule('ozora-reminders', '17 * * * *', $c$
  select net.http_post(url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object('Content-Type','application/json'), body := '{}'::jsonb);
$c$);
