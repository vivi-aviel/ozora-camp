-- Sends the owner an email when a motorhome contract is signed.
-- Before running: replace PUT_SAME_SECRET_HERE with the value you set as NOTIFY_SECRET in Supabase Edge Function secrets.
create extension if not exists pg_net;

create or replace function public.notify_rv_contract()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/notify-contract',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', 'PUT_SAME_SECRET_HERE'),
    body := jsonb_build_object('record', to_jsonb(new) - 'signature')
  );
  return new;
end $$;

drop trigger if exists rv_contract_notify on public.rv_contracts;
create trigger rv_contract_notify
  after insert on public.rv_contracts
  for each row execute function public.notify_rv_contract();
