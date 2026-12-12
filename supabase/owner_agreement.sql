-- Standard agreement between Ozora Camp (Aviel Abulafia) and each owner, signed digitally.
alter table public.providers add column if not exists address text;
alter table public.providers add column if not exists tax_id text;
alter table public.providers add column if not exists iban text;
alter table public.providers add column if not exists sign_token text;
alter table public.providers add column if not exists signed_at timestamptz;
alter table public.providers add column if not exists signed_name text;
alter table public.providers add column if not exists signed_details jsonb;
alter table public.providers add column if not exists signature text;
alter table public.providers add column if not exists agreement_version text;

-- Read the agreement data for one owner (only with the secret link token).
create or replace function public.get_owner_agreement(p_id uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.providers; v_units jsonb;
begin
  select * into p from public.providers where id = p_id;
  if p.id is null or p.sign_token is null or length(p_token) < 20 or p.sign_token <> p_token then
    raise exception 'not found';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name_en', r.name_en, 'name_hu', r.name_hu, 'kind', r.kind,
           'capacity', r.capacity, 'owner_price', c.owner_price) order by r.sort), '[]'::jsonb)
    into v_units
    from public.rentals r left join public.rental_costs c on c.slug = r.slug
   where r.provider_id = p.id;
  return jsonb_build_object('name', p.name, 'address', p.address, 'tax_id', p.tax_id, 'iban', p.iban,
    'email', p.email, 'signed_at', p.signed_at, 'signed_name', p.signed_name, 'units', v_units);
end $$;

-- Save the owner's signature (once).
create or replace function public.sign_owner_agreement(p_id uuid, p_token text, p_name text, p_address text,
  p_tax_id text, p_iban text, p_signature text, p_version text, p_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.providers;
begin
  select * into p from public.providers where id = p_id;
  if p.id is null or p.sign_token is null or length(p_token) < 20 or p.sign_token <> p_token then
    raise exception 'not found';
  end if;
  if p.signed_at is not null then raise exception 'already signed'; end if;
  if coalesce(length(trim(p_name)),0) = 0 or coalesce(length(trim(p_address)),0) = 0 then raise exception 'missing fields'; end if;
  if p_signature not like 'data:image/png;base64,%' or length(p_signature) > 400000 then raise exception 'bad signature'; end if;
  update public.providers set
    signed_at = now(), signed_name = left(trim(p_name),200), address = left(trim(p_address),300),
    tax_id = nullif(left(trim(coalesce(p_tax_id,'')),60),''), iban = nullif(left(trim(coalesce(p_iban,'')),60),''),
    signature = p_signature, agreement_version = left(coalesce(p_version,''),40),
    signed_details = jsonb_build_object('user_agent', left(coalesce(p_agent,''),300))
  where id = p_id;
end $$;

revoke all on function public.get_owner_agreement(uuid,text) from public;
revoke all on function public.sign_owner_agreement(uuid,text,text,text,text,text,text,text,text) from public;
grant execute on function public.get_owner_agreement(uuid,text) to anon, authenticated;
grant execute on function public.sign_owner_agreement(uuid,text,text,text,text,text,text,text,text) to anon, authenticated;
