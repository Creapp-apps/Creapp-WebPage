import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HardDrive, Cloud, Monitor, Trash2, RotateCcw, RefreshCw, ShieldCheck, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { usePresence } from '../campaigns/usePresence';
import {
  fetchHistory, fetchInventory, fetchTrash, fetchUsage, purgeJobs, restoreJob,
  type HistoryEntry, type Inventory, type R2Usage, type TrashItem,
} from '@/lib/storageService';
import {
  defaultSort, filterItems, formatBytes, releasableBytes, selectionBytes,
  type Filters, type Recommendation, type StorageItem, type StorageState, type Target,
} from '@/lib/storageView';
import Dropdown from '@/components/ui/Dropdown';
import Checkbox from '@/components/ui/Checkbox';
import type { AdminTab } from '../AdminLayout';

const STATE_LABEL: Record<StorageState, string> = {
  published: 'Publicada', scheduled: 'Programada', error: 'Con error', unused: 'Sin usar',
};
const STATE_STYLE: Record<StorageState, string> = {
  published: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
  scheduled: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  error: 'bg-rose-500/10 text-rose-300 border-rose-500/20',
  unused: 'bg-zinc-500/10 text-zinc-300 border-zinc-500/20',
};
const REC_LABEL: Record<Recommendation, string> = {
  purge_now: 'Purgable ya', wait: 'Esperar', protected: 'Protegida', review: 'Revisar',
};
const REC_STYLE: Record<Recommendation, string> = {
  purge_now: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  wait: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
  protected: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  review: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
};

const Badge: React.FC<{ cls: string; children: React.ReactNode }> = ({ cls, children }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>
);

const Card: React.FC<{ icon: React.ReactNode; label: string; value: string; hint?: string; accent?: boolean }> = ({ icon, label, value, hint, accent }) => (
  <div className={`rounded-2xl border p-4 ${accent ? 'border-purple-500/30 bg-purple-500/5' : 'border-white/5 bg-[#0e0e12]'}`}>
    <div className="flex items-center gap-2 text-xs text-zinc-500">{icon}{label}</div>
    <div className="mt-2 text-2xl font-bold text-white tabular-nums">{value}</div>
    {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
  </div>
);

const Collapsible: React.FC<{ title: string; count: number; children: React.ReactNode }> = ({ title, count, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-white/5 bg-[#0e0e12]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold text-zinc-300">
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {title}
        <span className="text-xs font-normal text-zinc-500">({count})</span>
      </button>
      {open && <div className="border-t border-white/5 px-4 py-2">{children}</div>}
    </div>
  );
};

const StorageTab: React.FC<{ onNavigateTab: (t: AdminTab) => void }> = ({ onNavigateTab }) => {
  const presence = usePresence('http://localhost:8000');
  const online = presence.reachable;

  const [inv, setInv] = useState<Inventory | null>(null);
  const [usage, setUsage] = useState<R2Usage | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [filters, setFilters] = useState<Filters>({ client: 'all', state: 'all', minDays: 0, location: 'all' });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<Target[]>(['cloud', 'local']);
  const [confirming, setConfirming] = useState(false);
  const [forceUnused, setForceUnused] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [i, u, h, t] = await Promise.all([
        fetchInventory(), fetchUsage().catch(() => null), fetchHistory().catch(() => []), fetchTrash().catch(() => []),
      ]);
      setInv(i); setUsage(u); setHistory(h); setTrash(t);
      setSel(new Set());
    } catch (e: any) {
      setError(e?.message || 'No se pudo cargar el inventario');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (online) load(); }, [online, load]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); } }, [toast]);

  const jobs = inv?.jobs ?? [];
  const clients = useMemo(() => Array.from(new Set(jobs.map((j) => j.client_id).filter(Boolean) as string[])).sort(), [jobs]);
  const rows = useMemo(() => defaultSort(filterItems(jobs, filters)), [jobs, filters]);
  const selected = useMemo(() => jobs.filter((j) => sel.has(j.job_id)), [jobs, sel]);
  const hasUnused = selected.some((j) => j.state === 'unused' || j.state === 'error');
  const releasable = releasableBytes(jobs, targets);
  const selBytes = selectionBytes(jobs, sel, targets);

  const toggleTarget = (t: Target) =>
    setTargets((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const toggle = (id: string) =>
    setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const selectAllPurgable = () =>
    setSel(new Set(rows.filter((r) => r.recommendation === 'purge_now').map((r) => r.job_id)));

  const doPurge = async () => {
    setBusy(true);
    try {
      const r = await purgeJobs([...sel], targets, forceUnused);
      const ok = r.results.filter((x) => x.purged).length;
      const fail = r.results.filter((x) => !x.purged);
      setToast(`Liberaste ${formatBytes(r.freed_cloud_bytes + r.freed_local_bytes)} en ${ok} pieza${ok === 1 ? '' : 's'}` +
        (fail.length ? ` · ${fail.length} no se pudo${fail.length === 1 ? '' : 'ieron'} (${fail[0].reason})` : ''));
    } catch (e: any) {
      setToast('No se pudo purgar: ' + (e?.message || 'error'));
    } finally {
      setBusy(false); setConfirming(false); setForceUnused(false);
      load();
    }
  };

  const doRestore = async (jobId: string) => {
    try {
      const r = await restoreJob(jobId);
      setToast(r.restored ? 'Pieza restaurada' : 'No se restauró: ' + r.reason);
    } catch (e: any) { setToast('No se pudo restaurar: ' + (e?.message || 'error')); }
    load();
  };

  if (!online) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-white/5 bg-[#0e0e12] p-8 text-center">
        <HardDrive className="mx-auto mb-3 text-zinc-500" size={28} />
        <h2 className="text-lg font-bold text-white">Almacenamiento</h2>
        <p className="mt-2 text-sm text-zinc-400">Conectá el Motor para ver y liberar espacio: es quien conoce el disco y el bucket.</p>
        <button type="button" onClick={() => onNavigateTab('content_creator')} className="mt-4 text-sm font-semibold text-purple-400 hover:text-purple-300">
          Ir al Motor
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Almacenamiento</h2>
          <p className="text-xs text-zinc-500">Qué ocupa lugar en la nube (R2) y en este equipo, y qué se puede liberar sin riesgo.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/5 disabled:opacity-50">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-300">{error}</div>}

      <div className="grid gap-3 md:grid-cols-3">
        <Card icon={<Cloud size={14} />} label="Nube (R2)"
          value={usage?.available ? formatBytes(usage.total_bytes) : formatBytes(inv?.totals.cloud_bytes ?? 0)}
          hint={usage?.available ? `${Math.round(usage.pct * 100)}% de ${formatBytes(usage.limit_bytes)}` : inv && !inv.available.cloud ? 'Bucket no disponible' : undefined} />
        <Card icon={<Monitor size={14} />} label="Este equipo (renders)" value={formatBytes(inv?.totals.local_bytes ?? 0)}
          hint="Solo renders y assets generados; el material original está protegido" />
        <Card accent icon={<ShieldCheck size={14} />} label="Podés liberar ahora" value={formatBytes(releasable)}
          hint={inv && !inv.available.state ? 'Estado de publicación no verificable: sin sugerencias' : 'Publicadas hace 14 días o más'} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Dropdown aria-label="Cliente" className="min-w-[170px]" value={filters.client}
          onChange={(v) => setFilters({ ...filters, client: String(v) })}
          options={[{ value: 'all', label: 'Todos los clientes' }, ...clients.map((c) => ({ value: c, label: c }))]} />
        <Dropdown aria-label="Estado" className="min-w-[160px]" value={filters.state}
          onChange={(v) => setFilters({ ...filters, state: v as Filters['state'] })}
          options={[{ value: 'all', label: 'Todos los estados' }, ...(Object.keys(STATE_LABEL) as StorageState[]).map((st) => ({ value: st, label: STATE_LABEL[st] }))]} />
        <Dropdown aria-label="Antigüedad" className="min-w-[200px]" value={filters.minDays}
          onChange={(v) => setFilters({ ...filters, minDays: Number(v) })}
          options={[{ value: 0, label: 'Cualquier antigüedad' }, { value: 7, label: 'Publicadas hace 7+ días' }, { value: 14, label: 'Publicadas hace 14+ días' }, { value: 30, label: 'Publicadas hace 30+ días' }]} />
        <Dropdown aria-label="Ubicación" className="min-w-[180px]" value={filters.location}
          onChange={(v) => setFilters({ ...filters, location: v as Filters['location'] })}
          options={[{ value: 'all', label: 'Nube y equipo' }, { value: 'cloud', label: 'Con copia en la nube' }, { value: 'local', label: 'Con renders locales' }]} />
        <button type="button" onClick={selectAllPurgable} className="ml-auto text-xs font-semibold text-purple-400 hover:text-purple-300">
          Seleccionar las purgables
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/5 bg-[#0e0e12]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wide text-zinc-500">
              <th className="w-8 px-3 py-2" />
              <th className="px-3 py-2">Pieza</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2 text-right">Nube</th>
              <th className="px-3 py-2 text-right">Equipo</th>
              <th className="px-3 py-2">Recomendación</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: StorageItem) => (
              <tr key={r.job_id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="px-3 py-2">
                  <Checkbox aria-label={`Seleccionar ${r.title}`} disabled={r.recommendation === 'protected'} checked={sel.has(r.job_id)} onChange={() => toggle(r.job_id)} />
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium text-zinc-200">{r.title}</div>
                  <div className="text-xs text-zinc-500">{[r.client_id, r.campaign_id, r.type].filter(Boolean).join(' · ')}</div>
                </td>
                <td className="px-3 py-2">
                  <Badge cls={STATE_STYLE[r.state]}>{STATE_LABEL[r.state]}</Badge>
                  {r.state === 'published' && r.published_days != null && <div className="mt-0.5 text-[11px] text-zinc-500">hace {r.published_days} d</div>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-300">{r.cloud_bytes ? formatBytes(r.cloud_bytes) : '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums text-zinc-300">{r.local_bytes ? formatBytes(r.local_bytes) : '—'}</td>
                <td className="px-3 py-2"><Badge cls={REC_STYLE[r.recommendation]}>{REC_LABEL[r.recommendation]}</Badge></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-zinc-500">{loading ? 'Cargando…' : 'No hay piezas con esos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {sel.size > 0 && (
        <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-2xl border border-purple-500/30 bg-[#14101c] px-4 py-3">
          <span className="text-sm text-zinc-300">{sel.size} seleccionada{sel.size === 1 ? '' : 's'}</span>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300"><Checkbox checked={targets.includes('cloud')} onChange={() => toggleTarget('cloud')} /> Nube</label>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300"><Checkbox checked={targets.includes('local')} onChange={() => toggleTarget('local')} /> Este equipo</label>
          <button type="button" disabled={targets.length === 0 || selBytes === 0} onClick={() => setConfirming(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-40">
            <Trash2 size={14} /> Liberar {sel.size} pieza{sel.size === 1 ? '' : 's'} · {formatBytes(selBytes)}
          </button>
        </div>
      )}

      <Collapsible title="Papelera (se vacía a los 30 días)" count={trash.length}>
        {trash.length === 0 ? <p className="py-2 text-xs text-zinc-500">Vacía.</p> : trash.map((t) => (
          <div key={t.job_id + t.ts} className="flex items-center justify-between py-1.5 text-sm">
            <span className="text-zinc-300">{t.job_id} <span className="text-xs text-zinc-500">· {formatBytes(t.bytes)}</span></span>
            <button type="button" onClick={() => doRestore(t.job_id)} className="inline-flex items-center gap-1 text-xs font-semibold text-purple-400 hover:text-purple-300"><RotateCcw size={12} /> Restaurar</button>
          </div>
        ))}
      </Collapsible>

      <Collapsible title="Historial de purgas" count={history.length}>
        {history.length === 0 ? <p className="py-2 text-xs text-zinc-500">Todavía no se purgó nada.</p> : history.slice(0, 50).map((h, i) => (
          <div key={i} className="flex items-center justify-between py-1.5 text-xs text-zinc-400">
            <span>{new Date(h.ts).toLocaleString('es-AR')} · <span className="text-zinc-300">{h.job_id}</span></span>
            <span>{h.targets.map((t) => (t === 'cloud' ? 'Nube' : 'Equipo')).join(' + ')} · {formatBytes(h.freed_cloud_bytes + h.freed_local_bytes)}</span>
          </div>
        ))}
      </Collapsible>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0e0e12] p-5">
            <h3 className="text-base font-bold text-white">Liberar {sel.size} pieza{sel.size === 1 ? '' : 's'}</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Vas a liberar {formatBytes(selBytes)}.
              {targets.includes('local') && ' Lo de este equipo va a la papelera 30 días y se puede restaurar.'}
              {targets.includes('cloud') && ' Lo de la nube se borra: para recuperarlo hay que volver a renderizar.'}
            </p>
            <ul className="mt-3 max-h-32 space-y-1 overflow-auto text-xs text-zinc-300">
              {selected.map((s) => <li key={s.job_id}>· {s.title}</li>)}
            </ul>
            {hasUnused && (
              <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
                <Checkbox tone="amber" checked={forceUnused} onChange={() => setForceUnused((f) => !f)} aria-label="Confirmo liberar piezas sin publicar" />
                <span className="cursor-pointer" onClick={() => setForceUnused((f) => !f)}>
                  <AlertTriangle size={13} className="mr-1 inline -mt-0.5" />
                  Hay piezas que nunca se publicaron (sin usar o con error). Confirmo que quiero liberarlas igual.
                </span>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => { setConfirming(false); setForceUnused(false); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5">Cancelar</button>
              <button type="button" disabled={busy || (hasUnused && !forceUnused)} onClick={doPurge}
                className="rounded-lg bg-purple-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-40">
                {busy ? 'Liberando…' : 'Liberar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-white/10 bg-[#14101c] px-4 py-2.5 text-sm text-zinc-200">{toast}</div>
      )}
    </div>
  );
};

export default StorageTab;
