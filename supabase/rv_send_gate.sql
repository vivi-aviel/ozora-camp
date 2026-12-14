-- Owner's answer goes to Aviel first (rv_requests.status owner_ok / owner_no).
-- Signing is allowed only after Aviel sends the contract (status approved). Applied 2026-12-14.
grant select on public.admins to service_role;
-- sign_rv_contract2: added at the top
--   if exists (select 1 from public.rv_requests where ref = p_ref and status <> 'approved') then raise exception 'not_ready'; end if;
