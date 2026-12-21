-- Suppliers platform: one app for every supplier (apartment owners, motorhome owners, later more).
-- sp_stays is the single list of confirmed customer stays from every booking source, in one shape.
-- The chat / issues / requests tables (apt_*) now point at sp_stays ids instead of apt_bookings only.
-- Booking tables of the site chat (apt_bookings, rv_requests, rentals) are only read, never changed.
-- To add a new kind of supplier later: add one more "union all" block to sp_stays.

-- safe casts: a strange value in a booking row must never break the apps
create or replace function public._sp_date(p text) returns date language plpgsql immutable as $$
begin return nullif(trim(coalesce(p,'')),'')::date; exception when others then return null; end $$;
create or replace function public._sp_int(p text) returns int language plpgsql immutable as $$
begin return nullif(regexp_replace(coalesce(p,''),'\D','','g'),'')::int; exception when others then return null; end $$;

create or replace view public.sp_stays as
  select b.id, 'apartment'::text as kind, b.ref, b.rental_slug, r.provider_id, b.guest_name, b.lang, b.phone,
         b.check_in, b.check_out, b.guests, b.status, b.app_token, '{}'::jsonb as extra
  from public.apt_bookings b join public.rentals r on r.slug = b.rental_slug
  union all
  select q.id, 'motorhome', q.ref, q.data->>'type', r.provider_id, q.data->>'name', coalesce(q.data->>'lang','en'), q.data->>'phone',
         public._sp_date(q.data->>'pd'), public._sp_date(q.data->>'rd'), public._sp_int(q.data->>'ppl'),
         case q.status when 'approved' then 'confirmed' else q.status end, q.token,
         jsonb_build_object('pickup', q.data->>'pl', 'return', q.data->>'rl', 'days', q.data->>'days')
  from public.rv_requests q join public.rentals r on r.slug = q.data->>'type';
revoke all on public.sp_stays from public, anon, authenticated;
grant select on public.sp_stays to service_role;

-- chats / issues / requests may belong to any kind of stay now
alter table public.apt_messages drop constraint if exists apt_messages_booking_id_fkey;
alter table public.apt_issues drop constraint if exists apt_issues_booking_id_fkey;
alter table public.apt_requests drop constraint if exists apt_requests_booking_id_fkey;

-- motorhome problems
alter table public.apt_issues drop constraint if exists apt_issues_key_check;
alter table public.apt_issues add constraint apt_issues_key_check check (key in
  ('no_entry','no_water','no_power','no_hot_water','leak','danger','other','emergency','breakdown','flat_tire','accident','gas','battery'));

-- every apps-chat function that read apt_bookings now reads sp_stays (site chat functions are left alone)
drop function if exists public._apt_guest(uuid, text);
create function public._apt_guest(p_b uuid, p_k text) returns public.sp_stays
language sql stable security definer set search_path to 'public' as $$
  select * from public.sp_stays where id = p_b and app_token = p_k and length(coalesce(p_k,'')) >= 20;
$$;
revoke all on function public._apt_guest(uuid,text) from public, anon, authenticated;

do $$
declare f record; d text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosrc like '%apt_bookings%'
             and p.proname in ('_apt_auto_messages','apt_admin_bookings','apt_admin_send','apt_guest_cancel','apt_guest_door','apt_guest_extra',
                               'apt_guest_issue','apt_guest_push','apt_guest_read','apt_guest_request','apt_guest_send','apt_guest_state','apt_host_send','apt_host_state') loop
    d := replace(pg_get_functiondef(f.oid), 'public.apt_bookings', 'public.sp_stays');
    -- extra fields the apps need to tell apartments and motorhomes apart
    d := replace(d, $r$'status', b.status)$r$, $r$'status', b.status, 'kind', b.kind, 'extra', b.extra)$r$);
    d := replace(d, $r$'app_token', app_token)$r$, $r$'app_token', app_token, 'kind', kind, 'extra', extra)$r$);
    d := replace(d, $r$'check_out', b.check_out, 'guests', b.guests)$r$, $r$'check_out', b.check_out, 'guests', b.guests, 'kind', b.kind, 'extra', b.extra)$r$);
    d := replace(d, $r$('no_entry','no_water','no_power','no_hot_water','leak','danger','other','emergency')$r$,
                    $r$('no_entry','no_water','no_power','no_hot_water','leak','danger','other','emergency','breakdown','flat_tire','accident','gas','battery')$r$);
    d := replace(d, $r$p_key in ('no_entry','no_water','no_power','leak','danger','emergency')$r$,
                    $r$p_key in ('no_entry','no_water','no_power','leak','danger','emergency','breakdown','accident','gas')$r$);
    execute d;
  end loop;
end $$;


-- After the migration: owners see every kind of rental (apartments + motorhomes), and log in for any kind.
CREATE OR REPLACE FUNCTION public.apt_host_login(p_phone text, p_pin text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_d text := right(public._apt_digits(p_phone), 9); v_p uuid; v_tok text;
begin
  if length(v_d) < 7 then return jsonb_build_object('error', 'bad login'); end if;
  if public._apt_too_many('host:' || v_d) then return jsonb_build_object('error', 'too many'); end if;
  select p.id into v_p from public.providers p join public.apt_host_pins h on h.provider_id = p.id
   where right(public._apt_digits(p.phone), 9) = v_d and h.pin_hash = extensions.crypt(coalesce(p_pin,''), h.pin_hash)
     and exists (select 1 from public.rentals r where r.provider_id = p.id)
   limit 1;
  if v_p is null then
    insert into public.apt_login_fails (k) values ('host:' || v_d);
    return jsonb_build_object('error', 'bad login');
  end if;
  insert into public.apt_host_access (provider_id, label) values (v_p, 'login') returning token into v_tok;
  return jsonb_build_object('p', v_p, 'k', v_tok);
end $function$
;

CREATE OR REPLACE FUNCTION public.apt_host_state(p_p uuid, p_k text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_p uuid;
begin
  v_p := public._apt_host(p_p, p_k);
  if v_p is null then raise exception 'not found'; end if;
  return jsonb_build_object(
    'host', (select jsonb_build_object('id', id, 'name', name) from public.providers where id = v_p),
    'houses', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', coalesce(name_hu, name_en), 'kind', kind) order by sort) from public.rentals where provider_id = v_p), '[]'::jsonb),
    'stays', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'ref', b.ref, 'slug', b.rental_slug, 'name', b.guest_name, 'lang', b.lang, 'check_in', b.check_in, 'check_out', b.check_out, 'guests', b.guests, 'kind', b.kind, 'extra', b.extra) order by b.check_in)
       from public.sp_stays b join public.rentals r on r.slug = b.rental_slug
       where r.provider_id = v_p and b.status = 'confirmed' and b.check_out >= current_date - 14), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'booking_id', m.booking_id, 'channel', m.channel, 'sender', m.sender, 'body', m.body, 'lang', m.lang, 'tr', m.tr, 'at', m.created_at, 'seen', case when m.sender = 'host' then coalesce(m.seen_guest_at, m.seen_admin_at) end, 'read', m.seen_host_at) order by m.created_at)
       from public.apt_messages m where m.provider_id = v_p and m.channel in ('main','host_admin') and m.created_at > now() - interval '60 days'), '[]'::jsonb),
    'issues', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'booking_id', i.booking_id, 'key', i.key, 'urgent', i.urgent, 'note', i.note, 'lang', i.lang, 'tr', i.note_tr, 'status', i.status, 'at', i.created_at, 'seen', i.host_seen_at, 'resolved_at', i.resolved_at) order by i.created_at)
       from public.apt_issues i where i.provider_id = v_p and i.created_at > now() - interval '60 days'), '[]'::jsonb));
end $function$
;

-- Need E (2026-12-21): a motorhome counts as "confirmed" only when it is PAID (rv_contracts.paid_at).
-- Approved but unpaid stays "approved" (several customers can be approved for the same dates; only the payer is real).
create or replace view public.sp_stays as
 SELECT b.id, 'apartment'::text AS kind, b.ref, b.rental_slug, r.provider_id, b.guest_name, b.lang, b.phone, b.check_in, b.check_out, b.guests, b.status, b.app_token, '{}'::jsonb AS extra
   FROM apt_bookings b JOIN rentals r ON r.slug = b.rental_slug
UNION ALL
 SELECT q.id, 'motorhome'::text AS kind, q.ref, q.data ->> 'type'::text AS rental_slug, r.provider_id, q.data ->> 'name'::text AS guest_name,
    COALESCE(q.data ->> 'lang'::text, 'en'::text) AS lang, q.data ->> 'phone'::text AS phone,
    _sp_date(q.data ->> 'pd'::text) AS check_in, _sp_date(q.data ->> 'rd'::text) AS check_out, _sp_int(q.data ->> 'ppl'::text) AS guests,
    CASE WHEN q.status = 'approved' AND EXISTS (SELECT 1 FROM rv_contracts c WHERE c.ref = q.ref AND c.paid_at IS NOT NULL) THEN 'confirmed'::text
         ELSE q.status END AS status,
    q.token AS app_token,
    jsonb_build_object('pickup', q.data ->> 'pl'::text, 'return', q.data ->> 'rl'::text, 'days', q.data ->> 'days'::text) AS extra
   FROM rv_requests q JOIN rentals r ON r.slug = (q.data ->> 'type'::text);
revoke all on public.sp_stays from anon, authenticated;
grant select on public.sp_stays to service_role;
