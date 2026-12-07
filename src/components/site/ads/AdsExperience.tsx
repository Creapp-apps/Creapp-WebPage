// AdsExperience — "Publicidad & Campañas" con el mismo lenguaje que SOC / Auditorías / Community ("El panel que se optimiza solo"). La laptop es el componente 21st mg-dev-laptop:
//  1) Escena centrada que corre por TIEMPO: cualquier gesto la dispara (o arranca sola a los ~2 s). Mientras corre, el scroll queda trabado.
//  2) Textos en las 4 esquinas (titular y aire arriba a la izquierda, párrafo a la derecha, actos abajo a la izquierda, entregables a la derecha).
//  3) Con la escena lista, el scroll manda: la escena se aleja y entran capítulos conceptuales a pantalla completa mediante persianas de
//     8 láminas. Cada capítulo nuevo está debajo de la persiana ya completo y el anterior queda detrás: nunca un cuadro vacío.
// En celular / reduced-motion: sin ancla de scroll. La escena corre al entrar en pantalla y los capítulos se apilan.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Calendar, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PinScrub } from '../motion';
import { isTouch, prefersReducedMotion } from '../motion/runtime';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import DeviceFrame, { settleOf, type DeviceHandle } from '../devices/DeviceFrame';
import '../soc/soc.css';
import './ads.css';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Línea de tiempo (segundos desde el gesto → progreso p de la escena). Los tiempos de lectura se sostienen: cada acción de la guardia queda ~1,5 s.
const KEYS: [number, number][] = [[0, 0], [3.6, 0.2], [8, 0.42], [12.4, 0.62], [17.6, 0.82], [24, 1]];
const T_READY = 25.2;
const AUTOSTART_MS = 2200;
const BOOST_MAX = 18;      // el scroll acelera la escena: cuanto más fuerte y rápido, más rápido corre el tiempo
const mapTime = (tw: number) => {
    if (tw <= 0) return 0;
    for (let i = 0; i < KEYS.length - 1; i++) {
        const [t0, p0] = KEYS[i], [t1, p1] = KEYS[i + 1];
        if (tw <= t1) return p0 + ((tw - t0) / (t1 - t0)) * (p1 - p0);
    }
    return 1;
};

const BEATS = [
    { at: 0, n: '01', name: 'OBJETIVO', h: 'Primero, qué querés lograr.', p: 'Definimos el objetivo y a quién le hablamos. Pauta con un fin, no por inercia.' },
    { at: 0.2, n: '02', name: 'PANEL', h: 'Se abre el panel.', p: 'Cada campaña en un solo lugar: búsqueda y redes, con su inversión y su resultado.' },
    { at: 0.42, n: '03', name: 'DATOS', h: 'Los datos mandan.', p: 'Medimos por clientes, no por likes. Cada peso, con su resultado al lado.' },
    { at: 0.62, n: '04', name: 'OPTIMIZACIÓN', h: 'Agentes que ajustan solos.', p: 'Agentes optimizadores pausan lo que no rinde y mueven presupuesto a lo que sí. Vos aprobás los cambios.' },
    { at: 0.82, n: '05', name: 'REPORTE', h: 'Reportes de plata, no de aplausos.', p: 'Un reporte claro de qué funcionó y qué no, para decidir el próximo paso.' },
];

// Capítulos a pantalla completa: una idea, tipografía enorme, un motivo animado al medio.
type Ch = { n: string; k: string; h: React.ReactNode; p: string; acc: string; gx: string; gy: string; motif: string; device?: 'phone' | 'laptop' };
const CHAPTERS: Ch[] = [
    { n: '01', k: 'CAMPAÑAS DE BÚSQUEDA', h: <>Aparecer justo cuando <em>te buscan.</em></>, p: 'Aparecer justo cuando alguien busca lo que ofrecés, con el mensaje y el presupuesto para convertir.', acc: '#00f0ff', gx: '12%', gy: '10%', motif: 'search' },
    { n: '02', k: 'CAMPAÑAS EN REDES', h: <>Donde está <em>tu audiencia.</em></>, p: 'Pauta segmentada en las redes donde ya está la gente que necesita lo que hacés.', acc: '#ff2d78', gx: '88%', gy: '14%', motif: 'audience' },
    { n: '03', k: 'SEGMENTACIÓN & OPTIMIZACIÓN', h: <>Ajuste por rendimiento <em>real.</em></>, p: 'Agentes que pausan lo que no rinde y mueven el presupuesto a lo que sí. Vos aprobás los cambios.', acc: '#00f0ff', gx: '14%', gy: '92%', motif: 'optimize' },
    { n: '04', k: 'MEDICIÓN', h: <>Reportes de plata, <em>no de aplausos.</em></>, p: 'Reportes claros de qué funcionó y qué no, medidos por resultados y no por vanidad.', acc: '#a78bfa', gx: '50%', gy: '104%', motif: 'chart' },
];

// Persianas (inicio, fin) en progreso de scroll del pin: hero → cap.1 → … → cap.4 → cierre
const BLINDS: [number, number][] = [[0.06, 0.17], [0.26, 0.37], [0.44, 0.55], [0.62, 0.73], [0.8, 0.91]];
const PIN_LEN = 9;

function slats(bp: number) {
    const pts: string[] = [];
    for (let i = 0; i < 8; i++) {
        const v = sstep(0, 1, clamp((bp - i * 0.06) / 0.55)), y0 = i * 12.5, y1 = y0 + 12.5 * v + (v >= 1 ? 0.2 : 0);
        pts.push(`0% ${y0}%`, `100% ${y0}%`, `100% ${y1}%`, `0% ${y1}%`);
    }
    return `polygon(${pts.join(',')})`;
}

function lockPage(on: boolean) { const v = on ? 'hidden' : ''; document.documentElement.style.overflow = v; document.body.style.overflow = v; }
function lenisOf() { return (window as unknown as { __lenis?: { stop: () => void; start: () => void } }).__lenis; }

const Motif: React.FC<{ kind: string }> = ({ kind }) => {
    if (kind === 'search') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            <circle className="ad-lens" cx="-14" cy="-10" r="44" /><line className="ad-lens" x1="18" y1="22" x2="62" y2="66" />
            <rect className="ad-type" x="-78" y="78" width="120" height="8" rx="4" />
        </svg>
    );
    if (kind === 'audience') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            {[28, 52, 76].map((r, i) => <circle key={r} className="ad-ring" r={r} style={{ animationDelay: `${i * 0.8}s` }} />)}
            {[[-40, -28], [48, -20], [-18, 44], [30, 38], [-62, 14], [8, -60]].map(([x, y], i) => <circle key={i} className="ad-dot" cx={x} cy={y} r={i === 2 ? 5 : 3} style={{ animationDelay: `${i * 0.3}s` }} />)}
            <circle className="ad-core" r="6" />
        </svg>
    );
    if (kind === 'optimize') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            {[28, 46, 38, 66, 54, 82].map((h, i) => <rect key={i} className={i === 5 ? 'ad-bar ad-hi' : 'ad-bar'} x={-72 + i * 25} y={60 - h} width="17" height={h} rx="3" style={{ animationDelay: `${i * 0.15}s` }} />)}
            <path className="ad-arrow" d="M-70 10 L-30 -14 L-6 0 L40 -42 L66 -62" />
        </svg>
    );
    return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            <line className="ad-axis" x1="-80" y1="70" x2="80" y2="70" />
            <path className="ad-line" pathLength={1} d="M-80 50 L-50 34 L-24 42 L4 6 L30 14 L58 -26 L80 -44" />
            <circle className="ad-pt" cx="80" cy="-44" r="5" />
        </svg>
    );
};

const AdsExperience: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const stacked = useMemo(() => prefersReducedMotion() || isTouch(), []);
    const progress = useRef<{ current: number; paused?: boolean }>({ current: 0 });   // p de la escena (por tiempo)
    const tAcc = useRef(0);                // segundos de línea de tiempo acumulados (el scroll los acelera)
    const boost = useRef(0);               // aceleración extra por intensidad de scroll
    const scrollP = useRef(0);             // progreso del pin (por scroll)
    const startAt = useRef<number | null>(null);
    const readyRef = useRef(false);
    const lockedRef = useRef(false);
    const visible = useRef(true);
    const [beat, setBeat] = useState(0);
    const [ready, setReady] = useState(false);
    const [started, setStarted] = useState(false);
    const beatRef = useRef(0);
    const heroEl = useRef<HTMLElement>(null);
    const layers = useRef<(HTMLDivElement | null)[]>([]);
    const hintEl = useRef<HTMLDivElement>(null);
    const bigs = useRef<(HTMLElement | null)[]>([]);
    const devs = useRef<(DeviceHandle | null)[]>([]);
    const heroDev = useRef<DeviceHandle>(null);
    const devT0 = useRef<(number | null)[]>([]);
    const cache = useRef({ out: -1, hint: -1, disp: [] as string[], clip: [] as string[], ci: [] as number[], heroOff: false });

    const onPin = useCallback((p: number) => { scrollP.current = p; }, []);

    const begin = useCallback(() => {
        if (startAt.current !== null) return;
        startAt.current = performance.now(); setStarted(true);
    }, []);

    // disparo sensible: cualquier gesto + arranque solo a los ~2 s
    useEffect(() => {
        if (prefersReducedMotion()) { startAt.current = performance.now(); tAcc.current = 99; setStarted(true); return; }
        const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const t0 = performance.now(), y0 = window.scrollY;
        let dist = 0, mx = -1, my = -1;
        const wake = () => { if (visible.current) begin(); };
        const onKey = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || ['Tab', 'Shift', 'Meta', 'Control', 'Alt', 'CapsLock'].includes(e.key) || /^F\d+$/.test(e.key) || typing(e.target)) return; wake(); };
        const onMove = (e: MouseEvent) => {
            if (performance.now() - t0 < 600) { mx = e.clientX; my = e.clientY; return; }
            if (mx >= 0) dist += Math.hypot(e.clientX - mx, e.clientY - my);
            mx = e.clientX; my = e.clientY; if (dist > 24) { dist = 0; wake(); }
        };
        const onScroll = () => { if (Math.abs(window.scrollY - y0) >= 1) wake(); };
        const onPtr = (e: Event) => { if (!typing(e.target)) wake(); };
        window.addEventListener('keydown', onKey); window.addEventListener('mousemove', onMove, { passive: true });
        window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pointerdown', onPtr, { passive: true });
        window.addEventListener('wheel', wake, { passive: true }); window.addEventListener('touchmove', wake, { passive: true });
        const auto = window.setTimeout(wake, AUTOSTART_MS);
        return () => {
            window.clearTimeout(auto);
            window.removeEventListener('keydown', onKey); window.removeEventListener('mousemove', onMove); window.removeEventListener('scroll', onScroll);
            window.removeEventListener('pointerdown', onPtr); window.removeEventListener('wheel', wake); window.removeEventListener('touchmove', wake);
        };
    }, [begin]);

    useEffect(() => { if (stacked) devs.current.forEach((h) => h?.seek(99)); if (stacked) heroDev.current?.seek(99); }, [stacked]);

    // el scroll (rueda / teclas) ACELERA la escena en lugar de esperar: se puede saltear con un par de gestos
    useEffect(() => {
        if (stacked) return;
        const onW = (e: WheelEvent) => { if (!readyRef.current) boost.current = Math.min(BOOST_MAX, boost.current + Math.abs(e.deltaY) * 0.012); };
        const onK = (e: KeyboardEvent) => {
            if (readyRef.current) return;
            if (['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key)) boost.current = Math.min(BOOST_MAX, boost.current + 10);
            if (e.key === 'End') tAcc.current = T_READY;
        };
        window.addEventListener('wheel', onW, { passive: true }); window.addEventListener('keydown', onK);
        return () => { window.removeEventListener('wheel', onW); window.removeEventListener('keydown', onK); };
    }, [stacked]);

    // visibilidad (en celular la escena corre al entrar en pantalla)
    useEffect(() => {
        const el = heroEl.current; if (!el) return;
        const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; if (stacked && e.isIntersecting && e.intersectionRatio > 0.45) begin(); }, { threshold: [0, 0.45] });
        io.observe(el);
        return () => io.disconnect();
    }, [stacked, begin]);

    // loop: tiempo → p, beats, bloqueo de scroll, persianas. Solo escribe estilos cuando algo cambió (cero trabajo de más por frame).
    useEffect(() => {
        let id = 0, prev = 0;
        const C = cache.current;
        const frame = (now: number) => {
            id = requestAnimationFrame(frame);
            const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
            const started = startAt.current !== null;
            if (started && tAcc.current < T_READY + 1) {
                boost.current *= Math.exp(-dt * 2.2);
                if (boost.current < 0.01) boost.current = 0;
                tAcc.current += dt * (1 + boost.current);
            }
            const tw = started ? tAcc.current : -1;
            const p = mapTime(tw);
            progress.current.current = p;
            let b = 0; for (let i = 0; i < BEATS.length; i++) if (p >= BEATS[i].at) b = i;
            if (b !== beatRef.current) { beatRef.current = b; setBeat(b); }
            const r = tw >= T_READY;
            if (r !== readyRef.current) { readyRef.current = r; setReady(r); }
            if (stacked) { heroDev.current?.seek(settleOf('laptop') * clamp(p / 0.74)); return; }
            // el scroll no manda hasta que la escena termina (pero lo que scrolleás la acelera)
            const lock = started && !r;
            if (lock !== lockedRef.current) {
                lockedRef.current = lock;
                const lenis = lenisOf();
                if (lenis) { if (lock) lenis.stop(); else lenis.start(); } else lockPage(lock);
            }
            if (!C.heroOff) heroDev.current?.seek(settleOf('laptop') * clamp(p / 0.74));
            const sp = r ? scrollP.current : 0;
            const hero = heroEl.current;
            if (hero) {
                const out = Math.round(sstep(0, 0.12, sp) * 50) / 50;
                if (out !== C.out) { C.out = out; hero.style.setProperty('--out', String(out)); }
                const off = sp >= BLINDS[0][1];                       // la primera persiana ya lo cubrió todo: no se pinta ni se dibuja más
                if (off !== C.heroOff) { C.heroOff = off; hero.style.display = off ? 'none' : ''; progress.current.paused = off; }
            }
            const hint = tw < 0 ? 1 : r ? 1 - sstep(0.02, 0.07, sp) : 0.6;
            if (hintEl.current && Math.abs(hint - C.hint) > 0.01) { C.hint = hint; hintEl.current.style.setProperty('--hint', hint.toFixed(2)); }
            BLINDS.forEach(([s, e], i) => {
                const L = layers.current[i]; if (!L) return;
                const bp = clamp((sp - s) / (e - s));
                const covered = i + 1 < BLINDS.length && sp >= BLINDS[i + 1][1];   // la siguiente ya lo tapó por completo
                const disp = bp > 0 && !covered ? 'block' : 'none';
                if (disp !== C.disp[i]) { C.disp[i] = disp; L.style.display = disp; }
                const dv = devs.current[i];
                if (dv) { if (disp === 'block') { if (devT0.current[i] == null) devT0.current[i] = now; dv.seek((now - (devT0.current[i] as number)) / 1000); } else devT0.current[i] = null; }
                if (disp === 'none') return;
                L.style.pointerEvents = (i < BLINDS.length - 1 ? sp < BLINDS[i + 1][0] + 0.02 && bp > 0.95 : sp > 0.9) ? 'auto' : 'none';
                const clip = bp >= 1 ? 'none' : slats(bp);
                if (clip !== C.clip[i]) { C.clip[i] = clip; L.style.clipPath = clip; }
                const ci = Math.round(sstep(0, 1, clamp((sp - s) / (e - s + 0.05))) * 200) / 200;
                if (ci !== C.ci[i]) {
                    C.ci[i] = ci;
                    const big = bigs.current[i];
                    if (big) { big.style.opacity = String(0.25 + ci * 0.75); big.style.transform = i < 4 ? `translateY(calc(-50% + ${((1 - ci) * 36).toFixed(1)}px)) scale(${(1.06 - ci * 0.06).toFixed(3)})` : `translateY(${((1 - ci) * 30).toFixed(1)}px)`; }
                }
            });
        };
        id = requestAnimationFrame(frame);
        return () => { cancelAnimationFrame(id); if (lockedRef.current) { lockedRef.current = false; const l = lenisOf(); if (l) l.start(); lockPage(false); } };
    }, [stacked]);

    const ctaIdx = service.ctaTitle.indexOf(service.ctaAccent);
    const ctaTitle = ctaIdx >= 0
        ? <>{service.ctaTitle.slice(0, ctaIdx)}<em>{service.ctaAccent}</em>{service.ctaTitle.slice(ctaIdx + service.ctaAccent.length)}</>
        : service.ctaTitle;

    const hero = (
        <section ref={heroEl} className="soc-stage" aria-label="Publicidad y Campañas">
            <div className="soc-canvas soc-devstage"><DeviceFrame ref={heroDev} kind="laptop" /></div>
            <div className="soc-c soc-tl">
                <span className="soc-tag">MARKETING <i /> PUBLICIDAD</span>
                <h1 className="soc-sr">Publicidad & Campañas</h1>
                <div className="soc-stack">
                    {BEATS.map((b, i) => (
                        <div key={b.n} className="soc-beat" data-on={i === beat} aria-hidden={i !== beat}>
                            <span className="soc-k">{b.n} · {b.name}</span>
                            <h2 className="soc-h">{b.h}</h2>
                        </div>
                    ))}
                </div>
            </div>
            <div className="soc-c soc-tr">
                <div className="soc-stack">
                    {BEATS.map((b, i) => <p key={b.n} className="soc-p" data-on={i === beat} aria-hidden={i !== beat}>{b.p}</p>)}
                </div>
            </div>
            <div className="soc-c soc-bl" data-on={started}>
                <ul>
                    {BEATS.map((b, i) => <li key={b.n} data-s={i === beat ? 'now' : i < beat ? 'done' : 'next'}><b>{b.n}</b>{b.name}</li>)}
                </ul>
            </div>
            <div className="soc-c soc-br" data-on={ready}>
                <span className="soc-k">TE LLEVÁS</span>
                <ul>{service.deliverables.map((d) => <li key={d}>{d}</li>)}</ul>
            </div>
            {!stacked && (
                <div ref={hintEl} className="soc-hint" aria-hidden="true">
                    <span>{ready ? 'Deslizá para continuar' : started ? 'Scrolleá para acelerar' : 'Un gesto para abrir el panel'}</span>
                    <ChevronDown size={16} />
                </div>
            )}
        </section>
    );

    const chapter = (i: number) => {
        const ch = CHAPTERS[i];
        return (
            <div key={ch.n} ref={(el) => { layers.current[i] = el; }} className="soc-layer" style={{ ['--acc' as string]: ch.acc, ['--gx' as string]: ch.gx, ['--gy' as string]: ch.gy, zIndex: 2 + i }}>
              <div className="soc-layer-in">
                {ch.device ? (
                    <div className="soc-dev"><DeviceFrame ref={(h) => { devs.current[i] = h; }} kind={ch.device}  /></div>
                ) : <Motif kind={ch.motif} />}
                {!ch.device && <div className="soc-c soc-tl"><span className="soc-k">{ch.n} · {ch.k}</span></div>}
                {!ch.device && <h2 ref={(el) => { bigs.current[i] = el; }} className="soc-big">{ch.h}</h2>}
                {!ch.device && <div className="soc-c soc-tr"><p className="soc-p soc-p-on">{ch.p}</p></div>}
                <div className="soc-c soc-bl"><span className="soc-tag">MARKETING <i /> PUBLICIDAD</span></div>
                <div className="soc-c soc-br"><span className="soc-idx">{ch.n} <b>/ 04</b></span></div>
              </div>
            </div>
        );
    };

    const cta = (
        <div key="cta" ref={(el) => { layers.current[4] = el; }} className="soc-layer soc-layer-cta" style={{ ['--acc' as string]: '#ff2d78', ['--gx' as string]: '50%', ['--gy' as string]: '100%', zIndex: 6 }}>
          <div className="soc-layer-in">
            <svg className="soc-reticle" viewBox="-120 -120 240 240" aria-hidden="true">
                <circle r="110" /><circle r="78" /><circle r="46" />
                <g className="soc-ret-spin"><path d="M-110 0H-90M110 0H90M0 -110V-90M0 110V90" /></g>
                <circle className="soc-ret-dot" r="5" />
            </svg>
            <div className="soc-c soc-tl"><span className="soc-k">PAUTA CON RESULTADOS</span></div>
            <div className="soc-cta-mid">
                <h2 ref={(el) => { bigs.current[4] = el; }} className="soc-big soc-big-flow">{ctaTitle}</h2>
                <p className="soc-lead">Contanos qué necesitás resolver. Te respondemos rápido, con una propuesta clara y un plan de trabajo.</p>
                <div className="soc-cta-actions">
                    <button type="button" className="cw-btn cw-btn-primary" onClick={openContact}>Agendá una llamada <Calendar size={17} /></button>
                    <Link to="/#servicios" className="cw-btn cw-btn-ghost">Ver todos los servicios <ArrowRight size={17} /></Link>
                </div>
            </div>
            <div className="soc-c soc-bl"><span className="soc-tag">MARKETING <i /> PUBLICIDAD</span></div>
            <div className="soc-c soc-br"><span className="soc-k">{service.deliverables[0]}</span></div>
          </div>
        </div>
    );

    return (
        <main id="contenido" className={`soc ads${stacked ? ' soc-stacked' : ''}`}>
            {stacked ? (
                <>
                    {hero}
                    {CHAPTERS.map((_, i) => <div key={i} className="soc-flow">{chapter(i)}</div>)}
                    <div className="soc-flow">{cta}</div>
                </>
            ) : (
                <PinScrub length={PIN_LEN} onProgress={onPin}>
                    <div className="soc-pin">
                        {hero}
                        {CHAPTERS.map((_, i) => chapter(i))}
                        {cta}
                    </div>
                </PinScrub>
            )}
        </main>
    );
};

export default AdsExperience;
