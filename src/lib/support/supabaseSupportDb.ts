import type { IncomingMessage } from './waWebhook.js';
import type { ClientContext } from './triage.js';
import type { TicketStatus } from './ticketFlow.js';
import type { Autonomy, KbEntry } from './responder.js';
import { DuplicateOpenTicketError, type SupportDb, type TicketRow } from './processMessage.js';

const OPEN = ['recopilando', 'nuevo', 'en_curso'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'support-media';

type Sb = { from: (t: string) => any; storage?: { from: (b: string) => any } };

const isUnique = (e: any) => e?.code === '23505';

function toTicket(r: any): TicketRow {
  return {
    id: r.id,
    client_id: r.client_id ?? null,
    status: r.status as TicketStatus,
    clarifications_asked: r.clarifications_asked ?? 0,
    last_client_message_at: new Date(r.last_client_message_at ?? r.created_at ?? Date.now()),
  };
}

export function createSupabaseSupportDb(supabase: Sb): SupportDb {
  return {
    async findNumber(phone) {
      const { data, error } = await supabase.from('support_numbers').select('client_id').eq('phone', phone).maybeSingle();
      if (error) throw error;
      return data ? { client_id: data.client_id ?? null } : null;
    },

    async insertMessageIfNew(msg: IncomingMessage) {
      // ticket_id queda nulo hasta appendMessage (migración 20261205135000).
      const { error } = await supabase.from('support_messages').insert({
        wa_message_id: msg.waMessageId,
        direction: 'in',
        phone: msg.from,
        kind: msg.kind,
        body: msg.text ?? null,
      });
      if (!error) return true;
      if (isUnique(error)) return false;
      throw error;
    },

    async openTicketFor(phone) {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, client_id, status, clarifications_asked, last_client_message_at, created_at')
        .eq('phone', phone)
        .in('status', OPEN)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0] ? toTicket(data[0]) : null;
    },

    async createTicket(input) {
      const { data, error } = await supabase
        .from('support_tickets')
        .insert({
          client_id: input.client_id,
          phone: input.phone,
          last_client_message_at: input.last_client_message_at.toISOString(),
        })
        .select('id, client_id, status, clarifications_asked, last_client_message_at, created_at')
        .single();
      if (isUnique(error)) throw new DuplicateOpenTicketError();
      if (error) throw error;
      return toTicket(data);
    },

    async updateTicket(id, patch) {
      const p: Record<string, unknown> = { ...patch };
      if (p.last_client_message_at instanceof Date) p.last_client_message_at = p.last_client_message_at.toISOString();
      const { error } = await supabase.from('support_tickets').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },

    async appendMessage(waMessageId, patch) {
      const { error } = await supabase.from('support_messages').update(patch).eq('wa_message_id', waMessageId);
      if (error) throw error;
    },

    async releaseMessage(waMessageId) {
      const { error } = await supabase.from('support_messages').delete().eq('wa_message_id', waMessageId);
      if (error) throw error;
    },

    async recordOutbound(ticketId, waMessageId, body) {
      const { error } = await supabase
        .from('support_messages')
        .insert({ ticket_id: ticketId, wa_message_id: waMessageId, direction: 'out', kind: 'text', body });
      if (error) throw error;
    },

    async loadClientContext(clientId): Promise<ClientContext> {
      const [c, camps, jobs] = await Promise.all([
        supabase.from('clients').select('name').eq('id', clientId).maybeSingle(),
        supabase.from('content_campaigns').select('title, month, status').eq('client_id', clientId),
        supabase
          .from('content_jobs')
          .select('title, status, created_at')
          .eq('client_id', clientId)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);
      return {
        clientName: c.data?.name ?? 'cliente',
        campaigns: (camps.data ?? []).map((r: any) => [r.title, r.month, r.status].filter(Boolean).join(' · ')),
        recentPieces: (jobs.data ?? []).map((r: any) => [r.title, r.status].filter(Boolean).join(' · ')),
        apps: [], // no hay tabla de apps contratadas por cliente en el esquema actual
      };
    },

    async recentHistory(ticketId) {
      const { data, error } = await supabase
        .from('support_messages')
        .select('direction, body, transcript, created_at')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? [])
        .reverse()
        .map((r: any) => `${r.direction === 'out' ? 'Soporte' : 'Cliente'}: ${r.transcript ?? r.body ?? ''}`.trim())
        .filter((s: string) => s.length > 9);
    },

    async countRecentFromPhone(phone, sinceMs) {
      const { count, error } = await supabase
        .from('support_messages')
        .select('id', { count: 'exact', head: true })
        .eq('phone', phone)
        .eq('direction', 'in')
        .gte('created_at', new Date(sinceMs).toISOString());
      if (error) throw error;
      return count ?? 0;
    },

    async uploadMedia(path, data, mime) {
      if (!supabase.storage) throw new Error('storage no disponible');
      const { error } = await supabase.storage.from(BUCKET).upload(path, data, { contentType: mime, upsert: true });
      if (error) throw error;
    },

    async loadSettings(clientId) {
      const { data, error } = await supabase
        .from('support_client_settings')
        .select('autonomy, confidence_threshold, shadow_ok')
        .eq('client_id', clientId)
        .maybeSingle();
      if (error) throw error;
      return {
        autonomy: (data?.autonomy ?? 'auto_datos_faq') as Autonomy,
        confidenceThreshold: data ? Number(data.confidence_threshold) : 0.8,
        shadowOk: data?.shadow_ok ?? false,
      };
    },

    async recordAiRun(run) {
      try {
        await supabase.from('support_ai_runs').insert({
          ticket_id: run.ticketId && UUID_RE.test(run.ticketId) ? run.ticketId : null,
          message_id: run.messageId && UUID_RE.test(run.messageId) ? run.messageId : null,
          model: run.model,
          role: run.role,
          output: run.output,
          latency_ms: run.latencyMs,
          input_tokens: run.inputTokens,
          output_tokens: run.outputTokens,
          ok: run.ok,
          error: run.error,
        });
      } catch {
        /* best effort */
      }
    },

    async loadKb(clientId): Promise<KbEntry[]> {
      if (!UUID_RE.test(clientId)) return [];
      const { data, error } = await supabase
        .from('support_kb')
        .select('id, question, answer, active, client_id')
        .eq('active', true)
        .or(`client_id.eq.${clientId},client_id.is.null`);
      if (error) throw error;
      return (data ?? []).map((r: any) => ({ id: r.id, question: r.question, answer: r.answer, active: r.active }));
    },
  };
}
