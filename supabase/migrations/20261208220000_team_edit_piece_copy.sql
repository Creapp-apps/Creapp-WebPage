-- El equipo edita el copy de una pieza (caption, descripción, hashtags) desde el modal de revisión.
-- RPC security definer: content_jobs solo permite al rol authenticated tocar client_visible/sent_at
-- (guard), así que la escritura pasa por acá, validando rol admin/vendedor.
-- También actualiza scheduled_posts.caption (lo que realmente se publica) si aún no salió.
create or replace function public.team_update_piece_copy(
  p_job_id uuid,
  p_caption text,
  p_description text,
  p_hashtags text[]
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_motor text;
  v_client uuid;
begin
  if not exists (
    select 1 from public.user_profiles
    where id = auth.uid() and role in ('admin', 'vendedor')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.content_jobs
     set caption = p_caption,
         description = p_description,
         hashtags = coalesce(p_hashtags, '{}')
   where id = p_job_id
   returning job_id_motor, client_id into v_motor, v_client;

  if v_motor is not null then
    update public.scheduled_posts
       set caption = p_caption
     where job_id = v_motor and client_id = v_client and status <> 'published';
  end if;
end;
$$;

revoke all on function public.team_update_piece_copy(uuid, text, text, text[]) from public, anon;
grant execute on function public.team_update_piece_copy(uuid, text, text, text[]) to authenticated;
