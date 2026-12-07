// PromptBox — caja de prompt de IA (look de `ai-chat-input`, 21st.dev) pero sin interacción: todo lo que muestra es función de
// `ui` (qué se escribió, si la lista de modelos está abierta, qué fila resalta, si se apretó enviar). Lo continuo (expansión,
// entrada, salida) lo manda AiHero con variables CSS (--pb-in / --pb-ex / --pb-out). Modelo preseleccionado: CreAPP 2.0.

import React from 'react';

export interface PromptUi { chars: number; menu: boolean; hi: number; picked: boolean; pressed: boolean; sent: boolean; cue: boolean }

const MODELS: { name: string; icon: string; tag?: string }[] = [
    { name: 'CreAPP 2.0', icon: '/creapp-rocket-mark.png', tag: 'Recomendado' },
    { name: 'GPT 5.5', icon: 'https://cdn.21st.dev/assets/mirror/b9/b93fa7942be639a1dae60194ff12141145d7d9fd59581582d6ff23335755f19c.svg' },
    { name: 'Opus 4.8', icon: 'https://cdn.21st.dev/assets/mirror/5d/5de1221c77cc91e748066fd642ad0eee1c1fa65328814f5178166f901e599709.svg' },
    { name: 'Gemini 3.5 Flash', icon: 'https://cdn.21st.dev/assets/mirror/cd/cda2df6631d5fa227de3fa04ed78cf354f910ba92a9f086e7455655c10ad9d09.svg' },
    { name: 'Composer 2.5', icon: 'https://cdn.21st.dev/assets/mirror/7d/7dc00bc09f225fcda46cbc9c6b669c69c025a231877d6c17baa6a003f04f02b2.svg' },
    { name: 'GLM 5.2', icon: 'https://cdn.21st.dev/assets/mirror/b2/b2a6c0ff63efd8a555edf8a174ea6fcfeca120ac1595a2d461ca11d3ae89276c.svg' },
];

function Icon({ src, cls }: { src: string; cls?: string }) {
    return <img className={`pb-ico ${cls ?? ''}`} src={src} alt="" draggable={false} onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />;
}

const PromptBox: React.FC<{ ui: PromptUi; text: string; touch?: boolean }> = ({ ui, text, touch }) => {
    const shown = text.slice(0, ui.chars);
    const typing = ui.chars > 0 && ui.chars < text.length;
    const hasText = ui.chars > 0;
    return (
        <div className="pb" data-sent={ui.sent} data-cue={ui.cue} data-pressed={ui.pressed} role="img" aria-label="Caja de prompt escribiendo: Necesito automatizar mis flujos de tareas repetitivas">
            <div className="pb-card">
                <div className="pb-ph" aria-hidden="true">Preguntale lo que quieras a CreAPP…</div>
                <div className="pb-text" aria-hidden="true">
                    {shown}<i className="pb-caret" data-typing={typing} />
                </div>

                <div className="pb-actions" aria-hidden="true">
                    <div className="pb-model-wrap">
                        <div className="pb-chip" data-open={ui.menu}>
                            <Icon src={MODELS[0].icon} />
                            <span>CreAPP 2.0</span>
                        </div>
                        <div className="pb-menu" data-open={ui.menu}>
                            <i className="pb-hi" style={{ transform: `translateY(${ui.hi * 38}px)` }} />
                            {MODELS.map((m, i) => (
                                <div key={m.name} className="pb-opt" data-hi={ui.hi === i} data-sel={ui.picked && i === 0}>
                                    <Icon src={m.icon} />
                                    <span>{m.name}</span>
                                    {m.tag && <em>{m.tag}</em>}
                                    {ui.picked && i === 0 && <svg className="pb-tick" viewBox="0 0 14 14" width="13" height="13"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="pb-chip pb-effort">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1.5" y="8" width="2.5" height="4.5" rx="1" fill="currentColor" /><rect x="5.75" y="5" width="2.5" height="7.5" rx="1" fill="currentColor" /><rect x="10" y="2" width="2.5" height="10.5" rx="1" fill="currentColor" opacity=".3" /></svg>
                        <span>Medio</span>
                    </div>
                    <svg className="pb-plus" width="16" height="16" viewBox="0 0 14 14" fill="none"><path d="M7 2.5V11.5M2.5 7H11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </div>

                <div className="pb-cue" aria-hidden="true">{touch ? 'Tocá para enviar' : 'Clickeá para enviar'}<i /></div>
                <div className="pb-send" data-pressed={ui.pressed} data-ready={hasText} data-cue={ui.cue}>
                    <span className="pb-ring" />
                    <svg className="pb-mic" width="15" height="15" viewBox="0 0 14 14" fill="none"><rect x="5" y="1" width="4" height="7" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M2.75 6.5V7a4.25 4.25 0 0 0 8.5 0v-.5M7 11.25V13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                    <svg className="pb-arrow" width="15" height="15" viewBox="0 0 14 14" fill="none"><path d="M7 12V2M7 2L2.5 6.5M7 2L11.5 6.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <svg className="pb-pointer" width="26" height="30" viewBox="0 0 26 30" aria-hidden="true"><path d="M3 2v22l6-5.5 4 9 4-1.8-4-8.7h8.4z" fill="#fff" stroke="#05070f" strokeWidth="2" strokeLinejoin="round" /></svg>
            </div>
        </div>
    );
};

export default PromptBox;
