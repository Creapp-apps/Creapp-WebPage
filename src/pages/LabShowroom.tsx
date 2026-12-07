// LabShowroom — "Entrá y mirá cómo funciona" (ref. Sonny Parker): sección anclada con dos palabras gigantes
// que se cruzan y un anillo 3D de proyectos que sube desde abajo y gira con el scroll. Click en una tarjeta =
// ventana de navegador flotante (slide-in) con el sitio real, interactivo, en un iframe.

import React, { useEffect, useRef, useState } from 'react';
import { WorksWheel } from '../components/ui/works-wheel';

export interface ShowItem {
    id: string;
    name: string;
    tag: string;
    url: string;
    display: string;
    shot: string;
    /** Producto propio (cuenta en el contador de "productos en producción"). */
    own?: boolean;
    /** Logo oficial para la barra de la ventana (si existe). */
    mark?: string;
    markH?: number;
    /** Cubierta de marca (tarjeta del anillo): color base, tinta, acento y tipografía oficial. */
    tone: string;
    ink?: string;
    accent: string;
    font: string;
    /** Logo de la cubierta: si no hay, se compone con el nombre. */
    wordmark?: boolean;
    disk?: boolean;
}

export const SHOWROOM: ShowItem[] = [
    { id: 'dentalia', name: 'Dental-IA', tag: 'Salud · IA', url: 'https://www.dentalia.com.ar', display: 'dentalia.com.ar', shot: '/site/shots/dentalia.jpg', own: true, mark: '/products/dentalia-logo-oficial.png', markH: 20, tone: '#0A0F1D', ink: '#ffffff', accent: '#2B4DFF', font: "'Montserrat', sans-serif", wordmark: true },
    { id: 'stacked', name: 'Stacked', tag: 'Gastronomía · Gestión', url: 'https://software.stacked.com.ar/damafa', display: 'software.stacked.com.ar/damafa', shot: '/site/shots/stacked.jpg', own: true, mark: '/products/stacked-logo-horizontal.png', markH: 18, tone: '#08080C', ink: '#F0F0F5', accent: '#FF5500', font: "'Montserrat', sans-serif" },
    { id: 'trazapp', name: 'Trazapp', tag: 'AgTech · Trazabilidad', url: 'https://www.trazapp.ar', display: 'trazapp.ar', shot: '/site/shots/trazapp.jpg', own: true, mark: '/products/trazapp-logo.png', markH: 20, tone: '#020704', ink: '#F8FAFC', accent: '#10B981', font: "'Archivo Black', sans-serif", wordmark: true },
    { id: 'curadent', name: 'Curadent', tag: 'Salud · Cliente', url: 'https://www.curadent.com.ar', display: 'curadent.com.ar', shot: '/site/shots/curadent.jpg', mark: '/products/curadent-logo.png', markH: 24, tone: '#0B1A33', ink: '#ffffff', accent: '#C9A050', font: "'Archivo Black', sans-serif", disk: true },
    { id: 'dentalva', name: 'Consultorio Álvarez', tag: 'Salud · Cliente', url: 'https://www.dentalva.ar', display: 'dentalva.ar', shot: '/site/shots/dentalva.jpg', tone: '#180C2A', ink: '#ffffff', accent: '#C026D3', font: "'Montserrat', sans-serif", wordmark: true },
    { id: 'alpaso', name: 'AlPaso', tag: 'Gastronomía · Cliente', url: 'https://software.stacked.com.ar/alpaso', display: 'software.stacked.com.ar/alpaso', shot: '/site/shots/alpaso.jpg', tone: '#140A06', ink: '#ffffff', accent: '#FF7A00', font: "'Montserrat', sans-serif", wordmark: true },
    { id: 'maralan', name: 'Transportes Maralan', tag: 'Logística · Cliente', url: 'https://www.transportesmaralan.com.ar', display: 'transportesmaralan.com.ar', shot: '/site/shots/maralan.jpg', tone: '#0A1630', ink: '#ffffff', accent: '#E11D2E', font: "'Montserrat', sans-serif", wordmark: true },
    { id: 'zolsea', name: 'Zolsea', tag: 'Institucional · Cliente', url: 'https://www.zolsea.com.ar', display: 'zolsea.com.ar', shot: '/site/shots/zolsea.jpg', tone: '#0C0C10', ink: '#ffffff', accent: '#3B82F6', font: "'Archivo Black', sans-serif", wordmark: true },
];

/** Cubierta de marca: oscura, con el logo oficial (o el nombre en su tipografía) y su acento. Escala con el ancho de la tarjeta (cqw). */
const BrandCover: React.FC<{ it: ShowItem }> = ({ it }) => (
    <span className="lab-cv" style={{ background: `${it.tone}eb`, color: it.ink ?? '#fff' }}>
        <span className="lab-cv-glow" style={{ background: `radial-gradient(60% 60% at 50% 50%, ${it.accent}55, transparent 70%)` }} />
        {it.mark && (
            it.disk
                ? <span className="lab-cv-disk"><img src={it.mark} alt="" /></span>
                : <img className="lab-cv-mark" src={it.mark} alt="" />
        )}
        {(it.wordmark || !it.mark) && <b className="lab-cv-name" style={{ fontFamily: it.font, fontWeight: it.font.includes('Archivo') ? 400 : 800 }}>{it.name}</b>}
        <em className="lab-cv-tag" style={{ color: it.accent }}>{it.tag}</em>
    </span>
);


/* ───────── ventana de navegador flotante ───────── */
const BrowserModal: React.FC<{ item: ShowItem; onClose: () => void }> = ({ item, onClose }) => {
    const [out, setOut] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);
    const closeRef = useRef<HTMLButtonElement>(null);

    const close = () => {
        if (out) return;
        setOut(true);
        window.setTimeout(onClose, 340);
    };

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        closeRef.current?.focus();
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (loaded) return;
        const t = window.setTimeout(() => setFailed(true), 9000);
        return () => window.clearTimeout(t);
    }, [loaded]);

    return (
        <div className={`lab-bm ${out ? 'is-out' : 'is-in'}`} role="dialog" aria-modal="true" aria-label={`${item.name}, vista en vivo`} onClick={close}>
            <div className="lab-bm-win" onClick={(e) => e.stopPropagation()}>
                <div className="lab-bm-bar">
                    <span className="lab-bm-dots" aria-hidden="true"><i /><i /><i /></span>
                    <span className="lab-bm-brand">
                        {item.mark && <img src={item.mark} alt="" style={{ height: item.markH ?? 20 }} />}
                        <b>{item.name}</b>
                    </span>
                    <span className="lab-bm-url">{item.display}</span>
                    <a className="lab-bm-btn" href={item.url} target="_blank" rel="noopener noreferrer">Abrir ↗</a>
                    <button ref={closeRef} type="button" className="lab-bm-btn lab-bm-x" onClick={close} aria-label="Cerrar">✕</button>
                </div>
                <div className="lab-bm-view">
                    {!failed && (
                        <iframe
                            src={item.url}
                            title={`${item.name} funcionando en vivo`}
                            referrerPolicy="no-referrer"
                            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                            onLoad={() => setLoaded(true)}
                        />
                    )}
                    {!loaded && !failed && <div className="lab-bm-state">Cargando {item.name}…</div>}
                    {failed && (
                        <div className="lab-bm-state">
                            La vista previa no cargó.
                            <a className="lab-btn lab-btn--ghost" href={item.url} target="_blank" rel="noopener noreferrer">Abrir {item.display} <span>↗</span></a>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

/* ───────── sección ───────── */
const Showroom: React.FC<{ id?: string }> = ({ id = 'lab-productos' }) => {
    const [open, setOpen] = useState<ShowItem | null>(null);
    const items = React.useMemo(() => SHOWROOM.map((it) => ({ title: it.name, image: it.shot, cover: <BrandCover it={it} /> })), []);

    // Celular / táctil: el giro lo manda el scroll de la página (sección anclada más alta) y no se captura ningún gesto.
    // Antes el stage tenía touch-action:pan-x y se comía el scroll vertical: en el último proyecto la página quedaba trabada.
    const [scrollMode, setScrollMode] = useState(false);
    useEffect(() => {
        const q = window.matchMedia('(pointer: coarse), (max-width: 859px)');
        const read = () => setScrollMode(q.matches);
        read(); q.addEventListener('change', read);
        return () => q.removeEventListener('change', read);
    }, []);
    const wrapRef = useRef<HTMLDivElement>(null);
    const progress = useRef(0);
    const HOLD = 0.9;   // el último proyecto queda un rato al frente antes de soltar la sección
    useEffect(() => {
        if (!scrollMode) return;
        let raf = 0;
        const calc = () => {
            raf = 0;
            const el = wrapRef.current; if (!el) return;
            const r = el.getBoundingClientRect(), total = r.height - window.innerHeight;
            progress.current = total > 0 ? Math.min(1, Math.max(0, -r.top / total / HOLD)) : 0;
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(calc); };
        calc();
        window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
    }, [scrollMode]);
    const jumpTo = (index: number) => {
        const el = wrapRef.current; if (!el) return;
        const total = el.offsetHeight - window.innerHeight, top = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top + total * HOLD * ((index + 1) / (SHOWROOM.length)), behavior: 'smooth' });
    };

    return (
        <div id={id} ref={wrapRef} className="lab-wheel-wrap lab-cover" style={scrollMode ? { height: `${(SHOWROOM.length + 1) * 62 + 100}svh` } : undefined}>
            <section className="lab-wheel" aria-label="Proyectos en producción">
                <p className="lab-eyebrow lab-eyebrow--dark lab-wheel-eyebrow">( Productos en producción )</p>
                <WorksWheel
                    items={items}
                    label="En producción"
                    action="Abrir"
                    onItemOpen={(_, i) => setOpen(SHOWROOM[i])}
                    progressRef={scrollMode ? progress : undefined}
                    onJump={jumpTo}
                />
                <p className="lab-wheel-hint">{scrollMode ? 'Deslizá para ver más · tocá para abrir' : 'Scrolleá o arrastrá para girar · click para abrir'}</p>
            </section>
            {open && <BrowserModal item={open} onClose={() => setOpen(null)} />}
        </div>
    );
};

export default Showroom;
