-- ==============================================================================
-- MIGRACIÓN: support_ai_runs — registro de corridas de IA (primario + sombra).
-- El modo sombra (DeepSeek) solo graba acá; nunca influye en la respuesta.
-- ticket_id / message_id sin FK dura: una corrida nunca debe fallar por una fila faltante.
-- (shadow_ok ya existe en support_client_settings desde 20261205130000.)
-- Idempotente. Aplicación a cargo del usuario.
-- ==============================================================================

create table if not exists public.support_ai_runs (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid,
  message_id uuid,
  model text not null,
  role text not null check (role in ('primary', 'shadow')),
  output jsonb,
  latency_ms int,
  input_tokens int,
  output_tokens int,
  ok boolean not null default true,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists support_ai_runs_ticket_idx on public.support_ai_runs (ticket_id, created_at);

alter table public.support_ai_runs enable row level security;

drop policy if exists "Team manages support ai runs" on public.support_ai_runs;
create policy "Team manages support ai runs"
  on public.support_ai_runs for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );
