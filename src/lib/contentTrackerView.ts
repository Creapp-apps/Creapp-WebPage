import type { TrackerCampaign, TrackerClient, TrackerPiece, TrackerPieceStatus } from './contentTrackerTypes';

export const STATUS_LABEL: Record<TrackerPieceStatus, string> = {
  sent: 'Sin revisar',
  approved: 'Aprobada',
  changes_requested: 'Pidió cambios',
};

const RANK: Record<TrackerPieceStatus, number> = { changes_requested: 0, sent: 1, approved: 2 };

const COMMITTED = new Set(['queued', 'containerizing', 'ready', 'publishing', 'published']);

/** Ya está en la cola o publicada: el equipo la dio por buena, no espera revisión. 'error' no cuenta. */
export function isCommitted(p: Pick<TrackerPiece, 'publishStatus'>): boolean {
  return !!p.publishStatus && COMMITTED.has(p.publishStatus);
}

/** Enviada al cliente, sin decisión y todavía sin programar. */
export function awaitsReview(p: TrackerPiece): boolean {
  return p.clientVisible === true && p.status === 'sent' && !isCommitted(p);
}

export function sortPieces(pieces: TrackerPiece[]): TrackerPiece[] {
  return [...pieces].sort((a, b) => RANK[a.status] - RANK[b.status]);
}

/** Clientes con cambios pedidos primero, luego pendientes, al final los todo-aprobado. */
export function sortClientsByUrgency(clients: TrackerClient[]): TrackerClient[] {
  const key = (c: TrackerClient) => (c.counts.changes > 0 ? 0 : c.counts.pending > 0 ? 1 : 2);
  return [...clients].sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name, 'es'));
}

export function relativeTime(iso: string | null, now: number = Date.now()): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.max(0, Math.floor((now - t) / 60000));
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return d === 1 ? 'hace 1 día' : `hace ${d} días`;
  return new Date(t).toLocaleDateString('es-AR');
}

export function plural(n: number, sing: string, plur: string): string {
  return `${n} ${n === 1 ? sing : plur}`;
}

export function summaryText(t: { clients: number; total: number; approved: number; changes: number; pending: number }): string {
  return [
    plural(t.clients, 'cliente', 'clientes'),
    plural(t.total, 'pieza', 'piezas'),
    plural(t.approved, 'aprobada', 'aprobadas'),
    plural(t.changes, 'pidió cambios', 'pidieron cambios'),
    `${t.pending} sin revisar`,
  ].join(' · ');
}

const TYPE_LABEL: Record<string, string> = {
  reel: 'Reel', carousel: 'Carrusel', carrusel: 'Carrusel', story: 'Historia', historia: 'Historia',
};

export function pieceTitle(p: { title: string | null; type: string }): string {
  const t = p.title?.trim();
  return t || TYPE_LABEL[p.type?.toLowerCase()] || 'Sin título';
}

/** Progreso de una campaña: solo piezas enviadas al cliente (los borradores no cuentan). */
export function campaignProgress(campaign: TrackerCampaign): { approved: number; total: number } {
  const sent = campaign.pieces.filter((p) => p.clientVisible);
  return { approved: sent.filter((p) => p.status === 'approved').length, total: sent.length };
}

/** Texto del progreso: separa lo programado o publicado de lo que el cliente aprobó en el portal. */
export function progressLabel(campaign: TrackerCampaign): string {
  const published = campaign.pieces.filter((p) => p.publishStatus === 'published').length;
  const queued = campaign.pieces.filter(isCommitted).length - published;
  const { approved, total } = campaignProgress(campaign);
  if (published + queued === 0) return total ? `${approved}/${total} aprobadas` : '';
  return [
    published > 0 && plural(published, 'publicada', 'publicadas'),
    queued > 0 && plural(queued, 'programada', 'programadas'),
    approved > 0 && `${plural(approved, 'aprobada', 'aprobadas')} por el cliente`,
  ].filter(Boolean).join(' · ');
}

/** Fracción resuelta (0 a 1) para la barra: programadas, publicadas o aprobadas sobre lo que cuenta. */
export function progressRatio(campaign: TrackerCampaign): number {
  const counted = campaign.pieces.filter((p) => p.clientVisible || isCommitted(p));
  const done = counted.filter((p) => isCommitted(p) || p.status === 'approved').length;
  return counted.length ? done / counted.length : 0;
}

/**
 * Requiere atención del equipo: el cliente pidió cambios (sin re-envío posterior; el mapper
 * resetea a 'sent' al re-enviar) o dejó un mensaje en el hilo que nadie del equipo respondió.
 */
export function needsAttention(piece: TrackerPiece): boolean {
  return piece.clientVisible === true && (piece.status === 'changes_requested' || piece.awaitingReply === true);
}

/** Piezas que requieren atención, de todas las campañas, más antiguas primero (llevan más tiempo esperando). */
export function attentionPieces(clients: TrackerClient[]): { clientName: string; campaignTitle: string | null; piece: TrackerPiece }[] {
  const out: { clientName: string; campaignTitle: string | null; piece: TrackerPiece }[] = [];
  for (const c of clients) for (const k of c.campaigns) for (const piece of k.pieces) {
    if (!k.live && needsAttention(piece)) out.push({ clientName: c.name, campaignTitle: k.title, piece });
  }
  const at = (p: TrackerPiece) => new Date(p.pendingClientMessageAt ?? p.lastDecisionAt ?? 0).getTime();
  return out.sort((a, b) => at(a.piece) - at(b.piece));
}

/** 'YYYY-MM' o 'YYYY-MM-DD' => 'Noviembre 2026' (es-AR). Para el título de campañas en vivo. */
export function monthLabel(month: string | null): string {
  if (!month) return 'Campaña en vivo';
  const [y, m] = month.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return 'Campaña en vivo';
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Cuántas piezas en vivo ya están publicadas (para el progreso del grupo en vivo). */
export function livePublishedCount(campaign: TrackerCampaign): { published: number; total: number } {
  return { published: campaign.pieces.filter((p) => p.publishStatus === 'published').length, total: campaign.pieces.length };
}

/** Formatea el tiempo restante para el countdown en tiempo real (badge de pieza programada). */
export function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'ahora';
  const s = Math.floor(msRemaining / 1000);
  if (s < 60) return `en ${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `en ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `en ${h} h ${m % 60} min`;
  const d = Math.floor(h / 24);
  return `en ${d} d ${h % 24} h`;
}

/** Campañas con alguna pieza en atención primero; el resto conserva su orden. */
export function sortCampaignsByAttention(campaigns: TrackerCampaign[]): TrackerCampaign[] {
  const key = (k: TrackerCampaign) => (k.pieces.some(needsAttention) ? 0 : 1);
  return [...campaigns].sort((a, b) => key(a) - key(b));
}

/** Campaña abierta más relevante de un cliente: en vivo primero, luego la de mes más reciente. null si no hay. */
export function pickActiveCampaign(client: TrackerClient): TrackerCampaign | null {
  const open = client.campaigns.filter((k) => k.live === true || k.status === 'active');
  if (open.length === 0) return null;
  return [...open].sort((a, b) => {
    if ((b.live ? 1 : 0) !== (a.live ? 1 : 0)) return (b.live ? 1 : 0) - (a.live ? 1 : 0);
    return (b.month ?? '').localeCompare(a.month ?? '');
  })[0];
}
