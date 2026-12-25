import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MessageSquareWarning, Clock, ImageOff, Film, Send, Undo2, ExternalLink, MessageSquare, AlertTriangle } from 'lucide-react';
import { sendPiece, unpublishPiece } from '@/lib/contentTrackerService';
import { motorStudio } from '@/lib/motorStudio';
import type { PublishStatus, TrackerPiece } from '@/lib/contentTrackerTypes';
import { PieceThread } from './PieceThread';
import { STATUS_LABEL, relativeTime, pieceTitle, needsAttention, isCommitted } from '@/lib/contentTrackerView';
import type { LaunchPiece } from '@/lib/launchesTypes';
import { LaunchPreviewModal } from '@/components/admin/launches/LaunchPreviewModal';
import { Countdown } from './Countdown';
import { PieceReviewModal } from './PieceReviewModal';

const isVideoUrl = (u: string): boolean => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(u);

const CHIP: Record<TrackerPiece['status'], { cls: string; Icon: React.ComponentType<{ size?: number }> }> = {
  sent: { cls: 'bg-amber-500/10 text-amber-300 border-amber-500/20', Icon: Clock },
  approved: { cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20', Icon: CheckCircle2 },
  changes_requested: { cls: 'bg-rose-500/10 text-rose-400 border-rose-500/25', Icon: MessageSquareWarning },
};

const STAGE_LABEL: Record<string, string> = {
  guion: 'Guion', voz: 'Voz', broll: 'B-roll', render: 'Render', qa: 'QA',
  listo: 'Listo',
};

const PUBLISH_LABEL: Record<PublishStatus, string> = {
  queued: 'Programada', containerizing: 'Preparando', ready: 'Lista',
  publishing: 'Publicando', published: 'Publicada', error: 'Error al publicar',
};

const PUBLISH_CLS: Record<PublishStatus, string> = {
  queued: 'bg-zinc-500/10 text-zinc-300 border-zinc-500/20',
  containerizing: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  ready: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  publishing: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  published: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  error: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
};

export const PieceStatusRow: React.FC<{ piece: TrackerPiece; onChanged: () => void; brandName?: string; focused?: boolean }> = ({ piece, onChanged, brandName, focused }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [threadOpen, setThreadOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [review, setReview] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Deep-link desde la notificación: abre el modal de revisión y centra la pieza.
  useEffect(() => {
    if (!focused) return;
    setReview(true);
    const t = setTimeout(() => rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
    return () => clearTimeout(t);
  }, [focused]);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      console.error('Error en acción de pieza:', e);
      setErr('No se pudo completar la acción. Probá de nuevo.');
    } finally {
      setBusy(false);
    }
  };
  const stage = piece.productionStage ? (STAGE_LABEL[piece.productionStage] ?? null) : null;
  const btn = 'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border border-white/10 text-zinc-300 hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed';
  const { cls, Icon } = CHIP[piece.status];
  const decided = piece.status !== 'sent';
  const when = relativeTime(piece.lastDecisionAt);
  const meta = [piece.lastDecisionBy, when].filter(Boolean).join(' · ');

  // Pieza en vivo (publicada directo, sin content_job/review): fila read-only clickable.
  // Thumbnail = cover, o frame del video si no hay cover (historias no traen cover).
  // Badge = countdown en tiempo real si está programada a futuro; si no, estado real.
  // Al clickear (fuera de un control) abre el modal de revisualización (LaunchPreviewModal).
  if (piece.live) {
    const liveVideoThumb = !piece.coverUrl ? (piece.mediaUrls ?? []).find(isVideoUrl) : undefined;
    const published = piece.publishStatus === 'published';
    // Countdown solo para estados en espera (programada/lista); nunca para error ni
    // estados en vuelo (containerizing/publishing), que deben mostrar su propio badge.
    const waiting = piece.publishStatus === 'queued' || piece.publishStatus === 'ready';
    const future = waiting && !!piece.publishAt && new Date(piece.publishAt).getTime() > Date.now();
    const launchPiece: LaunchPiece = {
      id: piece.id, clientId: '', clientName: brandName ?? '', jobId: piece.jobIdMotor,
      title: pieceTitle(piece), type: piece.type, coverUrl: piece.coverUrl,
      status: piece.publishStatus ?? 'queued', scheduledAt: piece.publishAt ?? null,
      updatedAt: '', errorMessage: piece.publishErrorMessage, permalink: piece.permalink ?? null,
      stuck: false, mediaUrls: piece.mediaUrls ?? [], caption: piece.caption ?? null, platform: piece.platform ?? null,
    };
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return; setPreview(true); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPreview(true); } }}
          title="Ver vista previa"
          className="group/row flex gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.045] hover:border-indigo-500/25 transition-colors cursor-pointer"
        >
          <div className="w-12 h-12 rounded-lg overflow-hidden bg-zinc-900 border border-white/5 shrink-0 flex items-center justify-center text-zinc-600 group-hover/row:border-indigo-500/40 transition-colors">
            {piece.coverUrl ? (
              <img src={piece.coverUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
            ) : liveVideoThumb ? (
              <video src={`${liveVideoThumb}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
            ) : (
              <ImageOff size={16} />
            )}
          </div>
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <span className="text-sm text-white font-medium truncate group-hover/row:text-indigo-300 transition-colors">{pieceTitle(piece)}</span>
            <div className="shrink-0">
              {published ? (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${PUBLISH_CLS.published}`}>{PUBLISH_LABEL.published}</span>
              ) : future ? (
                <Countdown target={piece.publishAt!} />
              ) : piece.publishStatus ? (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${PUBLISH_CLS[piece.publishStatus]}`}
                  title={piece.publishStatus === 'error' ? (piece.publishErrorMessage ?? undefined) : undefined}
                >
                  {PUBLISH_LABEL[piece.publishStatus]}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        {preview && <LaunchPreviewModal piece={launchPiece} onClose={() => setPreview(false)} />}
      </>
    );
  }

  return (
    <>
    <div
      ref={rootRef}
      onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, input, select, textarea, [data-no-review]')) return; setReview(true); }}
      title="Revisar pieza"
      className={`flex gap-3 p-3 rounded-xl bg-white/[0.02] border cursor-pointer hover:bg-white/[0.045] transition-colors ${focused ? 'border-purple-400/60 ring-1 ring-purple-400/40' : 'border-white/5 hover:border-indigo-500/25'}`}>
      <div className="w-12 h-12 rounded-lg overflow-hidden bg-zinc-900 border border-white/5 shrink-0 flex items-center justify-center text-zinc-600">
        {piece.coverUrl ? (
          <img src={piece.coverUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <ImageOff size={16} />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm text-white font-medium truncate">{pieceTitle(piece)}</span>
          <span className="shrink-0 flex items-center gap-1.5">
            {needsAttention(piece) && (
              <span className="attention-blink inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide border bg-rose-500/15 text-rose-300 border-rose-400/50">
                <AlertTriangle size={11} /> Requiere atención
              </span>
            )}
            {!(piece.status === 'sent' && isCommitted(piece)) && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
                <Icon size={11} />
                {STATUS_LABEL[piece.status]}
              </span>
            )}
          </span>
        </div>
        {decided && piece.lastComment && (
          <p className="text-xs text-zinc-300 italic leading-relaxed">“{piece.lastComment}”</p>
        )}
        {decided && meta && <p className="text-[11px] text-zinc-500">{meta}</p>}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold pt-0.5">
          <span className={`px-2 py-0.5 rounded-full border ${piece.clientVisible ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20' : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'}`}>
            {piece.clientVisible ? 'Enviada' : 'Borrador'}
          </span>
          {stage && <span className="px-2 py-0.5 rounded-full border bg-zinc-500/10 text-zinc-300 border-zinc-500/20">{stage}</span>}
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${piece.rendered ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20'}`}>
            <Film size={11} />
            {piece.rendered ? 'Renderizada' : 'Sin render'}
          </span>
          {piece.publishStatus && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${PUBLISH_CLS[piece.publishStatus]}`}
              title={piece.publishStatus === 'error' ? (piece.publishErrorMessage ?? undefined) : undefined}
            >
              {PUBLISH_LABEL[piece.publishStatus]}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {!piece.clientVisible && (
            <button type="button" disabled={busy} onClick={() => run(() => sendPiece(piece.id))} className={btn}>
              <Send size={11} /> Enviar al cliente
            </button>
          )}
          {piece.clientVisible && (
            <button type="button" disabled={busy} onClick={() => run(() => unpublishPiece(piece.id))} className={btn}>
              <Undo2 size={11} /> Despublicar
            </button>
          )}
          {piece.jobIdMotor && (
            <button type="button" onClick={() => window.open(motorStudio(piece.jobIdMotor), '_blank', 'noopener')} className={btn}>
              <ExternalLink size={11} /> Abrir en Estudio
            </button>
          )}
          <button type="button" onClick={() => setThreadOpen((v) => !v)} className={btn} aria-expanded={threadOpen}>
            <MessageSquare size={11} /> Conversación
          </button>
        </div>
        {threadOpen && (
          <div className="pt-2" data-no-review>
            <PieceThread jobId={piece.id} mode="team" variant="admin" />
          </div>
        )}
        {err && <p className="text-[11px] text-rose-400">{err}</p>}
      </div>
    </div>
    {review && <PieceReviewModal piece={piece} brandName={brandName} onClose={() => setReview(false)} onSaved={onChanged} />}
    </>
  );
};
