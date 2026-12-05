import { getSupabase } from '@/lib/supabaseClient';
import { mapCampaign, type AssetRow, type ApprovalRow, type CampaignRow, type ClientRow, type JobRow } from './portalMapper';
import { submitDecisionWith, type ApprovalClient } from './portalApproval';
import type { PortalCampaign, PortalDecision } from './portalTypes';
import { buildLiveCampaign } from './portalLive';

export type { PortalCampaign, PortalPiece, PortalDecision } from './portalTypes';

/**
 * Todas las campañas del cliente (RLS aísla), más reciente primero.
 * Sin N+1: 4 consultas en total (cliente, campañas, jobs por `in(campaign_id)`,
 * assets/approvals por `in(job_id)`), agrupadas en memoria.
 */
export async function getMyCampaigns(): Promise<PortalCampaign[]> {
  const sb = getSupabase();

  const { data: client, error: cErr } = await sb
    .from('client_public').select('name, logo_url, brand_colors, brand_font').limit(1).maybeSingle();
  if (cErr) throw cErr;
  if (!client) return [];

  const { data: campaigns, error: kErr } = await sb
    .from('content_campaigns')
    .select('id, title, month, concept, aesthetic_archetype')
    .order('month', { ascending: false })
    .order('created_at', { ascending: false });
  if (kErr) throw kErr;
  const campRows = (campaigns ?? []) as CampaignRow[];

  // Modo en vivo: campaña sintética desde scheduled_posts (RLS devuelve solo las del cliente).
  // Ordenado asc (nulls last) + limit(1): detecta live (≥1 fila) y da el scheduled_at más
  // temprano para el mes del header. Sin order, >50 posts tomarían un mes arbitrario.
  const liveCampaign = async (): Promise<PortalCampaign | null> => {
    const { data: sp, error: spErr } = await sb
      .from('scheduled_posts').select('scheduled_at').order('scheduled_at', { ascending: true }).limit(1);
    if (spErr) throw spErr;
    const rows = (sp ?? []) as { scheduled_at: string | null }[];
    if (rows.length === 0) return null;
    const c = client as ClientRow;
    return buildLiveCampaign({ name: c.name, logoUrl: c.logo_url, brandColors: c.brand_colors, brandFont: c.brand_font }, rows);
  };

  if (campRows.length === 0) {
    const live = await liveCampaign();
    return live ? [live] : [];
  }

  const { data: jobs, error: jErr } = await sb
    .from('content_jobs').select('id, campaign_id, type, title, caption, description, hashtags, created_at')
    .in('campaign_id', campRows.map((c) => c.id)).order('created_at', { ascending: true });
  if (jErr) throw jErr;
  const jobRows = (jobs ?? []) as (JobRow & { campaign_id: string })[];
  const ids = jobRows.map((j) => j.id);

  let assets: AssetRow[] = [];
  let approvals: ApprovalRow[] = [];
  if (ids.length > 0) {
    const [a, p] = await Promise.all([
      sb.from('content_assets').select('job_id, kind, url, r2_key').in('job_id', ids),
      sb.from('content_approvals').select('job_id, decision, created_at').in('job_id', ids),
    ]);
    if (a.error) throw a.error;
    if (p.error) throw p.error;
    assets = (a.data ?? []) as AssetRow[];
    approvals = (p.data ?? []) as ApprovalRow[];
  }

  // Una campaña cuyas piezas el equipo todavía no liberó al cliente (client_visible=false, RLS las oculta)
  // llega acá con 0 jobs. Antes la más reciente ganaba igual y el portal quedaba en "Tu campaña se está
  // preparando" aunque ya hubiera publicaciones programadas. Ahora: las vacías no se listan, y si la más
  // reciente es una de ellas, el calendario en vivo (scheduled_posts) pasa al frente.
  const withPieces = new Set(jobRows.map((j) => j.campaign_id));
  const visibleCamps = campRows.filter((c) => withPieces.has(c.id));
  const newestHidden = !withPieces.has(campRows[0].id);

  const mapped = visibleCamps.map((camp) => {
    const cj = jobRows.filter((j) => j.campaign_id === camp.id);
    const set = new Set(cj.map((j) => j.id));
    return mapCampaign(
      client as ClientRow, camp, cj,
      assets.filter((x) => set.has(x.job_id)), approvals.filter((x) => set.has(x.job_id)),
    );
  });
  if (mapped.length === 0 || newestHidden) {
    const live = await liveCampaign();
    if (live) return [live, ...mapped];
  }
  return mapped;
}

/** Campaña más reciente (compat). */
export async function getMyCampaign(): Promise<PortalCampaign | null> {
  return (await getMyCampaigns())[0] ?? null;
}

export async function submitDecision(jobId: string, decision: PortalDecision, comment?: string): Promise<void> {
  return submitDecisionWith(getSupabase() as unknown as ApprovalClient, jobId, decision, comment);
}
