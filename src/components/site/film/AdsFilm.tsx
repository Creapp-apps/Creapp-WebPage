// AdsFilm — hero de "Publicidad & Campañas": una mesa de pauta donde los agentes leen las campañas, proponen mover presupuesto, vos aprobás con
// un toque y se ve cómo baja el costo por contacto. Corre sola; después el usuario puede arrastrar el reparto entre búsqueda y redes y ver el
// efecto en vivo (el modelo es de ejemplo, rotulado). Sin capítulos ni persianas: el cuerpo editorial sigue debajo.
import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Search, Share2 } from 'lucide-react';
import { useSiteChrome } from '../SiteShell';
import type { Service } from '../services';
import { useFilmClock, clamp01, lerp, sstep } from './useFilmClock';
import './film.css';

const END = 13;
const LOG = [
    { at: 1.2, t: 'Leyendo 14 campañas · búsqueda y redes' },
    { at: 2.6, t: 'La búsqueda rinde 2,1 veces más que las redes' },
    { at: 4.0, t: '3 anuncios sin resultados · pausados' },
    { at: 5.2, t: 'Propuesta: mover 18 % de redes a búsqueda' },
    { at: 10.6, t: 'Cambio aplicado · reporte listo' },
];
const BUDGET = 600;                                  // USD por semana (ejemplo)
const cpaOf = (s: number) => 7.9 + 0.0138 * (s - 68) ** 2;
const fmt = (n: number) => n.toFixed(1).replace('.', ',');

const AdsFilm: React.FC<{ service: Service }> = ({ service }) => {
    const { openContact } = useSiteChrome();
    const { ref, t, hold } = useFilmClock(END);
    const [manual, setManual] = useState<number | null>(null);   // reparto elegido por el usuario (% a búsqueda)
    const bar = useRef<HTMLDivElement>(null);

    const auto = lerp(50, 68, sstep(7, 10, t));
    const split = manual ?? auto;
    const cpa = cpaOf(split), leads = Math.round(BUDGET / cpa);
    const draw = manual !== null ? 1 : sstep(7, 11, t);
    const approved = manual !== null || t >= 6.7, tap = sstep(6.3, 6.6, t);
    const lead = service.lead.split('. ').slice(0, 2).join('. ').replace(/\.?$/, '.');

    // sparkline semanal: arranca en el costo inicial y baja hasta el actual
    const pts = Array.from({ length: 8 }, (_, i) => {
        const v = lerp(cpaOf(50), cpa, sstep(0.25, 1, i / 7)) + (i % 2 ? 0.28 : -0.28) * (1 - i / 7);
        return [20 + i * 44, 12 + (1 - clamp01((v - 6) / 8)) * 56] as const;
    });
    const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

    const drag = (e: React.PointerEvent) => {
        const r = bar.current?.getBoundingClientRect();
        if (!r) return;
        const v = Math.min(90, Math.max(25, ((e.clientX - r.left) / r.width) * 100));
        hold(END); setManual(v);
    };

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className="fm fm-ads" aria-label="Publicidad y campañas">
            <div className="fm-in">
                <div className="fm-copy">
                    <span className="fm-k">[ MARKETING · PUBLICIDAD ]</span>
                    <h1 className="fm-h">Pauta que trae<br /><em>clientes, no likes.</em></h1>
                    <p className="fm-lead">{lead}</p>
                    <button type="button" className="fm-btn" onClick={openContact}>Hablemos <ArrowRight size={16} /></button>
                </div>

                <div className="fm-desk">
                    <div className="fm-metric">
                        <div><small>COSTO POR CONTACTO · USD</small><b className="fm-big">{fmt(cpa)}</b></div>
                        <div className="fm-metric-r"><small>CONTACTOS POR SEMANA</small><b>{leads}</b></div>
                    </div>

                    <div className="fm-split">
                        <div className="fm-split-l"><span><Search size={14} /> Búsqueda</span><b>{Math.round(split)} %</b></div>
                        <div ref={bar} className="fm-slider" onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag(e); }}
                            onPointerMove={(e) => { if (e.buttons) drag(e); }} role="slider" aria-label="Reparto del presupuesto entre búsqueda y redes"
                            aria-valuemin={25} aria-valuemax={90} aria-valuenow={Math.round(split)} tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { hold(END); setManual(Math.min(90, Math.max(25, split + (e.key === 'ArrowRight' ? 3 : -3)))); } }}>
                            <i className="fm-seg fm-seg--a" style={{ width: `${split}%` }} />
                            <i className="fm-seg fm-seg--b" style={{ width: `${100 - split}%` }} />
                            <u className="fm-knob" style={{ left: `${split}%` }} data-hint={manual === null && t > 10.5} />
                        </div>
                        <div className="fm-split-r"><span><Share2 size={14} /> Redes</span><b>{Math.round(100 - split)} %</b></div>
                    </div>
                    <p className="fm-tryit" data-on={t > 10.8 || manual !== null}>Probalo: movelo vos y mirá cómo cambia el costo.</p>

                    <svg className="fm-spark" viewBox="0 0 360 80" aria-hidden="true">
                        <path d={path} pathLength={1} style={{ strokeDasharray: 1, strokeDashoffset: 1 - draw }} />
                        <circle cx={pts[7][0]} cy={pts[7][1]} r="4.5" style={{ opacity: draw > 0.95 ? 1 : 0 }} />
                    </svg>

                    <ul className="fm-log" aria-label="Lo que hacen los agentes">
                        {LOG.map((l, i) => {
                            const n = Math.round(l.t.length * clamp01((t - l.at) / 1.0));
                            if (n <= 0 && manual === null) return <li key={l.t} aria-hidden="true" />;
                            return (
                                <li key={l.t}>
                                    <span>{manual !== null ? l.t : l.t.slice(0, n)}</span>
                                    {i === 3 && (
                                        <i className="fm-approve" data-done={approved}>
                                            {approved ? <><Check size={13} /> Aprobado</> : 'Aprobar'}
                                            <u className="fm-finger" style={{ ['--k' as string]: tap }} />
                                        </i>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <span className="fm-note">DATOS DE EJEMPLO · ILUSTRATIVO</span>
            </div>
            <div className="fm-prog" aria-hidden="true"><i style={{ transform: `scaleX(${clamp01(t / END)})` }} /></div>
        </section>
    );
};
export default AdsFilm;
