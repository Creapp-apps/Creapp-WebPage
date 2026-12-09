// AuditFilm — hero de "Auditorías": un informe claro sobre fondo oscuro que se arma solo. Un haz recorre el documento (evidencia → capas →
// hallazgos), los hallazgos se priorizan y se les asigna un plan, y un segundo recorrido de re-test los va cerrando mientras sube el puntaje,
// hasta el sello. Los pasos de abajo se pueden tocar para saltar. Datos de ejemplo, rotulados. El cuerpo editorial sigue debajo.
import React from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import { useFilmClock, clamp01, lerp, sstep } from './useFilmClock';
import './film.css';

const END = 21;
const STEPS = [
    { name: 'Evidencia', at: 0, p: 'Juntamos los registros, escáneres y configuraciones de las herramientas que ya usás.' },
    { name: 'Hallazgos', at: 2, p: 'Cada hallazgo queda ubicado en su capa y con su severidad. Sin ruido, sin tecnicismos vacíos.' },
    { name: 'Plan', at: 7, p: 'Qué cerrar primero y por qué: el diagnóstico se vuelve un plan de remediación.' },
    { name: 'Re-test', at: 11.6, p: 'Volvemos a revisar cada hallazgo. Lo que cierra, queda documentado en tu informe.' },
    { name: 'Sello', at: 18, p: 'Informe verificado y firmado, con el detalle de lo que se encontró y de lo que se arregló.' },
];
const phaseOf = (t: number) => { let p = 0; STEPS.forEach((s, i) => { if (t >= s.at) p = i; }); return p; };

// Hallazgos ya en orden de prioridad. appear = cuando pasa el haz · close = cuando el re-test lo cierra
const FINDINGS = [
    { sev: 'CRÍTICO', cls: 'c', layer: 'Aplicaciones', t: 'Dependencias con vulnerabilidades conocidas', appear: 2.6, plan: 'Semana 1', close: 13.0 },
    { sev: 'ALTO', cls: 'a', layer: 'Aplicaciones', t: 'Panel de administración sin doble factor', appear: 3.4, plan: 'Semana 1', close: 14.2 },
    { sev: 'ALTO', cls: 'a', layer: 'Infraestructura', t: 'Puertos de gestión abiertos a internet', appear: 4.2, plan: 'Semana 2', close: 15.4 },
    { sev: 'MEDIO', cls: 'm', layer: 'Procesos', t: 'Contraseñas compartidas entre el equipo', appear: 5.0, plan: 'Semana 3', close: 16.6 },
    { sev: 'MEDIO', cls: 'm', layer: 'Procesos', t: 'Copias de seguridad sin prueba de restauración', appear: 5.8, plan: 'Semana 3', close: 17.6 },
];
const LAYERS = [{ n: 'Aplicaciones', a: 1.4 }, { n: 'Infraestructura', a: 2.4 }, { n: 'Procesos', a: 3.4 }];

const AuditFilm: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const { ref, t, seek } = useFilmClock(END, 0.5);
    const ph = phaseOf(t);
    const lead = service.lead.split('. ').slice(0, 2).join('. ').replace(/\.?$/, '.');
    const beam1 = sstep(1.2, 6.6, t), beam2 = sstep(11.6, 18, t);
    const beamPos = t < 9 ? beam1 : beam2, beamOn = (t > 1.2 && t < 6.9) || (t > 11.6 && t < 18.2), beamClosing = t > 9;
    const closed = FINDINGS.reduce((n, f) => n + sstep(f.close, f.close + 0.8, t), 0);
    const score = Math.round(38 * sstep(1.5, 6, t) + (91 - 38) * (closed / FINDINGS.length));
    const R = 31, C = 2 * Math.PI * R;
    const sealed = t >= 18.4;

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className="fm fm-aud" aria-label="Auditorías">
            <div className="fm-in">
                <div className="fa-wrap">
                    <div className="fa-doc" aria-hidden="true">
                        <header className="fa-head">
                            <div><small>INFORME DE AUDITORÍA</small><b>tu-empresa · postura de seguridad</b></div>
                            <svg className="fa-ring" viewBox="0 0 76 76">
                                <circle cx="38" cy="38" r={R} className="fa-ring-bg" />
                                <circle cx="38" cy="38" r={R} className="fa-ring-fg" data-hi={score >= 80} style={{ strokeDasharray: C, strokeDashoffset: C * (1 - score / 100) }} transform="rotate(-90 38 38)" />
                                <text x="38" y="43" textAnchor="middle">{score}</text>
                            </svg>
                        </header>

                        <div className="fa-layers">
                            {LAYERS.map((l) => (
                                <div key={l.n}><span>{l.n}</span><i><u style={{ width: `${Math.round(100 * sstep(l.a, l.a + 1.6, t))}%` }} /></i></div>
                            ))}
                        </div>

                        <ol className="fa-list">
                            {FINDINGS.map((f, i) => {
                                const on = t >= f.appear, closedNow = t >= f.close + 0.6;
                                return (
                                    <li key={f.t} data-on={on} data-closed={closedNow}>
                                        <b className="fa-pri" data-on={t >= 7.4 + i * 0.25}>{i + 1}</b>
                                        <div className="fa-txt"><span>{f.t}</span><small>{f.layer}</small></div>
                                        <em className="fa-plan" data-on={t >= 8.6 + i * 0.35 && !closedNow}>{f.plan}</em>
                                        <u className={`fa-sev fa-sev--${closedNow ? 'ok' : f.cls}`}>{closedNow ? <><Check size={11} /> CERRADO</> : f.sev}</u>
                                    </li>
                                );
                            })}
                        </ol>

                        <i className="fa-beam" data-close={beamClosing} style={{ top: `${beamPos * 100}%`, opacity: beamOn ? 1 : 0 }} />
                        <div className="fa-seal" data-on={sealed}><ShieldCheck size={22} /><div><b>VERIFICADO</b><small>Re-test aprobado</small></div></div>
                    </div>

                    <ol className="fa-steps" aria-label="Pasos de la auditoría">
                        {STEPS.map((s, i) => (
                            <li key={s.name} data-on={ph === i} data-done={ph > i}>
                                <button type="button" onClick={() => seek(s.at + 0.05)}><b>{String(i + 1).padStart(2, '0')}</b>{s.name}</button>
                            </li>
                        ))}
                    </ol>
                </div>

                <div className="fm-copy fa-copy">
                    <span className="fm-k">[ SEGURIDAD · AUDITORÍAS ]</span>
                    <h1 className="fm-h">La foto honesta<br /><em>de tu postura.</em></h1>
                    <p className="fm-lead">{lead}</p>
                    <p className="fa-now" key={ph}>{STEPS[ph].p}</p>
                    <button type="button" className="fm-btn" onClick={openContact}>Hablemos <ArrowRight size={16} /></button>
                </div>
                <span className="fm-note">INFORME DE EJEMPLO · ILUSTRATIVO</span>
            </div>
            <div className="fm-prog" aria-hidden="true"><i style={{ transform: `scaleX(${clamp01(t / END)})` }} /></div>
        </section>
    );
};
export default AuditFilm;
void lerp;
