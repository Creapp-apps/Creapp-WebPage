// SoftwareHero — escenario cinematográfico de "Software a medida" (identidad propia de la página).
// Todo es función del progreso de scroll p (0..1) de un PinScrub:
//   0.02–0.28  La terminal entra y escribe, en primer plano (cámara con zoom sobre ella)
//   0.28–0.56  La cámara se aleja y se desliza hacia el costado; aparece la ventana del producto
//   0.56–1.00  Los textos entran por las esquinas (TL título · TR bajada + CTA · BL qué incluye · BR te llevás)
// Luego una persiana (8 bandas que se abren) revela, sin cuadros vacíos, la pantalla de cierre (bloque mg-hire-kinetic).
// El bloque de 21st.dev (Remotion) se reproduce con seekTo desde el scroll; el movimiento de cámara es CSS.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { ArrowRight } from 'lucide-react';
import { PinScrub } from '../motion';
import { isTouch, prefersReducedMotion } from '../motion/runtime';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import { Scene, SCENE_INPUT, TYPE_SECONDS } from '../CliDeploy';
import { CtaScene, CTA_INPUT } from './CtaScene';
import RocketCatch from './RocketCatch';
import './software.css';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const BEATS_AT = [0.56, 0.64, 0.72, 0.8]; // TL, TR, BL, BR
const ZOOM = 1.45;
const HERO_END = 0.66, BLINDS_AT = 0.68, BLINDS_LEN = 0.18; // fracciones del pin

const INPUT = { ...SCENE_INPUT, paintBackground: false };

// Celular (touch, sin reduced-motion): sin ancla de scroll. El hero (terminal → producto → textos) corre solo por tiempo y, cuando
// termina, el scroll de una sección sticky maneja la persiana + cierre (en vertical), igual que en escritorio.
const touchRunMode = () => isTouch() && !prefersReducedMotion();
const HERO_SECONDS = 12;
// Escritorio: el hero (terminal → producto → textos) corre solo por tiempo, como una película; el scroll solo lo acelera y
// maneja la persiana + cierre. El primer tramo del pin (HERO_SCROLL) cubre el hero entero para que cualquier gesto lo adelante.
const HERO_SCROLL = 0.08;

const SoftwareHero: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const stage = useRef<HTMLElement>(null);
    const cam = useRef<HTMLDivElement>(null);
    const player = useRef<PlayerRef>(null);
    const ctaPlayer = useRef<PlayerRef>(null);
    const ctaLayer = useRef<HTMLDivElement>(null);
    const last = useRef(0);
    const scrollP = useRef(0); // progreso por scroll (escritorio)
    const autoP = useRef(0);   // progreso por tiempo (escritorio), 0..HERO_END
    const intro = useRef(0); // 0..1: entrada automática de la terminal al cargar (por tiempo)
    const [beat, setBeat] = useState(0); // cuántas esquinas están encendidas
    const beatRef = useRef(0);

    const typed = useRef(0);   // 0..1 progreso del tipeo del log (por TIEMPO, no por scroll)
    const bShown = useRef(0);  // 0..1 cámara/producto con suavizado; espera a que termine el tipeo
    const lastFrame = useRef(-1);
    const lastCta = useRef(-1);
    const ctaF = useRef(24), ctaT = useRef(0); // cuadro suavizado de la escena de cierre y su marca de tiempo

    // Pinta el estado actual (intro, tipeo, cámara, persiana, esquinas). Se llama en cada cuadro y en cada scroll.
    const render = useCallback(() => {
        const pAll = last.current;
        const p = clamp(pAll / HERO_END); // línea de tiempo del hero (terminal → producto → esquinas)
        const st = stage.current, c = cam.current;
        if (!st || !c) return;
        const W = c.offsetWidth, H = c.offsetHeight, vw = st.clientWidth, vh = st.clientHeight;
        const narrow = vw < 860;
        const sF = narrow ? 0.98 : 0.72; // encuadre final
        const dy = narrow ? -vh * 0.055 : vh * 0.055;   // celular: la ventana del producto sube para dejar sitio a la bajada y al botón
        const b = bShown.current;
        const S = lerp(narrow ? 1.5 : ZOOM, sF, b);
        const term = { x: 0.28 * W, y: (25 / 56.25) * H }, mid = { x: 0.5 * W, y: 0.5 * H };
        const fx = lerp(term.x, mid.x, b), fy = lerp(term.y, mid.y, b);
        const it = intro.current, ie = 1 - Math.pow(1 - it, 4); // easeOutQuart
        const S2 = S * lerp(1.1, 1, ie), slide = (1 - ie) * vw * 0.22;
        const tx = vw / 2 - S2 * fx + slide, ty = vh / 2 + lerp(0, dy, b) - S2 * fy;
        c.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${S2.toFixed(4)})`;
        c.style.opacity = String(clamp(it * 3));
        // Encuadre final sin pisar los textos: se mide la escena (terminal + producto) contra el título (arriba) y las listas (abajo)
        // y se la baja y/o achica lo justo para que quede entre ambos, en cualquier tamaño de ventana.
        if (b > 0.02 && !narrow) {
            const tl = st.querySelector('.sw-tl'), bl = st.querySelector('.sw-bl'), br = st.querySelector('.sw-br');
            const t1 = c.querySelector('.term'), t2 = c.querySelector('.brw .br');
            if (tl && bl && br && t1 && t2) {
                const sr = st.getBoundingClientRect(), a1 = t1.getBoundingClientRect(), a2 = t2.getBoundingClientRect();
                const T = Math.min(a1.top, a2.top) - sr.top, B = Math.max(a1.bottom, a2.bottom) - sr.top, L = Math.min(a1.left, a2.left) - sr.left;
                const tlr = tl.getBoundingClientRect(), blr = bl.getBoundingClientRect(), brr = br.getBoundingClientRect();
                const limT = tlr.bottom - sr.top + 22, limB = Math.min(blr.top, brr.top) - sr.top - 16, Hh = B - T;
                if (Hh > 10 && limB > limT) {
                    const top0 = Math.max(T, limT), k = Math.min(1, (limB - top0) / Hh);
                    const kk = lerp(1, k, b), t0 = T + (top0 - T) * b;
                    c.style.transform = `translate(${(L + kk * (tx - L)).toFixed(1)}px, ${(T + kk * (ty - T) + (t0 - T)).toFixed(1)}px) scale(${(S2 * kk).toFixed(4)})`;
                }
            }
        }
        st.style.setProperty('--hint', String(1 - clamp(typed.current * 25))); // se apaga apenas empieza el tipeo
        // Reloj del tipeo (continuo) y prompt final
        c.style.setProperty('--lseek', `${(-typed.current * (TYPE_SECONDS + 0.05)).toFixed(4)}s`);
        c.style.setProperty('--nxt', typed.current >= 0.999 ? '1' : '0');
        // cuadros 0–32: comando (intro por tiempo) · 32–93: aparece el producto. El log NO usa cuadros: se tipea por tiempo.
        const frame = Math.round(32 * ie + 61 * b);
        if (frame !== lastFrame.current) { lastFrame.current = frame; try { player.current?.seekTo(frame); } catch { /* aún no montó */ } }
        // Persiana → CTA: 8 bandas que se abren (clip-path), con la escena de cierre ya en un cuadro construido.
        const L = ctaLayer.current;
        if (L) {
            const bp = clamp((pAll - BLINDS_AT) / BLINDS_LEN);
            L.dataset.open = bp > 0.8 ? '1' : '0';   // la persiana ya abrió: arranca la animación del cohete (RocketCatch)
            const open = pAll > BLINDS_AT - 0.01;
            L.style.visibility = open ? 'visible' : 'hidden';
            L.style.pointerEvents = pAll > 0.95 ? 'auto' : 'none';
            if (open) {
                const pts: string[] = [];
                for (let i = 0; i < 8; i++) {
                    const v = sstep(0, 1, clamp((bp - i * 0.06) / 0.55));
                    const y0 = i * 12.5, y1 = y0 + 12.5 * v + (v >= 1 ? 0.2 : 0);
                    pts.push(`0% ${y0}%`, `100% ${y0}%`, `100% ${y1}%`, `0% ${y1}%`);
                }
                L.style.clipPath = `polygon(${pts.join(',')})`;
            }
            c.style.visibility = bp >= 1 ? 'hidden' : 'visible'; // ya tapado: no se pinta el hero
            // La escena de cierre (palabra rotativa, subrayado) se mueve con el scroll, pero suavizada por TIEMPO: el scroll llega a saltos
            // (rueda/trackpad) y seekTo directo se veía trabado. Se persigue el objetivo cuadro a cuadro y se hace seek solo si cambió el cuadro.
            const target = 24 + 90 * sstep(0.7, 0.97, pAll), nowT = performance.now(), dtc = Math.min(0.1, (nowT - ctaT.current) / 1000);
            ctaT.current = nowT;
            const d = target - ctaF.current;
            ctaF.current = Math.abs(d) < 0.15 ? target : ctaF.current + d * (1 - Math.exp(-dtc * 9));
            const cf = Math.round(ctaF.current);
            if (cf !== lastCta.current) { lastCta.current = cf; try { ctaPlayer.current?.seekTo(cf); } catch { /* aún no montó */ } }
        }
        let n = 0;
        if (b > 0.97) BEATS_AT.forEach((t) => { if (p >= t) n++; });
        if (n !== beatRef.current) { beatRef.current = n; setBeat(n); }
    }, []);

    // En touch / reduced-motion PinScrub no ancla y avisa progreso 1 (= el CIERRE ya abierto: se veía solo esa pantalla, rota, en el medio
    // de la página). Ahí se muestra el hero terminado (terminal → producto → textos), que corre solo por tiempo; el cierre queda tapado.
    const heroDone = useRef(false), baseRef = useRef(0);
    const apply = useCallback((pAll: number) => {
        if (prefersReducedMotion()) { last.current = HERO_END; render(); return; }
        if (touchRunMode()) return;      // celular: el hero lo maneja el reloj y el cierre el scroll de la sección sticky (ver abajo)
        const s = clamp(pAll);
        scrollP.current = s < HERO_SCROLL ? (s / HERO_SCROLL) * HERO_END : HERO_END + ((s - HERO_SCROLL) / (1 - HERO_SCROLL)) * (1 - HERO_END);
        last.current = Math.max(scrollP.current, autoP.current); render();
    }, [render]);

    useEffect(() => {
        if (!touchRunMode()) return;
        const post = () => { const w = stage.current?.parentElement; if (!w) return 0; const r = w.getBoundingClientRect(), t = r.height - window.innerHeight; return t > 0 ? clamp(-r.top / t) : 0; };
        const onS = () => {
            if (!heroDone.current) return;
            const q = clamp((post() - baseRef.current) / Math.max(0.0001, 1 - baseRef.current));
            last.current = HERO_END + q * (1 - HERO_END);
            render();
        };
        const done = () => { baseRef.current = post(); onS(); };
        window.addEventListener('scroll', onS, { passive: true });
        window.addEventListener('sw:hero-done', done);
        return () => { window.removeEventListener('scroll', onS); window.removeEventListener('sw:hero-done', done); };
    }, [render]);

    useEffect(() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const re = () => render();
        window.addEventListener('resize', re);
        let raf = 0, prev = 0, vis = true, tStart = 0;
        const touchMode = touchRunMode();
        const t0 = performance.now();
        const loop = (now: number) => {
            raf = 0;
            if (!vis) return;
            const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
            if (touchMode && !heroDone.current) {
                if (intro.current >= 1) { if (!tStart) tStart = now; last.current = Math.min(HERO_END, HERO_END * ((now - tStart) / (HERO_SECONDS * 1000))); }
            }
            if (!touchMode && !reduce && intro.current >= 1) {
                if (!tStart) tStart = now;
                autoP.current = Math.min(HERO_END, HERO_END * ((now - tStart) / (HERO_SECONDS * 1000)));
                last.current = Math.max(scrollP.current, autoP.current);
            }
            const p = clamp(last.current / HERO_END);
            // intro (1.4 s): la terminal se desliza y escribe el comando
            intro.current = reduce ? 1 : clamp((now - t0 - 250) / 1400);
            // tipeo del log: arranca con el primer scroll (o solo si es touch/sin pin); rebobina más rápido
            const wantTyped = p >= 0.02 && intro.current >= 1;
            typed.current = reduce ? (wantTyped ? 1 : 0) : clamp(typed.current + (wantTyped ? dt / TYPE_SECONDS : -dt / 0.8));
            // cámara/producto: sigue al scroll, pero solo cuando el tipeo terminó; con suavizado
            const bTarget = typed.current >= 0.995 ? sstep(0.28, 0.56, p) : 0;
            bShown.current = reduce ? bTarget : (Math.abs(bTarget - bShown.current) < 0.0008 ? bTarget : bShown.current + (bTarget - bShown.current) * (1 - Math.exp(-dt * 7)));
            render();
            if (touchMode && !heroDone.current && last.current >= HERO_END && bShown.current > 0.99) { heroDone.current = true; window.dispatchEvent(new Event('sw:hero-done')); }
            raf = requestAnimationFrame(loop);
        };
        const kick = () => { if (!raf && vis) { prev = 0; raf = requestAnimationFrame(loop); } };
        const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; kick(); }, { threshold: 0 });
        if (stage.current) io.observe(stage.current);
        kick();
        return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('resize', re); };
    }, [render]);

    const lead = service.lead.split('. ')[0] + '.';

    return (
        <PinScrub length={2.9} onProgress={apply} className={touchRunMode() ? 'sw-touch-wrap' : undefined}>
            <section ref={stage} className="sw-stage" aria-label="Software a medida">
                <div className="sw-grid" aria-hidden="true" />
                <div className="sw-cam" ref={cam}>
                    <div className="sw-bob">
                        <Player
                            ref={player}
                            component={Scene as React.ComponentType<Record<string, unknown>>}
                            inputProps={INPUT}
                            compositionWidth={1920}
                            compositionHeight={1080}
                            fps={30}
                            durationInFrames={240}
                            controls={false}
                            clickToPlay={false}
                            acknowledgeRemotionLicense
                            style={{ width: '100%', height: '100%' }}
                        />
                    </div>
                </div>

                {/* Esquinas (misma estructura que la home) */}
                <div className="sw-tl" data-on={beat >= 1}>
                    <span className="sw-k">[ DESARROLLO · SOFTWARE ]</span>
                    <h1 className="sw-title">Software<br /><em>a medida.</em></h1>
                </div>
                <div className="sw-tr" data-on={beat >= 2}>
                    <p>{lead}</p>
                    <button type="button" className="sw-cta" onClick={openContact}>Hablemos <ArrowRight size={16} /></button>
                </div>
                <div className="sw-bl" data-on={beat >= 3}>
                    <span className="sw-k">QUÉ INCLUYE</span>
                    <ul>{service.includes.map((it, i) => <li key={it.t}><b>{String(i + 1).padStart(2, '0')}</b>{it.t}</li>)}</ul>
                </div>
                <div className="sw-br" data-on={beat >= 4}>
                    <span className="sw-k">TE LLEVÁS</span>
                    <ul>{service.deliverables.map((d) => <li key={d}>{d}</li>)}</ul>
                </div>
                <span className="sw-note">EJEMPLO ILUSTRATIVO</span>

                {/* Cierre: se ve a través de la persiana */}
                <div className="sw-cta-layer" ref={ctaLayer} style={{ visibility: 'hidden' }}>
                    {!touchRunMode() && <RocketCatch />}
                    <div className={`sw-cta-box${touchRunMode() ? ' sw-cta-box--p' : ''}`}>
                        <Player
                            ref={ctaPlayer}
                            component={CtaScene as React.ComponentType<Record<string, unknown>>}
                            inputProps={CTA_INPUT}
                            compositionWidth={touchRunMode() ? 1080 : 1920}
                            compositionHeight={touchRunMode() ? Math.round(1080 * window.innerHeight / window.innerWidth) : 1080}
                            fps={30}
                            durationInFrames={180}
                            initialFrame={24}
                            controls={false}
                            clickToPlay={false}
                            acknowledgeRemotionLicense
                            style={{ width: '100%', height: '100%' }}
                        />
                        <button type="button" className="sw-cta-hit" onClick={openContact} aria-label="Agendá una llamada" />
                    </div>
                </div>
            </section>
        </PinScrub>
    );
};

export default SoftwareHero;
