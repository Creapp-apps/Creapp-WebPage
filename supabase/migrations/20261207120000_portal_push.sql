-- ==============================================================================
-- MIGRACIÓN: Avisos push (Web Push / VAPID) para clientes del portal.
--   1) portal_push_subscriptions: suscripciones del navegador del cliente.
--      Solo las escribe/lee la API con service_role (RLS deny-all para el resto).
--   2) portal_push_outbox: cola idempotente (una fila por scheduled_post publicado).
--   3) Trigger: scheduled_posts → status 'published' encola el aviso.
-- El envío lo hace api/cron/portal-push.ts (y el cron de publicación al terminar).
-- Idempotente. Aplicación a cargo del usuario (SQL Editor de Supabase).
-- ==============================================================================

create table if not exists public.portal_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index if not exists idx_portal_push_subs_user on public.portal_push_subscriptions(user_id);
alter table public.portal_push_subscriptions enable row level security;
-- Sin policies: solo service_role (la API) accede.

create table if not exists public.portal_push_outbox (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique,           -- scheduled_posts.id: idempotencia
  client_slug text not null,              -- scheduled_posts.client_id (slug)
  job_id text,
  piece_title text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text
);
create index if not exists idx_portal_push_outbox_pending on public.portal_push_outbox(created_at) where sent_at is null;
alter table public.portal_push_outbox enable row level security;

create or replace function public.enqueue_portal_push_on_publish()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_title text;
begin
  begin
    if NEW.client_id is null then
      return NEW;
    end if;
    if NEW.job_id is not null then
      select j.title into v_title from public.content_jobs j where j.job_id_motor = NEW.job_id limit 1;
    end if;
    v_title := coalesce(nullif(btrim(v_title), ''), 'tu pieza');
    insert into public.portal_push_outbox (post_id, client_slug, job_id, piece_title)
    values (NEW.id, NEW.client_id, NEW.job_id, v_title)
    on conflict (post_id) do nothing;
  exception when others then
    raise warning 'enqueue_portal_push_on_publish: %', sqlerrm;
    return NEW;
  end;
  return NEW;
end;
$$;

drop trigger if exists trg_enqueue_portal_push_on_publish on public.scheduled_posts;
create trigger trg_enqueue_portal_push_on_publish
  after update on public.scheduled_posts
  for each row
  when (new.status is distinct from old.status and new.status = 'published')
  execute function public.enqueue_portal_push_on_publish();
