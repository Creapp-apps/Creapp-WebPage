-- Tablero de Tareas (post-its) compartido entre el equipo. Realtime.
-- Completar una tarea = borrarla (decision del usuario).

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  note        text,
  status      text not null default 'todo',
  color       text not null default 'yellow',
  tag         text,
  position    double precision not null default 0,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.tasks
  drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check
  check (status in ('todo', 'doing'));

alter table public.tasks
  drop constraint if exists tasks_color_check;
alter table public.tasks
  add constraint tasks_color_check
  check (color in ('yellow','pink','mint','sky','violet'));

create index if not exists tasks_status_pos_idx
  on public.tasks (status, position);

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

alter table public.tasks enable row level security;

drop policy if exists "Team manages tasks" on public.tasks;
create policy "Team manages tasks"
  on public.tasks
  for all
  to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role in ('admin', 'vendedor')
    )
  )
  with check (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role in ('admin', 'vendedor')
    )
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;
end $$;
