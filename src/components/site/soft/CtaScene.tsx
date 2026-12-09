// CtaScene — pantalla de cierre de Software: bloque `mg-hire-kinetic` de 21st.dev (Remotion, en src/video/) con el
// texto reescrito a CreAPP. El bloque queda intacto; se reescribe el HTML/props sobre una copia del spec.
import { hireKinetic } from '../../../video/mg-hire-kinetic/_sources/src/blocks/motion-gallery/scenes/hiring';
import { sceneComponent } from '../../../video/mg-hire-kinetic/_sources/src/blocks/motion-gallery/scene';

const BASE_COPY: [string, string][] = [
    ['<i></i>careers', '<i></i>contacto'],
    ['Looking for curious', 'Diseñamos y lanzamos'],
    ['<span>engineers</span>', '<span>apps</span>'],
    ['<span>writers</span>', '<span>plataformas</span>'],
    ['<span>operators</span>', '<span>sistemas</span>'],
    ['now hiring · remote ok · 9 hubs ·', 'hablemos · a medida · remote-first ·'],
    ['<b>12</b> open roles', '<b>7</b> servicios'],
    ['Lisbon · Berlin · Remote', 'Buenos Aires · Remote-first'],
];
const CSS = '\n/* `.ring` choca con la utilidad `ring` de Tailwind del sitio (dibuja un cuadrado de 1px): se anula */\n.v-hire-kinetic .ring{box-shadow:none!important;--tw-ring-shadow:0 0 #0000!important}\n.v-hire-kinetic .stamp .mk2{position:absolute;left:50%;top:50%;height:6.2cqw;width:auto;translate:-50% -50%;filter:brightness(0) invert(1)}';

export const CTA_INPUT = {
    ink: '#E6E4F2', accent: '#8B5CF6', secondary: '#FF2D78', paper: '#05070F',
    displayFont: 'Bricolage Grotesque', bodyFont: 'Geist', monoFont: 'Geist Mono', paintBackground: false,
    brand: 'CreAPP', headline: 'tu software, a tu medida.', role: 'tu producto', cta: 'Agendá una llamada',
};
export interface CtaCopy { label: string; reel: [string, string, string]; chip: string; headline: string; role: string }
const DEFAULT_COPY: CtaCopy = { label: 'Diseñamos y lanzamos', reel: ['apps', 'plataformas', 'sistemas'], chip: '<b>7</b> servicios', headline: 'tu software, a tu medida.', role: 'tu producto' };

export function makeCta(c: CtaCopy = DEFAULT_COPY) {
    const copy = BASE_COPY.map(([a, b]): [string, string] => {
        if (a === 'Looking for curious') return [a, c.label];
        if (a === '<span>engineers</span>') return [a, `<span>${c.reel[0]}</span>`];
        if (a === '<span>writers</span>') return [a, `<span>${c.reel[1]}</span>`];
        if (a === '<span>operators</span>') return [a, `<span>${c.reel[2]}</span>`];
        if (a === '<b>12</b> open roles') return [a, c.chip];
        return [a, b];
    });
    let html = copy.reduce((h, [a, b]) => {
        if (!h.includes(a) && import.meta.env.DEV) console.warn('[CtaScene] texto no encontrado en el bloque:', a);
        return h.split(a).join(b);
    }, hireKinetic.html);
    // Marca: el cohete de CreAPP en lugar del isotipo genérico del bloque.
    html = html.replace(/<div class="logo"><svg[\s\S]*?<\/svg>/, '<div class="logo"><img src="/creapp-rocket-mark.png" alt="" style="width:1.6cqw;height:auto;flex:none">');
    html = html.replace(/<svg class="mk"[\s\S]*?<\/svg>/, '<img class="mk2" src="/creapp-rocket-mark.png" alt="">');
    // Titulares largos: la parte chica (todo menos la última palabra) va en una sola línea y no puede invadir la columna derecha (desde 56cqw):
    // se achica la tipografía en proporción al largo (6cqw = el tamaño original, para ≤ 11 caracteres).
    const small = c.headline.trim().split(/\s+/).slice(0, -1).join(' ');
    const sz = Math.min(6, 46 / (Math.max(1, small.length) * 0.52));
    const FIT = sz < 6 ? `\n.v-hire-kinetic .hl .w:not(:last-child){font-size:${sz.toFixed(2)}cqw}` : '';
    return {
        Scene: sceneComponent({ ...hireKinetic, html, css: hireKinetic.css + CSS + FIT }),
        input: { ...CTA_INPUT, headline: c.headline, role: c.role },
    };
}

const def = makeCta();
export const CtaScene = def.Scene;
