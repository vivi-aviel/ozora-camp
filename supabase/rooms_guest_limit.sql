-- Up to 3 guests per room (room 8: up to 10). Aviel can allow one more from the admin page.
alter table public.units add column if not exists max_guests int not null default 3;
update public.units set max_guests = 10 where id = 'r8';
alter table public.room_stays add column if not exists extra_guests int not null default 0;

create or replace function public.room_join(p_unit text, p_name text, p_people integer, p_phone text, p_lang text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_stay uuid; v_token uuid; v_max int;
begin
  select max_guests into v_max from public.units where id = p_unit;
  if v_max is null then raise exception 'bad room'; end if;
  if coalesce(length(trim(p_name)),0) = 0 or coalesce(length(trim(p_phone)),0) < 6 then raise exception 'missing'; end if;
  select id into v_stay from public.room_stays where unit_id = p_unit and ended_at is null for update;
  if v_stay is null then
    insert into public.room_stays (unit_id) values (p_unit) returning id into v_stay;
  end if;
  if (select count(*) from public.room_guests where stay_id = v_stay and not removed)
     >= v_max + (select extra_guests from public.room_stays where id = v_stay) then
    raise exception 'room full';
  end if;
  insert into public.room_guests (stay_id, unit_id, name, people, phone, lang)
  values (v_stay, p_unit, left(trim(p_name),80), greatest(1, least(coalesce(p_people,1), 12)), left(trim(p_phone),40),
          case when p_lang in ('he','en','es','hu') then p_lang else 'en' end)
  returning token into v_token;
  return v_token;
end $$;

-- Aviel only: let one more guest join this room's current stay
create or replace function public.admin_add_guest_slot(p_unit text)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v int;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.room_stays set extra_guests = extra_guests + 1
   where unit_id = p_unit and ended_at is null returning extra_guests into v;
  return v;
end $$;
revoke all on function public.admin_add_guest_slot(text) from public, anon;
grant execute on function public.admin_add_guest_slot(text) to authenticated;
