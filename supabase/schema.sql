-- Seconde marketplace schema for Supabase (PostgreSQL).
-- Run the entire file in Supabase Dashboard → SQL Editor.

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 4 and 90),
  description text not null check (char_length(description) between 10 and 1500),
  category text not null check (category in ('Maison', 'Mode', 'Tech', 'Loisirs', 'Enfants', 'Mobilité')),
  price numeric(10, 2) not null check (price >= 0 and price <= 1000000),
  city text not null check (char_length(city) between 2 and 100),
  image_path text,
  status text not null default 'published' check (status in ('published', 'paused', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists listings_published_created_idx on public.listings (created_at desc) where status = 'published';
create index if not exists listings_published_category_idx on public.listings (category, created_at desc) where status = 'published';
create index if not exists listings_seller_idx on public.listings (seller_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists listings_set_updated_at on public.listings;
create trigger listings_set_updated_at before update on public.listings
for each row execute function public.set_updated_at();

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists favorites_listing_idx on public.favorites (listing_id);

alter table public.listings enable row level security;
alter table public.favorites enable row level security;

grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;
grant select, insert, delete on public.favorites to authenticated;

drop policy if exists "Published listings are public; sellers can view own" on public.listings;
create policy "Published listings are public; sellers can view own"
on public.listings for select to anon, authenticated
using (status = 'published' or (select auth.uid()) = seller_id);

drop policy if exists "Authenticated users create own listings" on public.listings;
create policy "Authenticated users create own listings"
on public.listings for insert to authenticated
with check ((select auth.uid()) = seller_id);

drop policy if exists "Sellers update own listings" on public.listings;
create policy "Sellers update own listings"
on public.listings for update to authenticated
using ((select auth.uid()) = seller_id)
with check ((select auth.uid()) = seller_id);

drop policy if exists "Sellers delete own listings" on public.listings;
create policy "Sellers delete own listings"
on public.listings for delete to authenticated
using ((select auth.uid()) = seller_id);

drop policy if exists "Users read own favorites" on public.favorites;
create policy "Users read own favorites"
on public.favorites for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users add own favorites" on public.favorites;
create policy "Users add own favorites"
on public.favorites for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users remove own favorites" on public.favorites;
create policy "Users remove own favorites"
on public.favorites for delete to authenticated
using ((select auth.uid()) = user_id);

-- Public read bucket for listing photos. Uploads are restricted to the owner's UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Listing photos are publicly readable" on storage.objects;
create policy "Listing photos are publicly readable"
on storage.objects for select to anon, authenticated
using (bucket_id = 'listing-images');

drop policy if exists "Users upload photos to own folder" on storage.objects;
create policy "Users upload photos to own folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users update photos in own folder" on storage.objects;
create policy "Users update photos in own folder"
on storage.objects for update to authenticated
using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete photos in own folder" on storage.objects;
create policy "Users delete photos in own folder"
on storage.objects for delete to authenticated
using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
