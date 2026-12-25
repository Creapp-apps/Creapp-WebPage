import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Megaphone, Loader2, Search, ArrowLeft, CalendarDays, ListChecks, ChevronRight, ExternalLink, Eye } from 'lucide-react';
import { getTrackerOverview, subscribeTracker } from '@/lib/contentTrackerService';
import type { TrackerCampaign, TrackerClient, TrackerOverview } from '@/lib/contentTrackerTypes';
import { pickActiveCampaign, progressLabel, progressRatio, awaitsReview, livePublishedCount, monthLabel, needsAttention, summaryText } from '@/lib/contentTrackerView';
import { consumeDashboardFocus } from '@/lib/dashboardFocus';
import { consumeCampaignFocus } from '@/lib/campaignFocus';
import { CampaignGroup } from './CampaignGroup';
import { AdminCampaignCalendar } from './AdminCampaignCalendar';
import { PortalAccessControl } from './PortalAccessControl';
import { CampaignPulseStrip } from './CampaignPulseStrip';
import type { CalendarPiece } from '@/lib/calendarTypes';
import { PresenceSemaphore } from './PresenceSemaphore';

const PORTAL_BASE = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? 'https://creapp.com.ar';

type StatusFilter = 'all' | 'active' | 'closed' | 'attention';
type DetailView = 'calendar' | 'pieces';

interface Row { client: TrackerClient; campaign: TrackerCampaign }

const campaignName = (c: TrackerCampaign): string => (c.live ? monthLabel(c.month) : c.title || c.slug);

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'active', label: 'Vigentes' },
  { id: 'attention', label: 'Con pendientes' },
  { id: 'closed', label: 'Cerradas' },
];

export const ContentCampaignsTab: React.FC = () => {
  const [overview, setOverview] = useState<TrackerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const focusJob = searchParams.get('job'); // deep-link desde la campanita: ?tab=content_campaigns&job=<job_id>
  const handledJobRef = useRef<string | null>(null);
  const [view, setView] = useState<DetailView>('calendar');
  const [calPieces, setCalPieces] = useState<CalendarPiece[]>([]);
  useEffect(() => { setCalPieces([]); }, [openId]);

  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const data = await getTrackerOverview();
      if (id !== reqId.current) return;
      setOverview(data);
      setError(false);
    } catch (err) {
      if (id !== reqId.current) return;
      console.error('Error cargando campañas:', err);
      setError(true);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Foco desde Clientes (campaña concreta) o desde el Dashboard (cliente).
  const campaignFocusRef = useRef(consumeCampaignFocus());
  const dashFocusRef = useRef(consumeDashboardFocus('content_campaigns'));
  useEffect(() => {
    if (loading || !overview) return;
    const cf = campaignFocusRef.current;
    if (cf) {
      campaignFocusRef.current = null;
      if (overview.clients.some((c) => c.campaigns.some((k) => k.id === cf))) { setOpenId(cf); setView('calendar'); }
      return;
    }
    const df = dashFocusRef.current;
    if (df) {
      dashFocusRef.current = null;
      const cl = overview.clients.find((c) => c.slug === df.clientSlug);
      if (cl) setClientFilter(cl.id);
    }
  }, [loading, overview]);

  // Deep-link a una pieza concreta: abre su campaña en "Piezas y revisión" (CampaignGroup/PieceStatusRow abren el hilo).
  useEffect(() => {
    if (loading || !overview || !focusJob || handledJobRef.current === focusJob) return;
    for (const c of overview.clients) {
      const camp = c.campaigns.find((k) => k.pieces.some((p) => p.id === focusJob));
      if (camp) {
        handledJobRef.current = focusJob;
        setClientFilter(c.id);
        setOpenId(camp.id);
        setView('pieces');
        return;
      }
    }
  }, [loading, overview, focusJob]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeTracker(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { load(); }, 300);
    });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  }, [load]);

  const rows: Row[] = useMemo(
    () => (overview?.clients ?? []).flatMap((client) => client.campaigns.map((campaign) => ({ client, campaign }))),
    [overview],
  );

  const q = query.trim().toLowerCase();
  const filtered = rows.filter(({ client, campaign }) => {
    if (clientFilter !== 'all' && client.id !== clientFilter) return false;
    if (q && !`${client.name} ${campaignName(campaign)}`.toLowerCase().includes(q)) return false;
    const open = campaign.live || campaign.status === 'active';
    if (statusFilter === 'active' && !open) return false;
    if (statusFilter === 'closed' && open) return false;
    if (statusFilter === 'attention' && !campaign.pieces.some((p) => needsAttention(p) || awaitsReview(p))) return false;
    return true;
  });

  const onClientChange = (id: string) => {
    setClientFilter(id);
    if (id === 'all') return;
    const cl = overview?.clients.find((c) => c.id === id);
    const act = cl ? pickActiveCampaign(cl) : null;
    if (act) { setOpenId(act.id); setView('calendar'); } else { setOpenId(null); }
  };

  const clientOptions = (overview?.clients ?? []).filter((c) => c.campaigns.length > 0);

  const current = openId ? rows.find((r) => r.campaign.id === openId) ?? null : null;
  const t = overview?.totals;

  // ── Detalle de campaña: calendario interactivo + piezas/revisión ──
  if (current) {
    const { client, campaign } = current;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { setOpenId(null); setClientFilter('all'); }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
            <ArrowLeft size={14} /> Todas las campañas
          </button>
          <select
            value={client.id}
            onChange={(e) => onClientChange(e.target.value)}
            aria-label="Cambiar de cliente"
            className="px-3 py-2 rounded-xl bg-[#0e0e12] border border-white/5 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/40"
          >
            {clientOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div className="rounded-3xl p-5 bg-gradient-to-r from-indigo-950/30 via-[#0e0e14] to-purple-950/20 border border-indigo-500/20 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {client.logoUrl
              ? <img src={client.logoUrl} alt={client.name} className="h-10 max-w-[140px] object-contain" />
              : <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400"><Megaphone size={20} /></div>}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white truncate">{campaignName(campaign)}</h2>
              <p className="text-xs text-zinc-400 truncate">{client.name}{!campaign.live && campaign.month ? ` · ${campaign.month}` : ''}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <a href={`${PORTAL_BASE}/admin/portal-preview/${client.id}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white">
              <Eye size={12} /> Ver como cliente
            </a>
            <a href={`${PORTAL_BASE}/portal/login`} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white">
              <ExternalLink size={12} /> Portal del cliente
            </a>
            <PortalAccessControl clientId={client.id} brandName={client.name} />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {([['calendar', 'Calendario', CalendarDays], ['pieces', 'Piezas y revisión', ListChecks]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border ${view === id ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' : 'bg-[#0e0e12] text-zinc-400 border-white/5 hover:bg-white/5'}`}>
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        <CampaignPulseStrip pieces={calPieces} tracker={campaign.pieces} />

        {view === 'calendar'
          ? <AdminCampaignCalendar clientSlug={client.slug} campaignId={campaign.id} live={campaign.live === true} onLoaded={setCalPieces} />
          : <CampaignGroup campaign={campaign} brandName={client.name} onChanged={load} focusJobId={focusJob} />}
      </div>
    );
  }

  // ── Lista de campañas con filtros ──
  return (
    <div className="space-y-6">
      <div className="rounded-3xl p-6 bg-gradient-to-r from-indigo-950/30 via-[#0e0e14] to-purple-950/20 border border-indigo-500/20 shadow-xl space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400"><Megaphone size={20} /></div>
            <h2 className="text-xl font-bold text-white tracking-tight">Campañas de Contenido</h2>
          </div>
          <div className="flex items-center gap-3">
            <PresenceSemaphore />
            <span className="flex items-center gap-1.5 text-[11px] text-emerald-400/80">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> En vivo
            </span>
          </div>
        </div>
        {t && <p className="text-xs text-zinc-400">{summaryText(t)}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar campaña o cliente…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0e0e12] border border-white/5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/40"
          />
        </div>
        <select
          value={clientFilter}
          onChange={(e) => onClientChange(e.target.value)}
          aria-label="Filtrar por cliente"
          className="px-3 py-2 rounded-xl bg-[#0e0e12] border border-white/5 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/40"
        >
          <option value="all">Todos los clientes</option>
          {(overview?.clients ?? []).filter((c) => c.campaigns.length > 0).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={statusFilter === f.id} onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border ${statusFilter === f.id ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' : 'bg-[#0e0e12] text-zinc-400 border-white/5 hover:bg-white/5'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-16 text-zinc-500 text-sm">
          <Loader2 size={16} className="animate-spin" /> Cargando campañas…
        </div>
      )}
      {!loading && error && !overview && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-sm text-rose-300 text-center">
          No pudimos cargar las campañas. Probá de nuevo en un rato.
        </div>
      )}
      {!loading && overview && rows.length === 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0e0e12] p-10 text-center text-sm text-zinc-400">
          Todavía no enviaste campañas a ningún cliente.
        </div>
      )}
      {!loading && overview && rows.length > 0 && filtered.length === 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0e0e12] p-8 text-center text-sm text-zinc-500">
          Ninguna campaña coincide con el filtro.
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {!loading && filtered.map(({ client, campaign }) => {
          const live = campaign.live === true;
          const open = live || campaign.status === 'active';
          const lp = livePublishedCount(campaign);
          const ratio = live ? (lp.total ? lp.published / lp.total : 0) : progressRatio(campaign);
          const attention = campaign.pieces.filter(needsAttention);
          const changes = attention.filter((p) => p.status === 'changes_requested').length;
          const unanswered = attention.length - changes;
          return (
            <button
              key={campaign.id}
              type="button"
              onClick={() => { setOpenId(campaign.id); setView('calendar'); }}
              className="text-left rounded-2xl bg-[#0e0e12] border border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.03] p-4 space-y-3 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {client.logoUrl
                    ? <img src={client.logoUrl} alt="" className="h-8 w-8 object-contain rounded-md bg-white/5 shrink-0" />
                    : <div className="h-8 w-8 rounded-md bg-white/5 grid place-items-center text-xs font-bold text-zinc-400 shrink-0">{client.name.slice(0, 2).toUpperCase()}</div>}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{campaignName(campaign)}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{client.name}</p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-zinc-600 shrink-0 mt-1" />
              </div>
              <div className="flex items-center gap-3">
                <div className="h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${ratio * 100}%` }} />
                </div>
                <span className="text-[11px] text-zinc-400 font-medium shrink-0">{live ? `${lp.published}/${lp.total} publicadas` : progressLabel(campaign)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className={`px-2 py-0.5 rounded-full border ${open ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'}`}>
                  {live ? 'En vivo' : open ? 'Vigente' : 'Cerrada'}
                </span>
                {changes > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{changes} {changes === 1 ? 'pidió cambios' : 'pidieron cambios'}</span>}
                {unanswered > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{unanswered} {unanswered === 1 ? 'mensaje sin responder' : 'mensajes sin responder'}</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ContentCampaignsTab;
