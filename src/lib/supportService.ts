import { getSupabase } from './supabaseClient';
import { aggregateDuel, type DuelStat } from './support/duelStats';
import type { Autonomy } from './support/responder';

export type TicketBranch = 'contenido' | 'software' | 'comercial' | 'ambiguo';
export type TicketStatus = 'recopilando' | 'nuevo' | 'en_curso' | 'resuelto' | 'incompleto';
export type TicketUrgency = 'baja' | 'media' | 'alta';

export const BRANCH_LABEL: Record<TicketBranch, string> = {
  contenido: 'Contenido', software: 'Software', comercial: 'Comercial', ambiguo: 'Ambiguo',
};
export const STATUS_LABEL: Record<TicketStatus, string> = {
  recopilando: 'Recopilando', nuevo: 'Nuevo', en_curso: 'En curso', resuelto: 'Resuelto', incompleto: 'Incompleto',
};
export const URGENCY_LABEL: Record<TicketUrgency, string> = { baja: 'Baja', media: 'Media', alta: 'Alta' };
const URGENCY_RANK: Record<string, number> = { alta: 0, media: 1, baja: 2 };

export type Structured = { what?: string; where?: string; expected?: string; steps?: string[] };

export type RawTicket = {
  id: string;
  client_id: string | null;
  phone: string;
  branch: TicketBranch | null;
  status: TicketStatus;
  summary: string | null;
  structured: Structured | null;
  urgency: TicketUrgency | null;
  repo_target: 'motor' | 'portal' | 'app_cliente' | null;
  created_at: string;
  clients?: { name: string | null } | null;
};

export type TicketRow = {
  id: string;
  phone: string;
  clientName: string;
  hasClient: boolean;
  branch: TicketBranch | null;
  branchLabel: string;
  status: TicketStatus;
  statusLabel: string;
  urgency: TicketUrgency | null;
  urgencyLabel: string;
  summary: string;
  structured: Structured;
  repoTarget: RawTicket['repo_target'];
  createdAt: string;
};

export type TicketMessage = {
  id: string;
  direction: 'in' | 'out';
  kind: 'text' | 'audio' | 'image' | 'video' | 'document';
  body: string | null;
  mediaPath: string | null;
  transcript: string | null;
  processingError: string | null;
  createdAt: string;
};

export type TicketDetail = { ticket: TicketRow; messages: TicketMessage[] };
export type TicketFilter = { branch?: TicketBranch | 'all'; status?: TicketStatus | 'all' };

export function mapTicket(r: RawTicket): TicketRow {
  const name = r.clients?.name?.trim();
  return {
    id: r.id,
    phone: r.phone,
    clientName: name || 'Sin cliente asignado',
    hasClient: !!name,
    branch: r.branch,
    branchLabel: r.branch ? BRANCH_LABEL[r.branch] : 'Sin clasificar',
    status: r.status,
    statusLabel: STATUS_LABEL[r.status] ?? r.status,
    urgency: r.urgency,
    urgencyLabel: r.urgency ? URGENCY_LABEL[r.urgency] : 'Sin urgencia',
    summary: r.summary?.trim() || 'Sin resumen',
    structured: r.structured ?? {},
    repoTarget: r.repo_target,
    createdAt: r.created_at,
  };
}

/** Urgencia alta primero; dentro de la misma urgencia, el más reciente primero. */
export function sortTickets(rows: TicketRow[]): TicketRow[] {
  return [...rows].sort((a, b) => {
    const ua = URGENCY_RANK[a.urgency ?? ''] ?? 3;
    const ub = URGENCY_RANK[b.urgency ?? ''] ?? 3;
    if (ua !== ub) return ua - ub;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

const TICKET_COLS =
  'id, client_id, phone, branch, status, summary, structured, urgency, repo_target, created_at, clients(name)';

export async function listTickets(filter: TicketFilter = {}): Promise<TicketRow[]> {
  let q = getSupabase().from('support_tickets').select(TICKET_COLS).order('created_at', { ascending: false }).limit(300);
  if (filter.branch && filter.branch !== 'all') q = q.eq('branch', filter.branch);
  if (filter.status && filter.status !== 'all') q = q.eq('status', filter.status);
  const { data, error } = await q;
  if (error) throw error;
  return sortTickets(((data ?? []) as unknown as RawTicket[]).map(mapTicket));
}

export async function getTicket(id: string): Promise<TicketDetail> {
  const sb = getSupabase();
  const t = await sb.from('support_tickets').select(TICKET_COLS).eq('id', id).single();
  if (t.error) throw t.error;
  const m = await sb
    .from('support_messages')
    .select('id, direction, kind, body, media_path, transcript, processing_error, created_at')
    .eq('ticket_id', id)
    .order('created_at', { ascending: true });
  if (m.error) throw m.error;
  const messages = ((m.data ?? []) as Array<Record<string, any>>).map((r) => ({
    id: r.id,
    direction: r.direction,
    kind: r.kind,
    body: r.body,
    mediaPath: r.media_path,
    transcript: r.transcript,
    processingError: r.processing_error,
    createdAt: r.created_at,
  })) as TicketMessage[];
  return { ticket: mapTicket(t.data as unknown as RawTicket), messages };
}

export async function setTicketStatus(id: string, status: TicketStatus): Promise<void> {
  const { error } = await getSupabase()
    .from('support_tickets')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function countNewTickets(): Promise<number> {
  const { count, error } = await getSupabase()
    .from('support_tickets')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'nuevo');
  if (error) throw error;
  return count ?? 0;
}

/** Realtime sobre support_tickets. Devuelve cleanup. */
export function subscribeTickets(onChange: () => void): () => void {
  const sb = getSupabase();
  const channel = sb
    .channel(`support-tickets-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, () => onChange())
    .subscribe();
  return () => { void sb.removeChannel(channel); };
}

/** URL firmada (1 h) del bucket privado support-media. */
export async function mediaSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await getSupabase().storage.from('support-media').createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------------------
// Números vinculados (support_numbers)
// ---------------------------------------------------------------------------
export type SupportNumber = { phone: string; clientId: string | null; clientName: string; label: string | null };
export type ClientLite = { id: string; name: string };

/** WhatsApp manda `from` solo con dígitos y código de país. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export async function listClientsLite(): Promise<ClientLite[]> {
  const { data, error } = await getSupabase().from('clients').select('id, name').order('name', { ascending: true }).limit(1000);
  if (error) throw error;
  return ((data ?? []) as { id: string; name: string }[]).map((c) => ({ id: c.id, name: c.name }));
}

export async function listNumbers(): Promise<SupportNumber[]> {
  const { data, error } = await getSupabase()
    .from('support_numbers')
    .select('phone, client_id, label, clients(name)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as { phone: string; client_id: string | null; label: string | null; clients: { name: string } | { name: string }[] | null }[]).map((r) => {
    const c = Array.isArray(r.clients) ? r.clients[0] : r.clients;
    return { phone: r.phone, clientId: r.client_id, clientName: c?.name ?? 'Sin cliente', label: r.label };
  });
}

export async function addNumber(input: { phone: string; clientId: string; label?: string }): Promise<void> {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new Error('El teléfono debe tener entre 8 y 15 dígitos, con código de país.');
  const { error } = await getSupabase().from('support_numbers').upsert(
    { phone, client_id: input.clientId, label: input.label?.trim() || null },
    { onConflict: 'phone' },
  );
  if (error) throw error;
}

export async function removeNumber(phone: string): Promise<void> {
  const { error } = await getSupabase().from('support_numbers').delete().eq('phone', phone);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Borradores, duelo de modelos y autonomía por cliente
// ---------------------------------------------------------------------------

export type { DuelStat, Autonomy };
export type DraftMeta = { usedTools?: string[]; kbIds?: string[]; confidence?: number; reason?: string };
export type DraftRow = {
  ticketId: string;
  clientName: string;
  phone: string;
  summary: string;
  draftReply: string;
  meta: DraftMeta;
  lastClientMessageAt: string;
};

export async function listDrafts(): Promise<DraftRow[]> {
  const { data, error } = await getSupabase()
    .from('support_tickets')
    .select('id, phone, summary, draft_reply, draft_meta, last_client_message_at, clients(name)')
    .not('draft_reply', 'is', null)
    .order('last_client_message_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return ((data ?? []) as unknown as Array<Record<string, any>>).map((r) => {
    const c = Array.isArray(r.clients) ? r.clients[0] : r.clients;
    return {
      ticketId: r.id,
      clientName: c?.name?.trim() || 'Sin cliente asignado',
      phone: r.phone,
      summary: r.summary?.trim() || 'Sin resumen',
      draftReply: r.draft_reply,
      meta: (r.draft_meta ?? {}) as DraftMeta,
      lastClientMessageAt: r.last_client_message_at,
    };
  });
}

export async function countDrafts(): Promise<number> {
  const { count, error } = await getSupabase()
    .from('support_tickets')
    .select('id', { count: 'exact', head: true })
    .not('draft_reply', 'is', null);
  if (error) throw error;
  return count ?? 0;
}

async function callDraftEndpoint(payload: Record<string, unknown>): Promise<any> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sin sesión activa');
  const res = await fetch('/api/support/approve-draft', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || 'No se pudo completar la acción');
  return json;
}

export async function approveDraft(ticketId: string, editedText?: string): Promise<{ sent: boolean; reason?: 'window_closed' | 'not_draft' }> {
  return callDraftEndpoint({ ticketId, editedText });
}

export async function discardDraft(ticketId: string): Promise<void> {
  await callDraftEndpoint({ ticketId, action: 'discard' });
}

export async function getDuelStats(): Promise<DuelStat[]> {
  const { data, error } = await getSupabase()
    .from('support_ai_runs')
    .select('model, ok, latency_ms, input_tokens, output_tokens')
    .order('created_at', { ascending: false })
    .limit(5000);
  if (error) throw error;
  return aggregateDuel((data ?? []) as any[]);
}

export type ClientAutonomy = { autonomy: Autonomy; confidenceThreshold: number; shadowOk: boolean };
const DEFAULT_AUTONOMY: ClientAutonomy = { autonomy: 'auto_datos_faq', confidenceThreshold: 0.8, shadowOk: false };

export async function getClientAutonomy(clientId: string): Promise<ClientAutonomy> {
  const { data, error } = await getSupabase()
    .from('support_client_settings')
    .select('autonomy, confidence_threshold, shadow_ok')
    .eq('client_id', clientId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_AUTONOMY;
  return { autonomy: data.autonomy, confidenceThreshold: Number(data.confidence_threshold), shadowOk: !!data.shadow_ok };
}

export async function setClientAutonomy(
  clientId: string,
  autonomy: Autonomy,
  threshold?: number,
  shadowOk?: boolean,
): Promise<void> {
  const row: Record<string, unknown> = { client_id: clientId, autonomy };
  if (threshold !== undefined) row.confidence_threshold = threshold;
  if (shadowOk !== undefined) row.shadow_ok = shadowOk;
  const { error } = await getSupabase().from('support_client_settings').upsert(row, { onConflict: 'client_id' });
  if (error) throw error;
}
