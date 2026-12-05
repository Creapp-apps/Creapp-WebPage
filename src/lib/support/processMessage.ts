import type { IncomingMessage } from './waWebhook';
import { buildTriagePrompt, type ClientContext, type Triage } from './triage';
import { ACK_TEXT, decideNext, isWindowOpen, type TicketStatus } from './ticketFlow';
import type { WaClient } from './waClient';
import type { TriageAi } from './aiTriage';
import type { ReadTools } from './readTools';
import type { Autonomy, KbEntry, Responder } from './responder';

export const MAX_PER_HOUR = 30;

export const MEDIA_FAIL_TEXT =
  'No pudimos abrir el archivo que nos mandaste. ¿Podés contarnos por texto qué está pasando?';

export type TicketRow = {
  id: string;
  client_id: string | null;
  status: TicketStatus;
  clarifications_asked: number;
  last_client_message_at: Date;
};

export type SupportDb = {
  findNumber(phone: string): Promise<{ client_id: string | null } | null>;
  /** Registra el mensaje crudo; false si wa_message_id ya existía. */
  insertMessageIfNew(msg: IncomingMessage): Promise<boolean>;
  openTicketFor(phone: string): Promise<TicketRow | null>;
  createTicket(input: { client_id: string | null; phone: string; last_client_message_at: Date }): Promise<TicketRow>;
  updateTicket(id: string, patch: Record<string, unknown>): Promise<void>;
  /** Completa el mensaje ya insertado (ticket_id, transcript, media_path, processing_error...). */
  appendMessage(waMessageId: string, patch: Record<string, unknown>): Promise<void>;
  loadClientContext(clientId: string): Promise<ClientContext>;
  recentHistory(ticketId: string): Promise<string[]>;
  countRecentFromPhone(phone: string, sinceMs: number): Promise<number>;
  uploadMedia(path: string, data: Uint8Array, mime: string): Promise<void>;
  loadSettings(clientId: string): Promise<{ autonomy: Autonomy; confidenceThreshold: number; shadowOk: boolean }>;
  loadKb(clientId: string): Promise<KbEntry[]>;
};

export type ProcessDeps = {
  db: SupportDb;
  wa: WaClient;
  ai: TriageAi;
  responder: Responder;
  makeTools: (clientId: string) => ReadTools;
  now: () => Date;
};

const EMPTY_CTX: ClientContext = { clientName: 'cliente sin registrar', campaigns: [], recentPieces: [], apps: [] };

export async function processIncoming(
  msg: IncomingMessage,
  deps: ProcessDeps,
): Promise<{ status: 'duplicate' | 'rate_limited' | 'processed' }> {
  const { db, wa, ai, responder, makeTools, now } = deps;

  if (!(await db.insertMessageIfNew(msg))) return { status: 'duplicate' };

  const nowD = now();
  if ((await db.countRecentFromPhone(msg.from, nowD.getTime() - 3_600_000)) > MAX_PER_HOUR) {
    return { status: 'rate_limited' };
  }

  const num = await db.findNumber(msg.from);
  const clientId = num?.client_id ?? null;

  let ticket = await db.openTicketFor(msg.from);
  const created = !ticket;
  if (!ticket) {
    ticket = await db.createTicket({ client_id: clientId, phone: msg.from, last_client_message_at: msg.timestamp });
  } else {
    await db.updateTicket(ticket.id, { last_client_message_at: msg.timestamp });
  }

  // Media: nunca bloquea la creación del ticket.
  let text = msg.text ?? '';
  let mediaFailed = false;
  const patch: Record<string, unknown> = { ticket_id: ticket.id };
  if (msg.kind !== 'text' && msg.mediaId) {
    try {
      const media = await wa.downloadMedia(msg.mediaId);
      const path = `${ticket.id}/${msg.waMessageId}`;
      await db.uploadMedia(path, media.data, media.mimeType);
      patch.media_path = path;
      if (msg.kind === 'audio') {
        const transcript = await ai.transcribe(media.data, media.mimeType);
        patch.transcript = transcript;
        text = transcript;
      }
    } catch (e) {
      mediaFailed = true;
      patch.processing_error = e instanceof Error ? e.message : String(e);
    }
  }
  await db.appendMessage(msg.waMessageId, patch);

  const windowOpen = isWindowOpen(msg.timestamp, nowD);
  let reply: string | null = null;

  if (mediaFailed) {
    reply = MEDIA_FAIL_TEXT;
  } else if (ticket.status === 'recopilando' && text.trim()) {
    let triage: Triage | null = null;
    try {
      const ctx = clientId ? await db.loadClientContext(clientId) : EMPTY_CTX;
      const history = await db.recentHistory(ticket.id);
      triage = await ai.classify(buildTriagePrompt(ctx, history, text));
    } catch {
      triage = null; // un fallo de IA no impide el ticket
    }

    if (triage) {
      const action = decideNext(
        { status: ticket.status, clarificationsAsked: ticket.clarifications_asked, lastClientMessageAt: msg.timestamp },
        triage,
        nowD,
      );
      // decideNext no distingue el primer mensaje: el acuse solo si el ticket nació acá.
      reply = action.reply === ACK_TEXT && !created ? null : action.reply;
      const ticketPatch: Record<string, unknown> = {
        status: action.nextStatus,
        clarifications_asked: action.clarificationsAsked,
        summary: triage.summary,
        branch: triage.branch,
        intent: triage.intent,
        urgency: triage.urgency,
        repo_target: triage.repoTarget,
        structured: triage.structured,
      };

      if (clientId && triage.intent !== 'reporte') {
        const settings = await db.loadSettings(clientId);
        const kb = await db.loadKb(clientId);
        const decision = await responder.decide({
          triage,
          userText: text,
          autonomy: settings.autonomy,
          tools: makeTools(clientId),
          kb,
          threshold: settings.confidenceThreshold,
        });
        if (decision.mode === 'auto' && decision.text) {
          reply = decision.text;
        } else if (decision.mode === 'draft' && decision.text) {
          ticketPatch.draft_reply = decision.text;
          ticketPatch.draft_meta = {
            usedTools: decision.usedTools,
            kbIds: decision.kbIds,
            confidence: decision.confidence,
            reason: decision.reason,
          };
        }
      }
      await db.updateTicket(ticket.id, ticketPatch);
    } else if (created) {
      reply = ACK_TEXT;
    }
  } else if (created) {
    reply = ACK_TEXT;
  }

  if (reply && windowOpen) await wa.sendText(msg.from, reply);
  return { status: 'processed' };
}
