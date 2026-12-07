import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CalendarDays, ChevronRight, PartyPopper, X } from 'lucide-react';
import type { CalendarPiece } from '@/lib/calendarTypes';
import { nextPublication } from '@/lib/portalHome';
import { PieceThumb } from '@/components/portal/PieceThumb';
import { PortalVideo } from '@/components/portal/PortalVideo';

const TZ = 'America/Argentina/Buenos_Aires';
const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };

/** "martes 8 de diciembre · 21:11 hs" (hora de Buenos Aires, 24 h). */
const whenLabel = (d: Date): string => {
  const f = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const wd = String(p.weekday ?? '');
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)} ${p.day} de ${p.month} · ${p.hour}:${p.minute} hs`;
};

/** Primera línea del caption, recortada, como bajada de la tarjeta. */
const blurb = (caption: string | null): string => {
  const first = (caption ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return first.length > 110 ? first.slice(0, 107).trimEnd() + '…' : first;
};

const parts = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
};

const Countdown: React.FC<{ ms: number }> = ({ ms }) => {
  const p = parts(ms);
  const cells: [number, string][] = p.d > 0
    ? [[p.d, 'días'], [p.h, 'horas'], [p.m, 'min']]
    : [[p.h, 'horas'], [p.m, 'min'], [p.s, 'seg']];
  return (
    <span className="np-count" aria-label="Tiempo restante">
      {cells.map(([n, l]) => (
        <span key={l} className="np-cell"><b>{String(n).padStart(2, '0')}</b><span>{l}</span></span>
      ))}
    </span>
  );
};

const Preview: React.FC<{ piece: CalendarPiece }> = ({ piece }) => {
  const [idx, setIdx] = useState(0);
  const slides = piece.mediaUrls;
  if (piece.type === 'carousel' && slides.length > 0) {
    return (
      <div className="np-prev">
        <div className="np-slides"><img src={slides[idx]} alt={`Lámina ${idx + 1}`} /></div>
        {slides.length > 1 && (
          <div className="mp-slidenav">
            <button type="button" className="nav" aria-label="Anterior" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>‹</button>
            <div className="mp-dots">{slides.map((_, i) => <i key={i} className={i === idx ? 'on' : ''} />)}</div>
            <button type="button" className="nav" aria-label="Siguiente" disabled={idx >= slides.length - 1} onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}>›</button>
          </div>
        )}
      </div>
    );
  }
  if (piece.type !== 'carousel' && slides[0]) return <div className="np-prev"><PortalVideo src={slides[0]} poster={piece.coverUrl} /></div>;
  return (
    <div className="np-prev">
      <div className="np-slides">{piece.coverUrl ? <img src={piece.coverUrl} alt="" /> : <PieceThumb piece={piece} />}</div>
    </div>
  );
};

const NextModal: React.FC<{ piece: CalendarPiece; now: number; onClose: () => void; onCalendar: () => void }> = ({ piece, now, onClose, onCalendar }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const date = piece.date as Date;
  return (
    <div className="np-modal" role="dialog" aria-modal="true" aria-label="Próxima publicación" onClick={onClose}>
      <div className="np-sheet" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mp-close" aria-label="Cerrar" onClick={onClose}><X size={18} /></button>
        <div className="np-eyebrow"><CalendarClock size={14} /> Próxima publicación · {TYPE_LABEL[piece.type] ?? piece.type}</div>
        <Preview piece={piece} />
        <div className="np-when">{whenLabel(date)}</div>
        <Countdown ms={date.getTime() - now} />
        {piece.caption && <p className="mp-caption">{piece.caption}</p>}
        <button type="button" className="mp-btn" onClick={onCalendar}><CalendarDays size={16} /> Ver en el calendario</button>
      </div>
    </div>
  );
};

interface Props {
  pieces: CalendarPiece[] | undefined;
  onCalendar: () => void;
  onPieces: () => void;
}

/** "Próxima pieza a publicar" con cuenta regresiva en vivo. Al tocarla abre la vista previa. */
export const NextPieceCard: React.FC<Props> = ({ pieces, onCalendar, onPieces }) => {
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const next = useMemo(() => (pieces ? nextPublication(pieces, new Date(now)) : null), [pieces, now]);

  if (pieces === undefined) return <div className="np-card np-skel" aria-busy="true" />;

  if (!next || !next.date) {
    if (pieces.length === 0) return null;
    return (
      <button type="button" className="np-card np-done" onClick={onPieces}>
        <span className="np-done-ic"><PartyPopper size={22} /></span>
        <span className="np-done-txt"><b>Campaña completa</b><span>Todas tus piezas salieron al aire. Tocá para verlas y compartirlas.</span></span>
        <ChevronRight size={18} />
      </button>
    );
  }

  const text = blurb(next.caption);
  return (
    <>
      <button type="button" className="np-card" onClick={() => setOpen(true)} aria-label="Ver la próxima publicación">
        <span className="np-glow" aria-hidden />
        <PieceThumb piece={next} className="np-thumb" />
        <span className="np-body">
          <span className="np-eyebrow"><CalendarClock size={13} /> Próxima pieza a publicar</span>
          <span className="np-type">{TYPE_LABEL[next.type] ?? next.type}</span>
          {text && <span className="np-blurb">{text}</span>}
          <span className="np-date">{whenLabel(next.date)}</span>
          <Countdown ms={next.date.getTime() - now} />
        </span>
        <ChevronRight size={18} className="np-chev" />
      </button>
      {open && <NextModal piece={next} now={now} onClose={() => setOpen(false)} onCalendar={() => { setOpen(false); onCalendar(); }} />}
    </>
  );
};
