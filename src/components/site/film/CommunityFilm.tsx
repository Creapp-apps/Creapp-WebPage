// CommunityFilm — hero de "Community Management": una sola escena que corre sola (y se puede saltar) con el recorrido de un mes de contenido
// dentro de un celular: plan → producción → tu OK → publicación → comunidad. A la izquierda el texto; al medio la lista de agentes (clic para
// saltar a cada paso); a la derecha el celular. Datos de ejemplo. Sin capítulos ni persianas: el cuerpo editorial sigue debajo.
import React from 'react';
import { ArrowRight, CalendarClock, Check, Film, GalleryHorizontal, Heart, Lightbulb, MessageCircle, Send, Smartphone, Target, UserRound } from 'lucide-react';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import { useFilmClock, clamp01, sstep } from './useFilmClock';
import './film.css';

const STEPS = [
    { name: 'Estrategia', who: 'Agente estratega', at: 0 },
    { name: 'Producción', who: 'Agente productor', at: 3.4 },
    { name: 'Tu OK', who: 'Vos, con un toque', at: 7 },
    { name: 'Publicación', who: 'Agente publicador', at: 9.6 },
    { name: 'Comunidad', who: 'Agente de comunidad', at: 13.2 },
];
const END = 18;
const phaseOf = (t: number) => { let p = 0; STEPS.forEach((s, i) => { if (t >= s.at) p = i; }); return p; };

const PLAN = [
    { Ic: Target, t: 'Semana 1', d: 'Presentar la marca' },
    { Ic: Lightbulb, t: 'Semana 2', d: 'Mostrar cómo trabajamos' },
    { Ic: GalleryHorizontal, t: 'Semana 3', d: 'Casos y resultados' },
    { Ic: CalendarClock, t: 'Semana 4', d: 'La propuesta del mes' },
];
const PIECES = [{ Ic: Film, t: 'Reel' }, { Ic: GalleryHorizontal, t: 'Carrusel' }, { Ic: Smartphone, t: 'Historia' }];

const CommunityFilm: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const { ref, t, seek } = useFilmClock(END);
    const ph = phaseOf(t);
    const lead = service.lead.split('. ').slice(0, 2).join('. ').replace(/\.?$/, '.');
    const likes = Math.round(1284 * sstep(9.9, 13, t));
    const tap = sstep(8.3, 8.6, t), approved = t >= 8.7;      // el dedo toca "Aprobar" y queda aprobado

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className="fm fm-com" aria-label="Community Management">
            <div className="fm-in">
                <div className="fm-copy">
                    <span className="fm-k">[ MARKETING · COMMUNITY ]</span>
                    <h1 className="fm-h">Tu marca publica,<br /><em>vos aprobás.</em></h1>
                    <p className="fm-lead">{lead}</p>
                    <button type="button" className="fm-btn" onClick={openContact}>Hablemos <ArrowRight size={16} /></button>
                </div>

                <ol className="fm-steps" aria-label="Recorrido de un mes de contenido">
                    {STEPS.map((s, i) => (
                        <li key={s.name} data-on={ph === i} data-done={ph > i}>
                            <button type="button" onClick={() => seek(s.at)}>
                                <b>{String(i + 1).padStart(2, '0')}</b>
                                <span><em>{s.name}</em><small>{s.who}</small></span>
                            </button>
                        </li>
                    ))}
                </ol>

                <div className="fm-phone" aria-hidden="true">
                    <i className="fm-notch" />
                    <div className="fm-screen">
                        {/* 0 · plan */}
                        <div className="fm-pane" data-on={ph === 0}>
                            <header><Target size={14} /> Plan de contenido · mes</header>
                            {PLAN.map(({ Ic, t: a, d }, i) => (
                                <div key={a} className="fm-row" style={{ ['--i' as string]: i }}><span className="fm-ico"><Ic size={16} /></span><div><b>{a}</b><small>{d}</small></div></div>
                            ))}
                        </div>
                        {/* 1 · producción */}
                        <div className="fm-pane" data-on={ph === 1}>
                            <header><Film size={14} /> Una idea, tres piezas</header>
                            <div className="fm-tiles">
                                {PIECES.map(({ Ic, t: a }, i) => (
                                    <div key={a} className="fm-tile" style={{ ['--i' as string]: i }}>
                                        <span className="fm-ico fm-ico--lg"><Ic size={20} /></span><b>{a}</b>
                                        <i className="fm-bar"><u style={{ ['--w' as string]: `${Math.round(100 * sstep(3.8 + i * 0.7, 5.6 + i * 0.7, t))}%` }} /></i>
                                    </div>
                                ))}
                            </div>
                            <small className="fm-foot">Calidad de agencia, lista para revisar.</small>
                        </div>
                        {/* 2 · tu OK */}
                        <div className="fm-pane" data-on={ph === 2}>
                            <header><Check size={14} /> Revisión</header>
                            <div className="fm-preview"><span className="fm-ico fm-ico--lg"><Film size={22} /></span><div><b>Reel · semana 1</b><small>Listo para publicar</small></div></div>
                            <div className="fm-ok" data-done={approved}>
                                <span>{approved ? <><Check size={16} /> Aprobado</> : 'Aprobar'}</span>
                                <i className="fm-finger" style={{ ['--k' as string]: tap }} />
                            </div>
                            <small className="fm-foot">Con un toque decidís qué sale.</small>
                        </div>
                        {/* 3 · publicación */}
                        <div className="fm-pane" data-on={ph === 3}>
                            <header><Send size={14} /> Publicado hoy · 18:30</header>
                            <div className="fm-post">
                                <div className="fm-ph"><span className="fm-av" /><b>tu marca</b></div>
                                <div className="fm-img"><Film size={28} /></div>
                                <div className="fm-act"><Heart size={16} fill="currentColor" /> <b>{likes.toLocaleString('es-AR')}</b> <MessageCircle size={16} /> <b>{Math.round(36 * sstep(10.4, 13, t))}</b></div>
                            </div>
                        </div>
                        {/* 4 · comunidad */}
                        <div className="fm-pane" data-on={ph === 4}>
                            <header><MessageCircle size={14} /> Mensajes</header>
                            <div className="fm-chat">
                                <p className="in" style={{ ['--i' as string]: 0 }}>¿Tienen turno esta semana?</p>
                                <p className="out" style={{ ['--i' as string]: 1 }}>Sí, jueves 16 h o viernes 10 h. ¿Te reservo uno?</p>
                                <p className="in" style={{ ['--i' as string]: 2 }}>Quiero hacer un reclamo por un cobro.</p>
                                <p className="hand" style={{ ['--i' as string]: 3 }}><UserRound size={14} /> Lo toma una persona del equipo</p>
                            </div>
                        </div>
                    </div>
                </div>
                <span className="fm-note">EJEMPLO ILUSTRATIVO</span>
            </div>
            <div className="fm-prog" aria-hidden="true"><i style={{ transform: `scaleX(${clamp01(t / END)})` }} /></div>
        </section>
    );
};
export default CommunityFilm;
