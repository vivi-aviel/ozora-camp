-- Track the transfer of the owner price to the owner (guest pays everything upfront to Aviel).
alter table public.rv_contracts add column if not exists owner_paid_at timestamptz, add column if not exists owner_paid_amount numeric;
grant update (owner_paid_at, owner_paid_amount) on public.rv_contracts to authenticated;
