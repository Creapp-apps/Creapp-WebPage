-- El cliente ve TODAS las piezas de su campaña en el Calendario (publicadas o no),
-- las abre en el modal de pieza y puede compartirlas/descargarlas.
-- Decisión del usuario 2026-12-08. Las no publicadas se muestran como "No publicada aún".
-- Correr completa en el SQL Editor de Supabase. Idempotente.

-- 1) Policy: un miembro lee todos los posts de SU cliente salvo los cancelados.
--    (antes: se ocultaban los de jobs con client_visible=false, salvo publicados)
create or replace function public.member_can_read_scheduled_post(p_client_slug text, p_job_id_motor text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_member_of((select id from public.clients where slug = p_client_slug));
$$;

revoke all on function public.member_can_read_scheduled_post(text, text) from public;
grant execute on function public.member_can_read_scheduled_post(text, text) to authenticated;

drop policy if exists "Members can read own scheduled_posts" on public.scheduled_posts;
create policy "Members can read own scheduled_posts"
  on public.scheduled_posts
  for select
  to authenticated
  using (
    scheduled_posts.status <> 'cancelled'
    and public.member_of_client_slug(scheduled_posts.client_id)
  );

-- 2) Campaña (y portada) de cada pieza del cliente, aunque el job siga oculto para revisión.
--    El calendario necesita saber a qué campaña pertenece cada post; content_jobs/content_assets
--    solo exponen al miembro lo client_visible=true, así que se resuelve por función definer.
create or replace function public.member_job_campaigns()
returns table (job_id_motor text, campaign_id uuid, type text, cover_url text)
language sql
stable
security definer
set search_path = public
as $$
  select j.job_id_motor, j.campaign_id, j.type,
         coalesce(
           (select a.url from public.content_assets a where a.job_id = j.id and a.kind = 'cover_9_16' order by a.created_at limit 1),
           (select a.url from public.content_assets a where a.job_id = j.id and a.kind = 'slide' order by a.created_at limit 1)
         ) as cover_url
  from public.content_jobs j
  where public.is_member_of(j.client_id);
$$;

revoke all on function public.member_job_campaigns() from public;
grant execute on function public.member_job_campaigns() to authenticated;
