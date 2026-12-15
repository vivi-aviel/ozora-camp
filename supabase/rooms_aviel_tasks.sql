-- Aviel's management requests to Katalin (kind 'task', only from his private unit 'av'):
-- clean the shared kitchen, clean the hallway, send a worker to me, other (free text).
alter table public.room_orders drop constraint if exists room_orders_kind_check;
alter table public.room_orders add constraint room_orders_kind_check check (kind = any (array['menu','laundry','room','checkout','interest','emergency','task']));
-- room_order(): 'task' added to the allowed kinds, and this branch before the 'room' branch
-- (applied with replace() on the live definition):
--   elsif p_kind = 'task' then
--     if g.unit_id <> 'av' then raise exception 'bad kind'; end if;
--     items keys must be in ('kitchen','hallway','worker','other'), qty 1
