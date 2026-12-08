// =========================================================================
// CreAPP — Cron de AVISOS PUSH al portal del cliente ("Tu pieza ya salió" y "te enviamos X piezas para revisar").
// Drena portal_push_outbox (lo llena el trigger al publicarse un scheduled_post).
// Gate de CRON_SECRET idéntico a publish-queue. Lógica en src/lib/portalPush.ts.
// =========================================================================

import { createClient } from '@supabase/supabase-js';
import * as webpushNs from 'web-push';
// web-push es CJS: en el ESM de Vercel no expone export default (rompía el cron al importar).
const webpush: any = (webpushNs as any).default ?? webpushNs;
import { runPortalPush, runPortalReviewPush } from '../../src/lib/portalPush.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (!process.env.CRON_SECRET) return res.status(500).json({ error: 'CRON_SECRET not configured on server' });
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Unauthorized' });

  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return res.status(200).json({ ok: true, skipped: 'VAPID keys not configured' });

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) return res.status(500).json({ error: 'Supabase credentials not configured on server' });
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hola@creapp.com.ar', pub, priv);

  try {
    const result = await runPortalPush(supabase, webpush);
    // Aviso "CreAPP te envió X piezas para revisar" (cola portal_review_push_outbox). Aislado: si su tabla
    // todavía no existe o falla, el aviso de publicación igual se reporta.
    let review: unknown;
    try { review = await runPortalReviewPush(supabase, webpush); } catch (e) { review = { error: e?.message }; console.error('[portal-push] review:', e?.message); }
    return res.status(200).json({ ok: true, ...result, review });
  } catch (err) {
    console.error('[portal-push] excepción:', err?.message);
    return res.status(500).json({ error: 'runPortalPush lanzó una excepción', details: err?.message });
  }
}
