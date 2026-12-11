-- Migration 002: Exam Results & Daily Counselor Feedback
create table if not exists public.exam_results (
  id text primary key,
  student_id text not null references public.students(id) on delete cascade,
  exam_name text not null,
  exam_date text not null,
  exam_type text not null, -- 'konkur' | 'nahayi'
  taraz integer not null default 0,
  avg_percent text default ''
);

create table if not exists public.daily_feedbacks (
  id text primary key,
  student_id text not null references public.students(id) on delete cascade,
  date text not null,
  message text not null,
  updated_at text not null,
  unique(student_id, date)
);

alter table public.exam_results enable row level security;
alter table public.daily_feedbacks enable row level security;

drop policy if exists "Allow all for anon" on public.exam_results;
create policy "Allow all for anon" on public.exam_results for all using (true) with check (true);

drop policy if exists "Allow all for anon" on public.daily_feedbacks;
create policy "Allow all for anon" on public.daily_feedbacks for all using (true) with check (true);
