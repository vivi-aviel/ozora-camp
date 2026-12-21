-- Need A (site chat, Aviel approved 2026-12-21): "house ready" check the day before arrival / pick-up.
-- The owner ticks each item in host.html; a "no" alerts Aviel (hot water = urgent); not all ticked by 18:00 Budapest → Aviel alerted.
create table if not exists public.apt_ready (
  booking_id uuid primary key,
  provider_id uuid not null,
  kind text not null default 'apartment',
  check_in date not null,
  checks jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  late_at timestamptz
);
alter table public.apt_ready enable row level security;
drop policy if exists admin_all on public.apt_ready;
create policy admin_all on public.apt_ready for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.apt_ready from anon;
grant select, insert, update, delete on public.apt_ready to authenticated;

create or replace function public._apt_ready_keys(p_kind text) returns text[] language sql immutable as $$
  select case when p_kind = 'motorhome' then array['tank','gas','cleaning','papers'] else array['cleaning','hot_water','ac','linen','key'] end;
$$;

-- runs every minute from apt_escalations()
create or replace function public._apt_ready_tick() returns void language plpgsql security definer set search_path = public as $$
declare s record; r public.apt_ready; v_today date := (now() at time zone 'Europe/Budapest')::date; h int := extract(hour from (now() at time zone 'Europe/Budapest'));
begin
  if h >= 10 then
    for s in select * from public.sp_stays x where x.status = 'confirmed' and x.check_in = v_today + 1 and x.provider_id is not null
        and not exists (select 1 from public.apt_ready y where y.booking_id = x.id) loop
      insert into public.apt_ready (booking_id, provider_id, kind, check_in) values (s.id, s.provider_id, s.kind, s.check_in) on conflict do nothing;
      insert into public.apt_events (kind, payload) values ('ready_ask', jsonb_build_object('booking_id', s.id, 'provider_id', s.provider_id, 'kind', s.kind));
    end loop;
  end if;
  if h >= 18 then
    for r in select * from public.apt_ready y where y.check_in = v_today + 1 and y.done_at is null and y.late_at is null and y.created_at < now() - interval '1 hour' loop
      insert into public.apt_events (kind, payload) values ('ready_late', jsonb_build_object('booking_id', r.booking_id, 'provider_id', r.provider_id, 'checks', r.checks, 'keys', to_jsonb(public._apt_ready_keys(r.kind))));
      update public.apt_ready set late_at = now() where booking_id = r.booking_id;
    end loop;
  end if;
end $$;

create or replace function public.apt_host_ready(p_p uuid, p_k text, p_booking uuid, p_key text, p_val boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_p uuid; r public.apt_ready; v_old jsonb; v_keys text[];
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  select * into r from public.apt_ready where booking_id = p_booking and provider_id = v_p; if r.booking_id is null then raise exception 'not found'; end if;
  v_keys := public._apt_ready_keys(r.kind);
  if not (p_key = any(v_keys)) then raise exception 'bad key'; end if;
  v_old := r.checks -> p_key;
  update public.apt_ready set checks = checks || jsonb_build_object(p_key, p_val), updated_at = now() where booking_id = r.booking_id returning * into r;
  if p_val = false and (v_old is null or v_old <> 'false'::jsonb) then
    insert into public.apt_events (kind, payload) values ('ready_no', jsonb_build_object('booking_id', r.booking_id, 'provider_id', r.provider_id, 'key', p_key, 'urgent', p_key = 'hot_water'));
  end if;
  if (select bool_and(coalesce((r.checks ->> k)::boolean, false)) from unnest(v_keys) k) then
    update public.apt_ready set done_at = coalesce(done_at, now()) where booking_id = r.booking_id returning * into r;
  else
    update public.apt_ready set done_at = null where booking_id = r.booking_id returning * into r;
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.apt_host_ready(uuid, text, uuid, text, boolean) from public;
grant execute on function public.apt_host_ready(uuid, text, uuid, text, boolean) to anon, authenticated;

-- owner app: add the ready checks to apt_host_extra
create or replace function public.apt_host_extra(p_p uuid, p_k text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'booking_id', r.booking_id, 'kind', r.kind, 'items', r.items, 'note', r.note, 'lang', r.lang, 'tr', r.note_tr, 'scheduled_for', r.scheduled_for, 'status', r.status, 'seen', r.seen_at, 'at', r.created_at, 'updated_at', r.updated_at) order by r.created_at)
       from public.apt_requests r where r.provider_id = v_p and r.created_at > now() - interval '30 days'), '[]'::jsonb),
    'status', (select jsonb_build_object('available', s.available, 'back_at', s.back_at) from public.apt_host_status s where s.provider_id = v_p),
    'ready', coalesce((select jsonb_agg(jsonb_build_object('booking_id', y.booking_id, 'kind', y.kind, 'check_in', y.check_in, 'checks', y.checks, 'keys', to_jsonb(public._apt_ready_keys(y.kind)), 'done_at', y.done_at) order by y.check_in)
       from public.apt_ready y where y.provider_id = v_p and y.check_in >= (now() at time zone 'Europe/Budapest')::date), '[]'::jsonb));
end $function$;

-- read-only view for the site chat's daily email: tomorrow's arrivals and their ready state
create or replace view public.apt_ready_status as
  select y.booking_id, s.ref, s.kind, s.rental_slug, y.check_in, y.checks, public._apt_ready_keys(y.kind) as keys, y.done_at, y.late_at,
    exists (select 1 from jsonb_each(y.checks) e where e.value = 'false'::jsonb) as has_no,
    coalesce((y.checks ->> 'hot_water')::boolean, true) = false as hot_water_no
  from public.apt_ready y left join public.sp_stays s on s.id = y.booking_id;
revoke all on public.apt_ready_status from anon, authenticated;
grant select on public.apt_ready_status to service_role;

-- hook the tick into the every-minute job
do $$
declare d text := pg_get_functiondef('public.apt_escalations()'::regprocedure);
begin
  if position('_apt_ready_tick' in d) = 0 then
    d := replace(d, 'perform public._apt_auto_messages();', 'perform public._apt_auto_messages();
  perform public._apt_ready_tick();');
    execute d;
  end if;
end $$;
