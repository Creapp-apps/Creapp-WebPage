import { getSupabase } from './supabaseClient';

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
