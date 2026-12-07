import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2, ClipboardCheck, CalendarDays, BarChart3, ArrowRight, Inbox, ChevronRight,
} from 'lucide-react';
import type { PortalCampaign } from '@/lib/portalTypes';
import type { PortalSection } from '@/components/portal/PortalShell';
import { BrandMarkView } from '@/components/portal/BrandMark';
import { getMyCalendarPieces } from '@/lib/calendarService';
import type { CalendarPiece } from '@/lib/calendarTypes';
import { upcomingPublications } from '@/lib/portalHome';
import { NextPieceCard } from '@/components/portal/NextPieceCard';
import { PieceThumb } from '@/components/portal/PieceThumb';
import { WeekStrip, LastPublishedCard, BestPieceCard, IdeaCta } from '@/components/portal/HomeWidgets';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const mesLabel = (month: string | null): string => {
  const m = /^(\d{4})-(\d{2})/.exec(month ?? '');
  return m ? MESES[Number(m[2]) - 1] ?? '' : '';
};
const dayLabel = (d: Date): string =>
  new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

interface Props {
  campaign: PortalCampaign;
  campaignId: string | null;
  onNavigate: (s: PortalSection) => void;
  pendingCount: number;
  /** Mensajes sin leer en la Bandeja (0 si no aplica). */
  inboxCount?: number;
  /** Abre una pieza publicada en Mis Piezas (compartir/descargar). */
  onOpenPiece?: (id: string) => void;
}

/** Home del portal: resumen de la campaña con estado, próximas publicaciones, rail
 * de piezas y atajos a las secciones. Spec §5.2. Acentos del tema del cliente. */
export const PortalHome: React.FC<Props> = ({ campaign, campaignId, onNavigate, pendingCount, inboxCount = 0, onOpenPiece }) => {
  const [cal, setCal] = useState<CalendarPiece[] | undefined>(undefined);
  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    let alive = true;
    getMyCalendarPieces(campaignId).then((p) => alive && setCal(p)).catch(() => alive && setCal([]));
    return () => { alive = false; };
  }, [campaignId]);

  const live = !!campaign.live;
  const mes = mesLabel(campaign.month);
  // La primera es la "próxima pieza" (tarjeta destacada); acá van las que le siguen.
  const upcoming = useMemo(() => (cal ? upcomingPublications(cal, now, 4).slice(1) : []), [cal, now]);
  const attention = !live && pendingCount > 0;

  return (
    <div className="home">
      <header className="home-head">
        <div className="home-brand"><BrandMarkView client={campaign.client} /></div>
        <div className="home-eyebrow">{campaign.client.name}{mes ? ` · Campaña de ${mes}` : ''}</div>
        <h1 className="home-title">{campaign.title || (mes ? `Campaña de ${mes}` : 'Tu campaña')}</h1>
        {campaign.concept && <p className="home-concept">{campaign.concept}</p>}
      </header>

      <NextPieceCard pieces={cal} onCalendar={() => onNavigate('calendario')} onPieces={() => onNavigate('piezas')} />

      {(attention || inboxCount > 0) && (
        <div className="home-attn">
          {attention && (
            <button type="button" onClick={() => onNavigate('revision')}>
              <span className="home-attn-ic warn"><ClipboardCheck size={18} /></span>
              <span><b>{pendingCount === 1 ? '1 pieza espera tu mirada' : `${pendingCount} piezas esperan tu mirada`}</b><em>Aprobala o pedí cambios</em></span>
              <ChevronRight size={18} />
            </button>
          )}
          {inboxCount > 0 && (
            <button type="button" onClick={() => onNavigate('bandeja')}>
              <span className="home-attn-ic"><Inbox size={18} /></span>
              <span><b>{inboxCount === 1 ? '1 mensaje nuevo' : `${inboxCount} mensajes nuevos`}</b><em>Respuesta de tu equipo en la Bandeja</em></span>
              <ChevronRight size={18} />
            </button>
          )}
        </div>
      )}

      {cal && cal.length > 0 && <WeekStrip pieces={cal} onCalendar={() => onNavigate('calendario')} />}

      {cal && cal.length > 0 && <LastPublishedCard pieces={cal} onShare={(id) => (onOpenPiece ? onOpenPiece(id) : onNavigate('piezas'))} />}

      <BestPieceCard onInsights={() => onNavigate('insights')} />

      {upcoming.length > 0 && (
        <section className="home-sec">
          <div className="home-sec-head">
            <h2>Después</h2>
            <button type="button" className="home-link" onClick={() => onNavigate('calendario')}>Ver calendario <ArrowRight size={14} /></button>
          </div>
          <div className="home-upcoming">
            {upcoming.map((p) => (
              <button type="button" key={p.id} className="home-up" aria-label={`Ver ${p.date ? dayLabel(p.date) : 'publicación'} en el calendario`} onClick={() => onNavigate('calendario')}>
                <PieceThumb piece={p} />
                <span className="home-up-date">{p.date ? dayLabel(p.date) : ''}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="home-sec">
        <div className="home-sec-head">
          <h2>Tus piezas</h2>
          <button type="button" className="home-link" onClick={() => onNavigate(live ? 'calendario' : 'revision')}>
            {live ? 'Ver calendario' : `Revisar ${pendingCount > 0 ? `(${pendingCount})` : ''}`} <ArrowRight size={14} />
          </button>
        </div>
        {live ? (
          cal && cal.length > 0 ? (
            <div className="home-rail">
              {cal.map((p) => (
                <button type="button" key={p.id} className="home-piece" aria-label="Ver en el calendario" onClick={() => onNavigate('calendario')}>
                  <PieceThumb piece={p} />
                  {p.published && <span className="home-piece-ok"><CheckCircle2 size={14} /></span>}
                </button>
              ))}
            </div>
          ) : (
            <p className="home-empty">Cuando se publiquen tus piezas vas a verlas acá.</p>
          )
        ) : campaign.pieces.length > 0 ? (
          <div className="home-rail">
            {campaign.pieces.map((pc) => (
              <button type="button" key={pc.id} className="home-piece" aria-label={`Revisar ${pc.title}`} onClick={() => onNavigate('revision')} title={pc.title}>
                {pc.coverUrl
                  ? <img src={pc.coverUrl} alt="" loading="lazy" />
                  : <span className="home-piece-noc" />}
                {pc.status === 'approved' && <span className="home-piece-ok"><CheckCircle2 size={14} /></span>}
              </button>
            ))}
          </div>
        ) : (
          <p className="home-empty">Todavía estamos preparando las piezas de esta campaña.</p>
        )}
      </section>

      {!live && <IdeaCta onClick={() => onNavigate('bandeja')} />}

      <div className="home-shortcuts">
        {!live && <button type="button" onClick={() => onNavigate('revision')}><ClipboardCheck size={17} /> Revisión</button>}
        <button type="button" onClick={() => onNavigate('calendario')}><CalendarDays size={17} /> Calendario</button>
        <button type="button" onClick={() => onNavigate('insights')}><BarChart3 size={17} /> Insights</button>
      </div>
    </div>
  );
};
