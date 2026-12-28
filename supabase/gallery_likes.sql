-- DeskPaws: gallery likes. Run in Supabase Dashboard -> SQL Editor (project deskpaws). Safe to run twice.
alter table public.gallery_packs add column if not exists likes integer not null default 0;

drop policy if exists "gallery: share own" on public.gallery_packs;
create policy "gallery: share own" on public.gallery_packs
  for insert to authenticated
  with check ((select auth.uid()) = owner and hidden = false and downloads = 0 and likes = 0);

create table if not exists public.gallery_likes (
  pack uuid not null references public.gallery_packs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (pack, user_id)
);
alter table public.gallery_likes enable row level security;

drop policy if exists "likes: read own" on public.gallery_likes;
create policy "likes: read own" on public.gallery_likes
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "likes: add own" on public.gallery_likes;
create policy "likes: add own" on public.gallery_likes
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "likes: remove own" on public.gallery_likes;
create policy "likes: remove own" on public.gallery_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.gallery_likes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.gallery_packs set likes = likes + 1 where id = new.pack;
  elsif tg_op = 'DELETE' then
    update public.gallery_packs set likes = greatest(likes - 1, 0) where id = old.pack;
  end if;
  return null;
end $$;
revoke all on function public.gallery_likes_count() from public, anon, authenticated;

drop trigger if exists gallery_likes_count on public.gallery_likes;
create trigger gallery_likes_count after insert or delete on public.gallery_likes
  for each row execute function public.gallery_likes_count();

create index if not exists gallery_likes_user_idx on public.gallery_likes(user_id);
