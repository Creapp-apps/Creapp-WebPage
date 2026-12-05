import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarClock, Eye, ImageOff, X } from 'lucide-react';
import type { LaunchPiece } from '@/lib/launchesTypes';
import { formatCountdown } from '@/lib/dashboardHoy';
import { KIND_LABEL, kindFromPlatform } from '../launches/LaunchRow';

interface Props {
  open: boolean;
  pieces: LaunchPiece[];
  now: Date;
  onClose: () => void;
  onPreview: (piece: LaunchPiece) => void;
}

const hour = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';

/** Toast modal central con las piezas del próximo lote de publicación de la agencia. */
export const NextPublicationsModal: React.FC<Props> = ({ open, pieces, now, onClose, onPreview }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const day = pieces[0]?.scheduledAt
    ? new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(pieces[0].scheduledAt))
    : '';

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-label="Próximas publicaciones de la agencia"
            className="w-full max-w-lg rounded-3xl border border-purple-500/25 bg-[#0c0b12]/95 shadow-2xl shadow-purple-950/40 overflow-hidden"
            initial={{ opacity: 0, y: 48, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 p-5 pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-300"><CalendarClock size={18} /></div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    {pieces.length === 1 ? 'Se publica 1 pieza' : `Se publican ${pieces.length} piezas`}
                  </h2>
                  <p className="text-xs text-zinc-400 first-letter:uppercase">{day}</p>
                </div>
              </div>
              <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"><X size={16} /></button>
            </div>

            <ul className="p-3 pt-1 space-y-2 max-h-[65vh] overflow-y-auto">
              {pieces.map((p, i) => (
                <motion.li
                  key={p.id}
                  initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08 + i * 0.07, type: 'spring', stiffness: 280, damping: 26 }}
                >
                  <button
                    onClick={() => onPreview(p)}
                    className="group w-full flex items-center gap-3 p-2.5 rounded-2xl border border-white/5 bg-white/[0.03] hover:bg-white/[0.07] hover:border-purple-500/30 text-left transition-colors"
                  >
                    <div className="w-14 h-[72px] rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0 flex items-center justify-center">
                      {p.coverUrl ? <img src={p.coverUrl} alt="" className="w-full h-full object-cover" /> : <ImageOff size={16} className="text-zinc-600" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-mono uppercase tracking-wide text-purple-300 truncate">{p.clientName}</div>
                      <div className="text-sm font-semibold text-white truncate">{p.title?.trim() || p.jobId}</div>
                      <div className="text-xs text-zinc-400">
                        {KIND_LABEL[kindFromPlatform(p.platform)] ?? 'Pieza'} · <span className="text-zinc-200">{hour(p.scheduledAt)}</span>
                        {p.scheduledAt && <span className="text-purple-300 font-mono"> · {formatCountdown(p.scheduledAt, now)}</span>}
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-purple-200 bg-purple-500/10 border border-purple-500/20 group-hover:bg-purple-500/20">
                      <Eye size={13} /> Ver
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default NextPublicationsModal;
