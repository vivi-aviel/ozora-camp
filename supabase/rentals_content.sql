-- Per-unit description, owner's special terms (shown in the guest's rental agreement) and photos.
alter table public.rentals add column if not exists desc_he text;
alter table public.rentals add column if not exists desc_en text;
alter table public.rentals add column if not exists terms_he text;
alter table public.rentals add column if not exists terms_en text;
alter table public.rentals add column if not exists photos text[] not null default '{}';

-- Public photo storage for units; only admins can upload or delete.
insert into storage.buckets (id, name, public) values ('rentals', 'rentals', true) on conflict (id) do nothing;
drop policy if exists rentals_photos_insert on storage.objects;
create policy rentals_photos_insert on storage.objects for insert to authenticated with check (bucket_id = 'rentals' and public.is_admin());
drop policy if exists rentals_photos_update on storage.objects;
create policy rentals_photos_update on storage.objects for update to authenticated using (bucket_id = 'rentals' and public.is_admin());
drop policy if exists rentals_photos_delete on storage.objects;
create policy rentals_photos_delete on storage.objects for delete to authenticated using (bucket_id = 'rentals' and public.is_admin());
