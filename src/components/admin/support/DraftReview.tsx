import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Loader2, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { approveDraft, discardDraft, listDrafts, type DraftRow } from '@/lib/supportService';

const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const btn = 'flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-40';

export const DraftReview: React.FC<{ onBack: () => void; onChanged?: () => void }> = ({ onBack, onChanged }) => {
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try { setRows(await listDrafts()); setError(null); }
    catch (e) { console.error('Error cargando borradores:', e); setError('No se pudieron cargar los borradores.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const approve = async (r: DraftRow) => {
    setBusy(r.ticketId);
    try {
      const res = await approveDraft(r.ticketId, editing[r.ticketId]);
      if (res.sent) { onChanged?.(); await load(); }
      else if (res.reason === 'window_closed') setClosed((c) => ({ ...c, [r.ticketId]: true }));
      else await load();
    } catch (e) {
      console.error('Error aprobando borrador:', e);
      setError('No se pudo enviar el borrador.');
    } finally { setBusy(null); }
  };

  const discard = async (r: DraftRow) => {
    if (!window.confirm('¿Descartar este borrador?')) return;
    setBusy(r.ticketId);
    try { await discardDraft(r.ticketId); onChanged?.(); await load(); }
    catch (e) { console.error('Error descartando borrador:', e); setError('No se pudo descartar el borrador.'); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} aria-label="Volver" className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:bg-white/5"><ArrowLeft size={16} /></button>
        <h2 className="text-lg font-semibold text-white">Borradores pendientes</h2>
      </div>
      {loading && <Loader2 className="animate-spin text-zinc-500" />}
      {error && <p className="text-sm text-rose-400">{error}</p>}
      {!loading && rows.length === 0 && <p className="text-sm text-zinc-500">No hay borradores para revisar.</p>}
      <ul className="space-y-3">
        {rows.map((r) => {
          const isEditing = editing[r.ticketId] !== undefined;
          const m = r.meta;
          return (
            <li key={r.ticketId} className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-white">{r.clientName}</span>
                <span className="shrink-0 text-[10px] text-zinc-500">Último mensaje: {fmt(r.lastClientMessageAt)}</span>
              </div>
              <p className="text-xs text-zinc-400">{r.summary}</p>
              {isEditing ? (
                <textarea value={editing[r.ticketId]} rows={5}
                  onChange={(e) => setEditing((s) => ({ ...s, [r.ticketId]: e.target.value }))}
                  className="w-full rounded-lg border border-white/10 bg-[#17171F] p-2 text-sm text-zinc-100" />
              ) : (
                <p className="whitespace-pre-wrap rounded-lg border border-white/10 bg-black/20 p-2 text-sm text-zinc-100">{r.draftReply}</p>
              )}
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-zinc-400">
                {m.confidence != null && <span className="rounded border border-white/10 px-1.5 py-0.5">Confianza {Math.round(m.confidence * 100)}%</span>}
                {(m.usedTools ?? []).map((t) => <span key={t} className="rounded border border-white/10 px-1.5 py-0.5">Datos: {t}</span>)}
                {(m.kbIds ?? []).length > 0 && <span className="rounded border border-white/10 px-1.5 py-0.5">FAQ: {(m.kbIds ?? []).length}</span>}
                {m.reason && <span className="rounded border border-white/10 px-1.5 py-0.5">{m.reason}</span>}
              </div>
              {closed[r.ticketId] && (
                <p className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-2 text-xs text-amber-200">
                  <TriangleAlert size={14} /> La ventana de 24 h de WhatsApp ya cerró: no se puede enviar. Respondé a mano o descartá el borrador.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button className={`${btn} !bg-purple-600 !text-white`} disabled={busy === r.ticketId || (isEditing && !editing[r.ticketId].trim())} onClick={() => approve(r)}>
                  {busy === r.ticketId ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Aprobar y enviar
                </button>
                {!isEditing && <button className={btn} onClick={() => setEditing((s) => ({ ...s, [r.ticketId]: r.draftReply }))}><Pencil size={13} /> Editar</button>}
                <button className={btn} disabled={busy === r.ticketId} onClick={() => discard(r)}><Trash2 size={13} /> Descartar</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default DraftReview;
