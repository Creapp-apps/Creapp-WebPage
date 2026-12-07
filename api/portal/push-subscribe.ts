// Suscripción Web Push del cliente del portal.
//   GET    → { publicKey }            (clave VAPID pública; no hay que rebuildear el front)
//   POST   → guarda/actualiza la suscripción del usuario autenticado (miembro de un cliente)
//   POST { action:'unsubscribe', endpoint } → baja la suscripción de ese endpoint
import { requireMember } from '../_lib/requireMember.js';
import { serviceClient } from '../_lib/serviceClient.js';
import { applyPortalCors } from '../_lib/portalCors.js';

export default async function handler(req, res) {
  if (applyPortalCors(req, res)) return res.status(200).end();
  try {
    if (req.method === 'GET') {
      const publicKey = process.env.VAPID_PUBLIC_KEY || null;
      return res.status(200).json({ publicKey, enabled: !!(publicKey && process.env.VAPID_PRIVATE_KEY) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const { user } = await requireMember(req);
    const sb = serviceClient();
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (body.action === 'unsubscribe') {
      if (!body.endpoint) return res.status(400).json({ error: 'endpoint requerido' });
      await sb.from('portal_push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', body.endpoint);
      return res.status(200).json({ ok: true });
    }

    const { endpoint, keys } = body.subscription || {};
    if (!endpoint || !keys?.p256dh || !keys?.auth) return res.status(400).json({ error: 'suscripción inválida' });
    const { error } = await sb.from('portal_push_subscriptions').upsert(
      { user_id: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: String(req.headers['user-agent'] || '').slice(0, 300) },
      { onConflict: 'endpoint' },
    );
    if (error) return res.status(500).json({ error: 'No se pudo guardar la suscripción' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    const status = e?.status || 500;
    return res.status(status).json({ error: status === 500 ? 'Error interno' : e.message });
  }
}
