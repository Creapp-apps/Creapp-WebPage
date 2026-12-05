import React from 'react';
import type { ClientHealth, Semaforo } from '@/lib/dashboardHoy';
import { formatCountdown } from '@/lib/dashboardHoy';

const DOT: Record<Semaforo, string> = {
  red: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.7)]',
  yellow: 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.5)]',
  green: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)]',
  gray: 'bg-zinc-600',
};
const FRAME: Record<Semaforo, string> = {
  red: 'border-rose-500/40 bg-rose-950/20',
  yellow: 'border-amber-500/25 bg-[#0e0e12]/80',
  green: 'border-white/5 bg-[#0e0e12]/80',
  gray: 'border-white/5 bg-[#0e0e12]/50',
};
const LABEL: Record<Semaforo, string> = { red: 'Con error', yellow: 'Revisar', green: 'En orden', gray: 'Sin actividad' };
const MAX_MOTIVOS = 2;

const whenLabel = (iso: string, now: Date): string => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const sameDay = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getTime() + 86400000).toDateString() === d.toDateString();
  const day = sameDay ? 'hoy' : tomorrow ? 'mañana' : d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} ${time}`;
};

export const ClientHealthChip: React.FC<{ health: ClientHealth; now: Date; onSelect?: (h: ClientHealth) => void }> = ({ health, now, onSelect }) => {
  const actionable = !!onSelect && !!health.focusTab && (health.semaforo === 'red' || health.semaforo === 'yellow');
  const shown = health.motivos.slice(0, MAX_MOTIVOS);
  const extra = health.motivos.length - shown.length;
  return (
    <div
      role={actionable ? 'button' : undefined}
      tabIndex={actionable ? 0 : undefined}
      title={actionable ? 'Ir al problema' : undefined}
      onClick={actionable ? () => onSelect!(health) : undefined}
      onKeyDown={actionable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect!(health); } } : undefined}
      className={`rounded-2xl border p-3.5 sm:p-4 ${FRAME[health.semaforo]} ${
        actionable ? `cursor-pointer hover:brightness-125 ${health.semaforo === 'red' ? 'health-breathe-red' : 'health-breathe-amber'}` : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${DOT[health.semaforo]}`} aria-hidden />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{health.name}</div>
            <div className="text-[11px] text-zinc-400 truncate">
              {health.campaignTitle ? `Campaña ${health.campaignTitle}` : 'Sin campaña activa'}
              {health.progress && health.progress.total > 0 ? ` · ${health.progress.approved}/${health.progress.total} aprobadas` : ''}
            </div>
          </div>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wide text-zinc-500 shrink-0">{LABEL[health.semaforo]}</span>
      </div>

      <div className="mt-2.5 text-xs text-zinc-300">
        {health.next ? (
          <>
            <span className="text-zinc-500">Próxima: </span>
            <strong className="text-white">{whenLabel(health.next.scheduledAt, now)}</strong>
            <span className="text-purple-300 font-mono text-[11px]"> · {formatCountdown(health.next.scheduledAt, now)}</span>
            <div className="text-[11px] text-zinc-400 truncate">{health.next.pieceTitle}</div>
          </>
        ) : (
          <span className="text-zinc-500">Nada programado</span>
        )}
      </div>

      {shown.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {shown.map((m, i) => (
            <li key={i} className={`text-[11px] leading-snug ${health.semaforo === 'red' ? 'text-rose-300' : 'text-amber-300'}`}>
              {m}
            </li>
          ))}
          {extra > 0 && <li className="text-[11px] text-zinc-500">+{extra} más</li>}
        </ul>
      )}
    </div>
  );
};

export default ClientHealthChip;
