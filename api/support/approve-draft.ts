// Aprobar o descartar un borrador de respuesta de soporte. Solo equipo (requireAdmin, fail-closed).
import { requireAdmin } from '../_lib/requireAdmin.js';
import { serviceClient } from '../_lib/serviceClient.js';
import { createWaClient } from '../../src/lib/support/waClient.js';
import { approveDraft } from '../../src/lib/support/approveDraft.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  try {
    await requireAdmin(req);
  } catch (e: any) {
    return res.status(e?.status === 403 ? 403 : 401).json({ error: e?.message || 'Unauthorized' });
  }

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body ?? {};
  const ticketId = typeof body.ticketId === 'string' ? body.ticketId : '';
  if (!ticketId) return res.status(400).json({ error: 'ticketId requerido' });

  let sb;
  try {
    sb = serviceClient();
  } catch {
    return res.status(500).json({ error: 'Server not configured' });
  }
  const clearDraft = async (id: string) => {
    const { error } = await sb
      .from('support_tickets')
      .update({ draft_reply: null, draft_meta: null, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  };

  try {
    if (body.action === 'discard') {
      await clearDraft(ticketId);
      return res.status(200).json({ discarded: true });
    }

    const token = process.env.WHATSAPP_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) return res.status(500).json({ error: 'Server not configured' });

    const result = await approveDraft(
      {
        db: {
          async getDraftTicket(id) {
            const { data, error } = await sb
              .from('support_tickets')
              .select('phone, draft_reply, last_client_message_at')
              .eq('id', id)
              .maybeSingle();
            if (error) throw error;
            return data
              ? { phone: data.phone, draft_reply: data.draft_reply, last_client_message_at: new Date(data.last_client_message_at) }
              : null;
          },
          async recordOutbound(id, waMessageId, text) {
            const { error } = await sb
              .from('support_messages')
              .insert({ ticket_id: id, wa_message_id: waMessageId, direction: 'out', kind: 'text', body: text });
            if (error) throw error;
          },
          clearDraft,
        },
        wa: createWaClient({ token, phoneNumberId }),
        now: () => new Date(),
      },
      ticketId,
      typeof body.editedText === 'string' ? body.editedText : undefined,
    );
    return res.status(200).json(result);
  } catch (e: any) {
    console.error('[support-approve-draft] fallo:', e?.name ?? 'error');
    return res.status(500).json({ error: 'No se pudo completar la acción' });
  }
}

function safeParse(s: string) {
  try { return JSON.parse(s); } catch { return {}; }
}
