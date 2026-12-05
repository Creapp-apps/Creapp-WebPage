import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemedVideoPlayer } from '../launches/ThemedVideoPlayer';
import { ChevronLeft, ChevronRight, Check, Clock, Instagram, X, Film, Images, Loader2, Download, Package } from 'lucide-react';
import { downloadPieceMedia, downloadPieceZip } from '@/lib/pieceDownload';
import { getCampaignCalendarPieces } from '@/lib/adminCalendarService';
import { subscribeTracker } from '@/lib/contentTrackerService';
import { cellState, monthGrid, toLocalDayKey, firstPieceMonth } from '@/lib/calendarMapper';
import type { CalendarPiece } from '@/lib/calendarTypes';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TYPE_LABEL: Record<string, string> = { reel: 'Reel', carousel: 'Carrusel', story: 'Historia' };

const monthLabel = (year: number, month0: number): string =>
  new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(year, month0, 1));

const timeLabel = (d: Date): string =>
  new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

const dateLabel = (d: Date): string =>
  new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

const STATE_STYLE = {
  future: 'border-indigo-500/40 bg-indigo-500/10',
  in_process: 'border-amber-500/50 bg-amber-500/10',
  published: 'border-emerald-500/50 bg-emerald-500/10',
} as const;

type MonthKey = { year: number; month0: number };

interface Props { clientSlug: string; campaignId: string; live: boolean; onLoaded?: (pieces: CalendarPiece[]) => void }

/** Calendario interactivo de la campaña para el equipo: mes a mes, portada por día y detalle de la pieza. */
export const AdminCampaignCalendar: React.FC<Props> = ({ clientSlug, campaignId, live, onLoaded }) => {
  const [pieces, setPieces] = useState<CalendarPiece[] | undefined>(undefined);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [month, setMonth] = useState<MonthKey | null>(null);
  const [selected, setSelected] = useState<CalendarPiece[] | null>(null);
  const [selIdx, setSelIdx] = useState(0);
  const [slide, setSlide] = useState(0);
  const [dl, setDl] = useState<'media' | 'zip' | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);
  const runDownload = async (kind: 'media' | 'zip', piece: CalendarPiece) => {
    setDl(kind); setDlError(null);
    try { await (kind === 'zip' ? downloadPieceZip(piece) : downloadPieceMedia(piece)); }
    catch (e) { setDlError(e instanceof Error ? e.message : 'No se pudo descargar.'); }
    finally { setDl(null); }
  };

  const load = useCallback(() => {
    setError(false);
    getCampaignCalendarPieces(clientSlug, campaignId, live)
      .then((r) => { setPieces(r); onLoaded?.(r); })
      .catch((e) => { console.error('Calendario de campaña:', e); setError(true); setPieces([]); });
  }, [clientSlug, campaignId, live, onLoaded]);

  useEffect(() => { setPieces(undefined); setMonth(null); load(); }, [load]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeTracker(() => { if (timer) clearTimeout(timer); timer = setTimeout(load, 300); });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalendarPiece[]>();
    for (const p of pieces ?? []) {
      if (!p.date) continue;
      const k = toLocalDayKey(p.date.toISOString());
      (m.get(k) ?? m.set(k, []).get(k)!).push(p);
    }
    return m;
  }, [pieces]);

  const monthsWithPieces = useMemo(() => {
    const s = new Set<string>();
    for (const p of pieces ?? []) {
      if (!p.date) continue;
      const [y, m] = toLocalDayKey(p.date.toISOString()).split('-').map(Number);
      s.add(`${y}-${m - 1}`);
    }
    return s;
  }, [pieces]);

  if (pieces === undefined) {
    return <div className="flex items-center justify-center gap-2 py-16 text-zinc-500 text-sm"><Loader2 size={16} className="animate-spin" /> Cargando calendario…</div>;
  }
  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-sm text-rose-300 text-center space-y-3">
        <p>No pudimos cargar el calendario.</p>
        <button type="button" onClick={load} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10">Reintentar</button>
      </div>
    );
  }
  if (pieces.length === 0) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0e0e12] p-10 text-center text-sm text-zinc-400">
        Esta campaña todavía no tiene piezas programadas.
      </div>
    );
  }

  const base: MonthKey = month ?? firstPieceMonth(pieces, now);
  const shift = (delta: number) => {
    const d = new Date(base.year, base.month0 + delta, 1);
    setMonth({ year: d.getFullYear(), month0: d.getMonth() });
  };
  const canShift = (delta: number): boolean => {
    const d = new Date(base.year, base.month0 + delta, 1);
    for (const k of monthsWithPieces) {
      const [y, m] = k.split('-').map(Number);
      const cmp = (y - d.getFullYear()) * 12 + (m - d.getMonth());
      if (delta < 0 ? cmp <= 0 : cmp >= 0) return true;
    }
    return false;
  };

  const grid = monthGrid(base.year, base.month0);
  const todayKey = toLocalDayKey(now.toISOString());
  const unscheduled = pieces.filter((p) => !p.date).length;
  const sel = selected?.[selIdx];
  const slides = sel && sel.type === 'carousel' ? sel.mediaUrls : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-4">
        <button type="button" aria-label="Mes anterior" disabled={!canShift(-1)} onClick={() => shift(-1)}
          className="w-9 h-9 grid place-items-center rounded-xl bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed">
          <ChevronLeft size={18} />
        </button>
        <h3 className="text-lg font-bold text-white capitalize min-w-[200px] text-center">{monthLabel(base.year, base.month0)}</h3>
        <button type="button" aria-label="Mes siguiente" disabled={!canShift(1)} onClick={() => shift(1)}
          className="w-9 h-9 grid place-items-center rounded-xl bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {grid.map((dayKey, i) => {
          if (!dayKey) return <div key={i} className="aspect-[3/4]" />;
          const dayNum = Number(dayKey.slice(-2));
          const dayPieces = byDay.get(dayKey) ?? [];
          const head = dayPieces[0];
          const isToday = dayKey === todayKey;
          const state = head ? cellState(head, now) : null;
          return (
            <button
              key={i}
              type="button"
              disabled={!head}
              onClick={() => { if (head) { setSelected(dayPieces); setSelIdx(0); setSlide(0); } }}
              aria-label={head ? `${dayNum}: ${head.caption ?? 'pieza programada'}` : `${dayNum}`}
              className={`relative aspect-[3/4] rounded-xl overflow-hidden text-left border transition-colors ${
                head ? `${STATE_STYLE[state!]} hover:brightness-125 cursor-pointer` : 'border-white/5 bg-[#0e0e12] cursor-default'
              } ${isToday ? 'ring-2 ring-purple-400/70' : ''}`}
            >
              <span className={`absolute top-1.5 left-2 z-10 text-xs font-bold ${head ? 'text-white drop-shadow' : 'text-zinc-600'}`}>{dayNum}</span>
              {head?.coverUrl && <img src={head.coverUrl} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover opacity-70" />}
              {head && (
                <>
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/30" />
                  <span className="absolute bottom-1.5 left-1.5 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/60 text-[10px] font-semibold text-white">
                    {state === 'published' ? <Check size={11} className="text-emerald-400" />
                      : state === 'in_process' ? <Clock size={11} className="text-amber-300" />
                      : (head.date ? timeLabel(head.date) : '')}
                  </span>
                  {dayPieces.length > 1 && (
                    <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-white">+{dayPieces.length - 1}</span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-indigo-500/60" /> Programado</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-amber-500/60" /> En proceso</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-500/60" /> Publicado</span>
        {unscheduled > 0 && <span className="text-zinc-500">· {unscheduled} sin fecha</span>}
      </div>

      {sel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Pieza de la campaña" onClick={() => setSelected(null)}>
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-auto rounded-2xl bg-[#0e0e12] border border-white/10 grid md:grid-cols-[minmax(0,320px)_1fr]" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Cerrar" onClick={() => setSelected(null)} className="absolute top-3 right-3 z-10 w-8 h-8 grid place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
              <X size={16} />
            </button>
            <div className="bg-black flex items-center justify-center min-h-[280px]">
              {sel.type !== 'carousel' && sel.mediaUrls[0] ? (
                <div className="w-full aspect-[9/16] max-h-[80vh]"><ThemedVideoPlayer key={sel.id} src={sel.mediaUrls[0]} poster={sel.coverUrl ?? undefined} /></div>
              ) : slides.length > 0 ? (
                <div className="relative w-full">
                  <img key={slide} src={slides[slide]} alt={`Lámina ${slide + 1}`} className="w-full object-contain" />
                  <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-3 text-xs text-white">
                    <button type="button" aria-label="Lámina anterior" onClick={() => setSlide((s) => Math.max(0, s - 1))} className="w-7 h-7 rounded-full bg-black/60 hover:bg-black/80">‹</button>
                    <span className="px-2 py-0.5 rounded-full bg-black/60">{slide + 1} / {slides.length}</span>
                    <button type="button" aria-label="Lámina siguiente" onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))} className="w-7 h-7 rounded-full bg-black/60 hover:bg-black/80">›</button>
                  </div>
                </div>
              ) : sel.coverUrl ? (
                <img src={sel.coverUrl} alt="" className="w-full object-contain" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-500 text-xs"><Film size={28} /> Pieza en preparación</div>
              )}
            </div>
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 text-[11px] font-semibold">
                  {sel.type === 'carousel' ? <Images size={12} /> : <Film size={12} />} {TYPE_LABEL[sel.type]}
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                  sel.published ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : sel.date && sel.date <= now ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                    : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
                }`}>
                  {sel.published ? 'Publicado' : sel.date && sel.date <= now ? 'En proceso' : 'Programado'}
                </span>
              </div>
              {sel.date && <p className="text-sm text-zinc-300 capitalize">{dateLabel(sel.date)} · {timeLabel(sel.date)} hs</p>}
              {selected!.length > 1 && (
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <button type="button" aria-label="Pieza anterior" disabled={selIdx === 0} onClick={() => { setSelIdx((s) => s - 1); setSlide(0); }} className="px-2 py-0.5 rounded bg-white/5 disabled:opacity-30">‹</button>
                  <span>{selIdx + 1} / {selected!.length} ese día</span>
                  <button type="button" aria-label="Pieza siguiente" disabled={selIdx === selected!.length - 1} onClick={() => { setSelIdx((s) => s + 1); setSlide(0); }} className="px-2 py-0.5 rounded bg-white/5 disabled:opacity-30">›</button>
                </div>
              )}
              {sel.caption && <p className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">{sel.caption}</p>}
              {(sel.mediaUrls.length > 0 || sel.coverUrl) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {sel.mediaUrls.length > 0 && (
                    <button type="button" disabled={dl !== null} onClick={() => runDownload('media', sel)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold">
                      {dl === 'media' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      {sel.type === 'carousel' ? 'Descargar láminas' : 'Descargar video'}
                    </button>
                  )}
                  <button type="button" disabled={dl !== null} onClick={() => runDownload('zip', sel)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-50 text-zinc-200 text-xs font-semibold">
                    {dl === 'zip' ? <Loader2 size={14} className="animate-spin" /> : <Package size={14} />}
                    Pieza completa (ZIP)
                  </button>
                  {dlError && <p className="w-full text-xs text-red-400">{dlError}</p>}
                </div>
              )}
              {sel.permalink && (
                <a href={sel.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-300 hover:text-pink-200">
                  <Instagram size={14} /> Ver en Instagram
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCampaignCalendar;
