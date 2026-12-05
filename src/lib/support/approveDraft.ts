import { isWindowOpen } from './ticketFlow.js';

export type DraftTicket = {
  phone: string;
  draft_reply: string | null;
  last_client_message_at: Date;
};

export type ApproveDraftDeps = {
  db: {
    getDraftTicket(ticketId: string): Promise<DraftTicket | null>;
    recordOutbound(ticketId: string, waMessageId: string, body: string): Promise<void>;
    clearDraft(ticketId: string): Promise<void>;
  };
  wa: { sendText(to: string, body: string): Promise<{ waMessageId: string }> };
  now: () => Date;
};

export type ApproveResult = { sent: boolean; reason?: 'window_closed' | 'not_draft' };

/** Un humano aprobó: se envía tal cual (sin filtro), pero nunca vacío ni fuera de la ventana de 24 h. */
export async function approveDraft(
  deps: ApproveDraftDeps,
  ticketId: string,
  editedText?: string,
): Promise<ApproveResult> {
  const t = await deps.db.getDraftTicket(ticketId);
  const text = (editedText ?? t?.draft_reply ?? '').trim();
  if (!t || !t.draft_reply || !text) return { sent: false, reason: 'not_draft' };
  if (!isWindowOpen(t.last_client_message_at, deps.now())) return { sent: false, reason: 'window_closed' };

  const sent = await deps.wa.sendText(t.phone, text);
  // Ya salió por WhatsApp: si el registro falla, igual limpiamos el borrador para no duplicar el envío.
  try {
    await deps.db.recordOutbound(ticketId, sent.waMessageId, text);
  } catch (e) {
    console.error('[support] recordOutbound failed:', e instanceof Error ? e.name : 'error');
  }
  await deps.db.clearDraft(ticketId);
  return { sent: true };
}
