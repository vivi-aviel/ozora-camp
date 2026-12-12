-- Price quote for guests. The advance (paid to Ozora Camp) is the agent's share;
-- the balance paid in cash at pickup is exactly the owner's price, so the owner never learns the guest price.
create or replace function public.rental_quote(p_slug text, p_days int, p_pl text, p_rl text, p_full boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.rentals; c jsonb; p jsonb; lg jsonb; olg jsonb;
  v_rent numeric; v_del numeric; v_tot numeric; v_otot numeric; v_now numeric;
begin
  select * into r from public.rentals where slug = p_slug and active;
  if r.slug is null or p_days < 1 or p_days > 60 then raise exception 'bad request'; end if;
  select owner_price into c from public.rental_costs where slug = p_slug;
  p := r.price; lg := p->'legs'; olg := c->'legs';
  v_rent := p_days * coalesce((p->>'day')::numeric, 0);
  v_del := case when jsonb_typeof(lg) = 'object' then coalesce((lg->>p_pl)::numeric, 0) + coalesce((lg->>p_rl)::numeric, 0) else 0 end;
  v_tot := v_rent + coalesce((p->>'clean')::numeric, 0) + coalesce((p->>'gas')::numeric, 0) + v_del;
  v_otot := p_days * coalesce((c->>'day')::numeric, 0) + coalesce((c->>'fixed')::numeric, 0)
          + case when jsonb_typeof(olg) = 'object' then coalesce((olg->>p_pl)::numeric, 0) + coalesce((olg->>p_rl)::numeric, 0) else 0 end;
  v_now := case when p_full then v_tot else greatest(0, least(v_tot, v_tot - v_otot)) end;
  return jsonb_build_object('rent', v_rent, 'del', v_del, 'tot', v_tot, 'now', v_now, 'later', v_tot - v_now);
end $$;
revoke all on function public.rental_quote(text,int,text,text,boolean) from public;
grant execute on function public.rental_quote(text,int,text,text,boolean) to anon, authenticated;
