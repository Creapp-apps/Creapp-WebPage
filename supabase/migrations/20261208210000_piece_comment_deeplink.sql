-- Deep-link: la notificación de comentario del cliente apunta a la pieza exacta (?job=<job_id>).
create or replace function public.notify_team_on_piece_comment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_pieza text;
  v_client_id uuid;
  v_marca text;
  v_body text;
  v_role text;
begin
  begin
    if NEW.author_role <> 'client' then
      return NEW;
    end if;
    select j.title, j.client_id into v_pieza, v_client_id from public.content_jobs j where j.id = NEW.job_id;
    if v_client_id is not null then
      select cl.name into v_marca from public.clients cl where cl.id = v_client_id;
    end if;
    v_pieza := coalesce(nullif(btrim(v_pieza), ''), 'una pieza');
    v_marca := coalesce(nullif(btrim(v_marca), ''), 'Un cliente');
    v_body := '«' || v_marca || '» comentó en «' || v_pieza || '»: ' || left(NEW.body, 220);

    foreach v_role in array array['admin', 'sales'] loop
      insert into public.app_notifications (type, title, body, url, target_role, metadata)
      values (
        'piece_comment', 'Nuevo comentario del cliente', v_body,
        '/admin?tab=content_campaigns&job=' || NEW.job_id::text, v_role,
        jsonb_build_object('job_id', NEW.job_id, 'client_id', v_client_id)
      );
    end loop;
  exception when others then
    raise warning 'notify_team_on_piece_comment: %', sqlerrm;
    return NEW;
  end;
  return NEW;
end;
$$;
