// AuditExperience — "Auditorías" con el mismo lenguaje que Análisis SOC / Pentesting / IA / Software ("El expediente"):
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
import AuditStage from './AuditStage';
import '../soc/soc.css';
import './audit.css';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Línea de tiempo (segundos desde el gesto → progreso p de la escena). Los tiempos de lectura se sostienen: cada acción de la guardia queda ~1,5 s.
const KEYS: [number, number][] = [[0, 0], [3.4, 0.16], [9, 0.46], [12, 0.6], [19.4, 0.84], [24, 1]];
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
    { at: 0, n: '01', name: 'EVIDENCIA', h: 'Primero, lo que ya tenés.', p: 'Registros, escáneres y configuraciones: juntamos la evidencia de las herramientas que ya usás.' },
    { at: 0.16, n: '02', name: 'CAPAS', h: 'Capa por capa.', p: 'Aplicaciones, infraestructura y procesos, examinados contra buenas prácticas, control por control.' },
    { at: 0.46, n: '03', name: 'HALLAZGOS', h: 'Lo que no cierra.', p: 'Cada hallazgo queda ubicado en su capa y con severidad. Sin ruido, sin tecnicismos vacíos.' },
    { at: 0.6, n: '04', name: 'PLAN', h: 'Un orden para arreglar.', p: 'Qué cerrar primero y por qué. El diagnóstico se vuelve un plan de remediación.' },
    { at: 0.84, n: '05', name: 'SELLO', h: 'Verificado y sellado.', p: 'Re-testeamos cada hallazgo. Cuando cierra, queda documentado en tu informe.' },
];

// Capítulos a pantalla completa: una idea, tipografía enorme, un motivo animado al medio.
const CHAPTERS = [
    { n: '01', k: 'APLICACIONES · INFRAESTRUCTURA · PROCESOS', h: <>Tres capas, <em>un solo mapa.</em></>, p: 'Revisamos tu software, tus servidores y la forma en que trabaja tu equipo, contra buenas prácticas, y lo presentamos juntos.', acc: '#ff2d78', gx: '12%', gy: '10%', motif: 'layers' },
    { n: '02', k: 'REPORTES SOBRE LO QUE YA TENÉS', h: <>Tus herramientas ya hablan. <em>Las traducimos.</em></>, p: 'Tomamos los registros y reportes que ya generás y los convertimos en un informe legible para decidir.', acc: '#a78bfa', gx: '88%', gy: '14%', motif: 'merge' },
    { n: '03', k: 'PLAN DE REMEDIACIÓN', h: <>Con prioridades, <em>no con un susto.</em></>, p: 'Qué arreglar, en qué orden y por qué. Primero lo que más riesgo te saca de encima.', acc: '#ff2d78', gx: '14%', gy: '92%', motif: 'steps' },
    { n: '04', k: 'RE-TEST DE VERIFICACIÓN', h: <>Se arregla. <em>Se verifica.</em></>, p: 'Volvemos a revisar cada hallazgo. Si cerró, queda documentado; si no, seguimos.', acc: '#00f0ff', gx: '50%', gy: '104%', motif: 'stamp' },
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
    if (kind === 'layers') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            {[0, 1, 2].map((i) => (
                <path key={i} className="au-layer" style={{ animationDelay: `${i * 0.5}s`, ['--y' as string]: `${(i - 1) * 40}px` }} d="M-70 0 L0 -26 L70 0 L0 26 Z" />
            ))}
            <line className="au-scan" x1="-72" y1="-60" x2="72" y2="60" />
        </svg>
    );
    if (kind === 'merge') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            {[[-78, -50], [-78, -10], [-78, 30], [-78, 70]].map(([x, y], i) => (
                <g key={i}>
                    <path className="mo-link" d={`M${x} ${y} C -20 ${y}, -20 0, 22 0`} style={{ animationDelay: `${i * 0.14}s` }} />
                    <circle className="mo-dot" r="5" style={{ ['--x' as string]: `${x}px`, ['--y' as string]: `${y}px`, animationDelay: `${i * 0.14}s` }} />
                </g>
            ))}
            <rect className="au-page" x="22" y="-34" width="52" height="68" rx="4" />
            {[-16, -2, 12].map((y) => <line key={y} className="au-line" x1="32" y1={y} x2="64" y2={y} />)}
        </svg>
    );
    if (kind === 'steps') return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            {[0, 1, 2].map((i) => <rect key={i} className="au-step" style={{ animationDelay: `${i * 0.35}s` }} x={-72 + i * 50} y={30 - i * 30} width="44" height={40 + i * 30} rx="3" />)}
            <path className="mo-check" pathLength={1} d="M-60 -28 L-30 -52 L0 -70 L40 -86" style={{ strokeDasharray: 1 }} />
        </svg>
    );
    return (
        <svg className="soc-motif" viewBox="-100 -100 200 200" aria-hidden="true">
            <circle className="au-seal" r="62" />
            <circle className="au-seal2" r="50" />
            <path className="mo-check" pathLength={1} d="M-24 2 L-6 20 L28 -18" />
        </svg>
    );
};

const AuditExperience: React.FC<{ service: Service }> = ({ service }) => {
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
            if (stacked) return;
            // el scroll no manda hasta que la escena termina (pero lo que scrolleás la acelera)
            const lock = started && !r;
            if (lock !== lockedRef.current) {
                lockedRef.current = lock;
                const lenis = lenisOf();
                if (lenis) { if (lock) lenis.stop(); else lenis.start(); } else lockPage(lock);
            }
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
        <section ref={heroEl} className="soc-stage" aria-label="Auditorías">
            <AuditStage progress={progress.current} className="soc-canvas" />
            <div className="soc-c soc-tl">
                <span className="soc-tag">SEGURIDAD <i /> AUDITORÍAS</span>
                <h1 className="soc-sr">Auditorías</h1>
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
                    <span>{ready ? 'Deslizá para continuar' : started ? 'Scrolleá para acelerar' : 'Un gesto para arrancar la auditoría'}</span>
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
                <Motif kind={ch.motif} />
                <div className="soc-c soc-tl"><span className="soc-k">{ch.n} · {ch.k}</span></div>
                <h2 ref={(el) => { bigs.current[i] = el; }} className="soc-big">{ch.h}</h2>
                <div className="soc-c soc-tr"><p className="soc-p soc-p-on">{ch.p}</p></div>
                <div className="soc-c soc-bl"><span className="soc-tag">SEGURIDAD <i /> AUDITORÍAS</span></div>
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
            <div className="soc-c soc-tl"><span className="soc-k">POSTURA VERIFICADA</span></div>
            <div className="soc-cta-mid">
                <h2 ref={(el) => { bigs.current[4] = el; }} className="soc-big soc-big-flow">{ctaTitle}</h2>
                <p className="soc-lead">Contanos qué necesitás resolver. Te respondemos rápido, con una propuesta clara y un plan de trabajo.</p>
                <div className="soc-cta-actions">
                    <button type="button" className="cw-btn cw-btn-primary" onClick={openContact}>Agendá una llamada <Calendar size={17} /></button>
                    <Link to="/#servicios" className="cw-btn cw-btn-ghost">Ver todos los servicios <ArrowRight size={17} /></Link>
                </div>
            </div>
            <div className="soc-c soc-bl"><span className="soc-tag">SEGURIDAD <i /> AUDITORÍAS</span></div>
            <div className="soc-c soc-br"><span className="soc-k">{service.deliverables[0]}</span></div>
          </div>
        </div>
    );

    return (
        <main id="contenido" className={`soc audit${stacked ? ' soc-stacked' : ''}`}>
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

export default AuditExperience;
