// AiHero — escenario de "IA & Machine Learning". Una caja de prompt de IA (adaptada de `ai-chat-input`, 21st.dev) que se escribe
// sola a medida que scrolleás y se detiene con "Clickeá para enviar" hasta que el usuario clickea. Ahí la caja sale con slide-out y
// el workflow agéntico ("tu solución digital, construida y lista") se arma SOLO, paso a paso, por tiempo (no por scroll).
// Cuando está listo reaparece "Deslizá para continuar" y el scroll vuelve a mandar: persiana + CTA.
// Prompt = función del scroll (PinScrub) · Workflow = función del tiempo desde el clic. En touch / reduced-motion no hay pin:
// se muestra el workflow terminado.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { PinScrub } from '../motion';
import { ScrollTrigger, isTouch, prefersReducedMotion } from '../motion/runtime';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import { makeCta } from './CtaScene';
import PromptBox, { type PromptUi } from './PromptBox';
import WorkflowScene, { STEP_COUNT } from './WorkflowScene';
import RocketCatch from './RocketCatch';
import { useSmoothSeek } from './useSmoothSeek';
import './software.css';
import './ai.css';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const PROMPT = 'Mi negocio vive apagando incendios: los mismos mensajes, los pedidos pasados a mano, clientes a los que hay que perseguir para cobrar. Quiero un asistente que entienda cada pedido, lo cargue en mi sistema, responda por mí y me avise solo cuando haga falta mi criterio. Que mi día vuelva a ser mío.';

// Prompt: línea de tiempo del scroll (0..1)
const EXPAND: [number, number] = [0.0, 0.07];
const MENU: [number, number] = [0.085, 0.215];     // se abre la lista de modelos, recorre y elige CreAPP 2.0
const TYPE: [number, number] = [0.235, 0.57];
const HOLD = 0.626;                                  // el scroll se frena acá hasta que el usuario clickea enviar
const CUE: [number, number] = [0.578, HOLD];         // el puntero se acerca al botón y aparece "Clickeá para enviar"
// Cierre (scroll, después del workflow)
const DIS0 = HOLD + 0.02, DIS_LEN = 0.06, DIS_STEP = 0.012;   // el workflow se desarma pieza por pieza (de la última a la primera)
const BLINDS_AT = DIS0 + 0.05, BLINDS_LEN = 0.15;   // la persiana abre mientras se van las últimas piezas: nunca un cuadro vacío
const PIN_LEN = 9;
const MODELS = 6;
// Workflow: línea de tiempo en SEGUNDOS desde el clic (el efecto de apretar dura PRESS_S)
const PRESS_S = 0.42;
const OUT_S: [number, number] = [0, 0.8];            // la caja sale
const TTL_S: [number, number] = [0.5, 1.2];          // entra el título
const NODE0 = 1.1, NODE_STEP = 0.62, NODE_LEN = 0.7; // cada paso
const READY_S = NODE0 + (STEP_COUNT - 1) * NODE_STEP + NODE_LEN + 0.45;

const CTA = makeCta({ label: 'Diseñamos y ponemos a trabajar', reel: ['agentes', 'modelos', 'automatizaciones'], chip: '<b>7</b> servicios', headline: 'tu IA, inteligente en serio.', role: 'tu operación' });

// Posiciona el scroll de forma inmediata sincronizando también a Lenis (si no, su "destino" interno queda desfasado).
function hardScroll(y: number) {
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
}

// Celular (touch, sin reduced-motion): no hay scroll anclado. La línea de tiempo del prompt corre sola por TIEMPO (se escribe) y se detiene
// en "Tocá para enviar"; el toque envía y el workflow se arma igual que en escritorio. Después la página sigue con scroll normal.
const touchRunMode = () => isTouch() && !prefersReducedMotion();
const TOUCH_TYPE_S = 8;   // segundos que tarda la caja en llegar al "listo para enviar"

// Celular: mientras el workflow se arma la página no scrollea (así el scroll del dedo no se mezcla con el armado); al estar listo se libera.
function lockPage(on: boolean) { const v = on ? 'hidden' : ''; document.documentElement.style.overflow = v; document.body.style.overflow = v; }

const AiHero: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const stage = useRef<HTMLElement>(null);
    const ctaPlayer = useRef<PlayerRef>(null);
    const ctaLayer = useRef<HTMLDivElement>(null);
    const last = useRef(0), intro = useRef(0), lastCta = useRef(-1);
    const seekCta = useSmoothSeek(ctaPlayer);
    const seekCtaRef = useRef(seekCta); seekCtaRef.current = seekCta;
    const clickAt = useRef<number | null>(null);      // performance.now() del arranque del workflow (clic + PRESS_S)
    const staticMode = useRef(false);
    const uiRef = useRef<PromptUi>({ chars: 0, menu: false, hi: 0, picked: false, pressed: false, sent: false, cue: false });
    const readyRef = useRef(false);
    const [ui, setUi] = useState<PromptUi>(uiRef.current);
    const [ready, setReady] = useState(false);
    const raf = useRef(0);
    const visRef = useRef(true), manual = useRef(false), arriveAt = useRef<number | null>(null), wakeRef = useRef<(k: string) => void>(() => {});
    const renderRef = useRef<() => void>(() => {});

    const render = useCallback(() => {
        const st = stage.current;
        if (!st) return;
        const p = last.current;
        const set = (k: string, v: number) => st.style.setProperty(k, v.toFixed(4));
        const now = performance.now();
        // segundos desde el arranque del workflow: < 0 mientras aprieta, -99 sin clic, 99 en modo estático
        const tw = staticMode.current ? 99 : clickAt.current === null ? -99 : (now - clickAt.current) / 1000;
        const clicked = tw > -90;

        // Caja de prompt (scroll) + salida (tiempo)
        const ie = 1 - Math.pow(1 - intro.current, 4);
        set('--pb-in', ie);
        set('--pb-ex', sstep(EXPAND[0], EXPAND[1], p));
        set('--pb-out', sstep(OUT_S[0], OUT_S[1], tw));
        set('--pb-aim', sstep(CUE[0], HOLD - 0.004, p));
        const mp = clamp((p - MENU[0]) / (MENU[1] - MENU[0]));
        const menu = mp > 0.02 && mp < 0.97;
        // 0–0.2 abre · 0.2–0.62 recorre la lista · 0.62–0.8 vuelve a CreAPP 2.0 · 0.8+ elige
        const hi = mp < 0.2 ? 0 : mp < 0.62 ? Math.min(MODELS - 1, Math.floor(((mp - 0.2) / 0.42) * MODELS)) : 0;
        const picked = mp >= 0.8;
        const chars = Math.round(PROMPT.length * sstep(0, 1, clamp((p - TYPE[0]) / (TYPE[1] - TYPE[0]))));
        const next: PromptUi = { chars, menu, hi, picked, pressed: clicked && tw < 0, sent: clicked && tw >= 0, cue: p >= CUE[0] && !clicked };
        const cur = uiRef.current;
        if (next.chars !== cur.chars || next.menu !== cur.menu || next.hi !== cur.hi || next.picked !== cur.picked || next.pressed !== cur.pressed || next.sent !== cur.sent || next.cue !== cur.cue) {
            uiRef.current = next; setUi(next);
        }

        // Workflow (tiempo)
        set('--ttl', sstep(TTL_S[0], TTL_S[1], tw));
        set('--wf-in', sstep(TTL_S[0] - 0.15, TTL_S[1], tw));
        for (let i = 0; i < STEP_COUNT; i++) {
            const a = NODE0 + i * NODE_STEP;
            set(`--n${i}`, sstep(a, a + NODE_LEN, tw));
            set(`--d${i}`, tw >= a + NODE_LEN + 0.12 ? 1 : 0);
            const d0 = DIS0 + (STEP_COUNT - 1 - i) * DIS_STEP;
            set(`--x${i}`, sstep(d0, d0 + DIS_LEN, p));
            // la conexión i (entre i e i+1) se retrae cuando se va el paso i+1
            if (i < STEP_COUNT - 1) { const e0 = DIS0 + (STEP_COUNT - 2 - i) * DIS_STEP; set(`--e${i}`, sstep(a + 0.3, a + 0.3 + NODE_LEN, tw) * (1 - sstep(e0, e0 + DIS_LEN * 0.8, p))); }
        }
        set('--wf-out', sstep(DIS0 + 0.03, DIS0 + 0.03 + DIS_LEN, p));
        const r = tw >= READY_S;
        if (r !== readyRef.current) {
            readyRef.current = r; setReady(r);
            if (r && touchRunMode()) { lockPage(false); window.dispatchEvent(new Event('scroll')); }
        }

        // Pista de scroll: al inicio, y de nuevo cuando el workflow ya está listo
        const hintStart = touchRunMode() ? 0 : (1 - sstep(CUE[0] - 0.03, CUE[0], p)) * (clicked ? 0 : 1);
        const hintReady = r && !staticMode.current ? 1 - sstep(DIS0 - 0.01, DIS0 + 0.02, p) : 0;
        set('--hint', Math.max(hintStart, hintReady));

        // Persiana + cierre (scroll, solo con el workflow listo)
        const L = ctaLayer.current;
        if (L) {
            const bp = clamp((p - BLINDS_AT) / BLINDS_LEN), open = !staticMode.current && r && p > BLINDS_AT - 0.05;
            L.dataset.open = bp > 0.8 ? '1' : '0';   // la persiana ya abrió: arranca la animación del cohete (RocketCatch)
            L.style.visibility = open ? 'visible' : 'hidden';
            L.style.pointerEvents = p > 0.985 ? 'auto' : 'none';
            if (open) {
                const pts: string[] = [];
                for (let i = 0; i < 8; i++) {
                    const v = sstep(0, 1, clamp((bp - i * 0.06) / 0.55)), y0 = i * 12.5, y1 = y0 + 12.5 * v + (v >= 1 ? 0.2 : 0);
                    pts.push(`0% ${y0}%`, `100% ${y0}%`, `100% ${y1}%`, `0% ${y1}%`);
                }
                L.style.clipPath = `polygon(${pts.join(',')})`;
                const cf = Math.round(24 + 90 * sstep(BLINDS_AT - 0.05, BLINDS_AT + 0.09, p));   // la escena de cierre ya viene "armada" cuando la persiana abre
                if (cf !== lastCta.current) { lastCta.current = cf; seekCtaRef.current(cf); }
            }
        }
        // Mientras el workflow se arma (o se aprieta) corre un loop de cuadros; al terminar se apaga.
        if (clickAt.current !== null && !r && !raf.current) {
            raf.current = requestAnimationFrame(() => { raf.current = 0; renderRef.current(); });
        }
    }, []);
    renderRef.current = render;

    const trig = useCallback(() => ScrollTrigger.getAll().find((t) => t.trigger instanceof Element && !!stage.current && t.trigger.contains(stage.current)), []);

    const apply = useCallback((p: number) => {
        // En touch / reduced-motion PinScrub avisa p=1 una vez, sin pin: mostramos el workflow terminado.
        staticMode.current = prefersReducedMotion();
        if (staticMode.current) { last.current = HOLD; render(); return; }
        if (touchRunMode()) return;      // en celular el progreso lo maneja el reloj (ver loop), no el scroll
        if (p >= HOLD - 0.006) { if (arriveAt.current === null) arriveAt.current = performance.now(); } else if (p < HOLD - 0.02) arriveAt.current = null;
        if (p < 0.02) manual.current = false;
        if (p < HOLD - 0.012 && clickAt.current !== null) { clickAt.current = null; readyRef.current = false; setReady(false); }   // volvió atrás: la caja vuelve a esperar el clic
        if (!readyRef.current && p > HOLD + 0.0015) {
            // Prompt listo (o workflow armándose): el scroll no avanza hasta que el usuario clickee y el workflow termine.
            const t = trig();
            if (t) hardScroll(t.start + HOLD * (t.end - t.start));
            p = HOLD;
            if (clickAt.current === null) wakeRef.current('scroll');
            if (clickAt.current === null) stage.current?.querySelector('.pb-cue')?.animate([{ translate: '0 0' }, { translate: '-7px 0' }, { translate: '7px 0' }, { translate: '-4px 0' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
        }
        last.current = p;
        render();
    }, [render, trig]);

    // Enfoque mixto. Scroll: avanza hasta el prompt listo y ahí espera. Toque en la caja: juega el recorrido hasta ese punto;
    // si ya espera el clic, el toque ES el clic de enviar. Cualquier gesto de scroll interrumpe el juego.
    const auto = useRef(0);
    const animateTo = useCallback((target: number, dur: number) => {
        cancelAnimationFrame(auto.current);
        const t = trig(), span = t ? t.end - t.start : PIN_LEN * window.innerHeight;
        const from = window.scrollY, dist = (target - last.current) * span;
        if (Math.abs(dist) < 4) { auto.current = 0; return; }
        const t0 = performance.now();
        const done = () => { cancelAnimationFrame(auto.current); auto.current = 0; window.removeEventListener('wheel', user); window.removeEventListener('touchstart', user); };
        // El usuario retoma el control (rueda/dedo) pasada una gracia que absorbe la inercia del gesto que disparó el juego.
        const user = () => { if (performance.now() - t0 < 1400) return; manual.current = true; done(); };
        const step = (now: number) => {
            const k = clamp((now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            window.scrollTo({ top: from + dist * e, behavior: 'instant' as ScrollBehavior });
            if (k < 1) auto.current = requestAnimationFrame(step); else done();
        };
        window.addEventListener('wheel', user, { passive: true }); window.addEventListener('touchstart', user, { passive: true });
        auto.current = requestAnimationFrame(step);
    }, [trig]);

    const play = useCallback(() => {
        if (staticMode.current || clickAt.current !== null) return;
        if (touchRunMode() && last.current < HOLD - 0.006) return;   // todavía se está escribiendo: el toque no hace nada
        if (last.current >= HOLD - 0.006) {
            cancelAnimationFrame(auto.current);
            if (touchRunMode()) {
                // volvemos al inicio de la sección anclada y trabamos el scroll hasta que el workflow esté armado
                const wrap = stage.current?.parentElement;
                if (wrap) window.scrollTo({ top: wrap.getBoundingClientRect().top + window.scrollY, behavior: 'instant' as ScrollBehavior });
                lockPage(true);
            }
            clickAt.current = performance.now() + PRESS_S * 1000;   // aprieta, y a los PRESS_S arranca el workflow
            render();
            return;
        }
        const span = (trig()?.end ?? 0) - (trig()?.start ?? 0) || PIN_LEN * window.innerHeight;
        animateTo(HOLD, Math.min(9000, Math.max(3500, ((HOLD - last.current) * span) / (PIN_LEN * window.innerHeight) * 14000)));
    }, [render, animateTo, trig]);

    // Disparo sensible: cualquier gesto del usuario arranca la escena (tecla, scroll de 1 px, mouse, toque). Sin "¿y ahora qué hago?".
    // Al inicio dispara el recorrido; con el prompt listo dispara el envío (tras una pausa corta para que se vea la señal).
    const wake = useCallback((kind: string) => {
        if (staticMode.current || !visRef.current || clickAt.current !== null) return;
        if (last.current >= HOLD - 0.006) {
            const dwell = performance.now() - (arriveAt.current ?? performance.now());
            if (dwell >= (kind === 'move' ? 1500 : 650)) play();
            return;
        }
        if (auto.current || manual.current) return;
        play();
    }, [play]);
    wakeRef.current = wake;

    useEffect(() => {
        if (prefersReducedMotion() || isTouch()) return;
        const t0 = performance.now(), y0 = window.scrollY;
        let dist = 0, mx = -1, my = -1;
        const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === 'Shift' || e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt' || e.key === 'CapsLock' || /^F\d+$/.test(e.key) || typing(e.target)) return;
            wake('key');
        };
        const onMove = (e: MouseEvent) => {
            if (performance.now() - t0 < 500) { mx = e.clientX; my = e.clientY; return; }
            if (mx >= 0) dist += Math.hypot(e.clientX - mx, e.clientY - my);
            mx = e.clientX; my = e.clientY;
            if (dist > 24) { dist = 0; wake('move'); }
        };
        const onScroll = () => { if (!auto.current && Math.abs(window.scrollY - y0) >= 1) wake('scroll'); };
        const onPtr = (e: Event) => { if (!typing(e.target)) wake('click'); };
        const onWheel = () => wake('wheel');
        window.addEventListener('keydown', onKey); window.addEventListener('mousemove', onMove, { passive: true });
        window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pointerdown', onPtr, { passive: true });
        window.addEventListener('wheel', onWheel, { passive: true }); window.addEventListener('touchmove', onWheel, { passive: true });
        return () => {
            window.removeEventListener('keydown', onKey); window.removeEventListener('mousemove', onMove);
            window.removeEventListener('scroll', onScroll); window.removeEventListener('pointerdown', onPtr);
            window.removeEventListener('wheel', onWheel); window.removeEventListener('touchmove', onWheel);
        };
    }, [wake]);

    // Película: sin tocar nada, la caja se escribe sola (a los ~1,8 s) y, ya lista, se envía sola tras una pausa para que se lea el mensaje.
    // Cualquier gesto del usuario sigue adelantando cada paso (ver `wake`). Solo escritorio con movimiento.
    useEffect(() => {
        if (prefersReducedMotion() || isTouch()) return;
        const t0 = performance.now();
        const id = window.setInterval(() => {
            if (!visRef.current || staticMode.current || clickAt.current !== null) return;
            const now = performance.now();
            if (last.current < HOLD - 0.006) { if (now - t0 > 1800 && !auto.current && !manual.current && intro.current >= 1) play(); return; }
            if (arriveAt.current !== null && now - arriveAt.current > 3500) play();
        }, 300);
        return () => window.clearInterval(id);
    }, [play]);

    // Celular, con el workflow listo: el scroll de la sección anclada (sticky) maneja el desarme + persiana + cierre, igual que en escritorio.
    useEffect(() => {
        if (!touchRunMode()) return;
        const onS = () => {
            const wrap = stage.current?.parentElement;
            if (!readyRef.current || !wrap) return;
            const r = wrap.getBoundingClientRect(), total = r.height - window.innerHeight;
            const post = total > 0 ? clamp(-r.top / total) : 0;
            last.current = HOLD + post * (1 - HOLD);
            render();
        };
        window.addEventListener('scroll', onS, { passive: true });
        return () => { window.removeEventListener('scroll', onS); lockPage(false); };
    }, [render]);

    useEffect(() => {
        const reduce = prefersReducedMotion();
        const re = () => render();
        window.addEventListener('resize', re);
        let id = 0, vis = true, tStart = 0;
        const touchMode = touchRunMode();
        const t0 = performance.now();
        const loop = (now: number) => {
            id = 0;
            if (!vis) return;
            intro.current = reduce ? 1 : clamp((now - t0 - 150) / 1300);
            if (touchMode && intro.current >= 1) {
                if (!tStart) tStart = now;
                if (clickAt.current === null) last.current = Math.min(HOLD, HOLD * ((now - tStart) / (TOUCH_TYPE_S * 1000)));
            }
            render();
            if (intro.current < 1 || (touchMode && last.current < HOLD)) id = requestAnimationFrame(loop);
        };
        const kick = () => { if (!id && vis) id = requestAnimationFrame(loop); };
        const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; visRef.current = vis; kick(); }, { threshold: 0 });
        if (stage.current) io.observe(stage.current);
        kick();
        return () => { cancelAnimationFrame(id); cancelAnimationFrame(raf.current); cancelAnimationFrame(auto.current); io.disconnect(); window.removeEventListener('resize', re); };
    }, [render]);

    // Si el usuario no hace scroll, `apply` no corre: la entrada por tiempo igual pinta el estado inicial.
    useEffect(() => { render(); }, [render]);

    return (
        <PinScrub length={PIN_LEN} onProgress={apply} className={touchRunMode() ? 'ai-touch-wrap' : undefined}>
            <section ref={stage} className="sw-stage ai-stage" aria-label="IA y Machine Learning" data-ready={ready}>
                <div className="sw-grid" aria-hidden="true" />
                <div className="ai-aurora" aria-hidden="true" />

                <div className="ai-k"><span className="sw-k">[ DESARROLLO · IA &amp; ML ]</span></div>

                <div className="ai-prompt" data-live={!ui.sent}>
                    <div role="button" tabIndex={0} className="ai-prompt-hit" onClick={play} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } }} aria-label="Escribir el pedido automáticamente">
                        <PromptBox ui={ui} text={PROMPT} touch={touchRunMode()} />
                    </div>
                </div>

                <div className="ai-wf">
                    <h1 className="ai-title">tu solución digital,<br /><em>construida y lista.</em></h1>
                    <WorkflowScene />
                    <div className="ai-status" data-on={ready}>
                        <span className="ai-live"><i aria-hidden="true" />En producción</span>
                        <span>{STEP_COUNT} pasos · {STEP_COUNT - 1} conexiones · funcionando solo</span>
                    </div>
                    <div className="ai-deliv" data-on={ready}>
                        {service.deliverables.map((d) => <span key={d}>{d}</span>)}
                    </div>
                </div>

                <div className="ai-scroll" data-ready={ready} aria-hidden="true">
                    <span className="ai-mouse"><i /></span>
                    <span className="ai-scroll-t">Deslizá para continuar</span>
                    <span className="ai-scroll-s ai-s-a">o movete, tocá o apretá una tecla: se escribe sola</span>
                    <span className="ai-scroll-s ai-s-b">y hablemos de tu proyecto</span>
                    <span className="ai-chev"><b /><b /></span>
                </div>
                <span className="sw-note">EJEMPLO ILUSTRATIVO</span>

                <div className="sw-cta-layer" ref={ctaLayer} style={{ visibility: 'hidden' }}>
                    {!touchRunMode() && <RocketCatch />}
                    <div className={`sw-cta-box${touchRunMode() ? ' sw-cta-box--p' : ''}`}>
                        <Player
                            ref={ctaPlayer}
                            component={CTA.Scene as React.ComponentType<Record<string, unknown>>}
                            inputProps={CTA.input}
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

export default AiHero;
