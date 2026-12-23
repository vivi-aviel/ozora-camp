-- 2026-12-23 (Aviel): photos and documents in ALL chats (apartments/motorhomes app and rooms app).
-- Files live in the private bucket "chat"; only the edge function chat-files (service role) uploads and signs them.
-- A message with a file has att = {path, name, mime, size}. Files are removed 30 days after the stay ends.
insert into storage.buckets (id, name, public) values ('chat', 'chat', false) on conflict (id) do nothing;
alter table public.apt_messages add column if not exists att jsonb;
alter table public.room_messages add column if not exists att jsonb;
alter table public.community_messages add column if not exists att jsonb;

-- where a sender may put a file: returns the storage folder, or null if not allowed
-- p_role: apt_guest {b,k} | apt_host {p,k} | apt_admin | room_guest {token} | room_staff ; p_t: {channel, booking, provider, stay, camp}
create or replace function public._chat_prefix(p_role text, p_c jsonb, p_t jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare b public.sp_stays; v_p uuid; g public.room_guests; v_ch text := coalesce(p_t->>'channel','main');
begin
  if p_role = 'apt_guest' then
    b := public._apt_guest((p_c->>'b')::uuid, p_c->>'k'); if b.id is null or b.status <> 'confirmed' then return null; end if;
    return 'apt/' || b.id || case when v_ch = 'guest_admin' then '/ga' else '/main' end;
  elsif p_role = 'apt_host' then
    v_p := public._apt_host((p_c->>'p')::uuid, p_c->>'k'); if v_p is null then return null; end if;
    if v_ch = 'host_admin' then return 'apth/' || v_p; end if;
    if not exists (select 1 from public.sp_stays x join public.rentals r on r.slug = x.rental_slug where x.id = (p_t->>'booking')::uuid and r.provider_id = v_p and x.status = 'confirmed') then return null; end if;
    return 'apt/' || (p_t->>'booking') || '/main';
  elsif p_role = 'apt_admin' then
    if v_ch = 'host_admin' then return 'apth/' || (p_t->>'provider')::uuid; end if;
    return 'apt/' || (p_t->>'booking')::uuid || case when v_ch = 'guest_admin' then '/ga' else '/main' end;
  elsif p_role = 'room_guest' then
    g := public._guest((p_c->>'token')::uuid); if g.id is null then return null; end if;
    return case when (p_t->>'camp') = 'true' then 'camp/' || g.stay_id else 'room/' || g.stay_id end;
  elsif p_role = 'room_staff' then
    if not exists (select 1 from public.room_stays s where s.id = (p_t->>'stay')::uuid) then return null; end if;
    return 'room/' || (p_t->>'stay')::uuid;
  end if;
  return null;
end $$;

-- insert the message that carries the file (same rules as the text RPCs); returns 'ok' | 'blocked'
create or replace function public._chat_post(p_role text, p_c jsonb, p_t jsonb, p_att jsonb, p_body text, p_lang text, p_tr jsonb, p_admin boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare b public.sp_stays; v_p uuid; g public.room_guests; v_ch text := coalesce(p_t->>'channel','main'); v_body text := left(trim(coalesce(p_body,'')), 1500); v_tr jsonb := coalesce(p_tr,'{}'::jsonb); v_bk uuid;
begin
  if public._chat_prefix(p_role, p_c, p_t) is null then raise exception 'not allowed'; end if;
  if p_role = 'apt_guest' then
    b := public._apt_guest((p_c->>'b')::uuid, p_c->>'k'); v_p := public._apt_provider(b.rental_slug);
    if v_ch = 'main' and public.apt_any_contact(v_body, v_tr) then insert into public.apt_blocked (booking_id, provider_id, sender, body) values (b.id, v_p, 'guest', v_body); return 'blocked'; end if;
    insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, att) values (b.id, v_p, case when v_ch = 'guest_admin' then 'guest_admin' else 'main' end, 'guest', v_body, left(coalesce(p_lang, b.lang),5), v_tr, p_att);
  elsif p_role = 'apt_host' then
    v_p := public._apt_host((p_c->>'p')::uuid, p_c->>'k');
    if v_ch = 'host_admin' then insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, att) values (null, v_p, 'host_admin', 'host', v_body, 'hu', v_tr, p_att); return 'ok'; end if;
    v_bk := (p_t->>'booking')::uuid;
    if public.apt_any_contact(v_body, v_tr) then insert into public.apt_blocked (booking_id, provider_id, sender, body) values (v_bk, v_p, 'host', v_body); return 'blocked'; end if;
    insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, att) values (v_bk, v_p, 'main', 'host', v_body, 'hu', v_tr, p_att);
  elsif p_role = 'apt_admin' then
    v_p := (p_t->>'provider')::uuid; v_bk := (p_t->>'booking')::uuid;
    if v_bk is not null then select r.provider_id into v_p from public.sp_stays x join public.rentals r on r.slug = x.rental_slug where x.id = v_bk; end if;
    if v_p is null then raise exception 'no provider'; end if;
    insert into public.apt_messages (booking_id, provider_id, channel, sender, body, lang, tr, att, seen_admin_at)
      values (case when v_ch = 'host_admin' then null else v_bk end, v_p, v_ch, 'admin', v_body, 'he', v_tr, p_att, now());
  elsif p_role = 'room_guest' then
    g := public._guest((p_c->>'token')::uuid);
    if (p_t->>'camp') = 'true' then
      insert into public.community_messages (stay_id, guest_id, unit_id, name, lang, body, tr, att) values (g.stay_id, g.id, g.unit_id, g.name, coalesce(p_lang, g.lang, 'en'), v_body, v_tr, p_att);
    else
      insert into public.room_messages (stay_id, unit_id, guest_id, sender, lang, body, tr, att) values (g.stay_id, g.unit_id, g.id, 'guest', coalesce(p_lang, g.lang), v_body, v_tr, p_att);
    end if;
  elsif p_role = 'room_staff' then
    insert into public.room_messages (stay_id, unit_id, sender, lang, body, tr, att)
      select s.id, s.unit_id, case when p_admin then 'admin' else 'staff' end, coalesce(p_lang,'hu'), v_body, v_tr, p_att from public.room_stays s where s.id = (p_t->>'stay')::uuid;
  end if;
  return 'ok';
end $$;

-- may this viewer open the file at p_path?
create or replace function public._chat_can(p_role text, p_c jsonb, p_path text) returns boolean
language plpgsql security definer set search_path = public as $$
declare b public.sp_stays; v_p uuid; g public.room_guests; v_bk text;
begin
  if p_path ~ '\.\.' then return false; end if;
  if p_role = 'apt_guest' then
    b := public._apt_guest((p_c->>'b')::uuid, p_c->>'k'); return b.id is not null and p_path like 'apt/' || b.id || '/%';
  elsif p_role = 'apt_host' then
    v_p := public._apt_host((p_c->>'p')::uuid, p_c->>'k'); if v_p is null then return false; end if;
    if p_path like 'apth/' || v_p || '/%' then return true; end if;
    v_bk := split_part(p_path, '/', 2);
    return p_path ~ '^apt/[0-9a-f-]{36}/main/' and exists (select 1 from public.sp_stays x join public.rentals r on r.slug = x.rental_slug where x.id::text = v_bk and r.provider_id = v_p);
  elsif p_role = 'apt_admin' then return p_path ~ '^(apt|apth|room|camp)/';
  elsif p_role = 'room_staff' then return p_path ~ '^(room|camp)/';
  elsif p_role = 'room_guest' then
    g := public._guest((p_c->>'token')::uuid); if g.id is null then return false; end if;
    return p_path like 'room/' || g.stay_id || '/%' or p_path like 'camp/%';
  end if;
  return false;
end $$;

-- files whose stay ended more than 30 days ago (camp: 30 days after posting)
create or replace function public._chat_expired(p_limit int default 100) returns table (tbl text, id uuid, path text)
language sql security definer set search_path = public as $$
  (select 'apt_messages', m.id, m.att->>'path' from public.apt_messages m left join public.sp_stays s on s.id = m.booking_id
     where m.att ? 'path' and ((m.booking_id is not null and coalesce(s.check_out, current_date - 999) < current_date - 30) or (m.booking_id is null and m.created_at < now() - interval '90 days')) limit p_limit)
  union all
  (select 'room_messages', m.id, m.att->>'path' from public.room_messages m join public.room_stays s on s.id = m.stay_id
     where m.att ? 'path' and s.ended_at is not null and s.ended_at < now() - interval '30 days' limit p_limit)
  union all
  (select 'community_messages', m.id, m.att->>'path' from public.community_messages m where m.att ? 'path' and m.created_at < now() - interval '30 days' limit p_limit);
$$;
create or replace function public._chat_expire(p_tbl text, p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_tbl = 'apt_messages' then update public.apt_messages set att = jsonb_build_object('expired', true, 'name', att->>'name', 'mime', att->>'mime') where id = p_id;
  elsif p_tbl = 'room_messages' then update public.room_messages set att = jsonb_build_object('expired', true, 'name', att->>'name', 'mime', att->>'mime') where id = p_id;
  elsif p_tbl = 'community_messages' then update public.community_messages set att = jsonb_build_object('expired', true, 'name', att->>'name', 'mime', att->>'mime') where id = p_id; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['_chat_prefix(text,jsonb,jsonb)','_chat_post(text,jsonb,jsonb,jsonb,text,text,jsonb,boolean)','_chat_can(text,jsonb,text)','_chat_expired(int)','_chat_expire(text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- the apps read the file info with the messages
do $$
declare r record; d text;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('apt_guest_state','apt_host_state','room_state','community_list') loop
    d := pg_get_functiondef(r.oid);
    if position('''att''' in d) = 0 then
      d := replace(d, '''body'', m.body,', '''body'', m.body, ''att'', m.att,');
      d := replace(d, '''body'', mm.body,', '''body'', mm.body, ''att'', mm.att,');
      d := replace(d, '''body'', c.body,', '''body'', c.body, ''att'', c.att,');
      execute d;
    end if;
  end loop;
end $$;
