-- ==============================================================================
-- MIGRACIÓN: Aviso push "CreAPP te envió X piezas para revisar" (portal del cliente).
--   1) portal_review_push_outbox: una fila por pieza que el equipo libera al cliente
--      (content_jobs.client_visible pasa a true). Solo service_role (RLS deny-all).
--   2) Triggers en content_jobs (insert ya visible / update false → true).
-- El envío lo hace api/cron/portal-push.ts: agrupa las filas pendientes por cliente y
-- manda UN solo aviso por tanda. Reusa portal_push_subscriptions (migración 20261207120000).
-- Idempotente. No avisa por piezas que ya estaban visibles antes de aplicarla.
-- ==============================================================================

create table if not exists public.portal_review_push_outbox (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null,                   -- content_jobs.id
  client_id uuid not null,                -- clients.id
  campaign_id uuid,
  piece_title text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text
);
-- Una sola fila pendiente por pieza (ocultar y volver a liberar después de avisar genera un aviso nuevo).
create unique index if not exists uq_portal_review_push_pending_job
  on public.portal_review_push_outbox(job_id) where sent_at is null;
create index if not exists idx_portal_review_push_pending
  on public.portal_review_push_outbox(client_id, created_at) where sent_at is null;
alter table public.portal_review_push_outbox enable row level security;
-- Sin policies: solo service_role (la API) accede.

create or replace function public.enqueue_portal_review_push()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  begin
    if NEW.client_id is null then
      return NEW;
    end if;
    insert into public.portal_review_push_outbox (job_id, client_id, campaign_id, piece_title)
    values (NEW.id, NEW.client_id, NEW.campaign_id, coalesce(nullif(btrim(NEW.title), ''), 'tu pieza'))
    on conflict (job_id) where sent_at is null do nothing;
  exception when others then
    -- Nunca frenar la liberación de la pieza por un problema del aviso.
    raise warning 'enqueue_portal_review_push: %', sqlerrm;
    return NEW;
  end;
  return NEW;
end;
$$;

drop trigger if exists trg_enqueue_portal_review_push_upd on public.content_jobs;
create trigger trg_enqueue_portal_review_push_upd
  after update of client_visible on public.content_jobs
  for each row
  when (new.client_visible is true and old.client_visible is distinct from true)
  execute function public.enqueue_portal_review_push();

drop trigger if exists trg_enqueue_portal_review_push_ins on public.content_jobs;
create trigger trg_enqueue_portal_review_push_ins
  after insert on public.content_jobs
  for each row
  when (new.client_visible is true)
  execute function public.enqueue_portal_review_push();
