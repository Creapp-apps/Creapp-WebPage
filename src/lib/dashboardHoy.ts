import type { LaunchPiece } from './launchesTypes';
import type { TrackerClient } from './contentTrackerTypes';
import type { CronState } from './launchesView';
import { campaignProgress, monthLabel } from './contentTrackerView';

export type Semaforo = 'red' | 'yellow' | 'green' | 'gray';

export interface NextPublication {
  pieceTitle: string;
  platform: string | null;
  scheduledAt: string;
}

export interface ClientHealth {
  slug: string;
  name: string;
  logoUrl: string | null;
  semaforo: Semaforo;
  motivos: string[];
  /** Pestaña donde vive el problema principal (null si no hay nada que revisar). */
  focusTab: 'launches' | 'content_campaigns' | null;
  next: NextPublication | null;
  campaignTitle: string | null;
  progress: { approved: number; total: number } | null;
}

/** Horas por debajo de las cuales una publicación sin portada o caption pasa a amarillo. */
export const IMMINENT_H = 24;

const NON_TERMINAL = new Set(['queued', 'containerizing', 'ready', 'publishing']);
const ORDER: Record<Semaforo, number> = { red: 0, yellow: 1, green: 2, gray: 3 };
const ms = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : NaN);
const prettyJobId = (id: string): string => id.replace(/[_-]+/g, ' ').trim();
// Titulo: content_jobs.title > primera linea del caption > id del job legible. Nunca "sin titulo".
const titleOf = (p: LaunchPiece): string => {
  const t = p.title?.trim();
  if (t) return t;
  const cap = p.caption?.trim().split('\n')[0]?.trim();
  if (cap) return cap.length > 60 ? `${cap.slice(0, 57)}...` : cap;
  return prettyJobId(p.jobId) || 'Pieza';
};
// Las historias de IG no llevan portada ni caption de autor (tapa = frame 0, la API ignora el caption).
const isStory = (p: LaunchPiece): boolean => p.platform === 'instagram_story' || p.type === 'story';

export function buildClientHealth(input: {
  pieces: LaunchPiece[];
  clients: TrackerClient[];
  cronState: CronState;
  now: Date;
}): ClientHealth[] {
  const { pieces, clients, cronState, now } = input;
  const bySlug = new Map<string, TrackerClient>(clients.map((c) => [c.slug, c]));
  const piecesBySlug = new Map<string, LaunchPiece[]>();
  for (const p of pieces) {
    const list = piecesBySlug.get(p.clientId) ?? [];
    list.push(p);
    piecesBySlug.set(p.clientId, list);
  }
  const slugs = new Set<string>([...bySlug.keys(), ...piecesBySlug.keys()]);
  const cronBroken = cronState === 'down' || cronState === 'error';

  const out: ClientHealth[] = [];
  for (const slug of slugs) {
    const tc = bySlug.get(slug) ?? null;
    const ps = piecesBySlug.get(slug) ?? [];
    const upcoming = ps
      .filter((p) => NON_TERMINAL.has(p.status) && !Number.isNaN(ms(p.scheduledAt)))
      .sort((a, b) => ms(a.scheduledAt) - ms(b.scheduledAt));
    const next = upcoming[0];
    const activeCamps = tc?.campaigns.filter((c) => c.status === 'active') ?? [];
    // La campaña con mas piezas es la vigente (una campaña vieja de 1 pieza no tapa a la actual).
    const campaign = [...activeCamps].sort((a, b) => b.pieces.length - a.pieces.length)[0] ?? null;

    const red: string[] = [];
    for (const p of ps) {
      if (p.status === 'error') red.push(`${titleOf(p)}: ${p.errorMessage?.trim() || 'error sin detalle'}`);
      else if (p.stuck) red.push(`${titleOf(p)}: trabada en la cola`);
    }
    const hasScheduled = ps.some((p) => NON_TERMINAL.has(p.status));
    if (cronBroken && hasScheduled) red.push('El cron de publicación está caído: las piezas no van a salir');

    const yellow: string[] = [];
    let yellowTab: 'launches' | 'content_campaigns' = 'content_campaigns';
    if (tc && tc.counts.changes > 0) yellow.push(`${tc.counts.changes} ${tc.counts.changes === 1 ? 'pidió cambios' : 'pidieron cambios'}`);
    if (tc && tc.counts.pending > 0) yellow.push(`${tc.counts.pending} sin revisar`);
    for (const p of upcoming) {
      const hoursLeft = (ms(p.scheduledAt) - now.getTime()) / 3600000;
      if (!isStory(p) && hoursLeft <= IMMINENT_H && (!p.coverUrl || !p.caption?.trim())) {
        if (!yellow.length) yellowTab = 'launches';
        yellow.push(`${titleOf(p)}: sale en menos de ${IMMINENT_H} h sin ${!p.coverUrl ? 'portada' : 'caption'}`);
      }
    }

    const active = !!campaign || hasScheduled;
    const semaforo: Semaforo = red.length ? 'red' : yellow.length ? 'yellow' : active ? 'green' : 'gray';
    out.push({
      slug,
      name: tc?.name ?? ps[0]?.clientName ?? slug,
      logoUrl: tc?.logoUrl ?? null,
      semaforo,
      motivos: [...red, ...yellow],
      focusTab: red.length ? 'launches' : yellow.length ? yellowTab : null,
      next: next ? { pieceTitle: titleOf(next), platform: next.platform, scheduledAt: next.scheduledAt as string } : null,
      campaignTitle: campaign ? (campaign.title?.trim() || (campaign.live ? monthLabel(campaign.month) : prettyJobId(campaign.slug))) : null,
      progress: campaign ? campaignProgress(campaign) : null,
    });
  }

  return out.sort((a, b) => {
    if (ORDER[a.semaforo] !== ORDER[b.semaforo]) return ORDER[a.semaforo] - ORDER[b.semaforo];
    const ta = a.next ? ms(a.next.scheduledAt) : Infinity;
    const tb = b.next ? ms(b.next.scheduledAt) : Infinity;
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.name.localeCompare(b.name, 'es');
  });
}

export function nextAgencyPublication(list: ClientHealth[]): (NextPublication & { clientName: string }) | null {
  let best: (NextPublication & { clientName: string }) | null = null;
  for (const h of list) {
    if (!h.next) continue;
    if (!best || ms(h.next.scheduledAt) < ms(best.scheduledAt)) best = { ...h.next, clientName: h.name };
  }
  return best;
}

export function formatCountdown(iso: string, now: Date): string {
  const diffMin = Math.round((ms(iso) - now.getTime()) / 60000);
  if (diffMin < 0) return `atrasada ${Math.abs(diffMin)} min`;
  if (diffMin < 60) return `en ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `en ${h} h ${diffMin % 60} min`;
  const d = Math.floor(h / 24);
  return `en ${d} ${d === 1 ? 'día' : 'días'}`;
}

const dayKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Lote de la próxima jornada de publicación de TODA la agencia: todas las piezas
 * pendientes (de cualquier cliente o campaña) que salen el mismo día calendario que la
 * más cercana. Si hoy hay 2 piezas de 2 clientes, devuelve las 2, ordenadas por hora.
 */
export function nextAgencyBatch(pieces: LaunchPiece[]): LaunchPiece[] {
  const pending = pieces
    .filter((p) => NON_TERMINAL.has(p.status) && !Number.isNaN(ms(p.scheduledAt)))
    .sort((a, b) => ms(a.scheduledAt) - ms(b.scheduledAt));
  if (!pending.length) return [];
  const key = dayKey(new Date(pending[0].scheduledAt as string));
  return pending.filter((p) => dayKey(new Date(p.scheduledAt as string)) === key);
}
