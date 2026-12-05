-- ==============================================================================
-- MIGRACIÓN: Autonomía de soporte por cliente + base de FAQ aprobada.
-- RLS solo equipo. Idempotente. Aplicación a cargo del usuario.
-- ==============================================================================

create table if not exists public.support_client_settings (
  client_id uuid primary key references public.clients(id) on delete cascade,
  autonomy text not null default 'auto_datos_faq'
    check (autonomy in ('solo_ticket', 'borrador', 'auto_datos', 'auto_datos_faq')),
  confidence_threshold numeric not null default 0.8
    check (confidence_threshold >= 0 and confidence_threshold <= 1),
  shadow_ok boolean not null default false,
  updated_at timestamptz not null default now()
);

-- client_id nulo = FAQ general de CreAPP
create table if not exists public.support_kb (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  question text not null,
  answer text not null,
  approved_by uuid not null references auth.users(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists support_kb_client_idx on public.support_kb (client_id, active);

alter table public.support_client_settings enable row level security;
alter table public.support_kb enable row level security;

drop policy if exists "Team manages support client settings" on public.support_client_settings;
create policy "Team manages support client settings"
  on public.support_client_settings for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );

drop policy if exists "Team manages support kb" on public.support_kb;
create policy "Team manages support kb"
  on public.support_kb for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );
