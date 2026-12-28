-- DeskPaws: delete my account + report a gallery pack. Safe to run twice.

-- Deletes only the caller. Backup, shared packs, likes and reports go with it (on delete cascade).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

create table if not exists public.gallery_reports (
  pack uuid not null references public.gallery_packs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text not null check (reason in ('offensive', 'stolen', 'broken')),
  created_at timestamptz not null default now(),
  primary key (pack, user_id)
);
alter table public.gallery_reports enable row level security;
create index if not exists gallery_reports_user_idx on public.gallery_reports(user_id);

drop policy if exists "reports: read own" on public.gallery_reports;
create policy "reports: read own" on public.gallery_reports
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "reports: add own" on public.gallery_reports;
create policy "reports: add own" on public.gallery_reports
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Five different accounts hide a pack until it is looked at (set hidden = false to bring it back).
create or replace function public.gallery_reports_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.gallery_reports where pack = new.pack) = 5 then
    update public.gallery_packs set hidden = true where id = new.pack;
  end if;
  return null;
end $$;
revoke all on function public.gallery_reports_check() from public, anon, authenticated;

drop trigger if exists gallery_reports_check on public.gallery_reports;
create trigger gallery_reports_check after insert on public.gallery_reports
  for each row execute function public.gallery_reports_check();
