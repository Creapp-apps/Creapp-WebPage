// Aviso push (Web Push / VAPID) a clientes del portal cuando una pieza se publica.
// Lógica pura + runner inyectable (supabase y webpush por parámetro) para poder testear.

export type PushPayload = { title: string; body: string; url: string; tag: string };

export function buildPublishedPayload(pieceTitle: string, postId: string): PushPayload {
  const name = (pieceTitle || '').trim() || 'tu pieza';
  return {
    title: '¡Tu pieza ya salió!',
    body: `Tu pieza «${name}» ha sido publicada correctamente! Tocá acá para verla!`,
    url: `/portal?section=piezas&piece=${encodeURIComponent(postId)}`,
    tag: `published-${postId}`,
  };
}

type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };
type WebPushLike = {
  sendNotification: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, body: string, opts?: Record<string, unknown>) => Promise<unknown>;
};

const MAX_ATTEMPTS = 5;

/** Procesa la cola: una fila por pieza publicada → push a todos los miembros del cliente. */
export async function runPortalPush(
  supabase: any,
  webpush: WebPushLike,
): Promise<{ processed: number; sent: number; removed: number; failed: number }> {
  const out = { processed: 0, sent: 0, removed: 0, failed: 0 };
  const { data: rows, error } = await supabase
    .from('portal_push_outbox')
    .select('id, post_id, client_slug, piece_title, attempts')
    .is('sent_at', null)
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(50);
  if (error) throw new Error(`outbox: ${error.message}`);

  for (const row of rows ?? []) {
    out.processed++;
    try {
      const { data: client } = await supabase.from('clients').select('id').eq('slug', row.client_slug).maybeSingle();
      let subs: SubRow[] = [];
      if (client?.id) {
        const { data: members } = await supabase.from('client_members').select('user_id').eq('client_id', client.id);
        const ids = (members ?? []).map((m: { user_id: string }) => m.user_id).filter(Boolean);
        if (ids.length) {
          const { data: s } = await supabase.from('portal_push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', ids);
          subs = s ?? [];
        }
      }
      const payload = JSON.stringify(buildPublishedPayload(row.piece_title, row.post_id));
      let lastErr: string | null = null;
      for (const sub of subs) {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 60 * 60 * 24, urgency: 'high' });
          out.sent++;
          await supabase.from('portal_push_subscriptions').update({ last_ok_at: new Date().toISOString() }).eq('id', sub.id);
        } catch (e) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await supabase.from('portal_push_subscriptions').delete().eq('id', sub.id);
            out.removed++;
          } else {
            lastErr = (e as Error)?.message ?? String(e);
            out.failed++;
          }
        }
      }
      // Si algún envío falló por causa transitoria, se reintenta; si no, queda cerrado.
      if (lastErr) {
        await supabase.from('portal_push_outbox').update({ attempts: row.attempts + 1, last_error: lastErr.slice(0, 300) }).eq('id', row.id);
      } else {
        await supabase.from('portal_push_outbox').update({ sent_at: new Date().toISOString(), attempts: row.attempts + 1 }).eq('id', row.id);
      }
    } catch (e) {
      await supabase.from('portal_push_outbox').update({ attempts: row.attempts + 1, last_error: String((e as Error)?.message).slice(0, 300) }).eq('id', row.id);
    }
  }
  return out;
}

// ───────────── Aviso "CreAPP te envió X piezas para revisar" ─────────────
// Cola: portal_review_push_outbox (una fila por pieza liberada al cliente, trigger en content_jobs).
// Se manda UN aviso por cliente y por tanda: se espera a que la última pieza liberada tenga
// REVIEW_QUIET_MS de antigüedad, así liberar 9 piezas seguidas no dispara 9 avisos.

export const REVIEW_QUIET_MS = 90_000;

export function buildReviewPayload(titles: string[], clientId: string): PushPayload {
  const n = titles.length;
  const one = (titles[0] || '').trim() || 'tu pieza';
  return {
    title: n === 1 ? 'CreAPP te envió 1 pieza para revisar' : `CreAPP te envió ${n} piezas para revisar`,
    body: n === 1 ? `«${one}» está lista. Tocá acá para verla y dejarnos tus comentarios.` : 'Tocá acá para verlas y dejarnos tus comentarios.',
    url: '/portal?section=revision',
    tag: `review-${clientId}`,
  };
}

type ReviewRow = { id: string; client_id: string; piece_title: string; attempts: number; created_at: string };

export async function runPortalReviewPush(
  supabase: any,
  webpush: WebPushLike,
  now: number = Date.now(),
): Promise<{ batches: number; pieces: number; sent: number; removed: number; failed: number; waiting: number }> {
  const out = { batches: 0, pieces: 0, sent: 0, removed: 0, failed: 0, waiting: 0 };
  const { data: rows, error } = await supabase
    .from('portal_review_push_outbox')
    .select('id, client_id, piece_title, attempts, created_at')
    .is('sent_at', null)
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw new Error(`review outbox: ${error.message}`);

  const byClient = new Map<string, ReviewRow[]>();
  for (const r of (rows ?? []) as ReviewRow[]) byClient.set(r.client_id, [...(byClient.get(r.client_id) ?? []), r]);

  for (const [clientId, group] of byClient) {
    const newest = Math.max(...group.map((r) => new Date(r.created_at).getTime()));
    if (now - newest < REVIEW_QUIET_MS) { out.waiting += group.length; continue; } // la tanda puede seguir creciendo
    out.batches++;
    out.pieces += group.length;
    const ids = group.map((r) => r.id);
    const attempts = Math.max(...group.map((r) => r.attempts)) + 1;
    try {
      const { data: members } = await supabase.from('client_members').select('user_id').eq('client_id', clientId);
      const userIds = (members ?? []).map((m: { user_id: string }) => m.user_id).filter(Boolean);
      let subs: SubRow[] = [];
      if (userIds.length) {
        const { data: s } = await supabase.from('portal_push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', userIds);
        subs = s ?? [];
      }
      const payload = JSON.stringify(buildReviewPayload(group.map((r) => r.piece_title), clientId));
      let lastErr: string | null = null;
      for (const sub of subs) {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 60 * 60 * 24, urgency: 'high' });
          out.sent++;
          await supabase.from('portal_push_subscriptions').update({ last_ok_at: new Date().toISOString() }).eq('id', sub.id);
        } catch (e) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await supabase.from('portal_push_subscriptions').delete().eq('id', sub.id);
            out.removed++;
          } else {
            lastErr = (e as Error)?.message ?? String(e);
            out.failed++;
          }
        }
      }
      if (lastErr) await supabase.from('portal_review_push_outbox').update({ attempts, last_error: lastErr.slice(0, 300) }).in('id', ids);
      else await supabase.from('portal_review_push_outbox').update({ sent_at: new Date().toISOString(), attempts }).in('id', ids);
    } catch (e) {
      await supabase.from('portal_review_push_outbox').update({ attempts, last_error: String((e as Error)?.message).slice(0, 300) }).in('id', ids);
    }
  }
  return out;
}
