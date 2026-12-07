import React, { useState } from 'react';
import { Images, Play } from 'lucide-react';
import type { CalendarPiece } from '@/lib/calendarTypes';

/** Miniatura de una pieza: portada si existe; si no (historias), el primer frame del MP4; si no, un ícono. */
export const PieceThumb: React.FC<{ piece: CalendarPiece; className?: string }> = ({ piece, className }) => {
  const [imgBroken, setImgBroken] = useState(false);
  const [vidBroken, setVidBroken] = useState(false);
  const videoSrc = piece.type !== 'carousel' ? piece.mediaUrls[0] : undefined;
  const ph = <span className="pt-ph">{piece.type === 'carousel' ? <Images size={22} /> : <Play size={22} fill="currentColor" />}</span>;
  return (
    <span className={`pt${className ? ' ' + className : ''}`}>
      {piece.coverUrl && !imgBroken
        ? <img src={piece.coverUrl} alt="" loading="lazy" onError={() => setImgBroken(true)} />
        : videoSrc && !vidBroken
          ? <>{ph}<video src={`${videoSrc}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden onError={() => setVidBroken(true)} /></>
          : ph}
    </span>
  );
};
