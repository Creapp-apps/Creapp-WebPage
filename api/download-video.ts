// GET /api/download-video?post=<scheduled_posts.id>&i=<index=0>
// Proxy de descarga autorizado del portal (Mis Piezas). El archivo se STREAMEA (sin buffer completo en memoria).
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { requireMember } from './_lib/requireMember.js';
import { serviceClient } from './_lib/serviceClient.js';
import { applyPortalCors } from './_lib/portalCors.js';
import { authorizePiece, pickMedia, safeFilename } from '../src/lib/downloadProxy.js';
import { deriveType } from '../src/lib/calendarMapper.js';

export default async function handler(req: any, res: any) {
  if (applyPortalCors(req, res)) return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  let member: any;
  try {
    member = await requireMember(req);
  } catch (e: any) {
    return res.status(e.status || 500).json({ error: e.message });
  }

  const post = String(req.query?.post || '');
  const i = req.query?.i;
  const sb = serviceClient();
  // share_r2_urls: copia liviana para compartir. Si la migración aún no se aplicó, se reintenta sin esa columna.
  let { data: row, error } = await sb
    .from('scheduled_posts')
    .select('client_id,job_id,status,media_r2_urls,share_r2_urls,platform,scheduled_at')
    .eq('id', post)
    .maybeSingle();
  if (error && /share_r2_urls/.test(error.message || '')) {
    ({ data: row, error } = await sb
      .from('scheduled_posts')
      .select('client_id,job_id,status,media_r2_urls,platform,scheduled_at')
      .eq('id', post)
      .maybeSingle());
  }

  if (error) return res.status(500).json({ error: 'Error de servidor' });

  // Una programada solo es accesible si el equipo ya la liberó al cliente (ningún job con client_visible=false).
  let jobHidden = false;
  if (row && (row as any).status !== 'published') {
    const { data: jobs } = await sb.from('content_jobs').select('client_visible').eq('job_id_motor', String((row as any).job_id ?? ''));
    jobHidden = (jobs ?? []).some((j: any) => j.client_visible === false);
  }
  const auth = authorizePiece(row as any, member.clients.map((c: any) => c.slug), { jobHidden });
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.status === 403 ? 'Forbidden' : 'No disponible' });
  }

  const picked = pickMedia(row as any, Number(i) || 0, req.query?.variant === 'share' ? 'share' : 'original');
  if (!picked) return res.status(404).json({ error: 'No disponible' });
  const url = picked.url;

  try {
    const upstream = await fetch(url);
    if (!upstream.ok || !upstream.body) return res.status(404).json({ error: 'No disponible' });

    const filename = safeFilename({
      brand: (row as any).client_id,
      type: deriveType((row as any).platform),
      date: (row as any).scheduled_at,
      url,
    });
    res.status(200);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Piece-Variant', picked.variant);
    await pipeline(Readable.fromWeb(upstream.body as any), res);
  } catch {
    if (!res.headersSent) {
      res.status(404).json({ error: 'No disponible' });
    } else {
      res.end();
    }
  }
}
