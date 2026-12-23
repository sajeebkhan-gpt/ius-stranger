-- Optional: run once in the NEW IUS Stranger Supabase project (SQL Editor).
-- Stores only anonymous session ids for reports. Chat text is never stored.
create extension if not exists pgcrypto;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter text not null check (char_length(reporter) <= 80),
  reported text not null check (char_length(reported) <= 80),
  reason text not null default 'reported_from_chat' check (char_length(reason) <= 80),
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

drop policy if exists "anon can insert reports" on public.reports;
create policy "anon can insert reports"
  on public.reports for insert
  to anon
  with check (true);

-- No anon SELECT policy: visitors cannot read reports.
-- Read them in the Supabase dashboard (Table Editor) as the project owner.
