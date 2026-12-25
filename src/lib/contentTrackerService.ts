import { getSupabase } from '@/lib/supabaseClient';
import { mapTracker, type TApprovalRow, type TAssetRow, type TCampaignRow, type TClientRow, type TJobRow, type TProfileRow, type TMessageRow, type TScheduledPostRow } from './contentTrackerMapper';
import type { TrackerOverview } from './contentTrackerTypes';

export type { TrackerOverview, TrackerClient, TrackerCampaign, TrackerPiece, TrackerPieceStatus, PublishStatus } from './contentTrackerTypes';

/** Solo lectura bajo RLS de equipo (anon key). */
export async function getTrackerOverview(): Promise<TrackerOverview> {
  const sb = getSupabase();
  // scheduled_posts es un agregado opcional (feature nueva, con una migración
  // de RLS que el equipo puede no haber aplicado todavía). Va en el mismo
  // Promise.all que el resto (misma vuelta de red, en paralelo de verdad —
  // los builders de supabase-js son "thenables" perezosos: construirlos antes
  // y esperarlos después, por separado, no alcanza para que arranquen en
  // paralelo, el fetch recién se dispara cuando algo llama a su .then()), pero
  // su error se maneja aparte: no entra al throw de las otras 6, para que su
  // falla no tumbe el tracker entero — el estado de publicación simplemente
  // no se muestra, en vez de que toda la pantalla deje de cargar por una
  // tabla que llegó después.
  const [cl, ca, jo, as, ap, pr, sp, ms] = await Promise.all([
    sb.from('clients').select('id, slug, name, logo_url').order('name', { ascending: true }),
    sb.from('content_campaigns').select('id, client_id, title, month, slug, status')
      .order('month', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('content_jobs').select('id, campaign_id, client_id, type, title, client_visible, sent_at, production_stage, rendered, job_id_motor').order('created_at', { ascending: true }),
    sb.from('content_assets').select('job_id, kind, url').in('kind', ['cover_9_16', 'slide']).order('created_at', { ascending: true }),
    sb.from('content_approvals').select('job_id, client_user_id, decision, comment, created_at'),
    sb.from('user_profiles').select('id, email, full_name'),
    sb.from('scheduled_posts').select('id, client_id, job_id, status, error_message, cover_r2_url, scheduled_at, platform, caption, media_r2_urls, permalink'),
    sb.from('content_messages').select('job_id, author_role, body, created_at'),
  ]);
  for (const r of [cl, ca, jo, as, ap, pr]) if (r.error) throw r.error;

  let scheduledPosts: TScheduledPostRow[] = [];
  if (sp.error) {
    console.warn('[contentTracker] no se pudo leer scheduled_posts (¿falta aplicar la migración de RLS?):', sp.error.message);
  } else {
    scheduledPosts = (sp.data ?? []) as TScheduledPostRow[];
  }

  // content_messages: tolerante a falla (sin esto solo se pierde el aviso "requiere atención" por mensajes).
  let messages: TMessageRow[] = [];
  if (ms.error) console.warn('[contentTracker] no se pudo leer content_messages:', ms.error.message);
  else messages = (ms.data ?? []) as TMessageRow[];

  return mapTracker(
    (cl.data ?? []) as TClientRow[], (ca.data ?? []) as TCampaignRow[], (jo.data ?? []) as TJobRow[],
    (as.data ?? []) as TAssetRow[], (ap.data ?? []) as TApprovalRow[], (pr.data ?? []) as TProfileRow[],
    scheduledPosts, messages,
  );
}

/** Realtime: llama onChange ante cambios en approvals/jobs/scheduled_posts. Devuelve cleanup. */
export function subscribeTracker(onChange: () => void): () => void {
  const sb = getSupabase();
  const channel = sb
    .channel('content-tracker')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'content_approvals' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'content_jobs' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'scheduled_posts' }, () => onChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'content_messages' }, () => onChange())
    .subscribe();
  return () => { void sb.removeChannel(channel); };
}

/** Elimina la campaña y sus piezas (RPC solo admin; rechaza si hay publicaciones pendientes). */
export async function deleteCampaign(campaignId: string): Promise<void> {
  const { error } = await getSupabase().rpc('delete_content_campaign', { p_campaign_id: campaignId });
  if (error) throw new Error(error.message);
}

/** Publica la pieza al cliente (RLS column-restricted: client_visible, sent_at). */
export async function sendPiece(jobId: string): Promise<void> {
  const { error } = await getSupabase().from('content_jobs')
    .update({ client_visible: true, sent_at: new Date().toISOString() }).eq('id', jobId);
  if (error) throw error;
}

/** Despublica la pieza (vuelve a borrador para el cliente). */
export async function unpublishPiece(jobId: string): Promise<void> {
  const { error } = await getSupabase().from('content_jobs')
    .update({ client_visible: false }).eq('id', jobId);
  if (error) throw error;
}

export async function setCampaignStatus(campaignId: string, status: 'active' | 'closed'): Promise<void> {
  const { error } = await getSupabase().from('content_campaigns')
    .update({ status }).eq('id', campaignId);
  if (error) throw error;
}

export interface PieceDetail {
  caption: string;
  description: string;
  hashtags: string[];
  mediaUrl: string | null;
  coverUrl: string | null;
  slides: string[];
}

/** Detalle de una pieza para el modal de revisión del equipo (copy + assets). */
export async function getPieceDetail(jobId: string): Promise<PieceDetail> {
  const sb = getSupabase();
  const [job, assets] = await Promise.all([
    sb.from('content_jobs').select('caption, description, hashtags').eq('id', jobId).single(),
    sb.from('content_assets').select('kind, url').eq('job_id', jobId).order('created_at', { ascending: true }),
  ]);
  if (job.error) throw job.error;
  if (assets.error) throw assets.error;
  const a = (assets.data ?? []) as { kind: string; url: string }[];
  return {
    caption: job.data?.caption ?? '',
    description: job.data?.description ?? '',
    hashtags: (job.data?.hashtags as string[] | null) ?? [],
    mediaUrl: a.find((x) => x.kind === 'mp4')?.url ?? null,
    coverUrl: a.find((x) => x.kind === 'cover_9_16')?.url ?? null,
    slides: a.filter((x) => x.kind === 'slide').map((x) => x.url),
  };
}

/** Guarda el copy editado a mano (RPC con chequeo de rol admin/vendedor). */
export async function updatePieceCopy(jobId: string, copy: { caption: string; description: string; hashtags: string[] }): Promise<void> {
  const { error } = await getSupabase().rpc('team_update_piece_copy', {
    p_job_id: jobId, p_caption: copy.caption, p_description: copy.description, p_hashtags: copy.hashtags,
  });
  if (error) throw error;
}
