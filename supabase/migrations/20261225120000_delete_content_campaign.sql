-- Borrado de una campaña de contenido (solo admin).
-- Piezas, assets, aprobaciones y mensajes caen por "on delete cascade".
-- Se rechaza si la campaña tiene publicaciones pendientes en la cola.
create or replace function public.delete_content_campaign(
  p_campaign_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pendientes int;
begin
  if not public.is_admin() then
    raise exception 'Solo un admin puede eliminar campañas'
      using errcode = '42501';
  end if;

  select count(*) into v_pendientes
  from scheduled_posts sp
  join content_jobs j on j.job_id_motor = sp.job_id
  join clients c on c.id = j.client_id
  where j.campaign_id = p_campaign_id
    and sp.client_id = c.slug
    and sp.status in
      ('queued', 'containerizing', 'ready', 'publishing');

  if v_pendientes > 0 then
    raise exception
      'Tiene % publicaciones programadas: cancelalas primero',
      v_pendientes;
  end if;

  delete from content_campaigns where id = p_campaign_id;
  if not found then
    raise exception 'La campaña no existe';
  end if;
end;
$$;

revoke all on function public.delete_content_campaign(uuid)
  from public, anon;
grant execute on function public.delete_content_campaign(uuid)
  to authenticated;
