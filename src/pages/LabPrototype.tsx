// Home oficial de CreAPP (adoptada el 2026-12-06 desde el prototipo /lab). Ruta /, fuera del SiteShell.
// Mezcla de 3 referencias: Sonny Parker (manifiesto que se enciende, marquee gigante, 3D de marca),
// UMANO (nav píldora que muta, carrusel anclado con una ilustración por concepto, grano),
// Stōkt (eyebrows mono entre corchetes, capítulos que alternan fondo, pila de tarjetas de producto).
// Sin datos inventados: cifras salen del registro de servicios; productos = los reales de CreAPP.

import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ContactModal } from '../components/ui/ContactModal';
import { gsap, ScrollTrigger, prefersReducedMotion } from '../components/site/motion/runtime';
import { onSplash } from '../lib/splashGate';
import '../components/site/site.css';
import './lab.css';
import { SERVICES } from '../components/site/services';
import { SoftwareGraphic, ScaleGraphic, LabGraphic, MarketingGraphic, AdsGraphic } from '../components/site/AreaGraphics';
import { SocGraphic, AuditGraphic } from '../components/site/SecurityGraphics';

import Showroom from './LabShowroom';
import { Ecosystem, Landing } from './LabFinale';
import { ServiceCard } from '../components/ui/service-card';
import Service3D, { type ServiceSceneId } from '../components/site/Service3D';

const RocketHero = React.lazy(() => import('../components/site/RocketHero'));

const FONTS =
    'https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500&family=Geist+Mono:wght@400;500&family=Fraunces:ital,opsz,wght@1,9..144,400;1,9..144,500&family=Archivo+Black&family=Montserrat:wght@700;800;900&display=swap';

/* ─────────── datos del prototipo ─────────── */

const CHAPTERS = [
    { id: 'lab-hero', label: 'Inicio' },
    { id: 'lab-manifiesto', label: 'Qué hacemos' },
    { id: 'lab-productos', label: 'Productos' },
    { id: 'lab-servicios', label: 'Servicios' },
    { id: 'lab-lab', label: 'El lab' },
];

const MANIFESTO =
    'Un proceso repetitivo de rutina se vuelve tedioso e ineficaz. En CreAPP desarrollamos la solución a la medida que VOS necesitás. Agentes que trabajan para vos, de forma eficaz y segura.';

const SLIDES: { slug: string; n: string; title: string; text: string; G: React.FC }[] = [
    { slug: 'software', n: '01', title: 'Software a medida', text: 'Apps, plataformas y sistemas pensados para tu negocio.', G: SoftwareGraphic },
    { slug: 'ia', n: '03', title: 'IA & Agentes', text: 'Agentes y automatizaciones para cortar con esas tareas repetitivas del día a día en tu negocio.', G: LabGraphic },
    { slug: 'soc', n: '04', title: 'Análisis SOC', text: 'Monitoreo y lectura de señales para anticipar incidentes.', G: SocGraphic },
    { slug: 'auditorias', n: '05', title: 'Auditorías', text: 'Una revisión ordenada de dónde estás parado en seguridad.', G: AuditGraphic },
    { slug: 'community', n: '06', title: 'Contenido & Community', text: 'Community Management, creación de contenido y manejo de redes.', G: MarketingGraphic },
    { slug: 'publicidad', n: '07', title: 'Publicidad', text: 'Gestión de Google Ads, configuración de Meta y administración publicitaria.', G: AdsGraphic },
];
const GROUP_HEX = { desarrollo: 0x8b5cf6, seguridad: 0xff2d78, marketing: 0x00f0ff } as const;
const GROUP_TONE = { desarrollo: 'violet', seguridad: 'magenta', marketing: 'cyan' } as const;
const GROUP_LABEL = { desarrollo: 'Desarrollo', seguridad: 'Seguridad', marketing: 'Marketing' } as const;
const SLUG_GROUP: Record<string, string> = Object.fromEntries(SERVICES.map((s) => [s.slug, s.group]));


/* ─────────── componente ─────────── */

/** Persiana de costura (celular): en el empalme entre dos secciones, 8 tiras del color de la siguiente cubren la pantalla y se
 *  retiran, todo ligado al scroll. Evita el corte seco entre capítulos. En escritorio no hace nada (ahí ya hay anclajes y cortinas). */
const BlindsSeam: React.FC<{ color: string }> = ({ color }) => {
    const seam = useRef<HTMLDivElement>(null);
    const fx = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (prefersReducedMotion()) return;
        const strips = Array.from(fx.current?.children ?? []) as HTMLElement[];
        const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
        const ease = (x: number) => x * x * (3 - 2 * x);
        const narrow = window.matchMedia('(max-width: 899px)');
        let raf = 0;
        const run = () => {
            raf = 0;
            const box = fx.current, sm = seam.current;
            if (!box || !sm) return;
            if (!narrow.matches) { box.style.visibility = 'hidden'; return; }
            const vh = window.innerHeight, p = clamp01((vh * 0.9 - sm.getBoundingClientRect().top) / (vh * 1.1));
            const on = p > 0 && p < 1;
            box.style.visibility = on ? 'visible' : 'hidden';
            if (!on) return;
            // Ola: cada tira crece y se retira en su propio momento (desfasadas), así nunca hay un cuadro 100% cubierto/vacío:
            // siempre queda parte del contenido a la vista mientras las tiras barren la pantalla.
            strips.forEach((el, i) => {
                const t = clamp01((p - i * 0.065) / 0.55);
                const grow = t < 0.5;
                el.style.transformOrigin = grow ? 'top' : 'bottom';
                el.style.transform = `scaleY(${grow ? ease(t * 2) * 0.92 : (1 - ease((t - 0.5) * 2)) * 0.92})`;
            });
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(run); };
        run();
        window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
        return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
    }, []);
    return (
        <div ref={seam} className="lab-seam" aria-hidden="true">
            <div ref={fx} className="lab-seam-fx" style={{ visibility: 'hidden' }}>{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ background: color }} />)}</div>
        </div>
    );
};

const LabPrototype: React.FC = () => {
    const root = useRef<HTMLDivElement>(null);
    const [compact, setCompact] = useState(false);
    const [active, setActive] = useState('lab-hero');
    const [menuOpen, setMenuOpen] = useState(false);
    const [contactOpen, setContactOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const heroRef = useRef<HTMLElement>(null);
    const rocketRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const tkRef = useRef(0); // despegue: 0 reposo → 1 cohete fuera de cuadro y persiana cerrada
    const spacerRef = useRef<HTMLDivElement>(null);
    const blindsRef = useRef<HTMLDivElement>(null);
    const spRef = useRef(0); // desarme del cohete: 0 armado → 1 disperso (sube con el hero/manifiesto, baja desde la línea de .lab-info)

    // Marca el html para que los gráficos isométricos (site.css) tomen sus tokens.
    useEffect(() => {
        const el = document.documentElement;
        el.setAttribute('data-site', '');
        el.setAttribute('data-theme', 'dark');
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = FONTS;
        document.head.appendChild(link);
        return () => {
            el.removeAttribute('data-site');
            el.removeAttribute('data-theme');
            link.remove();
        };
    }, []);

    useEffect(() => {
        const reduce = prefersReducedMotion();
        const ctx = gsap.context(() => {
            const q = (s: string) => gsap.utils.toArray<HTMLElement>(s);

            // Nav: compacta tras el hero + capítulo activo.
            ScrollTrigger.create({ trigger: '#lab-hero', start: 'bottom top+=80', onToggle: (s) => setCompact(s.isActive) });
            CHAPTERS.forEach((c) =>
                ScrollTrigger.create({ trigger: `#${c.id}`, start: 'top 55%', end: 'bottom 55%', onToggle: (s) => s.isActive && setActive(c.id) }),
            );

            // Manifiesto: cada palabra se enciende con el scroll.
            const words = q('.lab-word');
            ScrollTrigger.create({
                trigger: '.lab-manifesto-text',
                start: 'top 78%',
                end: 'bottom 40%',
                scrub: true,
                onUpdate: (self) => {
                    const on = Math.round(self.progress * words.length);
                    words.forEach((w, i) => w.classList.toggle('on', i < on));
                },
            });

            // Revelado de títulos de capítulo.
            if (!reduce) {
                q('.lab-reveal').forEach((el) =>
                    gsap.from(el, { y: 36, opacity: 0, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } }),
                );
            }

            // Carrusel anclado: el scroll vertical mueve la galería en horizontal. Ahora también en celular
            // (antes era un carrusel con scroll horizontal propio y parecía que "no se activaba"). Solo sin reduced-motion.
            const mm = gsap.matchMedia();
            mm.add('(prefers-reduced-motion: no-preference)', () => {
                const track = root.current!.querySelector<HTMLElement>('.lab-track')!;
                const bar = root.current!.querySelector<HTMLElement>('.lab-prog-bar')!;
                const pinEl = root.current!.querySelector<HTMLElement>('.lab-pin')!;
                track.dataset.pinned = '1'; pinEl.dataset.pinned = '1';   // el CSS de celular suelta el overflow propio del track
                const dist = () => Math.max(0, track.scrollWidth - window.innerWidth + 96);
                gsap.to(track, {
                    x: () => -dist(),
                    ease: 'none',
                    scrollTrigger: {
                        trigger: '.lab-pin',
                        start: 'top top',
                        end: () => `+=${dist()}`,
                        pin: true,
                        scrub: 0.6,
                        invalidateOnRefresh: true,
                        anticipatePin: 1,
                        onUpdate: (self) => { bar.style.transform = `scaleX(${self.progress})`; },
                    },
                });
                return () => { delete track.dataset.pinned; delete pinEl.dataset.pinned; };
            });

            // Pila de tarjetas: cada una retrocede cuando entra la siguiente.
            const cards = q('.lab-pcard');
            if (!reduce) {
                cards.slice(0, -1).forEach((card, i) => {
                    gsap.to(card, {
                        scale: 0.92, filter: 'brightness(0.55)', ease: 'none',
                        scrollTrigger: { trigger: cards[i + 1], start: 'top 85%', end: 'top 20%', scrub: true },
                    });
                });
            }

            // Contadores con cero a la izquierda.
            q('.lab-count').forEach((el) => {
                const to = Number(el.dataset.to);
                const o = { v: 0 };
                const write = () => { el.textContent = String(Math.round(o.v)).padStart(2, '0'); };
                write();
                if (reduce) { o.v = to; write(); return; }
                gsap.to(o, { v: to, duration: 1.2, ease: 'power3.out', onUpdate: write, scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
            });
        }, root);
        return () => ctx.revert();
    }, []);

    // Entrada del hero: espera a que la splash de bienvenida se desvanezca (gate 'done') y recién ahí
    // coreografía glow → título (líneas con máscara) → barra superior → stats → hint. Mientras tanto queda
    // oculto (se setea antes del primer paint, así nunca se ve "ya spawneado"). Si la splash ya se vio en la
    // sesión, el gate está abierto y la entrada corre al montar. reduced-motion → todo visible.
    useLayoutEffect(() => {
        const scope = root.current;
        if (!scope || prefersReducedMotion()) return;
        let unsub = () => {};
        const ctx = gsap.context(() => {
            const q = (s: string) => gsap.utils.toArray<HTMLElement>(s);
            const glow = q('.lab-hero-glow');
            const lines = q('.lab-hero-line > span');
            const top = q('.lab-hero-top > *');
            const stats = q('.lab-hero-stats > *');
            const hint = q('.lab-hero-hint');
            // OJO: el glow ES el fondo oscuro del hero (debajo está el crema de .lab-stage): nunca bajarle la opacidad.
            gsap.set(glow, { scale: 1.12 });
            gsap.set(lines, { yPercent: 115 });
            gsap.set(top, { autoAlpha: 0, y: -18 });
            gsap.set(stats, { autoAlpha: 0, y: 26 });
            gsap.set(hint, { autoAlpha: 0, y: 10 });
            const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
            tl.to(glow, { scale: 1, duration: 1.8, ease: 'power2.out' }, 0)
                .to(lines, { yPercent: 0, duration: 1.25, stagger: 0.13 }, 0.2)
                .to(top, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.09 }, 0.45)
                .to(stats, { autoAlpha: 1, y: 0, duration: 1.05, stagger: 0.1 }, 0.6)
                .to(hint, { autoAlpha: 1, y: 0, duration: 0.9 }, 1.0);
            unsub = onSplash('done', () => tl.play());
        }, scope);
        return () => { unsub(); ctx.revert(); };
    }, []);

    // Cohete sigue al mouse mientras el hero está a la vista (el canvas queda detrás, por eso se escucha en window).
    useEffect(() => {
        const el = rocketRef.current;
        if (!el || prefersReducedMotion() || !window.matchMedia('(pointer: fine)').matches) return;
        const x = gsap.quickTo(el, 'x', { duration: 1.1, ease: 'power3.out' });
        const y = gsap.quickTo(el, 'y', { duration: 1.1, ease: 'power3.out' });
        const move = (e: PointerEvent) => {
            const k = Math.max(0, 1 - spRef.current * 3);
            const nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5;
            x(nx * 36 * k); y(ny * 24 * k);
        };
        window.addEventListener('pointermove', move);
        return () => window.removeEventListener('pointermove', move);
    }, []);

    // Cohete ligado al scroll (ref. Sonny Parker): se desarma sobre hero + manifiesto y, desde que asoma la línea
    // divisoria de .lab-info, se reensambla de a poco hasta quedar entero en el centro entre los textos.
    useEffect(() => {
        let out = 0, back = 0;
        const apply = () => { spRef.current = out * (1 - back); };
        const disperse = ScrollTrigger.create({
            trigger: stageRef.current,
            start: 'top top',
            end: () => `+=${window.innerHeight * 1.25}`,
            scrub: true,
            onUpdate: (self) => { out = self.progress; apply(); },
        });
        const reassemble = ScrollTrigger.create({
            trigger: '.lab-info-rule',
            start: 'top bottom',
            end: 'top 8%',
            scrub: true,
            onUpdate: (self) => { back = self.progress; apply(); },
        });
        return () => { disperse.kill(); reassemble.kill(); };
    }, []);

    // Despegue + persiana: el cohete entero arranca hacia arriba y sale de cuadro mientras una persiana crema
    // (8 tiras, escalonadas) se cierra sobre el universo y da paso a "Entrá y mirá cómo funciona".
    useEffect(() => {
        const strips = blindsRef.current ? (Array.from(blindsRef.current.children) as HTMLElement[]) : [];
        const tk = ScrollTrigger.create({
            // arranca justo cuando el cohete terminó de reensamblarse (mismo punto que el fin del reensamble)
            trigger: '.lab-info-rule',
            start: 'top 8%',
            endTrigger: spacerRef.current,
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
                tkRef.current = self.progress;
                stageRef.current?.classList.toggle('is-covered', self.progress > 0.995);
                const bp = Math.min(1, Math.max(0, (self.progress - 0.58) / 0.42));
                const ease = (x: number) => x * x * (3 - 2 * x);
                // el contenido del showroom aparece DENTRO de la persiana (nunca un cuadro crema vacío)
                const prod = document.getElementById('lab-productos');
                if (prod) {
                    const o = ease(Math.min(1, Math.max(0, (self.progress - 0.78) / 0.2)));
                    prod.style.opacity = String(o);
                    prod.style.pointerEvents = o > 0.95 ? 'auto' : 'none'; // la rueda no puede capturar el scroll antes de verse
                }
                if (blindsRef.current) blindsRef.current.style.opacity = String(ease(Math.min(1, bp / 0.3)));
                strips.forEach((el, i) => {
                    const v = ease(Math.min(1, Math.max(0, (bp - i * 0.05) / 0.6)));
                    el.style.transform = `scaleY(${v})`;
                });
            },
        });
        const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 900);
        document.fonts?.ready.then(() => ScrollTrigger.refresh());
        return () => { tk.kill(); window.clearTimeout(refresh); };
    }, []);

    const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

    useEffect(() => { document.title = 'CreAPP · Software & Agentic Lab'; }, []);

    // Anclas heredadas (/#contacto, /#servicios, /#nosotros) que usan la navbar y las páginas de servicio.
    useEffect(() => {
        const h = location.hash.replace('#', '');
        if (!h) return;
        if (h === 'contacto') { setContactOpen(true); return; }
        const id = ({ servicios: 'lab-servicios', nosotros: 'lab-lab', productos: 'lab-productos' } as Record<string, string>)[h];
        if (!id) return;
        const tm = window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 1100);
        return () => window.clearTimeout(tm);
    }, [location.hash]);

    // Links internos por react-router (sin recarga) y el contacto abre el modal.
    const onRootClick = (e: React.MouseEvent) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        const a = (e.target as HTMLElement).closest('a');
        const href = a?.getAttribute('href');
        if (!a || !href || a.target === '_blank' || !href.startsWith('/') || href.startsWith('//')) return;
        e.preventDefault();
        if (href === '/#contacto') { setMenuOpen(false); setContactOpen(true); return; }
        navigate(href);
    };

    return (
        <div className="lab" ref={root} onClick={onRootClick}>
            {/* Degradés compartidos: dan volumen (luz arriba-izquierda) a las ilustraciones isométricas de las tarjetas. */}
            <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }} focusable="false">
                <defs>
                    <linearGradient id="lab-g-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6f69a8" /><stop offset="1" stopColor="#38335f" /></linearGradient>
                    <linearGradient id="lab-g-left" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f2b58" /><stop offset="1" stopColor="#14122b" /></linearGradient>
                    <linearGradient id="lab-g-right" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1f1c40" /><stop offset="1" stopColor="#0a0919" /></linearGradient>
                    <linearGradient id="lab-g-a-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c4b5fd" /><stop offset="1" stopColor="#7c4dff" /></linearGradient>
                    <linearGradient id="lab-g-a-left" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6b3fe0" /><stop offset="1" stopColor="#3a1f98" /></linearGradient>
                    <linearGradient id="lab-g-a-right" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4a2bb5" /><stop offset="1" stopColor="#1d1060" /></linearGradient>
                    <linearGradient id="lab-g-metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1a1833" /><stop offset=".45" stopColor="#4a4678" /><stop offset=".6" stopColor="#2a2750" /><stop offset="1" stopColor="#0f0e22" /></linearGradient>
                    <linearGradient id="lab-g-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1b1840" /><stop offset=".5" stopColor="#07060f" /><stop offset="1" stopColor="#0f0d26" /></linearGradient>
                    <radialGradient id="lab-g-floor" cx=".5" cy=".5" r=".6"><stop offset="0" stopColor="#8b5cf6" stopOpacity=".34" /><stop offset=".7" stopColor="#8b5cf6" stopOpacity=".06" /><stop offset="1" stopColor="#8b5cf6" stopOpacity="0" /></radialGradient>
                </defs>
            </svg>
            <div className="lab-grain" aria-hidden="true" />

            {/* ── Nav píldora que muta ── */}
            <header className={`lab-nav ${compact ? 'is-compact is-shown' : ''}`}>
                <a className="lab-logo" href="/" aria-label="CreAPP">
                    <img src="/creapp-logo-full.png" alt="CreAPP" />
                </a>
                <nav className="lab-links" aria-label="Principal">
                    {CHAPTERS.slice(1).map((c) => (
                        <button key={c.id} onClick={() => go(c.id)} className={active === c.id ? 'cur' : ''}>{c.label}</button>
                    ))}
                </nav>
                <div className="lab-dots" aria-hidden="true">
                    {CHAPTERS.map((c) => <i key={c.id} className={active === c.id ? 'cur' : ''} />)}
                </div>
                <a className="lab-btn lab-btn--hot" href="/#contacto">Hablemos <span>→</span></a>
            </header>

            {/* ── Escenario: hero + manifiesto sobre un canvas fijo; el cohete se desarma con el scroll ── */}
            <div className="lab-stage" ref={stageRef}>
                <div className="lab-pinwrap lab-pinwrap--universe">
                <div className="lab-universe" aria-hidden="false">
                    <div className="lab-hero-glow" aria-hidden="true" />
                    <div className="lab-hero-rocket" ref={rocketRef}>
                        <Suspense fallback={null}><RocketHero fullscreen scrollProgress={spRef} takeoffProgress={tkRef} /></Suspense>
                    </div>
                </div>
                </div>
                <div className="lab-pinwrap lab-pinwrap--blinds" aria-hidden="true">
                    <div className="lab-blinds" ref={blindsRef}>
                        {Array.from({ length: 8 }, (_, i) => <i key={i} />)}
                    </div>
                </div>
            {/* ── 1 · Hero fullscreen (ref. Sonny Parker): cohete al centro, textos en las esquinas ── */}
            <section id="lab-hero" className="lab-hero" ref={heroRef}>
                <h1 className="lab-hero-title">
                    <span className="lab-hero-sr">CreAPP, software, IA y seguridad. </span>
                    <span className="lab-hero-line"><span>Construimos lo</span></span>
                    <span className="lab-hero-line"><span>que otros prometen.</span></span>
                </h1>

                <header className="lab-hero-top">
                    <a className="lab-hero-logo" href="/" aria-label="CreAPP">
                        <img src="/creapp-logo-full.png" alt="CreAPP" />
                    </a>
                    <div className="lab-hero-actions">
                        <a className="lab-btn lab-btn--light" href="/#contacto">Hablemos <span>→</span></a>
                        <button className="lab-btn lab-btn--ghost" onClick={() => setMenuOpen(true)} aria-haspopup="dialog">Menu <span>≡</span></button>
                    </div>
                </header>

                <div className="lab-hero-stats">
                    <p className="lab-eyebrow">[ Software &amp; Agentic Lab ]</p>
                    <p className="lab-hero-big">+6 <small>años<br />dedicándonos<br />a esto</small></p>
                    <p className="lab-hero-meta">Software · IA · Seguridad<br />Productos propios en producción</p>
                </div>

                <span className="lab-hero-hint">Arrastrá el cohete · scrolleá para desarmarlo</span>
            </section>

            {/* ── 2 · Manifiesto (sobre el universo de piezas) ── */}
            <section id="lab-manifiesto" className="lab-manifesto lab-manifesto--dark">
                <p className="lab-manifesto-text">
                    {MANIFESTO.split(' ').map((w, i) => <span key={i} className="lab-word">{w} </span>)}
                </p>
            </section>

            {/* ── Textos suspendidos sobre las piezas (ref. Sonny Parker): lemas + misión + CTA ── */}
            <section className="lab-info" aria-label="Misión">
                <div className="lab-info-rule" aria-hidden="true"><i /></div>
                <p className="lab-info-tag lab-info-tag--a lab-reveal">Software sin límites.<br />Calidad sin atajos.</p>
                <div className="lab-info-mission lab-reveal">
                    <p>Nuestra misión es ofrecer soluciones digitales 100% enfocadas en tu negocio. No importa el rubro, no importa la actividad: nuestras soluciones se adaptan a tus necesidades.</p>
                    <button type="button" className="lab-link" onClick={() => go('lab-lab')}>Conocer el lab <span>→</span></button>
                </div>
                <p className="lab-info-tag lab-info-tag--b lab-reveal">Visión completa.<br />Ejecución propia.</p>
            </section>

            {/* ── Marquee gigante ── */}
            <div className="lab-marquee" aria-hidden="true">
                <div className="lab-marquee-in">
                    {[0, 1].map((k) => (
                        <div key={k} className="lab-marquee-set">
                            {['Software', 'Agentes', 'Seguridad', 'Contenido'].map((w) => (
                                <React.Fragment key={w}><span>{w}</span><b aria-hidden="true" /></React.Fragment>
                            ))}
                        </div>
                    ))}
                </div>
            </div>

                <div className="lab-spacer" ref={spacerRef} aria-hidden="true" />
            </div>

            {menuOpen && (
                <div className="lab-menu" role="dialog" aria-label="Menú" onClick={() => setMenuOpen(false)}>
                    <nav onClick={(e) => e.stopPropagation()}>
                        {CHAPTERS.slice(1).map((c) => (
                            <button key={c.id} onClick={() => { setMenuOpen(false); go(c.id); }}>{c.label}</button>
                        ))}
                        <a href="/#contacto">Contacto</a>
                    </nav>
                    <button className="lab-menu-x" onClick={() => setMenuOpen(false)} aria-label="Cerrar">✕</button>
                </div>
            )}

            {/* ── 4 · Productos: pila de tarjetas (crema) ── */}
            <Showroom />
            <BlindsSeam color="#05070f" />

            {/* ── 3 · Servicios: carrusel anclado (oscuro) ── */}
            <section id="lab-servicios" className="lab-dark lab-services">
                <div className="lab-pin">
                    <div className="lab-services-head">
                        <p className="lab-eyebrow lab-reveal">[ Servicios &amp; capacidades ]</p>
                        <h2 className="lab-h2 lab-reveal">No solo hacemos software, <em>también hacemos…</em></h2>
                    </div>
                    <div className="lab-track">
                        {SLIDES.map(({ slug, n, title, text, G }) => {
                            const group = SLUG_GROUP[slug] as 'desarrollo' | 'seguridad' | 'marketing';
                            return (
                                <ServiceCard
                                    key={slug}
                                    href={`/${group}/${slug}`}
                                    n={n}
                                    title={title}
                                    text={text}
                                    group={GROUP_LABEL[group]}
                                    tone={GROUP_TONE[group]}
                                    art={<Service3D scene={slug as ServiceSceneId} accent={GROUP_HEX[group]} fallback={<G />} />}
                                />
                            );
                        })}
                    </div>
                    <div className="lab-prog" aria-hidden="true"><div className="lab-prog-bar" /></div>
                </div>
            </section>

            {/* ── 5 · Ecosistema (claro) ── */}
            <BlindsSeam color="#fbfaf8" />
            <Ecosystem />

            {/* ── 6 · Cierre: el cohete aterriza ── */}
            <Landing />

            <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} />
        </div>
    );
};

export default LabPrototype;
