// LabFinale — los dos últimos capítulos del prototipo.
//  · Ecosistema: pizarra clara con palabras gigantes apiladas (ref. "My expertise" de Sonny Parker). Se revela con
//    una cortina que sube desde abajo y las palabras entran de a una, ligadas al scroll.
//  · Aterrizaje: cierre oscuro. El cohete vuelve y aterriza con control sobre una plataforma; al apoyar aparece el CTA.
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { ScrollTrigger } from '../components/site/motion/runtime';

const RocketLanding = React.lazy(() => import('../components/site/RocketLanding'));

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

const WORDS = [
    { w: 'Software', c: '#7c4dff' },
    { w: 'Inteligencia', c: '#e11d63' },
    { w: 'Seguridad', c: '#d6215f' },
    { w: 'Contenido', c: '#0891b2' },
];
const STATS = [
    { n: 8, l: 'servicios' },
    { n: 3, l: 'frentes' },
    { n: 3, l: 'productos en producción' },
];

export const Ecosystem: React.FC = () => {
    const sec = useRef<HTMLElement>(null);
    useEffect(() => {
        const el = sec.current;
        if (!el) return;
        const words = Array.from(el.querySelectorAll<HTMLElement>('.lab-eco-w'));
        const nums = Array.from(el.querySelectorAll<HTMLElement>('.lab-eco-n'));
        const pin = el.querySelector<HTMLElement>('.lab-eco-pin')!;
        const blinds = el.querySelector<HTMLElement>('.lab-eco-blinds')!;
        const strips = Array.from(blinds.children) as HTMLElement[];
        // En celular la cortina arranca antes (cuando la pizarra asoma por abajo) para que no quede un tramo vacío y negro.
        const narrow = window.matchMedia('(max-width: 899px)').matches;
        const st = ScrollTrigger.create({
            trigger: el, start: narrow ? 'top 80%' : 'top top', end: 'bottom bottom', scrub: 0.5, refreshPriority: -1, // después del carrusel anclado de servicios (su pin corre los puntos de disparo de lo que viene abajo)
            onUpdate: (s) => {
                const p = s.progress;
                // celular: la pizarra entra ya abierta (su caja asoma por abajo con el scroll); la cortina que sube solo tiene sentido en desktop
                const open = narrow ? 1 : ease(clamp01(p / 0.16));
                pin.style.clipPath = narrow ? 'none' : `inset(${(1 - open) * 100}% 0 0 0)`;
                words.forEach((w, i) => {
                    const a = 0.14 + i * 0.13, k = ease(clamp01((p - a) / 0.2));
                    const drift = (p - 0.3) * (i % 2 ? 1 : -1) * 5;
                    w.style.transform = `translate3d(${drift}vw, ${(1 - k) * 108}%, 0)`;
                });
                // al cerrar la persiana la pizarra se retira de golpe (ambas son oscuras): el cierre, ya anclado debajo, queda a la vista sin panel que suba
                const gone = p > 0.985;
                pin.style.visibility = gone ? 'hidden' : 'visible';
                document.querySelector('.lab-land')?.classList.toggle('is-in', gone);
                // persiana oscura sobre el final: cierra sobre la pizarra clara y entrega al aterrizaje sin corte
                const bp = clamp01((p - 0.84) / 0.16);
                blinds.style.opacity = String(ease(clamp01(bp / 0.3)));
                strips.forEach((st2, i) => { st2.style.transform = `scaleY(${ease(clamp01((bp - i * 0.05) / 0.6))})`; });
                nums.forEach((n) => { n.textContent = String(Math.round(Number(n.dataset.to) * ease(clamp01((p - 0.2) / 0.2)))).padStart(2, '0'); });
            },
        });
        return () => st.kill();
    }, []);
    const toServices = () => document.getElementById('lab-servicios')?.scrollIntoView({ behavior: 'smooth' });
    return (
        <section id="lab-lab" ref={sec} className="lab-eco">
            <div className="lab-eco-pin">
                <p className="lab-eco-eyebrow">( Ecosistema )</p>
                <ul className="lab-eco-stats">
                    {STATS.map((s) => <li key={s.l}><b className="lab-eco-n" data-to={s.n}>00</b><span>{s.l}</span></li>)}
                </ul>
                <h2 className="lab-eco-words" aria-label="Software, inteligencia, seguridad y contenido">
                    {WORDS.map(({ w, c }) => (
                        <span key={w} className="lab-eco-line" style={{ ['--hc' as string]: c } as React.CSSProperties} aria-hidden="true">
                            <span className="lab-eco-w">{w}</span>
                        </span>
                    ))}
                </h2>
                <p className="lab-eco-cap">✦ No somos freelancers. Somos un ecosistema.</p>
                <div className="lab-eco-people">
                    <div><i>S</i><span>Seba<small>Fundador</small></span></div>
                    <div><i>F</i><span>Facu<small>Fundador</small></span></div>
                </div>
                <div className="lab-eco-blinds" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
                <button type="button" className="lab-link lab-eco-cta" onClick={toServices}>Ver servicios <span>→</span></button>
            </div>
        </section>
    );
};

export const Landing: React.FC = () => {
    const sec = useRef<HTMLElement>(null);
    const prog = useRef(0);
    const [time, setTime] = useState('');
    useEffect(() => {
        const read = () => setTime(new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()));
        read(); const t = window.setInterval(read, 30000);
        return () => window.clearInterval(t);
    }, []);
    useEffect(() => {
        const el = sec.current;
        if (!el) return;
        const st = ScrollTrigger.create({
            trigger: el, start: 'top top', end: 'bottom bottom', scrub: 0.4, refreshPriority: -1,
            onUpdate: (s) => {
                prog.current = s.progress;
                el.style.setProperty('--p', s.progress.toFixed(4));
                el.style.setProperty('--cta', ease(clamp01((s.progress - 0.72) / 0.2)).toFixed(4));
            },
        });
        el.style.setProperty('--p', '0'); el.style.setProperty('--cta', '0');
        // la entrada del cierre la dispara la pizarra (LabFinale > Ecosystem) en el instante en que se retira
        return () => st.kill();
    }, []);
    return (
        <section ref={sec} className="lab-land" aria-label="Contacto">
            <div className="lab-land-pin">
                <div className="lab-land-glow" aria-hidden="true" />
                <p className="lab-land-mark" aria-hidden="true">creapp</p>
                <div className="lab-land-3d"><Suspense fallback={null}><RocketLanding progress={prog} /></Suspense></div>

                <div className="lab-land-top">
                    <p className="lab-land-eyebrow">Software &amp; Agentic Lab</p>
                    <p className="lab-land-clock">Buenos Aires → {time}</p>
                </div>

                <h2 className="lab-land-title">
                    <span className="lab-land-l"><span>Hablemos de</span></span>
                    <span className="lab-land-l"><span>tu <em>proyecto.</em></span></span>
                </h2>

                <div className="lab-land-cta">
                    <a className="lab-link lab-land-link" href="/#contacto">Contanos tu proyecto <span>→</span></a>
                    <p>Software, IA y seguridad, con equipo propio y productos en producción.</p>
                </div>

                <div className="lab-land-cols">
                    <p className="lab-land-legal">©CreAPP 2026</p>
                    <div><h4>Escribinos</h4><a href="https://wa.me/5491136923899" target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="mailto:creapp.ar@gmail.com">creapp.ar@gmail.com</a></div>
                    <div><h4>Explorá</h4><a href="/desarrollo/software">Desarrollo</a><a href="/seguridad/soc">Seguridad</a><a href="/marketing/community">Marketing</a></div>
                </div>
            </div>
        </section>
    );
};
