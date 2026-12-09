// useSmoothSeek — mueve un <Player> de Remotion hacia un cuadro objetivo suavizado por TIEMPO (no por evento de scroll).
// El scroll con rueda/trackpad llega a saltos; hacer seekTo directo se ve trabado. Acá se persigue el objetivo con un
// amortiguado exponencial en requestAnimationFrame y solo se hace seek cuando cambia el cuadro entero. Se apaga al converger.
import { useCallback, useEffect, useRef } from 'react';
import type { PlayerRef } from '@remotion/player';

export function useSmoothSeek(player: React.RefObject<PlayerRef | null>, startFrame = 24, rate = 9): (target: number) => void {
    const cur = useRef(startFrame), tgt = useRef(startFrame), last = useRef(-1), raf = useRef(0), t = useRef(0);
    const step = useCallback((now: number) => {
        raf.current = 0;
        const dt = Math.min(0.1, (now - t.current) / 1000); t.current = now;
        const d = tgt.current - cur.current;
        cur.current = Math.abs(d) < 0.15 ? tgt.current : cur.current + d * (1 - Math.exp(-dt * rate));
        const f = Math.round(cur.current);
        if (f !== last.current) { last.current = f; try { player.current?.seekTo(f); } catch { /* aún no montó */ } }
        if (cur.current !== tgt.current) raf.current = requestAnimationFrame(step);
    }, [player, rate]);
    const set = useCallback((v: number) => {
        tgt.current = v;
        if (!raf.current) { t.current = performance.now(); raf.current = requestAnimationFrame(step); }
    }, [step]);
    useEffect(() => () => cancelAnimationFrame(raf.current), []);
    return set;
}
