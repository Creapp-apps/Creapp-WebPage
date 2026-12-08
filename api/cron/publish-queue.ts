// =========================================================================
// CreAPP — Cron de publicación programada a Meta (Instagram/Facebook)
// Fase 1: containerizar filas `queued` con scheduled_at dentro de ~20h.
// Fase 2: confirmar que el container de Meta terminó de procesar.
// Fase 3: publicar las filas listas cuyo horario ya llegó.
//
// Las 3 fases viven en src/lib/runPublishQueue.ts (reutilizadas por los
// endpoints force-run/run-tick). El heartbeat (`cron_runs`) y el gate de
// CRON_SECRET se quedan ACÁ, envolviendo sólo este handler.
// Ver docs/superpowers/specs/2026-11-20-publicacion-programada-sin-pc-design.md
// =========================================================================

import { createClient } from '@supabase/supabase-js';
import { buildRunStart, buildRunEnd } from '../../src/lib/cronHeartbeat.js';
import { runPublishQueue } from '../../src/lib/runPublishQueue.js';
import { runPortalPush } from '../../src/lib/portalPush.js';
import * as webpushNs from 'web-push';
// web-push es CJS: en el ESM de Vercel no expone export default (rompía el cron al importar).
const webpush: any = (webpushNs as any).default ?? webpushNs;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (!process.env.CRON_SECRET) {
    return res.status(500).json({ error: 'CRON_SECRET not configured on server' });
  }
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Supabase credentials not configured on server' });
  }
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Heartbeat: fila `started` (no debe romper el cron si falla).
  let runId = null;
  // PostgREST a veces responde "Could not query the database for the schema cache. Retrying."
  // (transitorio, el cron igual publica). Un reintento corto evita el ruido en los logs.
  for (let attempt = 1; attempt <= 3 && !runId; attempt++) {
    try {
      const { data: runRow, error: runErr } = await supabase
        .from('cron_runs')
        .insert(buildRunStart(process.env))
        .select('id')
        .single();
      if (!runErr) { runId = runRow?.id ?? null; break; }
      if (attempt === 3) console.warn('[publish-queue] heartbeat start no se pudo registrar:', runErr.message);
    } catch (err) {
      if (attempt === 3) console.warn('[publish-queue] heartbeat start no se pudo registrar:', err.message);
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 400 * attempt));
  }

  // Cierra la fila de heartbeat (nunca rompe el cron si falla).
  async function finishRun(end) {
    if (!runId) return;
    try {
      const { error: endErr } = await supabase
        .from('cron_runs')
        .update({ finished_at: new Date().toISOString(), ...end })
        .eq('id', runId);
      if (endErr) console.error('[publish-queue] heartbeat end fallo:', endErr.message);
    } catch (err) {
      console.error('[publish-queue] heartbeat end fallo:', err.message);
    }
  }

  // Cron tick: cola completa, sin filtro de id. finally garantiza cerrar el heartbeat.
  let finished = false;
  try {
    const { results, phase1Error } = await runPublishQueue(supabase, {});

    if (phase1Error) {
      finished = true;
      await finishRun({ outcome: 'error', processed_count: 0, published_count: 0, error_count: 1, error_text: phase1Error });
      return res.status(500).json({ error: 'Failed to query scheduled_posts', details: phase1Error });
    }

    finished = true;
    await finishRun(buildRunEnd(results));

    // Aviso push al cliente apenas se publica (best-effort: nunca rompe el cron;
    // si falla, el cron portal-push lo reintenta desde la cola).
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && results.some((r) => r?.status === 'published' || r?.published)) {
      try {
        webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hola@creapp.com.ar', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
        await runPortalPush(supabase, webpush);
      } catch (err) {
        console.warn('[publish-queue] portal push falló (se reintenta en portal-push):', err?.message);
      }
    }
    return res.status(200).json({ processed: results.length, results });
  } finally {
    if (!finished) {
      await finishRun({ outcome: 'error', processed_count: 0, published_count: 0, error_count: 1, error_text: 'runPublishQueue lanzó una excepción' });
    }
  }
}
