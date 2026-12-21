-- Need D (Aviel approved 2026-12-21): paid extras = food orders and transport from the owner.
-- Flow: guest asks → owner sets a price in Ft → guest accepts → owner marks done → counts.
-- The guest pays the owner; 25% of the done extras is Ozora Camp's commission, due by the check-out day.
create table if not exists public.apt_extras (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null,
  provider_id uuid not null,
  kind text not null check (kind in ('food','transport')),
  note text not null,
  lang text,
  note_tr jsonb not null default '{}'::jsonb,
  wanted_at timestamptz,
  price_huf integer check (price_huf is null or (price_huf > 0 and price_huf <= 2000000)),
  host_note text,
  host_note_tr jsonb not null default '{}'::jsonb,
  status text not null default 'asked' check (status in ('asked','quoted','accepted','done','declined','cancelled')),
  cancelled_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  quoted_at timestamptz, accepted_at timestamptz, done_at timestamptz
);
create index if not exists apt_extras_booking on public.apt_extras (booking_id);
create index if not exists apt_extras_provider on public.apt_extras (provider_id);
alter table public.apt_extras enable row level security;
drop policy if exists admin_all on public.apt_extras;
create policy admin_all on public.apt_extras for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.apt_extras from anon;
grant select, insert, update, delete on public.apt_extras to authenticated;
grant select on public.apt_extras to service_role;

drop trigger if exists apt_extras_notify on public.apt_extras;
create trigger apt_extras_notify after insert or update of status on public.apt_extras for each row execute function public.apt_notify();

-- guest
create or replace function public.apt_guest_extra_ask(p_b uuid, p_k text, p_kind text, p_note text, p_lang text, p_tr jsonb, p_when timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare b public.sp_stays; v_note text := left(trim(coalesce(p_note,'')), 1000); v_id uuid;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null or b.status <> 'confirmed' then raise exception 'not found'; end if;
  if p_kind not in ('food','transport') then raise exception 'bad kind'; end if;
  if v_note = '' then raise exception 'empty'; end if;
  if (select count(*) from public.apt_extras where booking_id = b.id and created_at > now() - interval '1 hour') >= 10 then raise exception 'slow down'; end if;
  if public.apt_any_contact(v_note, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (b.id, public._apt_provider(b.rental_slug), 'guest', v_note);
    return 'blocked';
  end if;
  insert into public.apt_extras (booking_id, provider_id, kind, note, lang, note_tr, wanted_at)
  values (b.id, public._apt_provider(b.rental_slug), p_kind, v_note, left(coalesce(p_lang, b.lang), 5), coalesce(p_tr, '{}'::jsonb), p_when)
  returning id into v_id;
  return v_id::text;
end $$;

create or replace function public.apt_guest_extra_answer(p_b uuid, p_k text, p_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare b public.sp_stays;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then raise exception 'not found'; end if;
  update public.apt_extras set status = case when p_accept then 'accepted' else 'declined' end,
    accepted_at = case when p_accept then now() else accepted_at end, updated_at = now()
    where id = p_id and booking_id = b.id and status = 'quoted';
  if not found then raise exception 'not found'; end if;
  return 'ok';
end $$;

create or replace function public.apt_guest_extra_cancel(p_b uuid, p_k text, p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare b public.sp_stays;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null then raise exception 'not found'; end if;
  update public.apt_extras set status = 'cancelled', cancelled_by = 'guest', updated_at = now()
    where id = p_id and booking_id = b.id and status in ('asked','quoted');
  if not found then raise exception 'not found'; end if;
  return 'ok';
end $$;

-- owner
create or replace function public.apt_host_extra_quote(p_p uuid, p_k text, p_id uuid, p_price integer, p_note text, p_tr jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare v_p uuid; v_note text := nullif(left(trim(coalesce(p_note,'')), 500), ''); x public.apt_extras;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  if p_price is null or p_price <= 0 or p_price > 2000000 then raise exception 'bad price'; end if;
  select * into x from public.apt_extras where id = p_id and provider_id = v_p and status in ('asked','quoted');
  if x.id is null then raise exception 'not found'; end if;
  if v_note is not null and public.apt_any_contact(v_note, p_tr) then
    insert into public.apt_blocked (booking_id, provider_id, sender, body) values (x.booking_id, v_p, 'host', v_note);
    return 'blocked';
  end if;
  update public.apt_extras set price_huf = p_price, host_note = v_note, host_note_tr = coalesce(p_tr, '{}'::jsonb), status = 'quoted', quoted_at = now(), updated_at = now() where id = x.id;
  return 'ok';
end $$;

create or replace function public.apt_host_extra_done(p_p uuid, p_k text, p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  update public.apt_extras set status = 'done', done_at = now(), updated_at = now() where id = p_id and provider_id = v_p and status = 'accepted';
  if not found then raise exception 'not found'; end if;
  return 'ok';
end $$;

create or replace function public.apt_host_extra_cancel(p_p uuid, p_k text, p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k); if v_p is null then raise exception 'not found'; end if;
  update public.apt_extras set status = 'cancelled', cancelled_by = 'host', updated_at = now() where id = p_id and provider_id = v_p and status in ('asked','quoted','accepted');
  if not found then raise exception 'not found'; end if;
  return 'ok';
end $$;

do $$ declare f text; begin
  foreach f in array array['apt_guest_extra_ask(uuid,text,text,text,text,jsonb,timestamptz)','apt_guest_extra_answer(uuid,text,uuid,boolean)','apt_guest_extra_cancel(uuid,text,uuid)',
    'apt_host_extra_quote(uuid,text,uuid,integer,text,jsonb)','apt_host_extra_done(uuid,text,uuid)','apt_host_extra_cancel(uuid,text,uuid)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- commission per booking (done extras only): 25%, rounded to whole forints
create or replace view public.apt_extras_due as
  select e.booking_id, s.ref, sum(e.price_huf)::integer as total_huf, round(sum(e.price_huf) * 0.25)::integer as commission_huf,
         s.check_out, s.rental_slug, e.provider_id, count(*)::integer as n_extras
  from public.apt_extras e left join public.sp_stays s on s.id = e.booking_id
  where e.status = 'done' and e.price_huf is not null
  group by e.booking_id, s.ref, s.check_out, s.rental_slug, e.provider_id;
revoke all on public.apt_extras_due from anon, authenticated;
grant select on public.apt_extras_due to service_role;

-- apps: add the extras to the guest and owner extra-state RPCs
create or replace function public.apt_guest_extra(p_b uuid, p_k text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare b public.sp_stays; v_p uuid;
begin
  b := public._apt_guest(p_b, p_k); if b.id is null or b.status <> 'confirmed' then return '{}'::jsonb; end if;
  v_p := public._apt_provider(b.rental_slug);
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'items', r.items, 'note', r.note, 'lang', r.lang, 'tr', r.note_tr, 'scheduled_for', r.scheduled_for, 'status', r.status, 'seen', r.seen_at, 'at', r.created_at, 'updated_at', r.updated_at) order by r.created_at)
       from public.apt_requests r where r.booking_id = b.id), '[]'::jsonb),
    'host_status', (select jsonb_build_object('available', s.available, 'back_at', s.back_at) from public.apt_host_status s where s.provider_id = v_p),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'note', e.note, 'lang', e.lang, 'wanted_at', e.wanted_at, 'price_huf', e.price_huf, 'host_note', e.host_note, 'host_note_tr', e.host_note_tr, 'status', e.status, 'cancelled_by', e.cancelled_by, 'at', e.created_at, 'updated_at', e.updated_at) order by e.created_at)
       from public.apt_extras e where e.booking_id = b.id), '[]'::jsonb));
end $function$;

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
       from public.apt_ready y where y.provider_id = v_p and y.check_in >= (now() at time zone 'Europe/Budapest')::date), '[]'::jsonb),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'booking_id', e.booking_id, 'kind', e.kind, 'note', e.note, 'lang', e.lang, 'tr', e.note_tr, 'wanted_at', e.wanted_at, 'price_huf', e.price_huf, 'host_note', e.host_note, 'status', e.status, 'cancelled_by', e.cancelled_by, 'at', e.created_at, 'updated_at', e.updated_at) order by e.created_at)
       from public.apt_extras e where e.provider_id = v_p and e.created_at > now() - interval '60 days'), '[]'::jsonb));
end $function$;
