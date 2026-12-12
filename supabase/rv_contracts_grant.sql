-- Let the server functions read signed contracts (needed by notify-contract).
grant select on public.rv_contracts to service_role;
