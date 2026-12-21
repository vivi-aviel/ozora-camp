-- Need B (site chat, Aviel approved 2026-12-21): handover photos at motorhome pick-up / return and apartment check-in.
-- Photos live in the private storage bucket "handover"; only the edge function apt-files (service role) reads/writes them.
-- Kept until 30 days after check-out (apt-files removes older ones).
insert into storage.buckets (id, name, public) values ('handover', 'handover', false) on conflict (id) do nothing;

create table if not exists public.apt_handover (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null,
  provider_id uuid not null,
  stage text not null check (stage in ('pickup','return','checkin')),
  photos jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  guest_ok_at timestamptz,
  unique (booking_id, stage)
);
alter table public.apt_handover enable row level security;
drop policy if exists admin_all on public.apt_handover;
create policy admin_all on public.apt_handover for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.apt_handover from anon;
grant select, insert, update, delete on public.apt_handover to authenticated;

-- owner: send the photos to the guest for confirmation
create or replace function public.apt_host_handover_send(p_p uuid, p_k text, p_booking uuid, p_stage text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_p uuid; h public.apt_handover;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  update public.apt_handover set sent_at = now(), guest_ok_at = null, updated_at = now()
    where booking_id = p_booking and stage = p_stage and provider_id = v_p and jsonb_array_length(photos) > 0 returning * into h;
  if h.id is null then raise exception 'not found'; end if;
  insert into public.apt_events (kind, payload) values ('handover_sent', jsonb_build_object('booking_id', h.booking_id, 'provider_id', h.provider_id, 'stage', h.stage, 'n', jsonb_array_length(h.photos)));
  return to_jsonb(h);
end $$;

-- guest: "I confirm this is the state"
create or replace function public.apt_guest_handover_ok(p_b uuid, p_k text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.sp_stays; h public.apt_handover;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then raise exception 'not found'; end if;
  update public.apt_handover set guest_ok_at = now(), updated_at = now() where id = p_id and booking_id = b.id and sent_at is not null and guest_ok_at is null returning * into h;
  if h.id is null then raise exception 'not found'; end if;
  insert into public.apt_events (kind, payload) values ('handover_ok', jsonb_build_object('booking_id', h.booking_id, 'provider_id', h.provider_id, 'stage', h.stage));
  return to_jsonb(h);
end $$;

revoke all on function public.apt_host_handover_send(uuid, text, uuid, text) from public;
revoke all on function public.apt_guest_handover_ok(uuid, text, uuid) from public;
grant execute on function public.apt_host_handover_send(uuid, text, uuid, text) to anon, authenticated;
grant execute on function public.apt_guest_handover_ok(uuid, text, uuid) to anon, authenticated;

-- the edge function apt-files (service role) reads the owner tokens and writes the handover rows
grant select on public.apt_host_access to service_role;
grant select, insert, update, delete on public.apt_handover to service_role;
grant select on public.apt_ready to service_role;
