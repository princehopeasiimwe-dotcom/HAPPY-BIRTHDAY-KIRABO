-- Kirabo's Reading Corner: private Supabase schema
-- 1) Replace the placeholder email below with Kirabo's exact email address.
-- 2) Run this entire file in Supabase Dashboard > SQL Editor.
-- 3) Create her Auth account using that same email.
--
-- Security model: only emails explicitly inserted into private.allowed_readers
-- can use the application data. Every personal record is also tied to auth.uid().

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.allowed_readers (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- IMPORTANT: Replace this value before running the SQL.
insert into private.allowed_readers(email)
values ('REPLACE-WITH-KIRABO-EMAIL@example.com')
on conflict (email) do nothing;

create or replace function public.is_kirabo_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.allowed_readers a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_kirabo_allowed() from public;
grant execute on function public.is_kirabo_allowed() to authenticated;

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  novel_id text,
  novel_title text not null default '',
  title text not null default 'A reading thought',
  body text not null default '',
  mood text not null default 'Thoughtful',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.saved_quotes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  novel_id text,
  novel_title text not null default '',
  quote text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  novel_id text not null,
  novel_title text not null,
  cover_url text,
  author text,
  created_at timestamptz not null default now(),
  unique(owner_id, novel_id)
);

create table if not exists public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  novel_id text not null,
  novel_title text not null,
  cover_url text,
  author text,
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  last_position integer not null default 0,
  updated_at timestamptz not null default now(),
  unique(owner_id, novel_id)
);

create table if not exists public.reading_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  target_books integer not null default 12 check (target_books between 1 and 365),
  year integer not null default extract(year from now())::integer,
  completed_books integer not null default 0 check (completed_books >= 0),
  updated_at timestamptz not null default now(),
  unique(owner_id, year)
);

alter table public.journal_entries enable row level security;
alter table public.saved_quotes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.reading_progress enable row level security;
alter table public.reading_goals enable row level security;

create policy "Kirabo only - journal select" on public.journal_entries
for select to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - journal insert" on public.journal_entries
for insert to authenticated with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - journal update" on public.journal_entries
for update to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid())
with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - journal delete" on public.journal_entries
for delete to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());

create policy "Kirabo only - quotes select" on public.saved_quotes
for select to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - quotes insert" on public.saved_quotes
for insert to authenticated with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - quotes update" on public.saved_quotes
for update to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid())
with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - quotes delete" on public.saved_quotes
for delete to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());

create policy "Kirabo only - bookmarks select" on public.bookmarks
for select to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - bookmarks insert" on public.bookmarks
for insert to authenticated with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - bookmarks delete" on public.bookmarks
for delete to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());

create policy "Kirabo only - progress select" on public.reading_progress
for select to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - progress insert" on public.reading_progress
for insert to authenticated with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - progress update" on public.reading_progress
for update to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid())
with check (public.is_kirabo_allowed() and owner_id = auth.uid());

create policy "Kirabo only - goals select" on public.reading_goals
for select to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - goals insert" on public.reading_goals
for insert to authenticated with check (public.is_kirabo_allowed() and owner_id = auth.uid());
create policy "Kirabo only - goals update" on public.reading_goals
for update to authenticated using (public.is_kirabo_allowed() and owner_id = auth.uid())
with check (public.is_kirabo_allowed() and owner_id = auth.uid());

grant select, insert, update, delete on public.journal_entries to authenticated;
grant select, insert, update, delete on public.saved_quotes to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant select, insert, update on public.reading_progress to authenticated;
grant select, insert, update on public.reading_goals to authenticated;

-- Optional: turn off public signups in Supabase Auth after Kirabo's account is created.
-- Do not put a Supabase service-role key in this frontend project.
