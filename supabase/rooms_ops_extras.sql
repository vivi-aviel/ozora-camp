-- Room cleaning status, supply shortage alerts, "call me" from Aviel.

-- 1) Cleaning status per unit. A room needs cleaning when a stay ends (checkout / reset).
--    Katalin marks it clean (also after a cleaning during a stay); Aviel sees it on the admin page.
create table if not exists public.unit_clean (
  unit_id text primary key references public.units(id) on delete cascade,
  needs_clean boolean not null default false,
  cleaned_at timestamptz
);
alter table public.unit_clean enable row level security;
drop policy if exists unit_clean_staff on public.unit_clean;
create policy unit_clean_staff on public.unit_clean for select to authenticated using (public.is_staff());
grant select on public.unit_clean to authenticated;

create or replace function public.unit_clean_on_checkout() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.ended_at is not null and old.ended_at is null and new.unit_id <> 'av' then
    insert into public.unit_clean (unit_id, needs_clean) values (new.unit_id, true)
    on conflict (unit_id) do update set needs_clean = true;
  end if;
  return new;
end $$;
drop trigger if exists unit_clean_checkout on public.room_stays;
create trigger unit_clean_checkout after update of ended_at on public.room_stays
  for each row execute function public.unit_clean_on_checkout();

create or replace function public.staff_mark_clean(p_unit text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  insert into public.unit_clean (unit_id, needs_clean, cleaned_at) values (p_unit, false, now())
  on conflict (unit_id) do update set needs_clean = false, cleaned_at = now();
end $$;
revoke all on function public.staff_mark_clean(text) from public, anon;
grant execute on function public.staff_mark_clean(text) to authenticated;

-- 2) Katalin: "something ran out" -> push to Aviel (Hebrew), via push_events
create or replace function public.staff_supply(p_items text[], p_note text, p_note_he text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if coalesce(array_length(p_items,1),0) = 0 and coalesce(trim(p_note),'') = '' then raise exception 'empty'; end if;
  insert into public.push_events (kind, payload)
  values ('supply', jsonb_build_object('items', to_jsonb(coalesce(p_items, '{}'::text[])), 'note', left(coalesce(p_note,''),500), 'note_he', left(coalesce(p_note_he,''),500)));
end $$;
revoke all on function public.staff_supply(text[], text, text) from public, anon;
grant execute on function public.staff_supply(text[], text, text) to authenticated;

-- 3) Aviel: "call me" = task key 'call' (urgent push to Katalin)
do $$
declare d text;
begin
  d := pg_get_functiondef('public.room_order(uuid,text,jsonb,timestamptz,text,jsonb,text)'::regprocedure);
  if position('''call''' in d) > 0 then return; end if;
  d := replace(d, $a$('kitchen','hallway','worker','other')$a$, $a$('kitchen','hallway','worker','other','call')$a$);
  execute d;
end $$;
