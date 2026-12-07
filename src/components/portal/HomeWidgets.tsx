import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Eye, Heart, Instagram, Lightbulb, MessageCircle, Share2, Sparkles, ChevronRight } from 'lucide-react';
import type { CalendarPiece } from '@/lib/calendarTypes';
import { agoLabel, lastPublished, weekDays } from '@/lib/portalHome';
import { getMyInsights } from '@/lib/insightsService';
import { topPieces } from '@/lib/insightsMapper';
import type { PieceInsight } from '@/lib/insightsTypes';
import { PieceThumb } from '@/components/portal/PieceThumb';

const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };
const nf = new Intl.NumberFormat('es-AR');

/** Los próximos 7 días: puntos en los días que sale algo. Tocar lleva al calendario. */
export const WeekStrip: React.FC<{ pieces: CalendarPiece[]; onCalendar: () => void }> = ({ pieces, onCalendar }) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const days = useMemo(() => weekDays(pieces, now), [pieces, now]);
  if (!days.some((d) => d.items.some((p) => !p.published))) return null;
  return (
    <section className="home-sec">
      <div className="home-sec-head"><h2>Esta semana</h2></div>
      <button type="button" className="hw-week" onClick={onCalendar} aria-label="Ver el calendario">
        {days.map((d) => {
          const pending = d.items.filter((p) => !p.published);
          return (
            <span key={d.key} className={`hw-day${d.today ? ' today' : ''}${pending.length ? ' has' : ''}`}>
              <span className="hw-wd">{d.wd}</span>
              <b>{d.num}</b>
              <span className="hw-dots" aria-hidden>
                {pending.slice(0, 3).map((p) => <i key={p.id} className={p.type} />)}
              </span>
            </span>
          );
        })}
      </button>
    </section>
  );
};

/** La última pieza publicada, con acceso directo a compartirla o verla en Instagram. */
export const LastPublishedCard: React.FC<{ pieces: CalendarPiece[]; onShare: (id: string) => void }> = ({ pieces, onShare }) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const last = useMemo(() => lastPublished(pieces), [pieces]);
  if (!last || !last.date) return null;
  return (
    <section className="home-sec">
      <div className="home-sec-head"><h2>Última publicada</h2></div>
      <div className="hw-last">
        <button type="button" className="hw-last-thumb" onClick={() => onShare(last.id)} aria-label="Abrir la pieza">
          <PieceThumb piece={last} />
        </button>
        <div className="hw-last-body">
          <span className="hw-ago">Salió {agoLabel(last.date, now)}</span>
          <span className="hw-last-type">{TYPE_LABEL[last.type] ?? last.type}</span>
          <div className="hw-last-actions">
            <button type="button" className="hw-btn primary" onClick={() => onShare(last.id)}><Share2 size={15} /> Compartir</button>
            {last.permalink && (
              <a className="hw-btn" href={last.permalink} target="_blank" rel="noopener noreferrer"><Instagram size={15} /> Ver en Instagram</a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

/** La pieza con más alcance de la campaña (datos de Insights, cacheados). Silenciosa si no hay datos. */
export const BestPieceCard: React.FC<{ onInsights: () => void }> = ({ onInsights }) => {
  const [best, setBest] = useState<PieceInsight | null>(null);
  useEffect(() => {
    let alive = true;
    getMyInsights()
      .then((r) => {
        if (!alive || r.payload.needsConnection) return;
        const top = topPieces(r.payload.pieces, 'reach')[0];
        if (top && top.reach != null && top.reach > 0) setBest(top);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!best) return null;
  return (
    <section className="home-sec">
      <div className="home-sec-head"><h2>Tu pieza con más alcance</h2></div>
      <button type="button" className="hw-best" onClick={onInsights}>
        <span className="hw-best-cover">{best.coverUrl ? <img src={best.coverUrl} alt="" loading="lazy" /> : <Sparkles size={20} />}</span>
        <span className="hw-best-body">
          <span className="hw-best-reach"><Eye size={16} /> <b>{nf.format(best.reach ?? 0)}</b> personas alcanzadas</span>
          <span className="hw-best-row">
            {best.likes != null && <span><Heart size={13} /> {nf.format(best.likes)}</span>}
            {best.comments != null && <span><MessageCircle size={13} /> {nf.format(best.comments)}</span>}
            {best.saved != null && <span><Bookmark size={13} /> {nf.format(best.saved)}</span>}
          </span>
          {best.caption && <span className="hw-best-cap">{best.caption}</span>}
        </span>
        <ChevronRight size={18} className="hw-chev" />
      </button>
    </section>
  );
};

/** Acceso directo a la Bandeja para sugerir una pieza al equipo. */
export const IdeaCta: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" className="hw-idea" onClick={onClick}>
    <span className="hw-idea-ic"><Lightbulb size={20} /></span>
    <span className="hw-idea-txt"><b>¿Tenés una idea para una pieza?</b><span>Mandásela a tu equipo desde la Bandeja.</span></span>
    <ChevronRight size={18} />
  </button>
);
