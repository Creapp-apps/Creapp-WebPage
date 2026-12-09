import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, CalendarClock, ChevronDown, MessageSquareWarning } from 'lucide-react';
import type { AdminTab } from '../AdminLayout';
import { pieceTitle, relativeTime } from '@/lib/contentTrackerView';
import { formatCountdown } from '@/lib/dashboardHoy';
import { setDashboardFocus } from '@/lib/dashboardFocus';
import type { ClientHealth } from '@/lib/dashboardHoy';
import type { LaunchPiece } from '@/lib/launchesTypes';
import { LaunchPreviewModal } from '../launches/LaunchPreviewModal';
import { NextPublicationsModal } from './NextPublicationsModal';
import { ClientHealthChip } from './ClientHealthChip';
import { useDashboardHoy } from './useDashboardHoy';

const CRON_UI = {
  ok: { label: 'Cron al día', cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' },
  stale: { label: 'Cron atrasado', cls: 'text-amber-300 border-amber-500/30 bg-amber-500/10' },
  down: { label: 'Cron caído', cls: 'text-rose-300 border-rose-500/40 bg-rose-500/10' },
  error: { label: 'Cron con error', cls: 'text-rose-300 border-rose-500/40 bg-rose-500/10' },
} as const;

export const AgencyTodayPanel: React.FC<{ onNavigateTab: (tab: AdminTab) => void }> = ({ onNavigateTab }) => {
  const { loading, clients, batch, cron, warnings, attention, now } = useDashboardHoy();
  const navigate = useNavigate();
  const [showIdle, setShowIdle] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [preview, setPreview] = useState<LaunchPiece | null>(null);

  const goToProblem = (h: ClientHealth) => {
    if (!h.focusTab) return;
    setDashboardFocus({ tab: h.focusTab, clientSlug: h.slug, clientName: h.name });
    onNavigateTab(h.focusTab);
  };

  const live = clients.filter((c) => c.semaforo !== 'gray');
  const idle = clients.filter((c) => c.semaforo === 'gray');
  const withError = clients.filter((c) => c.semaforo === 'red').length;
  const cronUi = CRON_UI[cron.state];
  const today = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

  return (
    <section className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">Hoy en la agencia</h1>
          <p className="text-xs sm:text-sm text-zinc-400 first-letter:uppercase">{today}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigateTab('launches')}
            title="Abrir Lanzamientos"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${cronUi.cls}`}
          >
            <Activity size={13} />
            {cronUi.label}
            {cron.ageMin !== null && <span className="font-mono font-normal opacity-80">· hace {cron.ageMin} min</span>}
          </button>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${
            withError > 0 ? 'text-rose-300 border-rose-500/40 bg-rose-500/10' : 'text-zinc-300 border-white/10 bg-white/5'
          }`}>
            <AlertTriangle size={13} />
            {withError > 0 ? `${withError} ${withError === 1 ? 'cliente con error' : 'clientes con error'}` : 'Sin errores'}
          </span>
        </div>
      </div>

      {warnings.map((w) => (
        <div key={w} className="text-xs text-amber-300 border border-amber-500/20 bg-amber-500/5 rounded-xl px-3 py-2">{w}</div>
      ))}

      {attention.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wide text-rose-300">
            <span className="attention-blink inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-500/20 border border-rose-400/50"><MessageSquareWarning size={13} /></span>
            Requieren atención · {attention.length} {attention.length === 1 ? 'pieza' : 'piezas'}
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {attention.slice(0, 6).map(({ clientName, piece }) => {
              const msg = piece.pendingClientMessage ?? piece.lastComment;
              const when = relativeTime(piece.pendingClientMessageAt ?? piece.lastDecisionAt);
              return (
                <button
                  key={piece.id}
                  type="button"
                  onClick={() => navigate(`/admin?tab=content_campaigns&job=${encodeURIComponent(piece.id)}`)}
                  title="Abrir la pieza para revisar y responder"
                  className="attention-blink text-left rounded-xl border border-rose-400/40 bg-[#0e0e12] hover:bg-white/[0.04] p-3 space-y-0.5 transition-colors"
                >
                  <div className="text-sm font-semibold text-white truncate">{pieceTitle(piece)}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{clientName}{when ? ` · ${when}` : ''}</div>
                  {msg && <div className="text-xs text-zinc-300 italic line-clamp-2">“{msg}”</div>}
                </button>
              );
            })}
          </div>
          {attention.length > 6 && <div className="text-xs text-zinc-400">y {attention.length - 6} más en Campañas de Contenido…</div>}
        </div>
      )}

      <button
        type="button"
        disabled={batch.length === 0}
        onClick={() => setBatchOpen(true)}
        className="w-full text-left rounded-2xl border border-purple-500/25 bg-gradient-to-r from-purple-950/40 via-zinc-900/60 to-black/80 p-4 sm:p-5 flex items-center gap-4 enabled:hover:border-purple-400/50 enabled:cursor-pointer transition-colors"
      >
        <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-300 shrink-0"><CalendarClock size={20} /></div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-mono uppercase tracking-wide text-purple-300">
            {batch.length > 1 ? `Próximas publicaciones de la agencia · ${batch.length} piezas` : 'Próxima publicación de la agencia'}
          </div>
          {batch.length > 0 ? (
            <div className="text-sm sm:text-base text-white space-y-0.5">
              {batch.slice(0, 3).map((p) => (
                <div key={p.id} className="truncate">
                  <strong>{p.clientName}</strong> · {p.title?.trim() || p.jobId}
                  <span className="text-zinc-400"> · {new Date(p.scheduledAt as string).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                  <span className="text-purple-300 font-mono text-xs"> · {formatCountdown(p.scheduledAt as string, now)}</span>
                </div>
              ))}
              {batch.length > 3 && <div className="text-xs text-zinc-400">y {batch.length - 3} más…</div>}
            </div>
          ) : (
            <div className="text-sm text-zinc-400">{loading ? 'Cargando…' : 'No hay publicaciones programadas.'}</div>
          )}
        </div>
        {batch.length > 0 && <span className="text-xs text-purple-300 shrink-0 hidden sm:inline">Ver y previsualizar</span>}
      </button>

      <NextPublicationsModal open={batchOpen} pieces={batch} now={now} onClose={() => setBatchOpen(false)} onPreview={(p) => { setBatchOpen(false); setPreview(p); }} />
      {preview && <LaunchPreviewModal piece={preview} onClose={() => { setPreview(null); setBatchOpen(true); }} />}

      {loading && clients.length === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl bg-white/5 animate-pulse" />)}
        </div>
      ) : live.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0e0e12]/60 p-6 text-center text-sm text-zinc-400">
          No hay clientes con campañas activas ni piezas programadas.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {live.map((h, i) => (
            <motion.div key={h.slug} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
              <ClientHealthChip health={h} now={now} onSelect={goToProblem} />
            </motion.div>
          ))}
        </div>
      )}

      {idle.length > 0 && (
        <div>
          <button onClick={() => setShowIdle((v) => !v)} className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200">
            <ChevronDown size={14} className={`transition-transform ${showIdle ? 'rotate-180' : ''}`} />
            Sin actividad ({idle.length})
          </button>
          {showIdle && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
              {idle.map((h) => <ClientHealthChip key={h.slug} health={h} now={now} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default AgencyTodayPanel;
