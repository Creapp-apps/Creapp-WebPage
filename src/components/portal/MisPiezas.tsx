import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Facebook, Film, Images, Link2, Mail, MessageCircle, Send, Share2, X } from 'lucide-react';
import { getMyShowroomPieces, fetchPieceBlob, downloadBlob, subscribeMyShowroom } from '@/lib/showroomService';
import { planShare, nextFallback, type ShareMode, type ShareCaps } from '@/lib/sharePiece';
import type { CalendarPiece } from '@/lib/calendarTypes';

const XGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.244 2H21.5l-7.5 8.57L22.8 22h-6.9l-5.4-7.06L4.3 22H1l8.02-9.17L1.2 2h7.07l4.88 6.45L18.244 2Zm-1.2 18h1.9L7.04 3.9H5.0L17.044 20Z" /></svg>
);
import { PortalVideo } from '@/components/portal/PortalVideo';

const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };

const dateLabel = (d: Date | null): string =>
  d ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d) : '';

// Compartir archivo (mobile): solo ahí sirve prefetchear el blob.
const canShareFile = typeof navigator !== 'undefined' && !!navigator.canShare && (() => {
  try { return navigator.canShare({ files: [new File([], 'x.mp4', { type: 'video/mp4' })] }); } catch { return false; }
})();

type Blobbed = { blob: Blob; filename: string };

const Cover: React.FC<{ piece: CalendarPiece }> = ({ piece }) => {
  const [broken, setBroken] = useState(false);
  return (
    <div className="mp-cover">
      {piece.coverUrl && !broken
        ? <img src={piece.coverUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <div className="mp-ph">{piece.type === 'carousel' ? <Images size={26} /> : <Film size={26} />}</div>}
    </div>
  );
};

const Detail: React.FC<{ piece: CalendarPiece; onClose: () => void }> = ({ piece, onClose }) => {
  const isCarousel = piece.type === 'carousel';
  const [idx, setIdx] = useState(0);
  const [pre, setPre] = useState<Blobbed | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Prefetch para que el tap de Compartir sea síncrono (iOS Safari).
  useEffect(() => {
    if (isCarousel || !canShareFile) return;
    let alive = true;
    setPre(null);
    setBusy(true);
    fetchPieceBlob(piece.id, 0)
      .then((r) => { if (alive) setPre(r); })
      .catch(() => { /* sin archivo: el share cae a link/menú */ })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [piece.id, isCarousel]);

  const download = async () => {
    setDownloading(true);
    setMsg(null);
    try {
      const { blob, filename } = await fetchPieceBlob(piece.id, isCarousel ? idx : 0);
      downloadBlob(blob, filename);
    } catch {
      setMsg('No pudimos descargar la pieza.');
    } finally {
      setDownloading(false);
    }
  };

  const link = piece.permalink;

  const share = async () => {
    setMsg(null);
    const caps: ShareCaps = {
      canShareFiles: (f: File) => !!(navigator.canShare && navigator.canShare({ files: [f] })),
      canShareUrl: typeof navigator.share === 'function',
    };
    const file = pre ? new File([pre.blob], pre.filename, { type: pre.blob.type || 'video/mp4' }) : null;
    let mode: ShareMode | null = isCarousel ? 'link' : planShare({ file, permalink: piece.permalink, caps });
    while (mode) {
      if (mode === 'link' && !link) mode = 'menu';
      if (mode === 'menu') { setMenu(true); return; }
      try {
        if (mode === 'file' && file) {
          await navigator.share({ files: [file], title: 'Mi pieza', text: piece.caption ?? '' });
        } else if (link) {
          await navigator.share({ url: link, text: piece.caption ?? '' });
        }
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return;
        mode = nextFallback(mode);
      }
    }
    setMenu(true);
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setMsg('No pudimos copiar el link.'); }
  };
  const openShare = (u: string) => window.open(u, '_blank', 'noopener,noreferrer');
  const whatsapp = () => {
    if (!link) return;
    const text = ((piece.caption ? piece.caption + ' ' : '') + link).trim();
    if (/Android/i.test(navigator.userAgent)) {
      // Fuerza WhatsApp personal (wa.me lo resuelve a Business si está instalado).
      window.location.href = 'intent://send?text=' + encodeURIComponent(text) + '#Intent;scheme=whatsapp;package=com.whatsapp;end';
      return;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  };

  const slides = piece.mediaUrls;
  return (
    <div className="mp-modal" role="dialog" aria-modal="true" aria-label="Pieza" onClick={onClose}>
      <div className="mp-sheet" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mp-close" aria-label="Cerrar" onClick={onClose}><X size={18} /></button>
        {isCarousel ? (
          <>
            <div className="mp-slides">{slides[idx] && <img src={slides[idx]} alt={`Lámina ${idx + 1}`} />}</div>
            <div className="mp-slidenav">
              <button type="button" className="nav" aria-label="Anterior" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>‹</button>
              <div className="mp-dots">{slides.map((_, i) => <i key={i} className={i === idx ? 'on' : ''} />)}</div>
              <button type="button" className="nav" aria-label="Siguiente" disabled={idx >= slides.length - 1} onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}>›</button>
            </div>
          </>
        ) : (
          slides[0] && <PortalVideo src={slides[0]} poster={piece.coverUrl} />
        )}
        {piece.caption && <p className="mp-caption">{piece.caption}</p>}
        {msg && <p className="mp-msg">{msg}</p>}
        <div className="mp-actions">
          {menu && (
            <div className="mp-menu" role="menu">
              {[
                ...(link ? [
                  { k: 'copy', e: copied ? <Check size={18} /> : <Link2 size={18} />, c: copied ? '#10b981,#059669' : '#a855f7,#7c3aed', t: copied ? '¡Link copiado!' : 'Copiar link', f: copy },
                  { k: 'wa', e: <MessageCircle size={18} />, c: '#25d366,#128c7e', t: 'WhatsApp', f: whatsapp },
                  { k: 'tg', e: <Send size={18} />, c: '#38bdf8,#0284c7', t: 'Telegram', f: () => openShare('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(piece.caption ?? '')) },
                  { k: 'fb', e: <Facebook size={18} />, c: '#4f8cff,#1d4ed8', t: 'Facebook', f: () => openShare('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link)) },
                  { k: 'x', e: <XGlyph />, c: '#52525b,#18181b', t: 'X (Twitter)', f: () => openShare('https://twitter.com/intent/tweet?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(piece.caption ?? '')) },
                  { k: 'mail', e: <Mail size={18} />, c: '#fb923c,#ea580c', t: 'Email', f: () => { window.location.href = 'mailto:?subject=' + encodeURIComponent('Mi pieza') + '&body=' + encodeURIComponent(((piece.caption ? piece.caption + '\n\n' : '') + link)); } },
                ] : []),
                { k: 'dl', e: <Download size={18} />, c: '#c084fc,#9333ea', t: 'Descargar', f: download },
              ].map((o, i) => (
                <button key={o.k} type="button" role="menuitem" className="mp-opt" style={{ animationDelay: `${i * 45}ms` }} onClick={o.f}>
                  <span className="mp-emo" style={{ background: `linear-gradient(135deg,${o.c.split(',')[0]},${o.c.split(',')[1]})` }}>{o.e}</span>{o.t}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="mp-btn primary" onClick={share} disabled={busy}>
            {busy ? <span className="mp-spin" /> : <Share2 size={16} />} Compartir
          </button>
          <button type="button" className="mp-btn" onClick={download} disabled={downloading}>
            {downloading ? <span className="mp-spin" /> : <Download size={16} />} Descargar
          </button>
        </div>
      </div>
    </div>
  );
};

/** Showroom del cliente: piezas ya publicadas, con compartir y descargar. */
export const MisPiezas: React.FC<{ campaignId: string | null }> = ({ campaignId }) => {
  const [pieces, setPieces] = useState<CalendarPiece[] | undefined>(undefined);
  const [error, setError] = useState(false);
  const [sel, setSel] = useState<CalendarPiece | null>(null);

  const seq = useRef(0);
  const hasData = useRef(false);

  const load = useCallback(() => {
    const my = ++seq.current;
    getMyShowroomPieces(campaignId)
      .then((p) => { if (my !== seq.current) return; hasData.current = true; setError(false); setPieces(p); })
      .catch(() => {
        if (my !== seq.current) return;
        if (hasData.current) return; // conserva la lista ya mostrada
        setError(true); setPieces([]);
      });
  }, [campaignId]);

  useEffect(() => { hasData.current = false; setPieces(undefined); setError(false); load(); return () => { seq.current++; }; }, [load]);
  useEffect(() => subscribeMyShowroom(load), [load]);

  const close = useCallback(() => setSel(null), []);

  if (pieces === undefined) return <div className="cal-state">Cargando tus piezas…</div>;
  if (error) {
    return (
      <div className="cal-state">
        <p>No pudimos cargar tus piezas.</p>
        <button type="button" className="cal-retry" onClick={load}>Reintentar</button>
      </div>
    );
  }
  if (pieces.length === 0) {
    return <div className="cal-state"><p>Todavía no publicamos piezas. Acá vas a verlas apenas salgan.</p></div>;
  }
  return (
    <>
      <div className="mp-grid mp-enter">
        {pieces.map((p, i) => (
          <button type="button" key={p.id} className="mp-card" style={{ animationDelay: `${Math.min(i, 12) * 70}ms` }} onClick={() => setSel(p)}>
            <Cover piece={p} />
            <div className="mp-meta"><b>{TYPE_LABEL[p.type]}</b><span>{dateLabel(p.date)}</span></div>
          </button>
        ))}
      </div>
      {sel && <Detail key={sel.id} piece={sel} onClose={close} />}
    </>
  );
};
