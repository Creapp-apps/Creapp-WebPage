// =========================================================================
// CreAPP — Cron de cierre por silencio del soporte por WhatsApp.
// Pasa a 'nuevo' los tickets 'recopilando' con 10+ min sin mensajes del cliente.
// Gate de CRON_SECRET idéntico a publish-reminders.
// =========================================================================

import { createClient } from '@supabase/supabase-js';
import { finalizeSilentTickets } from '../../src/lib/support/finalizeSilent.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (!process.env.CRON_SECRET) {
    return res.status(500).json({ error: 'CRON_SECRET not configured on server' });
  }
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Supabase credentials not configured on server' });
  }
  const supabase = createClient(supabaseUrl, supabaseKey);

  try {
    const result = await finalizeSilentTickets(supabase, new Date());
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('[support-finalize] excepción:', err?.message);
    return res.status(500).json({ error: 'finalizeSilentTickets lanzó una excepción', details: err?.message });
  }
}
