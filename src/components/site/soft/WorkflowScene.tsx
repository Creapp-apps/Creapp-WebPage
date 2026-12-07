// WorkflowScene — workflow agéntico del hero de IA & ML. Adaptado de `interactive-workflow-blueprint` (21st.dev, @xyflow/react):
// se conservan los nodos y aristas con handles, pero acá es una escena de lectura: la construcción de cada paso (aparece el nodo,
// se dibuja la conexión) la dirige el scroll vía variables CSS (--n0..--n4, --e0..--e3) que escribe el padre sobre el escenario.
// Cero estado de React por frame: los nodos leen la variable que les toca.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ReactFlow, Handle, Position, getBezierPath, useNodesInitialized, useReactFlow,
    type Node, type Edge, type NodeProps, type EdgeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Zap, Sparkles, Link2, ShieldCheck, Send, Check } from 'lucide-react';

type Kind = 'trigger' | 'agent' | 'integration' | 'review' | 'delivery';
interface StepData extends Record<string, unknown> { i: number; label: string; detail: string; kind: Kind; tool: string; logo?: string; compact: boolean }
type StepNode = Node<StepData, 'step'>;

const KIND_LABEL: Record<Kind, string> = { trigger: 'Disparador', agent: 'Agente IA', integration: 'Integración', review: 'Revisión', delivery: 'Entrega' };
const KIND_ICON: Record<Kind, React.ReactNode> = {
    trigger: <Zap size={18} strokeWidth={1.75} />, agent: <Sparkles size={18} strokeWidth={1.75} />, integration: <Link2 size={18} strokeWidth={1.75} />,
    review: <ShieldCheck size={18} strokeWidth={1.75} />, delivery: <Send size={18} strokeWidth={1.75} />,
};

interface Step { label: string; detail: string; kind: Kind; tool: string; logo?: string }
const STEPS: Step[] = [
    { label: 'Llega el pedido', detail: 'Un mensaje, un mail o un formulario de tu cliente.', kind: 'trigger', tool: 'Tu canal' },
    { label: 'El agente entiende', detail: 'Lee el pedido, lo clasifica y decide el paso siguiente.', kind: 'agent', tool: 'CreAPP 2.0', logo: '/creapp-rocket-mark.png' },
    { label: 'Carga en tu sistema', detail: 'Registra el dato en tu planilla, CRM o sistema de gestión.', kind: 'integration', tool: 'Tu sistema' },
    { label: 'Revisión humana', detail: 'Solo lo importante pasa por vos antes de salir.', kind: 'review', tool: 'Vos decidís' },
    { label: 'Respuesta y aviso', detail: 'Contesta al cliente y avisa al equipo, sin que lo pidas.', kind: 'delivery', tool: 'Tu canal' },
];
export const STEP_COUNT = STEPS.length;

// Dirección en la que sale volando cada pieza al desarmarse (vw, vh, grados): cruzan todo el lienzo, como las piezas del cohete.
const FLY: [number, number, number][] = [[-62, -48, -16], [-52, 52, 12], [6, -66, -9], [54, 54, -13], [64, -46, 15]];

function StepCard({ data }: NodeProps<StepNode>) {
    const v = `var(--n${data.i}, 0)`, x = `var(--x${data.i}, 0)`;
    const vertical = data.compact;
    const [fx, fy, fr] = FLY[data.i % FLY.length];
    return (
        <div className="wf-node" data-kind={data.kind} data-compact={data.compact}
            style={{
                opacity: `calc(${v} * (1 - ${x}))` as unknown as number,
                transform: `translate(calc(${x} * ${fx}vw), calc((1 - ${v}) * 26px + ${x} * ${fy}vh)) rotate(calc(${x} * ${fr}deg)) scale(calc((.92 + ${v} * .08) * (1 - ${x} * .22)))`,
            }}>
            <Handle type="target" position={vertical ? Position.Top : Position.Left} isConnectable={false} />
            <div className="wf-head">
                <span className="wf-glyph">
                    {data.logo ? <img src={data.logo} alt="" /> : KIND_ICON[data.kind]}
                </span>
                <div><strong>{data.label}</strong><small>{KIND_LABEL[data.kind]}</small></div>
                <span className="wf-done" style={{ opacity: `var(--d${data.i}, 0)` as unknown as number }}><Check size={12} strokeWidth={3} /></span>
            </div>
            {!data.compact && (
                <div className="wf-body"><p>{data.detail}</p><span>{data.tool}</span></div>
            )}
            <Handle type="source" position={vertical ? Position.Bottom : Position.Right} isConnectable={false} />
        </div>
    );
}

function StepEdge(props: EdgeProps) {
    const [path] = getBezierPath(props);
    const i = (props.data as { i: number }).i;
    const e = `var(--e${i}, 0)`;
    const gid = `wfg${i}`;
    return (
        <g style={{ opacity: `calc(min(1, ${e} * 8))` as unknown as number }}>
            <defs>
                <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={props.sourceX} y1={props.sourceY} x2={props.targetX} y2={props.targetY}>
                    <stop stopColor="#00F0FF" /><stop offset="1" stopColor="#FF2D78" />
                </linearGradient>
            </defs>
            <path d={path} pathLength={1} className="wf-edge-halo" style={{ strokeDasharray: 1, strokeDashoffset: `calc(1 - ${e})` as unknown as number }} />
            <path d={path} pathLength={1} className="wf-edge" stroke={`url(#${gid})`} style={{ strokeDasharray: 1, strokeDashoffset: `calc(1 - ${e})` as unknown as number }} />
            <path d={path} className="wf-edge-pulse" style={{ opacity: `var(--d${i + 1}, 0)` as unknown as number }} />
            <circle cx={props.sourceX} cy={props.sourceY} r="4" className="wf-port" />
            <circle cx={props.targetX} cy={props.targetY} r="4" className="wf-port" style={{ opacity: e as unknown as number }} />
        </g>
    );
}

const nodeTypes = { step: StepCard };
const edgeTypes = { step: StepEdge };

function Fit({ w, h }: { w: number; h: number }) {
    const ready = useNodesInitialized();
    const flow = useReactFlow();
    const prev = useRef('');
    useEffect(() => {
        if (!ready || !w || !h) return;
        const key = `${w}x${h}`;
        if (prev.current === key) return;
        let a = 0, b = 0;
        a = requestAnimationFrame(() => { b = requestAnimationFrame(() => { prev.current = key; void flow.fitView({ padding: 0.06, maxZoom: 1.15 }); }); });
        return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }, [ready, w, h, flow]);
    return null;
}

const WorkflowScene: React.FC = () => {
    const box = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    useEffect(() => {
        const el = box.current;
        if (!el) return;
        const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    // `compact` se decide ANTES del primer render (por el ancho de la ventana) y, si cambia, el flujo se remonta con `key`.
    // Antes los nodos se reemplazaban al medirse el canvas: React Flow descartaba sus medidas, nunca volvía a "inicializarse"
    // y fitView no corría (en celular el flujo quedaba sin ajustar y se salía de su marco).
    const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.innerWidth * 0.94 < 620);
    useEffect(() => { if (size.w > 0) setCompact(size.w < 620); }, [size.w]);

    const { nodes, edges } = useMemo(() => {
        const ns: StepNode[] = STEPS.map((s, i) => ({
            id: `s${i}`, type: 'step', draggable: false, selectable: false,
            position: compact ? { x: (i % 2) * 36, y: i * 106 } : { x: i * 246, y: i % 2 ? 118 : 0 },
            data: { ...s, i, compact },
        }));
        const es: Edge[] = STEPS.slice(1).map((_, i) => ({ id: `e${i}`, source: `s${i}`, target: `s${i + 1}`, type: 'step', data: { i }, selectable: false, focusable: false }));
        return { nodes: ns, edges: es };
    }, [compact]);

    return (
        <div className="wf-canvas" ref={box}>
            <ReactFlow<StepNode>
                key={compact ? 'c' : 'w'}
                defaultNodes={nodes} defaultEdges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
                nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}
                panOnDrag={false} zoomOnScroll={false} zoomOnPinch={false} zoomOnDoubleClick={false} preventScrolling={false}
                proOptions={{ hideAttribution: true }} minZoom={0.2} maxZoom={1.5}
                aria-label="Workflow agéntico"
            >
                <Fit w={size.w} h={size.h} />
            </ReactFlow>
        </div>
    );
};

export default WorkflowScene;
