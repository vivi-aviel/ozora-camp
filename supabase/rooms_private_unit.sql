-- Aviel's own private unit ("av"): he orders like a guest, Katalin sees it as Aviel, separate bill.
-- Hidden from the bookings admin (filtered by type 'private'), not counted in occupancy.
alter table public.units drop constraint if exists units_type_check;
alter table public.units add constraint units_type_check check (type in ('room','caravan','private'));
insert into public.units (id, name, type, capacity, commercial, sort, max_guests)
values ('av', 'Aviel', 'private', 2, false, 99, 2)
on conflict (id) do nothing;
