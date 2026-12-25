import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Inbox, Trash2 } from 'lucide-react';
import type { TrackerCampaign } from '@/lib/contentTrackerTypes';
import { progressLabel, progressRatio, isCommitted, awaitsReview, needsAttention, sortPieces, plural, monthLabel, livePublishedCount } from '@/lib/contentTrackerView';
import { deleteCampaign, setCampaignStatus } from '@/lib/contentTrackerService';
import { notifyCampaignClient } from '@/lib/campaignNotifyService';
import { getInboxUnread, subscribeInbox } from '@/lib/inboxService';
import { InboxThread } from '@/components/inbox/InboxThread';
import { PieceStatusRow } from './PieceStatusRow';

export const CampaignGroup: React.FC<{ campaign: TrackerCampaign; brandName: string; onChanged: () => void; focusJobId?: string | null }> = ({ campaign, brandName, onChanged, focusJobId }) => {
  const isActive = campaign.status === 'active';
  const live = campaign.live === true; // publicó directo: grupo sintetizado desde scheduled_posts, sin review
  const livePub = livePublishedCount(campaign);
  const [open, setOpen] = useState(!!focusJobId && campaign.pieces.some((p) => p.id === focusJobId)); // colapsado por default salvo deep-link a una pieza
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notifyMsg, setNotifyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const barTotal = campaign.pieces.filter((p) => p.clientVisible || isCommitted(p)).length;

  // Bandeja de entrada: no leídos del cliente hacia el equipo.
  const [inboxUnread, setInboxUnread] = useState(0);
  const refreshInbox = useCallback(() => {
    if (live) { setInboxUnread(0); return; }
    getInboxUnread(campaign.id, 'team').then(setInboxUnread).catch(() => { /* badge no crítico */ });
  }, [campaign.id, live]);
  useEffect(() => {
    if (live) return;
    refreshInbox();
    const unsub = subscribeInbox(campaign.id, refreshInbox);
    return () => unsub();
  }, [campaign.id, live, refreshInbox]);

  const drafts = campaign.pieces.filter((p) => !p.clientVisible).length;
  const sent = campaign.pieces.filter((p) => p.clientVisible);
  const nApproved = sent.filter((p) => p.status === 'approved').length;
  const nChanges = sent.filter((p) => p.status === 'changes_requested').length;
  const nPending = sent.filter(awaitsReview).length;
  const nScheduled = campaign.pieces.filter(isCommitted).length;
  const nUnanswered = sent.filter((p) => needsAttention(p) && p.status !== 'changes_requested').length;

  const toggleStatus = async () => {
    if (busy) return;
    if (isActive) {
      const unresolved = campaign.pieces.some(
        (p) => awaitsReview(p) || (p.clientVisible && p.status === 'changes_requested'),
      );
      if (unresolved && !window.confirm('Esta campaña tiene piezas sin resolver. ¿Cerrarla igual?')) return;
    }
    setBusy(true);
    setErr(null);
    try {
      await setCampaignStatus(campaign.id, isActive ? 'closed' : 'active');
      onChanged();
    } catch (e) {
      console.error('Error cambiando estado de campaña:', e);
      setErr('No se pudo cambiar el estado de la campaña.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    const piezas = plural(campaign.pieces.length, 'pieza', 'piezas');
    if (!window.confirm(`¿Eliminar la campaña "${campaign.title || campaign.slug}" de ${brandName}?\n\nSe borran ${piezas}, sus aprobaciones y mensajes. No se puede deshacer.`)) return;
    setBusy(true);
    setErr(null);
    try {
      await deleteCampaign(campaign.id);
      onChanged();
    } catch (e) {
      console.error('Error eliminando campaña:', e);
      setErr(e instanceof Error ? e.message : 'No se pudo eliminar la campaña.');
    } finally {
      setBusy(false);
    }
  };

  const notify = async () => {
    if (busy) return;
    setBusy(true);
    setNotifyMsg(null);
    try {
      const r = await notifyCampaignClient({ campaignId: campaign.id, brandName, month: campaign.month, pieces: campaign.pieces });
      if (!r.success) setNotifyMsg({ ok: false, text: r.error || 'No se pudo avisar al cliente.' });
      else if (r.sent === false) setNotifyMsg({ ok: true, text: 'No hay novedades para avisar' });
      else setNotifyMsg({ ok: true, text: 'Le avisamos al cliente' });
    } catch (e) {
      console.error('Error avisando al cliente:', e);
      setNotifyMsg({ ok: false, text: 'No se pudo avisar al cliente.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl bg-white/[0.02] border border-white/5">
      <div className="flex items-start">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex-1 min-w-0 text-left p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {open ? <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" /> : <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />}
              <span className="text-sm font-semibold text-white truncate">{live ? monthLabel(campaign.month) : (campaign.title || campaign.slug)}</span>
              {!live && campaign.month && <span className="text-xs text-zinc-500 shrink-0">· {campaign.month}</span>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {inboxUnread > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-indigo-500/15 text-indigo-300 border-indigo-500/30" title="Mensajes del cliente sin leer">
                  <Inbox size={11} /> {inboxUnread}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  live || isActive
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'
                }`}
              >
                {live ? 'En vivo' : isActive ? 'Vigente' : 'Cerrada'}
              </span>
            </div>
          </div>

          {live ? (
            <div className="flex items-center gap-3">
              <div className="h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${livePub.total ? (livePub.published / livePub.total) * 100 : 0}%` }} />
              </div>
              <span className="text-[11px] text-zinc-400 font-medium shrink-0">{livePub.published}/{livePub.total} publicadas</span>
            </div>
          ) : barTotal > 0 ? (
            <div className="flex items-center gap-3">
              <div className="h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progressRatio(campaign) * 100}%` }} />
              </div>
              <span className="text-[11px] text-zinc-400 font-medium shrink-0">{progressLabel(campaign)}</span>
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">Sin piezas enviadas</p>
          )}

          {!live && (
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              {nApproved > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{plural(nApproved, 'aprobada', 'aprobadas')}</span>}
              {nChanges > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{plural(nChanges, 'pidió cambios', 'pidieron cambios')}</span>}
              {nUnanswered > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{plural(nUnanswered, 'mensaje sin responder', 'mensajes sin responder')}</span>}
              {nScheduled > 0 && <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">{plural(nScheduled, 'programada o publicada', 'programadas o publicadas')}</span>}
              {nPending > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">{nPending} sin revisar</span>}
              {drafts > 0 && <span className="px-2 py-0.5 rounded-full bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">{plural(drafts, 'en borrador', 'en borrador')}</span>}
            </div>
          )}
        </button>
        {!live && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={notify}
              className="my-3.5 mr-2 shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-semibold border border-emerald-500/20 text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Enviar novedades al cliente
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={toggleStatus}
              className="my-3.5 mr-2 shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-semibold border border-white/10 text-zinc-300 hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isActive ? 'Cerrar' : 'Reabrir'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              title="Eliminar campaña"
              aria-label="Eliminar campaña"
              className="my-3.5 mr-3.5 shrink-0 p-1 rounded-lg border border-white/10 text-zinc-500 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Trash2 size={14} />
            </button>
          </>
        )}
      </div>
      {notifyMsg && <p className={`px-3.5 pb-2 text-[11px] ${notifyMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{notifyMsg.text}</p>}
      {err && <p className="px-3.5 pb-2 text-[11px] text-rose-400">{err}</p>}

      {open && (
        <div className="px-3.5 pb-3.5 space-y-2">
          {!live && (
            <div className="rounded-lg bg-white/[0.02] border border-white/5 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">
                <Inbox size={12} /> Bandeja de entrada
              </div>
              <InboxThread campaignId={campaign.id} role="team" variant="admin" onRead={refreshInbox} />
            </div>
          )}
          {campaign.pieces.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">Esta campaña todavía no tiene piezas</p>
          ) : (
            sortPieces(campaign.pieces).map((p) => <PieceStatusRow key={p.id} piece={p} onChanged={onChanged} brandName={brandName} focused={!!focusJobId && p.id === focusJobId} />)
          )}
        </div>
      )}
    </div>
  );
};
