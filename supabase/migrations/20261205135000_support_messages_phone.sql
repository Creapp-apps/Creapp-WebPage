-- ==============================================================================
-- MIGRACIÓN: support_messages guarda el teléfono y admite ticket_id nulo.
-- processIncoming registra el mensaje crudo (dedupe por wa_message_id) ANTES de
-- crear/vincular el ticket, y el rate limit cuenta por teléfono.
-- Idempotente. Aplicación a cargo del usuario.
-- ==============================================================================

alter table public.support_messages alter column ticket_id drop not null;
alter table public.support_messages add column if not exists phone text;

create index if not exists support_messages_phone_idx
  on public.support_messages (phone, created_at);
