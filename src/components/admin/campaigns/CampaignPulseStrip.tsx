import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock } from 'lucide-react';
import { campaignPulse } from '@/lib/campaignPulse';
import type { CalendarPiece } from '@/lib/calendarTypes';
import type { TrackerPiece } from '@/lib/contentTrackerTypes';
import { formatCountdown } from '@/lib/contentTrackerView';

const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };
const TZ = 'America/Argentina/Buenos_Aires';
const whenLabel = (d: Date): string =>
  new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d);

interface Props { pieces: CalendarPiece[]; tracker: TrackerPiece[] }

const card = 'rounded-2xl bg-[#0e0e12] border border-white/5 p-4 space-y-2 min-w-0';

/** Franja de seguimiento en vivo de una campaña: avance, próxima pieza y atención. Solo datos de Supabase. */
export const CampaignPulseStrip: React.FC<Props> = ({ pieces, tracker }) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const p = useMemo(() => campaignPulse(pieces, tracker, now), [pieces, tracker, now]);
  if (p.phase === 'empty') return null;

  const titleOf = (id: string): string => tracker.find((t) => t.jobIdMotor === id)?.title ?? id;
  const avance =
    p.phase === 'upcoming' ? `Empieza en ${p.daysToStart} ${p.daysToStart === 1 ? 'día' : 'días'}`
    : p.phase === 'finished' ? 'Finalizada'
    : `Día ${p.day} de ${p.totalDays}`;
  const issues = p.errors.length + p.stuck.length;

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className={card}>
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wide text-zinc-500"><CalendarClock size={13} /> Avance</div>
        <div className="text-lg font-bold text-white">{avance}</div>
        <div className="flex items-center gap-3">
          <div className="h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${p.total ? (p.published / p.total) * 100 : 0}%` }} />
          </div>
          <span className="text-[11px] text-zinc-400 shrink-0">{p.published}/{p.total} publicadas</span>
        </div>
      </div>

      <div className={card}>
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wide text-zinc-500"><Clock size={13} /> Próxima pieza</div>
        {p.next ? (
          <>
            <div className="text-sm font-semibold text-white truncate">{TYPE_LABEL[p.next.type] ?? p.next.type} · {titleOf(p.next.jobIdMotor)}</div>
            <div className="text-xs text-zinc-400 capitalize">{whenLabel(p.next.date)}</div>
            <div className="text-xs font-semibold text-indigo-300">{formatCountdown(p.next.date.getTime() - now.getTime())}</div>
          </>
        ) : (
          <div className="text-sm text-emerald-400 font-semibold">Campaña completa</div>
        )}
      </div>

      <div className={card}>
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wide text-zinc-500">
          {issues ? <AlertTriangle size={13} className="text-rose-400" /> : <CheckCircle2 size={13} className="text-emerald-400" />} Atención
        </div>
        {issues === 0 ? (
          <div className="text-sm text-emerald-400 font-semibold">Todo en orden</div>
        ) : (
          <ul className="space-y-1 text-xs">
            {p.errors.map((e) => (
              <li key={`e-${e.jobIdMotor}`} className="text-rose-300 truncate">Error: {e.title ?? e.jobIdMotor}{e.message ? ` — ${e.message}` : ''}</li>
            ))}
            {p.stuck.map((s) => (
              <li key={`s-${s.jobIdMotor}`} className="text-amber-300 truncate">Demorada: {titleOf(s.jobIdMotor)}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default CampaignPulseStrip;
