-- Masir Darsi Cloud Schema (Supabase PostgreSQL)
-- Run this SQL in Supabase SQL Editor to enable real-time sync across Student & Counselor apps.

create table if not exists public.students (
  id text primary key,
  full_name text not null,
  grade text not null,
  field text not null,
  token text not null unique,
  created_at text not null
);

create table if not exists public.study_plans (
  id text primary key,
  student_id text not null references public.students(id) on delete cascade,
  date text not null,
  time_slot text not null,
  subject text not null,
  topic text not null default '',
  study_type text not null,
  planned_minutes integer not null default 75,
  target_questions integer not null default 20
);

create table if not exists public.study_logs (
  id text primary key,
  plan_item_id text not null unique references public.study_plans(id) on delete cascade,
  student_id text not null references public.students(id) on delete cascade,
  date text not null,
  status text not null,
  actual_minutes integer not null default 0,
  solved_questions integer not null default 0,
  correct_questions integer not null default 0,
  score_or_percent text default '',
  hardest_topic text default '',
  notes text default '',
  updated_at text not null
);

create table if not exists public.extra_logs (
  id text primary key,
  student_id text not null references public.students(id) on delete cascade,
  date text not null,
  subject text not null,
  topic text default '',
  study_type text not null,
  actual_minutes integer not null default 0,
  solved_questions integer not null default 0,
  notes text default ''
);

create table if not exists public.mistake_notes (
  id text primary key,
  student_id text not null references public.students(id) on delete cascade,
  date text not null,
  subject text not null,
  topic text not null,
  reason text not null,
  level text not null,
  correction text default '',
  reviewed boolean not null default false
);

-- Enable Row Level Security (open for anon key with token-based app filtering)
alter table public.students enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_logs enable row level security;
alter table public.extra_logs enable row level security;
alter table public.mistake_notes enable row level security;

create policy "Allow all for anon" on public.students for all using (true) with check (true);
create policy "Allow all for anon" on public.study_plans for all using (true) with check (true);
create policy "Allow all for anon" on public.study_logs for all using (true) with check (true);
create policy "Allow all for anon" on public.extra_logs for all using (true) with check (true);
create policy "Allow all for anon" on public.mistake_notes for all using (true) with check (true);
