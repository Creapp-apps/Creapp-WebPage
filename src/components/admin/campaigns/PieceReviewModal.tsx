import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, Loader2, Save, X } from 'lucide-react';
import type { TrackerPiece } from '@/lib/contentTrackerTypes';
import { getPieceDetail, updatePieceCopy, type PieceDetail } from '@/lib/contentTrackerService';
import { pieceTitle, STATUS_LABEL } from '@/lib/contentTrackerView';
import { motorStudio } from '@/lib/motorStudio';
import { ThemedVideoPlayer } from '@/components/admin/launches/ThemedVideoPlayer';
import { PieceThread } from './PieceThread';

const parseTags = (raw: string): string[] =>
  raw.split(/[\s,]+/).map((t) => t.trim()).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`));

/**
 * Modal central de revisión de una pieza del tracker: preview (video / láminas), copy
 * editable a mano (caption, descripción, hashtags) y la conversación con el cliente.
 */
export const PieceReviewModal: React.FC<{ piece: TrackerPiece; brandName?: string; onClose: () => void; onSaved: () => void }> = ({ piece, brandName, onClose, onSaved }) => {
  const [shown, setShown] = useState(false);
  const [detail, setDetail] = useState<PieceDetail | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [idx, setIdx] = useState(0);

  const requestClose = () => { setShown(false); window.setTimeout(onClose, 200); };

  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setShown(false); window.setTimeout(onClose, 200); } };
    window.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(r); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    getPieceDetail(piece.id)
      .then((d) => {
        if (!alive) return;
        setDetail(d); setCaption(d.caption); setDescription(d.description); setTags(d.hashtags.join(' '));
      })
      .catch((e) => { console.error('Error cargando detalle de pieza:', e); if (alive) setLoadErr(true); });
    return () => { alive = false; };
  }, [piece.id]);

  const dirty = !!detail && (caption !== detail.caption || description !== detail.description || parseTags(tags).join(' ') !== detail.hashtags.join(' '));

  const save = async () => {
    if (saving || !detail) return;
    setSaving(true); setMsg(null);
    try {
      const hashtags = parseTags(tags);
      await updatePieceCopy(piece.id, { caption, description, hashtags });
      setDetail({ ...detail, caption, description, hashtags });
      setTags(hashtags.join(' '));
      setMsg({ ok: true, text: 'Copy guardado' });
      onSaved();
    } catch (e) {
      console.error('Error guardando copy:', e);
      setMsg({ ok: false, text: 'No se pudo guardar. Probá de nuevo.' });
    } finally {
      setSaving(false);
    }
  };

  const slides = detail?.slides ?? [];
  const safe = Math.min(idx, Math.max(slides.length - 1, 0));
  const media = !detail ? (
    <div className="w-full h-full flex items-center justify-center text-zinc-600">{loadErr ? <ImageOff size={28} /> : <Loader2 size={22} className="animate-spin" />}</div>
  ) : detail.mediaUrl ? (
    <ThemedVideoPlayer src={detail.mediaUrl} poster={detail.coverUrl ?? piece.coverUrl ?? undefined} />
  ) : slides.length > 0 ? (
    <div className="relative w-full h-full flex items-center justify-center bg-black">
      <img src={slides[safe]} alt={`Lámina ${safe + 1}`} className="w-full h-full object-contain" />
      {slides.length > 1 && (
        <>
          <button type="button" aria-label="Anterior" onClick={() => setIdx((i) => (i - 1 + slides.length) % slides.length)} className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10"><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Siguiente" onClick={() => setIdx((i) => (i + 1) % slides.length)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10"><ChevronRight size={18} /></button>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-white/80 bg-black/50 rounded-full px-2 py-0.5">{safe + 1}/{slides.length}</span>
        </>
      )}
    </div>
  ) : (detail.coverUrl ?? piece.coverUrl) ? (
    <img src={(detail.coverUrl ?? piece.coverUrl)!} alt="" className="w-full h-full object-contain bg-black" />
  ) : (
    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-zinc-600"><ImageOff size={28} /><span className="text-xs">Sin vista previa disponible</span></div>
  );

  const field = 'w-full rounded-lg bg-[#0a0a0e] border border-white/10 px-3 py-2 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-indigo-500/50 resize-y';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}
      role="dialog" aria-modal="true" onClick={requestClose}
    >
      <div
        className={`w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-white/10 bg-[#0e0e12] overflow-hidden shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${shown ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.97]'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-white/5">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">{pieceTitle(piece)}</h3>
            <p className="text-[11px] text-zinc-500 truncate">{[brandName, piece.type].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-zinc-500/10 text-zinc-300 border-zinc-500/20">{STATUS_LABEL[piece.status]}</span>
            {piece.jobIdMotor && (
              <button type="button" onClick={() => window.open(motorStudio(piece.jobIdMotor), '_blank', 'noopener')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border border-white/10 text-zinc-300 hover:bg-white/5">
                <ExternalLink size={11} /> Abrir en Estudio
              </button>
            )}
            <button type="button" onClick={requestClose} aria-label="Cerrar" className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"><X size={16} /></button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden md:grid md:grid-cols-[minmax(0,340px)_1fr]">
          <div className="bg-black aspect-[9/16] max-h-[60vh] md:max-h-none md:aspect-auto md:h-full md:min-h-[480px] w-full mx-auto">{media}</div>

          <div className="p-4 space-y-4 md:overflow-y-auto">
            {piece.lastComment && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-300 mb-1">Último pedido del cliente</p>
                <p className="text-xs text-zinc-200 whitespace-pre-wrap">{piece.lastComment}</p>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">Copy de la pieza</p>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Caption</span>
                <textarea rows={5} value={caption} onChange={(e) => setCaption(e.target.value)} disabled={!detail} className={field} />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Descripción</span>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!detail} className={field} />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">Hashtags (separados por espacio)</span>
                <textarea rows={2} value={tags} onChange={(e) => setTags(e.target.value)} disabled={!detail} className={field} />
              </label>
              <div className="flex items-center gap-3">
                <button type="button" onClick={save} disabled={!dirty || saving}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-500 text-white hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed">
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Guardar cambios
                </button>
                {msg && <span className={`text-[11px] ${msg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{msg.text}</span>}
                {loadErr && <span className="text-[11px] text-rose-400">No se pudo cargar el detalle.</span>}
              </div>
              <p className="text-[10px] text-zinc-600">Se actualiza lo que ve el cliente y el caption programado (si todavía no se publicó). El motor local conserva su copia hasta re-sincronizar.</p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">Conversación</p>
              <PieceThread jobId={piece.id} mode="team" variant="admin" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
