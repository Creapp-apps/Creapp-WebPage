// =========================================================================
// CreAPP — Cron de AVISOS PUSH al portal del cliente ("Tu pieza ya salió").
// Drena portal_push_outbox (lo llena el trigger al publicarse un scheduled_post).
// Gate de CRON_SECRET idéntico a publish-queue. Lógica en src/lib/portalPush.ts.
// =========================================================================

import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { runPortalPush } from '../../src/lib/portalPush.js';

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
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('[portal-push] excepción:', err?.message);
    return res.status(500).json({ error: 'runPortalPush lanzó una excepción', details: err?.message });
  }
}
