import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Facebook, Film, Images, Link2, Mail, MessageCircle, Send, Share2, X } from 'lucide-react';
import { getMyShowroomPieces, fetchPieceBlob, downloadBlob, subscribeMyShowroom } from '@/lib/showroomService';
import { planShare, nextFallback, type ShareMode, type ShareCaps } from '@/lib/sharePiece';
import type { CalendarPiece } from '@/lib/calendarTypes';
import type { PortalCampaign } from '@/lib/portalTypes';
import { BrandMarkView } from '@/components/portal/BrandMark';

const XGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M18.244 2H21.5l-7.5 8.57L22.8 22h-6.9l-5.4-7.06L4.3 22H1l8.02-9.17L1.2 2h7.07l4.88 6.45L18.244 2Zm-1.2 18h1.9L7.04 3.9H5.0L17.044 20Z" /></svg>
);
import { PortalVideo } from '@/components/portal/PortalVideo';

const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };

const dateLabel = (d: Date | null): string =>
  d ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d) : '';

// Compartir archivo (mobile): solo ahí sirve prefetchear el blob.
const canShareFile = typeof navigator !== 'undefined' && !!navigator.canShare && (() => {
  try { return navigator.canShare({ files: [new File(['x'], 'x.mp4', { type: 'video/mp4' })] }); } catch { return false; }
})();

type Blobbed = { blob: Blob; filename: string; variant?: 'original' | 'share' };

// El proxy puede devolver application/octet-stream y canShare({files}) lo rechaza: forzar video/mp4.
// Chrome Android rechaza navigator.share({files}) por encima de ~50 MB (NotAllowedError: Permission denied).
const SHARE_MAX_BYTES = 48 * 1024 * 1024;
const TOO_BIG_MSG = 'Este video es muy pesado para compartirlo directo desde el navegador. Descargalo y subilo desde tu galería.';

const toFile = (b: Blobbed): File => {
  const t = b.blob.type || '';
  return new File([b.blob], b.filename, { type: /^(video|image)\//.test(t) ? t : 'video/mp4' });
};

const Cover: React.FC<{ piece: CalendarPiece }> = ({ piece }) => {
  const [broken, setBroken] = useState(false);
  const [vidBroken, setVidBroken] = useState(false);
  // Sin portada (historias): el primer frame del MP4 hace de tapa.
  const videoSrc = piece.type !== 'carousel' ? piece.mediaUrls[0] : undefined;
  const ph = <div className="mp-ph">{piece.type === 'carousel' ? <Images size={26} /> : <Film size={26} />}</div>;
  return (
    <div className="mp-cover">
      {piece.coverUrl && !broken
        ? <img src={piece.coverUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
        : videoSrc && !vidBroken
          ? <>
              {ph}
              <video className="mp-vidthumb" src={`${videoSrc}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden onError={() => setVidBroken(true)} />
            </>
          : ph}
    </div>
  );
};

type WaitMode = 'share' | 'download' | 'open';
const WAIT_MSGS: Record<WaitMode, string[]> = {
  open: ['Abriendo tus apps…', 'Ya casi está…'],
  share: ['Descargando tu pieza…', 'Preparando tu pieza…', 'Dándole los últimos retoques…', 'Empaquetando el video en alta calidad…', 'Enviándosela a tus conocidos…', 'Ya casi está…'],
  download: ['Preparando tu descarga…', 'Empaquetando el video en alta calidad…', 'Guardándola para vos…', 'Ya casi está…'],
};

/** Modal-toast central con la marca de la campaña mientras baja el archivo. */
const WaitToast: React.FC<{
  mode: WaitMode; ready: boolean; brand?: PortalCampaign['client'];
  onGo: () => void; onLink?: () => void; onClose: () => void;
}> = ({ mode, ready, brand, onGo, onLink, onClose }) => {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % WAIT_MSGS[mode].length), 1800);
    return () => window.clearInterval(t);
  }, [mode]);
  return (
    <div className="mp-wait" role="status" aria-live="polite" onClick={(e) => e.stopPropagation()}>
      <div className="mp-wait-card">
        <button type="button" className="mp-wait-x" aria-label="Cancelar" onClick={onClose}><X size={16} /></button>
        <div className={`mp-wait-orb${ready ? ' ready' : ''}`}>
          <i className="r1" /><i className="r2" />
          <div className="mp-wait-logo">
            {ready ? <Check size={30} /> : brand ? <BrandMarkView client={brand} /> : <Share2 size={26} />}
          </div>
        </div>
        <div key={ready ? 'ok' : i} className="mp-wait-msg">{ready ? '¡Tu pieza está lista!' : WAIT_MSGS[mode][i]}</div>
        {ready
          ? <button type="button" className="mp-btn primary mp-wait-go" onClick={onGo}><Share2 size={16} /> Enviar ahora</button>
          : <div className="mp-wait-bar"><i /></div>}
        {!ready && onLink && <button type="button" className="mp-wait-link" onClick={onLink}>Compartir solo el link</button>}
      </div>
    </div>
  );
};

const Detail: React.FC<{ piece: CalendarPiece; brand?: PortalCampaign['client']; onClose: () => void }> = ({ piece, brand, onClose }) => {
  const isCarousel = piece.type === 'carousel';
  const [idx, setIdx] = useState(0);
  const [pre, setPre] = useState<Blobbed | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [preFailed, setPreFailed] = useState(false);
  const [preErr, setPreErr] = useState('');
  const [wait, setWait] = useState<null | WaitMode>(null);
  const preP = useRef<Promise<Blobbed | null> | null>(null);
  const cancelled = useRef(false);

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
    setPreFailed(false);
    setPreErr('');
    // En segundo plano: Compartir siempre está activo; si el archivo aún no llegó, se muestra el aviso de espera.
    preP.current = fetchPieceBlob(piece.id, 0, 'share')
      .then((r) => { if (alive) setPre(r); return r; })
      .catch((e) => { if (alive) { setPreFailed(true); setPreErr(String((e as Error)?.message || 'error')); } return null; });
    return () => { alive = false; preP.current = null; };
  }, [piece.id, isCarousel]);

  const download = async () => {
    setDownloading(true);
    setMsg(null);
    const showWait = !isCarousel && !(pre && pre.variant !== 'share');
    cancelled.current = false;
    if (showWait) setWait('download');
    try {
      let got: Blobbed | null;
      if (isCarousel) got = await fetchPieceBlob(piece.id, idx);
      else if (pre && pre.variant !== 'share') got = pre;
      else got = await fetchPieceBlob(piece.id, 0);
      if (!got) throw new Error('sin archivo');
      if (!cancelled.current) downloadBlob(got.blob, got.filename);
    } catch {
      if (!cancelled.current) setMsg('No pudimos descargar la pieza.');
    } finally {
      setDownloading(false);
      setWait((w) => (w === 'download' ? null : w));
    }
  };

  const link = piece.permalink;

  // Devuelve el archivo (el precargado, o lo vuelve a pedir si falló/no llegó). Nunca lanza.
  const ensureFile = async (): Promise<{ file: Blobbed | null; err: string }> => {
    if (pre) return { file: pre, err: '' };
    if (preP.current && !preFailed) {
      const r = await preP.current;
      if (r) return { file: r, err: '' };
    }
    try {
      const r = await fetchPieceBlob(piece.id, 0, 'share');
      setPre(r); setPreFailed(false); setPreErr('');
      return { file: r, err: '' };
    } catch (e) {
      const m = String((e as Error)?.message || 'error');
      setPreFailed(true); setPreErr(m);
      return { file: null, err: m };
    }
  };

  // Video sin archivo listo: toast animado "Descargando…"; al llegar pasa a "¡Lista!" + "Enviar ahora"
  // (gesto nuevo del usuario, que el sistema exige para abrir el selector de compartir).
  const prepareFile = async () => {
    setMsg(null);
    setMenu(false);
    cancelled.current = false;
    setWait('share');
    const { file, err } = await ensureFile();
    if (cancelled.current) return;
    if (!file) {
      setWait(null);
      setMsg(`No pudimos preparar el video (${err}). Podés descargarlo o compartir el link.`);
      setMenu(true);
    }
  };

  const share = () => {
    if (!isCarousel && canShareFile && !pre) { void prepareFile(); return; }
    void runShare(pre);
  };

  const describe = (e: unknown) => {
    const x = e as { name?: string; message?: string };
    return `${x?.name || 'Error'}${x?.message ? ': ' + x.message : ''}`;
  };

  const runShare = async (preArg: Blobbed | null, forceLink = false) => {
    setMsg(null);
    // Video en móvil: nunca degradar en silencio a "texto + link" (en Estados sale como lienzo de texto).
    if (!isCarousel && canShareFile && !forceLink) {
      if (!preArg) { void prepareFile(); return; }
      const f = toFile(preArg);
      if (f.size > SHARE_MAX_BYTES) { setMsg(TOO_BIG_MSG); setMenu(true); return; }
      if (!(navigator.canShare && navigator.canShare({ files: [f] }))) {
        setMsg(`Este dispositivo no permite compartir el video (${f.type}, ${(f.size / 1048576).toFixed(1)} MB). Descargalo para compartirlo.`);
        setMenu(true);
        return;
      }
      setMenu(false);
      setWait('open');
      try {
        await navigator.share({ files: [f], title: 'Mi pieza', text: piece.caption ?? '' });
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return;
        setMsg((e as DOMException)?.name === 'NotAllowedError' ? TOO_BIG_MSG : `No se pudo compartir el video (${describe(e)}). Descargalo para compartirlo.`);
        setMenu(true);
      } finally {
        setWait((w) => (w === 'open' ? null : w));
      }
      return;
    }
    const caps: ShareCaps = {
      canShareFiles: (f: File) => !!(navigator.canShare && navigator.canShare({ files: [f] })),
      canShareUrl: typeof navigator.share === 'function',
    };
    const file = preArg ? toFile(preArg) : null;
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
  const whatsapp = async () => {
    // Video: el intent/wa.me solo admite texto (en Estados sale como lienzo de texto).
    // Con el archivo por el compartir del sistema, WhatsApp ofrece Estado y chats con el video.
    if (!isCarousel && canShareFile) { share(); return; }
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
        {wait && (
          <WaitToast
            mode={wait}
            ready={wait === 'share' && !!pre}
            brand={brand}
            onClose={() => { cancelled.current = true; setWait(null); }}
            onGo={() => { setWait(null); void runShare(pre); }}
            onLink={wait === 'share' ? () => { setWait(null); void runShare(null, true); } : undefined}
          />
        )}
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
        {msg && !menu && <p className="mp-msg">{msg}</p>}
        <div className="mp-actions">
          {menu && (
            <div className="mp-menu" role="menu">
              {msg && <p className="mp-msg mp-menu-msg">{msg}</p>}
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
          <button type="button" className="mp-btn primary" onClick={share}>
            <Share2 size={16} /> Compartir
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
export const MisPiezas: React.FC<{ campaignId: string | null; brand?: PortalCampaign['client']; openPieceId?: string | null; onOpened?: () => void }> = ({ campaignId, brand, openPieceId, onOpened }) => {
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

  // Deep link desde el aviso push: abre la pieza publicada.
  const deepOpened = useRef(false);
  useEffect(() => {
    if (!openPieceId || deepOpened.current || !pieces) return;
    const hit = pieces.find((p) => p.id === openPieceId);
    if (hit) { deepOpened.current = true; setSel(hit); onOpened?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPieceId, pieces]);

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
      {sel && <Detail key={sel.id} piece={sel} brand={brand} onClose={close} />}
    </>
  );
};
