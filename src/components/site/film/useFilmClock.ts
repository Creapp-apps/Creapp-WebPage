// useFilmClock — reloj de una "película" de hero: corre solo por TIEMPO (no por scroll) cuando la escena entra en pantalla, y se puede
// saltar a un segundo (clic en un paso). Devuelve t (segundos) acotado a [0, end]. Con movimiento reducido arranca en el cuadro final.
import { useCallback, useEffect, useRef, useState } from 'react';

export function useFilmClock(end: number, startDelay = 0.4) {
    const ref = useRef<HTMLElement>(null);
    const [t, setT] = useState(0);
    const tRef = useRef(0), play = useRef(false), vis = useRef(false), raf = useRef(0), last = useRef(0), shown = useRef(0);
    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const loop = useCallback((now: number) => {
        raf.current = 0;
        if (!play.current || !vis.current || document.hidden) { last.current = 0; return; }
        const dt = last.current ? Math.min(0.05, (now - last.current) / 1000) : 0; last.current = now;
        tRef.current = Math.min(end, tRef.current + dt);
        if (now - shown.current > 30 || tRef.current >= end) { shown.current = now; setT(tRef.current); }
        if (tRef.current < end) raf.current = requestAnimationFrame(loop); else play.current = false;
    }, [end]);

    const kick = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(loop); }, [loop]);

    useEffect(() => {
        if (reduce) { tRef.current = end; setT(end); return; }
        const el = ref.current;
        if (!el) return;
        let timer = 0;
        const io = new IntersectionObserver(([e]) => {
            vis.current = e.isIntersecting;
            if (vis.current && tRef.current === 0 && !play.current) timer = window.setTimeout(() => { play.current = true; kick(); }, startDelay * 1000);
            else if (vis.current && play.current) kick();
        }, { threshold: 0.3 });
        io.observe(el);
        const onVis = () => kick(); document.addEventListener('visibilitychange', onVis);
        return () => { io.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf.current); document.removeEventListener('visibilitychange', onVis); };
    }, [reduce, end, startDelay, kick]);

    /** Salta a un segundo y sigue corriendo desde ahí (si ya terminó, vuelve a correr hasta el final). */
    const seek = useCallback((sec: number) => {
        tRef.current = Math.max(0, Math.min(end, sec)); setT(tRef.current);
        if (!reduce) { play.current = true; kick(); }
    }, [end, kick, reduce]);

    /** Fija el reloj en un segundo SIN seguir corriendo (el usuario toma el control). */
    const hold = useCallback((sec: number) => { play.current = false; tRef.current = Math.max(0, Math.min(end, sec)); setT(tRef.current); }, [end]);

    return { ref, t, seek, hold, done: t >= end };
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const sstep = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
