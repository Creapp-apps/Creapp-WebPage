import type { CalendarPiece } from './calendarTypes';
import type { TrackerPiece } from './contentTrackerTypes';
import { toLocalDayKey } from './calendarMapper';

export interface PulsePiece { jobIdMotor: string; date: Date; type: string }

export interface CampaignPulse {
  phase: 'empty' | 'upcoming' | 'running' | 'finished';
  day: number;
  totalDays: number;
  daysToStart: number;
  published: number;
  total: number;
  next: PulsePiece | null;
  lastPublished: PulsePiece | null;
  stuck: PulsePiece[];
  errors: { jobIdMotor: string; title: string | null; message: string | null }[];
}

const STUCK_MS = 30 * 60_000;
const DAY_MS = 86_400_000;

const dayNum = (d: Date): number => {
  const [y, m, dd] = toLocalDayKey(d.toISOString()).split('-').map(Number);
  return Date.UTC(y, m - 1, dd) / DAY_MS;
};

/** Pulso de una campaña a partir de lo programado en Supabase: avance, próxima pieza y problemas. */
export function campaignPulse(pieces: CalendarPiece[], tracker: TrackerPiece[], now: Date): CampaignPulse {
  const dated = pieces
    .filter((p): p is CalendarPiece & { date: Date } => p.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const toPulse = (p: CalendarPiece & { date: Date }): PulsePiece => ({ jobIdMotor: p.jobIdMotor, date: p.date, type: p.type });

  const errors = tracker
    .filter((t) => t.publishStatus === 'error')
    .map((t) => ({ jobIdMotor: t.jobIdMotor, title: t.title, message: t.publishErrorMessage }));

  const base: CampaignPulse = {
    phase: 'empty', day: 0, totalDays: 0, daysToStart: 0, published: 0, total: dated.length,
    next: null, lastPublished: null, stuck: [], errors,
  };
  if (dated.length === 0) return base;

  const first = dayNum(dated[0].date);
  const last = dayNum(dated[dated.length - 1].date);
  const today = dayNum(now);
  const totalDays = last - first + 1;

  let phase: CampaignPulse['phase'] = 'running';
  let day = today - first + 1;
  let daysToStart = 0;
  if (today < first) { phase = 'upcoming'; daysToStart = first - today; day = 0; }
  else if (today > last) { phase = 'finished'; day = totalDays; }

  const published = dated.filter((p) => p.published);
  const pending = dated.filter((p) => !p.published);
  const nextPiece = pending.find((p) => p.date.getTime() >= now.getTime());

  return {
    ...base,
    phase, day, totalDays, daysToStart,
    published: published.length,
    next: nextPiece ? toPulse(nextPiece) : null,
    lastPublished: published.length ? toPulse(published[published.length - 1]) : null,
    stuck: pending.filter((p) => p.date.getTime() < now.getTime() - STUCK_MS).map(toPulse),
  };
}
