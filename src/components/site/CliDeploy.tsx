// CliDeploy — "del brief al deploy" para la página de Software a medida. Usa el bloque de 21st.dev
// `mg-code-cli-browser` (Remotion, vendorizado en src/video/) dentro de @remotion/player. El bloque queda intacto:
// acá solo se re-escribe el TEXTO de la escena (español, CreAPP) sobre una copia del spec. Datos de ejemplo.

import React, { useEffect, useMemo, useRef } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { codeCliBrowser } from '../../video/mg-code-cli-browser/_sources/src/blocks/motion-gallery/scenes/code';
import { sceneComponent } from '../../video/mg-code-cli-browser/_sources/src/blocks/motion-gallery/scene';

// Texto fijo de la escena original → copy CreAPP. Si el bloque cambia, el aviso salta en consola.
const COPY: [string, string][] = [
    ['~/acme-notes · zsh', '~/tu-producto · zsh'],
    ['<span class="pr">acme-notes</span>', '<span class="pr">tu-producto</span>'],
    ['▲ Lumen CLI 3.2.0', '▲ CreAPP CLI'],
    ['<span class="mut">Linked to</span> acme/notes', '<span class="mut">Diseño aprobado ·</span> tu-producto'],
    ['<span class="mut">Built 48 pages in</span> 3.1s', '<span class="mut">Build · 128 tests en</span> 3.1s'],
    ['<span class="mut">Uploaded</span> 212 files <span class="dim">(1.8 MB)</span>', '<span class="mut">Deploy automático</span> <span class="dim">(CI/CD)</span>'],
    ['<span class="mut">Synced to</span> 14 edge regions', '<span class="mut">Monitoreo activo en</span> 3 regiones'],
    ['notes.acme.app', 'tuproducto.app'],
    ['acme notes</b><span>Product</span><span>Pricing</span><span>Docs</span><em>Sign in</em>', 'tu producto</b><span>Producto</span><span>Equipo</span><span>Soporte</span><em>Ingresar</em>'],
    ['New · AI follow-ups', 'Nuevo · hecho a medida'],
    ['Capture the meeting. Get the summary. Ship the follow-ups.', 'Tu proceso manual, convertido en un producto propio. Código tuyo, en producción.'],
    ['Get started', 'Empezar'],
    ['Watch demo', 'Ver demo'],
    ['Weekly sync · Oct 7', 'Panel de operaciones'],
    ['Summary by acme notes · 4 action items', 'Tu proceso, automatizado · 4 tareas'],
];
const html = COPY.reduce((h, [a, b]) => {
    if (!h.includes(a) && import.meta.env.DEV) console.warn('[CliDeploy] texto no encontrado en el bloque:', a);
    return h.split(a).join(b);
}, codeCliBrowser.html);
// Línea de ayuda dentro de la terminal (la maneja el hero con --hint): ocupa el lugar de la primera línea del log.
const HINT_HTML = '<div class="hz"><div class="swhint"><span class="ar">›</span> deslizá para continuar...</div></div>\n    <div class="log">';
const withHint = html.replace('<div class="log">', HINT_HTML);

// Tipeo real del log: cada carácter es un <span class="tc"> con su retardo (--delay) en segundos de "tiempo de tipeo".
// El hero maneja ese reloj con --lseek (continuo, no por cuadros) y lo recorre en TYPE_SECONDS.
export const TYPE_SECONDS = 3.4;
const LINE_GAP = 9; // "caracteres virtuales" de pausa entre una línea y la siguiente
function typify(page: string): string {
    const m = page.match(/(<div class="log">)([\s\S]*?)(<\/div>\s*<div class="nxt">)/);
    if (!m) { if (import.meta.env.DEV) console.warn('[CliDeploy] no se encontró el bloque .log'); return page; }
    const inner = m[2].replace('<i class="pulse"></i>', '§P§');
    const parts = inner.split(/(<[^>]+>)/);
    let total = 0, first = true;
    for (const p of parts) {
        if (p.startsWith('<')) { if (p.startsWith('<div')) { if (!first) total += LINE_GAP; first = false; } continue; }
        if (p.trim()) total += Array.from(p.replace('§P§', 'x')).length;
    }
    const dt = TYPE_SECONDS / Math.max(1, total);
    const out: string[] = []; let k = 0, last = -1; first = true;
    const span = (inside: string) => `<span class="tc" style="--delay:${(0.05 + k * dt).toFixed(4)}s;--dur:${dt.toFixed(4)}s">${inside}</span>`;
    for (const p of parts) {
        if (p.startsWith('<')) {
            if (p.startsWith('<div')) {
                if (!first) { k += LINE_GAP; if (last >= 0) out[last] = out[last].replace(/--dur:[^"]*/, `--dur:${((LINE_GAP + 1) * dt).toFixed(4)}s`); }
                first = false;
            }
            out.push(p); continue;
        }
        if (!p.trim()) { out.push(p); continue; }
        for (const part of p.split(/(§P§)/)) {
            if (!part) continue;
            if (part === '§P§') { out.push(span('<i class="pulse"></i>')); last = out.length - 1; k++; continue; }
            for (const ch of Array.from(part)) { out.push(span(ch)); last = out.length - 1; k++; }
        }
    }
    return page.replace(m[0], m[1] + out.join('') + m[3]);
}
const typed = typify(withHint);
const TYPE_CSS = `
.v-code-cli-browser .log{--seek:var(--lseek,0s);animation:none;clip-path:none}
.v-code-cli-browser .tc{position:relative;animation:swtc .001s steps(1,start) both}
.v-code-cli-browser .tc::after{content:"";position:absolute;left:100%;top:.1em;width:.6em;height:1.15em;background:var(--accent);animation:swcar var(--dur,.02s) steps(1,end) both}
@keyframes swtc{from{opacity:0}to{opacity:1}}
@keyframes swcar{from{opacity:1}to{opacity:0}}
.v-code-cli-browser .live u{border-bottom:0}
.v-code-cli-browser .live u .tc{border-bottom:.12cqw solid color-mix(in srgb,var(--accent) 60%,transparent)}
.v-code-cli-browser .nxt{animation:none;opacity:var(--nxt,0)}
.v-code-cli-browser .nxt .car::before{animation:code-cli-browser-blink 1s steps(1) infinite!important;animation-play-state:running!important;animation-delay:0s!important}`;
const HINT_CSS = '\n.v-code-cli-browser .hz{position:relative;height:0}.v-code-cli-browser .swhint{position:absolute;left:0;top:0;opacity:var(--hint,0);color:color-mix(in srgb,var(--ink) 62%,var(--paper))}';
export const Scene = sceneComponent({ ...codeCliBrowser, html: typed, css: codeCliBrowser.css + TYPE_CSS + HINT_CSS });

export const SCENE_INPUT = {
    ink: '#E6E4F2', accent: '#8B5CF6', secondary: '#FF2D78', paper: '#05070F',
    displayFont: 'Instrument Serif', bodyFont: 'Geist', monoFont: 'Geist Mono', paintBackground: true,
    command: 'creapp ship --prod', headline: 'Tu proceso, hecho producto.', toast: 'Desplegado en producción',
};

const FPS = 30, FRAMES = 240;

const CliDeploy: React.FC = () => {
    const ref = useRef<PlayerRef>(null);
    const box = useRef<HTMLDivElement>(null);
    const reduce = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

    // Reloj propio: avanza el cuadro con seekTo (no depende de play() del Player, que en algunos navegadores
    // quedaba en el cuadro 0). Corre solo con el bloque en pantalla; con reduced-motion queda en el cuadro final.
    useEffect(() => {
        const el = box.current, p = ref.current;
        if (!el || !p) return;
        if (reduce) { p.seekTo(120); return; }
        let raf = 0, vis = false, start = 0;
        const tick = (now: number) => {
            raf = 0;
            if (!vis) return;
            if (!start) start = now;
            p.seekTo(Math.floor(((now - start) / 1000) * FPS) % FRAMES);
            raf = requestAnimationFrame(tick);
        };
        const io = new IntersectionObserver(([e]) => {
            vis = e.isIntersecting;
            if (vis && !raf) { start = 0; raf = requestAnimationFrame(tick); }
        }, { threshold: 0.2 });
        io.observe(el);
        return () => { io.disconnect(); cancelAnimationFrame(raf); };
    }, [reduce]);

    return (
        <div ref={box} className="cw-clid" role="img" aria-label="Una terminal que ejecuta el despliegue de un producto a medida y revela el sitio en vivo. Ejemplo ilustrativo.">
            <Player
                ref={ref}
                component={Scene as React.ComponentType<Record<string, unknown>>}
                inputProps={SCENE_INPUT}
                compositionWidth={1920}
                compositionHeight={1080}
                fps={FPS}
                durationInFrames={FRAMES}
                controls={false}
                clickToPlay={false}
                acknowledgeRemotionLicense
                style={{ width: '100%', aspectRatio: '16 / 9', display: 'block' }}
            />
            <span className="cw-clid-note">EJEMPLO ILUSTRATIVO</span>
        </div>
    );
};

export default CliDeploy;
