// GET /api/portal/insights  (opcional ?client=<slug>, ?refresh=1)
// Insights de IG del cliente del portal. Token server-only; caché ~45 min.
// Ver spec §6.3 / plan Task 4.
import { requireMember } from '../_lib/requireMember.js';
import { serviceClient } from '../_lib/serviceClient.js';
import { applyPortalCors } from '../_lib/portalCors.js';
import { resolveClientToken } from '../../src/lib/publishQueuePhases.js';
import {
  pickClientSlug, isCacheFresh, canForceRefresh, mapAccountInsights, mapPieceInsights,
  normalizeAccountDatum,
} from '../../src/lib/insightsMapper.js';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const TTL_MIN = 45;
const MAX_PIECES = 12;

// Métricas de cuenta. Según la Graph API, SOLO `reach` (y follower_count) admiten serie diaria
// (metric_type=time_series); el resto exigen metric_type=total_value (si no, error #100).
const ACCOUNT_SERIES = ['reach'];
const ACCOUNT_TOTALS = ['profile_views', 'accounts_engaged', 'total_interactions', 'views'];
const WINDOW_DAYS = 28;

// Métricas por pieza (lifetime). Las historias NO admiten likes/comments/saved (error #100 en todo el
// pedido si se mezclan), así que cada tipo pide solo lo que soporta.
const PIECE_METRICS_BY_PLATFORM: Record<string, string[]> = {
  instagram_story: ['reach', 'shares', 'replies', 'total_interactions'],
  instagram_reel: ['reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions'],
  instagram_carousel: ['reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions'],
};
const DEFAULT_PIECE_METRICS = ['reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions'];

type Diag = { scope: string; code?: number; sub?: number; msg: string };

// Nunca devuelve el token: solo código/mensaje que manda Meta.
async function graphGet(url: string, diag: Diag[], scope: string, ms = 8000): Promise<any | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const e = j?.error;
      const d: Diag = { scope, code: e?.code, sub: e?.error_subcode, msg: String(e?.message ?? `HTTP ${r.status}`).slice(0, 240) };
      diag.push(d);
      console.warn(`[insights] ${scope} ${d.code ?? ''}${d.sub ? '/' + d.sub : ''}: ${d.msg}`);
      return null;
    }
    return j;
  } catch (err: any) {
    diag.push({ scope, msg: err?.name === 'AbortError' ? 'timeout' : String(err?.message ?? err).slice(0, 160) });
    console.warn(`[insights] ${scope} fallo de red:`, err?.message);
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchAccountMetric(ig: string, token: string, metric: string, extra: string, diag: Diag[]) {
  const url = `${GRAPH_API_BASE}/${ig}/insights?metric=${metric}&${extra}&access_token=${encodeURIComponent(token)}`;
  const j = await graphGet(url, diag, `cuenta:${metric}`);
  const values = normalizeAccountDatum(j?.data?.[0]);
  return values ? { name: metric, values } : null;
}

async function fetchPieceMetrics(mediaId: string, token: string, platform: string | null, diag: Diag[]) {
  const metrics = PIECE_METRICS_BY_PLATFORM[platform ?? ''] ?? DEFAULT_PIECE_METRICS;
  const url = `${GRAPH_API_BASE}/${mediaId}/insights?metric=${metrics.join(',')}&access_token=${encodeURIComponent(token)}`;
  const scope = `pieza:${platform ?? '?'}:${mediaId}`;
  const j = await graphGet(url, diag, scope);
  if (Array.isArray(j?.data) && j.data.length) return j.data.map((d: any) => ({ name: d.name, values: d.values }));
  // Errores de permiso/token (10, 190, 200, 102, 4, 17): reintentar métrica por métrica no sirve.
  const last = diag[diag.length - 1];
  if (last && last.scope === scope && [4, 10, 17, 102, 190, 200].includes(Number(last.code))) return null;
  // Pedido combinado falló: una métrica no soportada tumba todas. Se reintenta una por una y se
  // conservan las que sí responden.
  const got: { name: string; values: any }[] = [];
  for (const m of metrics) {
    const one = await graphGet(`${GRAPH_API_BASE}/${mediaId}/insights?metric=${m}&access_token=${encodeURIComponent(token)}`, diag, `${scope}:${m}`);
    const d = one?.data?.[0];
    if (d) got.push({ name: d.name, values: d.values });
  }
  return got.length ? got : null;
}

export default async function handler(req, res) {
  if (applyPortalCors(req, res)) return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  let member;
  try {
    member = await requireMember(req);
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message });
  }

  const pick = pickClientSlug(member.clients, req.query?.client ? String(req.query.client) : null);
  if ('error' in pick) return res.status(pick.error).json({ error: pick.error === 403 ? 'Forbidden' : 'Sin cliente' });
  const slug = pick.slug;

  let sb;
  try {
    sb = serviceClient();
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message });
  }

  const now = new Date();
  const { data: cached } = await sb
    .from('ig_insights_cache').select('payload, fetched_at').eq('client_id', slug).maybeSingle();

  const wantsRefresh = req.query?.refresh === '1';
  const forceAllowed = wantsRefresh && canForceRefresh(cached?.fetched_at ?? null, now);
  if (cached && isCacheFresh(cached.fetched_at, now, TTL_MIN) && !forceAllowed) {
    return res.status(200).json({ ok: true, payload: cached.payload, fetched_at: cached.fetched_at });
  }

  // Recompute.
  const { data: acctRow } = await sb
    .from('scheduled_posts').select('ig_account_id')
    .eq('client_id', slug).not('ig_account_id', 'is', null).limit(1).maybeSingle();
  const igAccountId = acctRow?.ig_account_id ?? null;

  let token: string | null = null;
  try { token = resolveClientToken(slug, process.env); } catch { token = null; }

  let payload;
  const diagnostics: Diag[] = [];
  if (!token || !igAccountId) {
    payload = { account: [], pieces: [], followerCount: null, needsConnection: true };
  } else {
    // Piezas: últimas N publicadas.
    const { data: pieceRows } = await sb
      .from('scheduled_posts')
      .select('published_media_id, platform, cover_r2_url, permalink, caption, job_id')
      .eq('client_id', slug).eq('status', 'published').not('published_media_id', 'is', null)
      .order('scheduled_at', { ascending: false }).limit(MAX_PIECES);
    const rows = pieceRows ?? [];
    // Historias/reels sin portada propia: miniatura de respaldo (content_assets.cover_9_16 del job).
    const needCover = rows.filter((r: any) => !r.cover_r2_url && r.job_id).map((r: any) => r.job_id);
    if (needCover.length) {
      const { data: jobs } = await sb.from('content_jobs').select('id, job_id_motor').in('job_id_motor', needCover);
      const uuidByMotor = new Map((jobs ?? []).map((j: any) => [j.job_id_motor, j.id]));
      const { data: assets } = await sb.from('content_assets').select('job_id, url').eq('kind', 'cover_9_16').in('job_id', [...uuidByMotor.values()]);
      const urlByUuid = new Map((assets ?? []).map((a: any) => [a.job_id, a.url]));
      for (const r of rows as any[]) {
        if (!r.cover_r2_url && r.job_id) r.cover_r2_url = urlByUuid.get(uuidByMotor.get(r.job_id) as string) ?? null;
      }
    }

    // Todos los fetches a Graph en paralelo (cada uno degrada solo si falla).
    const until = Math.floor(now.getTime() / 1000);
    const since = until - WINDOW_DAYS * 86400;
    const win = `since=${since}&until=${until}`;
    const [accountResults, pieceResults] = await Promise.all([
      Promise.all([
        ...ACCOUNT_SERIES.map((metric) => fetchAccountMetric(igAccountId, token, metric, `period=day&metric_type=time_series&${win}`, diagnostics)),
        ...ACCOUNT_TOTALS.map((metric) => fetchAccountMetric(igAccountId, token, metric, `period=day&metric_type=total_value&${win}`, diagnostics)),
        fetchAccountMetric(igAccountId, token, 'follower_count', `period=day&${win}`, diagnostics),
      ]),
      Promise.all(rows.map((row) => fetchPieceMetrics(row.published_media_id, token, row.platform, diagnostics))),
    ]);
    const accountRaw = accountResults.filter(Boolean);
    const byId: Record<string, any> = {};
    rows.forEach((row, i) => { byId[row.published_media_id] = pieceResults[i]; });

    const acct = mapAccountInsights(accountRaw as any);
    payload = {
      account: acct.account,
      followerCount: acct.followerCount,
      pieces: mapPieceInsights(rows as any, byId),
      needsConnection: false,
      diagnostics: diagnostics.slice(0, 12),
    };
  }

  const fetchedAt = now.toISOString();
  const hasData = payload.account.length > 0 || payload.pieces.some((p: any) => p.reach != null || p.likes != null);
  if (hasData || payload.needsConnection) {
    await sb.from('ig_insights_cache').upsert({ client_id: slug, payload, fetched_at: fetchedAt });
  }
  return res.status(200).json({ ok: true, payload, fetched_at: fetchedAt });
}
