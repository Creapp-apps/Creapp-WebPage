// Calendario de una campaña para el equipo (admin/vendedor): scheduled_posts del
// cliente, scopeadas a la campaña vía content_jobs. Lectura bajo RLS de equipo.

import { getSupabase } from './supabaseClient';
import { mapScheduledRows } from './calendarMapper';
import type { CalJobRow, CalendarPiece, SchedRowSafe } from './calendarTypes';

const COLS =
  'id, client_id, job_id, status, scheduled_at, cover_r2_url, media_r2_urls, caption, platform, permalink, published_media_id, updated_at';

interface JobRow { id: string; job_id_motor: string; campaign_id: string; type: string | null }
interface AssetRow { job_id: string; kind: string; url: string }

/**
 * Piezas del calendario de una campaña. `live` = campaña sintetizada desde
 * scheduled_posts (sin content_jobs): se muestran todas las del cliente.
 */
export async function getCampaignCalendarPieces(
  clientSlug: string,
  campaignId: string,
  live: boolean,
): Promise<CalendarPiece[]> {
  const sb = getSupabase();
  const sp = await sb.from('scheduled_posts').select(COLS).eq('client_id', clientSlug)
    .order('scheduled_at', { ascending: true });
  if (sp.error) throw sp.error;
  const rows = (sp.data ?? []) as SchedRowSafe[];
  if (rows.length === 0) return [];

  const motorIds = [...new Set(rows.map((r) => r.job_id).filter(Boolean))];
  const jr = motorIds.length
    ? await sb.from('content_jobs').select('id, job_id_motor, campaign_id, type').in('job_id_motor', motorIds)
    : { data: [], error: null };
  if (jr.error) throw jr.error;
  const jobs = (jr.data ?? []) as JobRow[];

  const uuids = jobs.map((j) => j.id).filter(Boolean);
  const ar = uuids.length
    ? await sb.from('content_assets').select('job_id, kind, url').in('kind', ['cover_9_16', 'slide']).in('job_id', uuids)
    : { data: [], error: null };
  if (ar.error) throw ar.error;
  const assets = (ar.data ?? []) as AssetRow[];

  const cover = new Map<string, string>();
  for (const a of assets) if (a.kind === 'cover_9_16' && !cover.has(a.job_id)) cover.set(a.job_id, a.url);
  for (const a of assets) if (a.kind === 'slide' && !cover.has(a.job_id)) cover.set(a.job_id, a.url);

  const calJobs: CalJobRow[] = jobs.map((j) => ({
    job_id_motor: j.job_id_motor,
    campaign_id: j.campaign_id,
    type: j.type,
    coverUrl: cover.get(j.id) ?? null,
  }));

  return mapScheduledRows(rows, calJobs, { campaignId: live ? null : campaignId });
}
