import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileEdit, Gauge, Headset, Link2, Loader2 } from 'lucide-react';
import {
  BRANCH_LABEL, STATUS_LABEL, countDrafts, listTickets, subscribeTickets,
  type TicketBranch, type TicketRow, type TicketStatus,
} from '@/lib/supportService';
import TicketDetail from './TicketDetail';
import LinkedNumbers from './LinkedNumbers';
import DraftReview from './DraftReview';
import ModelDuel from './ModelDuel';

const URGENCY_STYLE: Record<string, string> = {
  alta: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
  media: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  baja: 'bg-zinc-800 text-zinc-400 border-zinc-700',
};
const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const selectCls = 'rounded-lg border border-white/10 bg-[#17171F] px-2 py-1.5 text-xs text-zinc-100';

export const SupportTab: React.FC = () => {
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [branch, setBranch] = useState<TicketBranch | 'all'>('all');
  const [status, setStatus] = useState<TicketStatus | 'all'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [showNumbers, setShowNumbers] = useState(false);
  const [view, setView] = useState<'tickets' | 'drafts' | 'duel'>('tickets');
  const [draftCount, setDraftCount] = useState(0);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const data = await listTickets({ branch, status });
      if (id !== reqId.current) return;
      setRows(data); setError(false);
    } catch (e) {
      if (id !== reqId.current) return;
      console.error('Error cargando tickets:', e);
      setError(true);
    } finally { if (id === reqId.current) setLoading(false); }
  }, [branch, status]);

  useEffect(() => { setLoading(true); load(); }, [load]);
  const loadDrafts = useCallback(() => { countDrafts().then(setDraftCount).catch(() => setDraftCount(0)); }, []);
  useEffect(() => { loadDrafts(); }, [loadDrafts, view]);
  useEffect(() => subscribeTickets(() => { load(); loadDrafts(); }), [load, loadDrafts]);

  if (view === 'drafts') return <DraftReview onBack={() => setView('tickets')} onChanged={loadDrafts} />;
  if (view === 'duel') return <ModelDuel onBack={() => setView('tickets')} />;
  if (showNumbers) return <LinkedNumbers onBack={() => setShowNumbers(false)} />;
  if (openId) return <TicketDetail ticketId={openId} onBack={() => setOpenId(null)} onChanged={load} />;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Headset size={18} className="text-purple-400" /> Soporte</h2>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setView('drafts')} className={`${selectCls} flex items-center gap-1.5`}>
            <FileEdit size={12} /> Borradores
            {draftCount > 0 && <span className="rounded-full bg-purple-600 px-1.5 text-[10px] text-white">{draftCount}</span>}
          </button>
          <button onClick={() => setView('duel')} className={`${selectCls} flex items-center gap-1.5`}><Gauge size={12} /> Duelo de modelos</button>
          <button onClick={() => setShowNumbers(true)} className={`${selectCls} flex items-center gap-1.5`}><Link2 size={12} /> Números vinculados</button>
          <select aria-label="Filtrar por rama" value={branch} onChange={(e) => setBranch(e.target.value as TicketBranch | 'all')} className={selectCls}>
            <option value="all">Todas las ramas</option>
            {(Object.keys(BRANCH_LABEL) as TicketBranch[]).map((b) => <option key={b} value={b}>{BRANCH_LABEL[b]}</option>)}
          </select>
          <select aria-label="Filtrar por estado" value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | 'all')} className={selectCls}>
            <option value="all">Todos los estados</option>
            {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
      </div>

      {loading && <Loader2 className="animate-spin text-zinc-500" />}
      {error && <p className="text-sm text-rose-400">No se pudieron cargar los tickets.</p>}
      {!loading && !error && rows.length === 0 && <p className="text-sm text-zinc-500">No hay tickets con estos filtros.</p>}

      <ul className="space-y-2">
        {rows.map((t) => (
          <li key={t.id}>
            <button onClick={() => setOpenId(t.id)}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:bg-white/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate text-sm font-medium ${t.hasClient ? 'text-white' : 'text-zinc-400'}`}>{t.clientName}</span>
                <span className="shrink-0 text-[10px] text-zinc-500">{fmt(t.createdAt)}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-300">{t.summary}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-mono">
                <span className="rounded border border-white/10 px-1.5 py-0.5 text-zinc-300">{t.branchLabel}</span>
                <span className="rounded border border-white/10 px-1.5 py-0.5 text-zinc-300">{t.statusLabel}</span>
                <span className={`rounded border px-1.5 py-0.5 ${URGENCY_STYLE[t.urgency ?? 'baja']}`}>{t.urgencyLabel}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SupportTab;
