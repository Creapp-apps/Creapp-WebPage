-- Mis Piezas / Calendario del portal quedaban vacíos aunque ya hubiera piezas publicadas.
-- Causa: la policy "Members can read own scheduled_posts" oculta todo post cuyo content_job
-- tiene client_visible=false (gate de REVISIÓN). Pero una pieza ya publicada en Instagram es
-- pública: no hay nada que revisar ni que esconderle al dueño de la cuenta.
-- Regla nueva: un miembro lee (a) lo que ya leía, o (b) cualquier post de SU cliente con
-- status='published', sin importar client_visible. Lo programado y no publicado sigue gateado.
-- La pertenencia se resuelve en SECURITY DEFINER (el miembro no puede leer public.clients).
-- Correr completa en el SQL Editor de Supabase. Idempotente.

create or replace function public.member_of_client_slug(p_client_slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_member_of((select id from public.clients where slug = p_client_slug));
$$;

revoke all on function public.member_of_client_slug(text) from public;
grant execute on function public.member_of_client_slug(text) to authenticated;

drop policy if exists "Members can read own scheduled_posts" on public.scheduled_posts;
create policy "Members can read own scheduled_posts"
  on public.scheduled_posts
  for select
  to authenticated
  using (
    public.member_can_read_scheduled_post(scheduled_posts.client_id, scheduled_posts.job_id)
    or (scheduled_posts.status = 'published' and public.member_of_client_slug(scheduled_posts.client_id))
  );
