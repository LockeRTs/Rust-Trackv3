-- Пользовательские вопросы автору RUST TRACK и ответы администратора.

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username text,
  email text,
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  answer text,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid references auth.users(id) on delete set null
);

create index if not exists questions_user_id_created_at_idx
  on public.questions (user_id, created_at desc);

create index if not exists questions_created_at_idx
  on public.questions (created_at desc);

alter table public.questions enable row level security;

grant select, insert, update on table public.questions to authenticated;

drop policy if exists "questions_select_own" on public.questions;
create policy "questions_select_own"
  on public.questions
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "questions_insert_own" on public.questions;
create policy "questions_insert_own"
  on public.questions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "questions_admin_select_all" on public.questions;
create policy "questions_admin_select_all"
  on public.questions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (p.role = 'admin' or p.is_admin = true)
    )
  );

drop policy if exists "questions_admin_update_all" on public.questions;
create policy "questions_admin_update_all"
  on public.questions
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (p.role = 'admin' or p.is_admin = true)
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (p.role = 'admin' or p.is_admin = true)
    )
  );

notify pgrst, 'reload schema';
