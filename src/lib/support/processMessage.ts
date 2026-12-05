import type { IncomingMessage } from './waWebhook.js';
import { buildTriagePrompt, type ClientContext, type Triage } from './triage.js';
import { ACK_TEXT, CLARIFY_TEXT, decideNext, isWindowOpen, type TicketStatus } from './ticketFlow.js';
import type { WaClient } from './waClient.js';
import type { TriageAi } from './aiTriage.js';
import { runWithShadow, type AiRun, type ShadowClassifier } from './shadowRun.js';
import type { ReadTools } from './readTools.js';
import type { Autonomy, KbEntry, Responder } from './responder.js';

export const MAX_PER_HOUR = 30;

export const MEDIA_FAIL_TEXT =
  'No pudimos abrir el archivo que nos mandaste. ¿Podés contarnos por texto qué está pasando?';

export class DuplicateOpenTicketError extends Error {
  constructor() {
    super('open ticket already exists for phone');
    this.name = 'DuplicateOpenTicketError';
  }
}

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
  /** Lanza DuplicateOpenTicketError si ya hay un ticket abierto para el teléfono. */
  createTicket(input: { client_id: string | null; phone: string; last_client_message_at: Date }): Promise<TicketRow>;
  updateTicket(id: string, patch: Record<string, unknown>): Promise<void>;
  /** Completa el mensaje ya insertado (ticket_id, transcript, media_path, processing_error...). */
  appendMessage(waMessageId: string, patch: Record<string, unknown>): Promise<void>;
  /** Borra la fila de dedupe para que el reintento del webhook reprocese el mensaje. */
  releaseMessage(waMessageId: string): Promise<void>;
  /** Registra una respuesta saliente (direction 'out', kind 'text'). */
  recordOutbound(ticketId: string, waMessageId: string, body: string): Promise<void>;
  loadClientContext(clientId: string): Promise<ClientContext>;
  recentHistory(ticketId: string): Promise<string[]>;
  countRecentFromPhone(phone: string, sinceMs: number): Promise<number>;
  uploadMedia(path: string, data: Uint8Array, mime: string): Promise<void>;
  loadSettings(clientId: string): Promise<{ autonomy: Autonomy; confidenceThreshold: number; shadowOk: boolean }>;
  loadKb(clientId: string): Promise<KbEntry[]>;
  /** Best effort: nunca lanza. */
  recordAiRun?(run: AiRun): Promise<void>;
};

export type ProcessDeps = {
  db: SupportDb;
  wa: WaClient;
  ai: TriageAi;
  responder: Responder;
  makeTools: (clientId: string) => ReadTools;
  now: () => Date;
  /** Opcional: modo sombra. Ausente = comportamiento idéntico al anterior. */
  shadow?: {
    ai: ShadowClassifier;
    primaryModel?: string;
    record(run: AiRun): Promise<void>;
    track(p: Promise<void>): void;
  };
};

const EMPTY_CTX: ClientContext = { clientName: 'cliente sin registrar', campaigns: [], recentPieces: [], apps: [] };

export async function processIncoming(
  msg: IncomingMessage,
  deps: ProcessDeps,
): Promise<{ status: 'duplicate' | 'rate_limited' | 'processed' }> {
  const { db, wa, ai, responder, makeTools, now } = deps;

  if (!(await db.insertMessageIfNew(msg))) return { status: 'duplicate' };

  const nowD = now();
  let recent: number;
  try {
    recent = await db.countRecentFromPhone(msg.from, nowD.getTime() - 3_600_000);
  } catch (e) {
    try {
      await db.releaseMessage(msg.waMessageId);
    } catch {
      /* best effort */
    }
    throw e;
  }
  if (recent > MAX_PER_HOUR) return { status: 'rate_limited' };

  let clientId: string | null = null;
  let ticket: TicketRow;
  let created = false;
  let text = msg.text ?? '';
  let mediaFailed = false;
  try {
    const num = await db.findNumber(msg.from);
    clientId = num?.client_id ?? null;

    let existing = await db.openTicketFor(msg.from);
    if (!existing) {
      try {
        existing = await db.createTicket({ client_id: clientId, phone: msg.from, last_client_message_at: msg.timestamp });
        created = true;
      } catch (e) {
        if (!(e instanceof DuplicateOpenTicketError)) throw e;
        existing = await db.openTicketFor(msg.from);
        if (!existing) throw e;
      }
    }
    if (!created) await db.updateTicket(existing.id, { last_client_message_at: msg.timestamp });
    ticket = existing;

    // Media: nunca bloquea la creación del ticket.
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
  } catch (e) {
    // Falló antes de vincular el mensaje a un ticket: liberar para que Meta reintente.
    try {
      await db.releaseMessage(msg.waMessageId);
    } catch {
      /* best effort */
    }
    throw e;
  }

  const decideReply = async (cid: string, tr: Triage, userText: string) => {
    const settings = await db.loadSettings(cid);
    const kb = await db.loadKb(cid);
    return responder.decide({
      triage: tr,
      userText,
      autonomy: settings.autonomy,
      tools: makeTools(cid),
      kb,
      threshold: settings.confidenceThreshold,
    });
  };
  const draftMeta = (d: { usedTools: string[]; kbIds: string[]; confidence: number; reason: string }) => ({
    usedTools: d.usedTools,
    kbIds: d.kbIds,
    confidence: d.confidence,
    reason: d.reason,
  });

  const windowOpen = isWindowOpen(msg.timestamp, nowD);
  let reply: string | null = null;
  let ticketPatch: Record<string, unknown> | null = null;

  if (mediaFailed) {
    reply = MEDIA_FAIL_TEXT;
  } else if (text.trim()) {
    const collecting = ticket.status === 'recopilando';
    let triage: Triage | null = null;
    try {
      const ctx = clientId ? await db.loadClientContext(clientId) : EMPTY_CTX;
      const history = await db.recentHistory(ticket.id);
      const prompt = buildTriagePrompt(ctx, history, text);
      if (deps.shadow) {
        // Privacidad fail-closed: sombra solo para cliente conocido con shadow_ok.
        let shadowOk = false;
        if (clientId) {
          try {
            shadowOk = (await db.loadSettings(clientId)).shadowOk === true;
          } catch {
            shadowOk = false;
          }
        }
        triage = await runWithShadow(ai, shadowOk ? deps.shadow.ai : null, prompt, deps.shadow.record, {
          primaryModel: deps.shadow.primaryModel,
          ticketId: ticket.id,
          track: deps.shadow.track,
        });
      } else {
        triage = await ai.classify(prompt);
      }
    } catch (e) {
      console.error('[support] triage failed:', e instanceof Error ? e.name : 'error');
      triage = null; // un fallo de IA no impide el ticket
    }

    if (triage && !collecting) {
      // Ticket ya cerrado de recopilación: solo consultas/FAQ, sin tocar estado ni acuses.
      if (clientId && triage.intent !== 'reporte' && triage.branch !== 'software') {
        try {
          const decision = await decideReply(clientId, triage, text);
          if (decision.mode === 'auto' && decision.text) {
            reply = decision.text;
          } else if (decision.mode === 'draft' && decision.text) {
            ticketPatch = { draft_reply: decision.text, draft_meta: draftMeta(decision) };
          }
        } catch (e) {
          console.error('[support] responder failed:', e instanceof Error ? e.name : 'error');
        }
      }
    } else if (triage) {
      const asked = ticket.clarifications_asked;
      const action = decideNext(
        { status: ticket.status, clarificationsAsked: asked, lastClientMessageAt: msg.timestamp },
        triage,
        nowD,
      );
      // decideNext no distingue el primer mensaje: el acuse solo si el ticket nació acá.
      reply = action.reply === ACK_TEXT && !created ? null : action.reply;
      ticketPatch = {
        summary: triage.summary,
        branch: triage.branch,
        intent: triage.intent,
        urgency: triage.urgency,
        repo_target: triage.repoTarget,
        structured: triage.structured,
      };

      if (clientId && triage.intent !== 'reporte' && triage.branch !== 'software') {
        try {
          const decision = await decideReply(clientId, triage, text);
          if (decision.mode === 'auto' && decision.text) {
            reply = decision.text;
          } else if (decision.mode === 'draft' && decision.text) {
            ticketPatch.draft_reply = decision.text;
            ticketPatch.draft_meta = draftMeta(decision);
          }
        } catch (e) {
          console.error('[support] responder failed:', e instanceof Error ? e.name : 'error');
        }
      }

      // Solo avanzamos el flujo de aclaraciones si la pregunta realmente va a salir.
      const advanced = action.clarificationsAsked > asked;
      const clarifySent = reply === action.reply && reply === CLARIFY_TEXT && windowOpen;
      if (advanced && !clarifySent) {
        ticketPatch.status = 'recopilando';
        ticketPatch.clarifications_asked = asked;
      } else {
        ticketPatch.status = action.nextStatus;
        ticketPatch.clarifications_asked = action.clarificationsAsked;
      }
    } else if (created) {
      reply = ACK_TEXT;
    }
  } else if (created) {
    reply = ACK_TEXT;
  }

  // Estado persistido antes de enviar.
  if (ticketPatch) {
    try {
      await db.updateTicket(ticket.id, ticketPatch);
    } catch (e) {
      console.error('[support] updateTicket failed:', e instanceof Error ? e.name : 'error');
    }
  }

  if (reply && windowOpen) {
    try {
      const sentMsg = await wa.sendText(msg.from, reply);
      try {
        await db.recordOutbound(ticket.id, sentMsg.waMessageId, reply);
      } catch (e) {
        console.error('[support] recordOutbound failed:', e instanceof Error ? e.name : 'error');
      }
    } catch (e) {
      try {
        await db.appendMessage(msg.waMessageId, {
          processing_error: `send_error: ${e instanceof Error ? e.message : String(e)}`,
        });
      } catch {
        /* best effort */
      }
    }
  }
  return { status: 'processed' };
}
