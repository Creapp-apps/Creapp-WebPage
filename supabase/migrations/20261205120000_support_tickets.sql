-- ==============================================================================
-- MIGRACIÓN: Soporte por WhatsApp con triage (números, tickets, mensajes, media).
-- RLS solo equipo (user_profiles.role in admin/vendedor). El webhook escribe con
-- service role (bypassa RLS). Trigger de aviso fail-closed al equipo (admin+sales).
-- Aplicación a cargo del usuario.
-- ==============================================================================

-- 1. Números de WhatsApp de clientes conocidos
create table if not exists public.support_numbers (
  phone text primary key,
  client_id uuid references public.clients(id) on delete set null,
  label text,
  created_at timestamptz not null default now()
);

-- 2. Tickets
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  phone text not null,
  branch text check (branch in ('contenido', 'software', 'comercial', 'ambiguo')),
  status text not null default 'recopilando'
    check (status in ('recopilando', 'nuevo', 'en_curso', 'resuelto', 'incompleto')),
  summary text,
  structured jsonb,
  urgency text check (urgency in ('baja', 'media', 'alta')),
  repo_target text check (repo_target in ('motor', 'portal', 'app_cliente')),
  intent text check (intent in ('reporte', 'consulta_estado', 'faq')),
  clarifications_asked int not null default 0,
  last_client_message_at timestamptz,
  draft_reply text,
  draft_meta jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.support_tickets
  add column if not exists intent text check (intent in ('reporte', 'consulta_estado', 'faq'));

create index if not exists support_tickets_phone_status_idx
  on public.support_tickets (phone, status);

create unique index if not exists support_tickets_one_open_per_phone
  on public.support_tickets (phone) where status in ('recopilando','nuevo','en_curso');

-- 3. Mensajes
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  wa_message_id text not null unique,
  direction text not null check (direction in ('in', 'out')),
  kind text not null default 'text'
    check (kind in ('text', 'audio', 'image', 'video', 'document')),
  body text,
  media_path text,
  transcript text,
  processing_error text,
  created_at timestamptz not null default now()
);

create index if not exists support_messages_ticket_idx
  on public.support_messages (ticket_id, created_at);

-- 4. RLS: solo equipo
alter table public.support_numbers enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

drop policy if exists "Team manages support numbers" on public.support_numbers;
create policy "Team manages support numbers"
  on public.support_numbers for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );

drop policy if exists "Team manages support tickets" on public.support_tickets;
create policy "Team manages support tickets"
  on public.support_tickets for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );

drop policy if exists "Team manages support messages" on public.support_messages;
create policy "Team manages support messages"
  on public.support_messages for all to authenticated
  using (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  )
  with check (
    exists (select 1 from public.user_profiles
            where id = auth.uid() and role in ('admin', 'vendedor'))
  );

-- 5. Bucket privado support-media (escritura solo service role; lectura equipo)
insert into storage.buckets (id, name, public)
values ('support-media', 'support-media', false)
on conflict (id) do update set public = false;

drop policy if exists "Team can read support media" on storage.objects;
create policy "Team can read support media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'support-media'
    and exists (select 1 from public.user_profiles
                where id = auth.uid() and role in ('admin', 'vendedor'))
  );

-- 6. Aviso al equipo cuando un ticket queda listo (nuevo) o incompleto
create or replace function public.notify_team_on_support_ticket_ready()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_marca text;
  v_title text;
  v_body text;
  v_role text;
begin
  begin
    if NEW.status not in ('nuevo', 'incompleto') then
      return NEW;
    end if;
    if TG_OP = 'UPDATE' and OLD.status is not distinct from NEW.status then
      return NEW;
    end if;

    if NEW.client_id is not null then
      select cl.name into v_marca from public.clients cl where cl.id = NEW.client_id;
    end if;
    v_marca := coalesce(nullif(btrim(v_marca), ''), NEW.phone);

    if NEW.status = 'nuevo' then
      v_title := 'Nuevo ticket de soporte';
    else
      v_title := 'Ticket de soporte incompleto';
    end if;
    v_body := '«' || v_marca || '»: ' || left(coalesce(NEW.summary, 'Sin resumen'), 240);

    foreach v_role in array array['admin', 'sales'] loop
      insert into public.app_notifications (type, title, body, url, target_role, metadata)
      values (
        'support_ticket', v_title, v_body, '/admin?tab=support', v_role,
        jsonb_build_object('ticket_id', NEW.id, 'client_id', NEW.client_id,
                           'status', NEW.status, 'urgency', NEW.urgency)
      );
    end loop;
  exception when others then
    raise warning 'notify_team_on_support_ticket_ready: %', sqlerrm;
    return NEW;
  end;
  return NEW;
end;
$$;

drop trigger if exists trg_notify_team_on_support_ticket_ready on public.support_tickets;
create trigger trg_notify_team_on_support_ticket_ready
  after insert or update of status on public.support_tickets
  for each row execute function public.notify_team_on_support_ticket_ready();

-- 7. Realtime para la consola de soporte
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_tickets'
  ) then
    alter publication supabase_realtime add table public.support_tickets;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_messages'
  ) then
    alter publication supabase_realtime add table public.support_messages;
  end if;
end $$;
