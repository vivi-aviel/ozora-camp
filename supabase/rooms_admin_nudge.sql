-- "Reminder to Katalin" button in Aviel's room panel. Run once in the Supabase SQL editor. Safe to run again.
create or replace function public.admin_nudge(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o public.room_orders;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into o from public.room_orders where id = p_order;
  if o.id is null then return; end if;
  insert into public.push_events (kind, payload) values ('nudge', to_jsonb(o));
end $$;
revoke all on function public.admin_nudge(uuid) from public, anon;
grant execute on function public.admin_nudge(uuid) to authenticated;
