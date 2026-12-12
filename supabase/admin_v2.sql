-- Admin v2 (applied 2026-12-12): payment tracking, reminders, confirmation emails, realtime.
alter table public.rv_contracts add column if not exists paid_at timestamptz;
alter table public.rv_contracts add column if not exists paid_amount numeric;
alter table public.rv_contracts add column if not exists paid_note text;
alter table public.rv_contracts add column if not exists confirm_sent_at timestamptz;
alter table public.rv_contracts add column if not exists reminded_unpaid_at timestamptz;
alter table public.rv_requests add column if not exists reminded_owner_at timestamptz;
alter table public.rv_requests add column if not exists reminded_customer_at timestamptz;
alter table public.bookings add column if not exists confirm_sent_at timestamptz;
grant update (paid_at, paid_amount, paid_note) on public.rv_contracts to authenticated;
grant select, update on public.rv_contracts, public.rv_requests to service_role;
grant update (confirm_sent_at) on public.bookings to service_role;
grant select on public.seasons, public.rentals, public.providers, public.rental_costs to service_role;
-- realtime for: bookings, payouts, seasons, units, rv_requests, rv_contracts
