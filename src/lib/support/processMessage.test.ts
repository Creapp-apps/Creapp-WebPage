import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processIncoming, type SupportDb, type TicketRow } from './processMessage.js';
import { ACK_TEXT } from './ticketFlow.js';
import type { IncomingMessage } from './waWebhook.js';
import type { Triage } from './triage.js';

const NOW = new Date('2026-12-05T12:00:00Z');
const triage: Triage = {
  branch: 'contenido', intent: 'reporte', summary: 's',
  structured: { what: 'x' }, urgency: 'baja', repoTarget: null, missingInfo: [],
};

function setup(opts: { known?: boolean; transcribeThrows?: boolean; createThrows?: boolean; sendThrows?: boolean; countThrows?: boolean; openStatus?: 'nuevo'; tri?: Triage; autoText?: string } = {}) {
  const known = opts.known ?? true;
  const tickets: (TicketRow & Record<string, unknown>)[] = opts.openStatus
    ? [{ id: 't0', client_id: 'c1', status: opts.openStatus, clarifications_asked: 0, last_client_message_at: NOW }]
    : [];
  const patches: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  const messages: Record<string, Record<string, unknown>> = {};
  const sent: string[] = [];
  const calls = { makeTools: 0, decide: 0, released: 0 };
  const db: SupportDb = {
    findNumber: async () => (known ? { client_id: 'c1' } : null),
    insertMessageIfNew: async (m) => (seen.has(m.waMessageId) ? false : (seen.add(m.waMessageId), true)),
    openTicketFor: async () => tickets[0] ?? null,
    createTicket: async (i) => {
      if (opts.createThrows) throw new Error('db down');
      const t = { id: 't1', status: 'recopilando' as const, clarifications_asked: 0, ...i };
      tickets.push(t);
      return t;
    },
    updateTicket: async (_id, p) => void (patches.push(p), Object.assign(tickets[0], p)),
    appendMessage: async (id, p) => void (messages[id] = { ...messages[id], ...p }),
    releaseMessage: async (id) => void (calls.released++, seen.delete(id)),
    recordOutbound: async () => {},
    loadClientContext: async () => ({ clientName: 'C', campaigns: [], recentPieces: [], apps: [] }),
    recentHistory: async () => [],
    countRecentFromPhone: async () => { if (opts.countThrows) throw new Error('count down'); return 1; },
    uploadMedia: async () => {},
    loadSettings: async () => ({ autonomy: 'auto_datos_faq', confidenceThreshold: 0.8, shadowOk: false }),
    loadKb: async () => [],
  };
  const deps = {
    db,
    wa: {
      downloadMedia: async () => ({ data: new Uint8Array([1]), mimeType: 'audio/ogg' }),
      sendText: async (_to: string, b: string) => {
        if (opts.sendThrows) throw new Error('meta 500');
        sent.push(b);
        return { waMessageId: 'o' };
      },
    },
    ai: {
      transcribe: async () => { if (opts.transcribeThrows) throw new Error('boom'); return 'hola'; },
      classify: async () => opts.tri ?? triage,
    },
    responder: { decide: async () => (calls.decide++, { mode: (opts.autoText ? 'auto' : 'none') as 'auto' | 'none', text: opts.autoText ?? null, reason: '', usedTools: [], kbIds: [], confidence: 0 }) },
    makeTools: () => { calls.makeTools++; return {} as never; },
    now: () => NOW,
  };
  return { deps, tickets, messages, sent, calls, patches };
}

const base: IncomingMessage = { waMessageId: 'w1', from: '549111', timestamp: NOW, kind: 'text', text: 'no sale mi reel' };

test('duplicado: un ticket y un envío', async () => {
  const s = setup();
  assert.equal((await processIncoming(base, s.deps)).status, 'processed');
  assert.equal((await processIncoming(base, s.deps)).status, 'duplicate');
  assert.equal(s.tickets.length, 1);
  assert.equal(s.sent.length, 1);
});

test('transcribe falla: ticket creado, processing_error y pedido por texto', async () => {
  const s = setup({ transcribeThrows: true });
  await processIncoming({ ...base, kind: 'audio', text: undefined, mediaId: 'm1' }, s.deps);
  assert.equal(s.tickets.length, 1);
  assert.ok(s.messages.w1.processing_error);
  assert.equal(s.sent.length, 1);
  assert.match(s.sent[0], /texto/);
});

test('ventana cerrada: no envía, el ticket igual se actualiza', async () => {
  const s = setup();
  await processIncoming({ ...base, timestamp: new Date(NOW.getTime() - 25 * 3_600_000) }, s.deps);
  assert.equal(s.sent.length, 0);
  assert.equal(s.tickets[0].summary, 's');
});

test('número desconocido: client_id nulo, acuse genérico, sin tools ni responder', async () => {
  const s = setup({ known: false });
  await processIncoming(base, s.deps);
  assert.equal(s.tickets[0].client_id, null);
  assert.deepEqual(s.sent, [ACK_TEXT]);
  assert.equal(s.calls.makeTools, 0);
  assert.equal(s.calls.decide, 0);
});

test('createTicket falla: libera el mensaje y relanza', async () => {
  const s = setup({ createThrows: true });
  await assert.rejects(processIncoming(base, s.deps), /db down/);
  assert.equal(s.calls.released, 1);
});

test('sendText falla: devuelve processed y el ticket quedó actualizado', async () => {
  const s = setup({ sendThrows: true });
  assert.equal((await processIncoming(base, s.deps)).status, 'processed');
  assert.equal(s.tickets[0].summary, 's');
});

test('countRecentFromPhone falla: libera el mensaje y relanza', async () => {
  const s = setup({ countThrows: true });
  await assert.rejects(processIncoming(base, s.deps), /count down/);
  assert.equal(s.calls.released, 1);
});

const TICKET_COLUMNS = new Set([
  'client_id', 'phone', 'branch', 'status', 'summary', 'structured', 'urgency', 'repo_target', 'intent',
  'clarifications_asked', 'last_client_message_at', 'draft_reply', 'draft_meta', 'updated_at',
]);

test('los patches de ticket solo usan columnas que existen en la migración', async () => {
  const s = setup();
  await processIncoming(base, s.deps);
  const keys = s.patches.flatMap((p) => Object.keys(p));
  assert.ok(keys.includes('intent'));
  for (const k of keys) assert.ok(TICKET_COLUMNS.has(k), `columna inexistente: ${k}`);
});

test('ticket nuevo + consulta_estado: respuesta auto y estado intacto', async () => {
  const s = setup({
    openStatus: 'nuevo',
    tri: { ...triage, intent: 'consulta_estado' },
    autoText: 'Sale el martes.',
  });
  await processIncoming(base, s.deps);
  assert.deepEqual(s.sent, ['Sale el martes.']);
  assert.equal(s.tickets[0].status, 'nuevo');
  assert.equal(s.tickets[0].clarifications_asked, 0);
});
