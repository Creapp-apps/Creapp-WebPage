-- Copia liviana (<45 MB) del video para compartir desde Mis Piezas.
-- Chrome en Android no deja compartir con navigator.share archivos de más de ~50 MB
-- (NotAllowedError: Permission denied) y los reels finales pesan 35-60 MB.
-- Array paralelo a media_r2_urls; NULL = el portal usa el original. Idempotente.
alter table public.scheduled_posts add column if not exists share_r2_urls jsonb;
