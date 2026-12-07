// Service3D — escenas three.js reales para las tarjetas de servicio (materiales físicos, luz, sombras suaves,
// reflejos de entorno). Una escena por servicio. El renderer se crea al acercarse la tarjeta y el loop se pausa
// fuera de pantalla / con la pestaña oculta. Si WebGL falla se muestra el SVG isométrico (`fallback`).

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type ServiceSceneId = 'software' | 'ia' | 'soc' | 'auditorias' | 'community' | 'publicidad';

interface Built { root: THREE.Group; tick: (t: number, hover: number) => void }
interface Ctx { accent: THREE.Color; accentHex: number; M: ReturnType<typeof makeMats> }

const tau = Math.PI * 2;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function makeMats(accentHex: number) {
    const accent = new THREE.Color(accentHex);
    return {
        dark: new THREE.MeshPhysicalMaterial({ color: 0x1c1a3a, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.18 }),
        navy: new THREE.MeshPhysicalMaterial({ color: 0x100f26, metalness: 0.5, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x8f8bb8, metalness: 0.85, roughness: 0.32 }),
        gloss: new THREE.MeshPhysicalMaterial({ color: accent, metalness: 0.25, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }),
        glow: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.8, roughness: 0.35 }),
        paper: new THREE.MeshStandardMaterial({ color: 0xf1effa, roughness: 0.62 }),
        green: new THREE.MeshStandardMaterial({ color: 0x1fe08a, emissive: 0x1fe08a, emissiveIntensity: 1.6 }),
        hot: new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff4f8b, emissiveIntensity: 1.5 }),
        glass: new THREE.MeshPhysicalMaterial({ color: 0xa99bff, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.32, clearcoat: 1 }),
    };
}

const RB = (w: number, h: number, d: number, m: THREE.Material, r = 0.07) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
};
const place = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const cyl = (r: number, h: number, m: THREE.Material, seg = 32) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); o.castShadow = true; o.receiveShadow = true; return o; };
const sph = (r: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), m); o.castShadow = true; return o; };

/** Textura de canvas para pantallas y brillos. */
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d')!);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}
const screenTex = (accent: string) => canvasTex(256, 448, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 448); g.addColorStop(0, '#15123a'); g.addColorStop(1, '#07060f');
    c.fillStyle = g; c.fillRect(0, 0, 256, 448);
    c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(24, 30, 120, 12); c.fillRect(24, 54, 190, 8); c.fillRect(24, 72, 160, 8);
    c.fillStyle = 'rgba(139,92,246,.35)'; c.fillRect(24, 120, 208, 110); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(36, 138, 90, 10); c.fillRect(36, 158, 130, 8);
    c.fillStyle = accent; c.beginPath(); c.roundRect(24, 360, 208, 44, 12); c.fill();
    c.fillStyle = 'rgba(255,255,255,.14)'; for (let i = 0; i < 3; i++) c.fillRect(24, 250 + i * 30, 208 - i * 40, 9);
});

function addRing(g: THREE.Group, r: number, tube: number, m: THREE.Material, rx = Math.PI / 2) {
    const o = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 96), m); o.rotation.x = rx; return o;
}

/* ───────── escenas ───────── */

function software({ accent, M }: Ctx): Built {
    const root = new THREE.Group();
    const g = new THREE.Group(); g.rotation.y = -0.5; root.add(g);
    g.add(place(RB(6.6, 0.3, 1.6, M.navy, 0.12), 0, 0.15, 0));
    for (const z of [-0.62, 0.62]) g.add(place(RB(6.4, 0.05, 0.08, M.glow, 0.02), 0, 0.32, z));
    const crates: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) { const c = RB(0.86, 0.86, 0.86, i === 2 ? M.gloss : M.dark, 0.14); g.add(c); crates.push(c); }
    // dispositivo terminado
    const dev = new THREE.Group(); g.add(place(dev, 3.5, 1.55, 0));
    dev.add(RB(0.3, 2.5, 1.55, M.dark, 0.13));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.28), new THREE.MeshBasicMaterial({ map: screenTex('#' + accent.getHexString()) }));
    screen.rotation.y = Math.PI / 2; screen.position.x = 0.155; dev.add(screen);
    // idea (cubo de líneas)
    const idea = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineDashedMaterial({ color: 0xe9e5ff, dashSize: 0.1, gapSize: 0.07, transparent: true, opacity: 0.7 }));
    idea.computeLineDistances(); g.add(place(idea, -3.4, 1.9, 0));
    return {
        root,
        tick: (t, h) => {
            crates.forEach((c, i) => {
                const p = ((t * 0.16 + i / 3) % 1);
                c.position.set(-2.7 + p * 5.1, 0.32 + 0.43, 0);
                const s = sstep(0, 0.1, p) * (1 - sstep(0.93, 1, p)); c.scale.setScalar(Math.max(0.001, s)); c.rotation.y = (1 - sstep(0, 0.2, p)) * 0.6;
            });
            dev.position.y = 1.55 + Math.sin(t * 1.3) * 0.08 + h * 0.12; dev.rotation.y = Math.sin(t * 0.8) * 0.1;
            idea.position.y = 1.9 + Math.sin(t * 1.1) * 0.1; idea.rotation.y = t * 0.6; idea.rotation.x = 0.4;
        },
    };
}

function apis({ M }: Ctx): Built {
    const root = new THREE.Group();
    const hub = new THREE.Group(); root.add(place(hub, 0, 1.2, 0));
    hub.add(RB(1.5, 1.5, 1.5, M.gloss, 0.22));
    const core = RB(0.7, 0.7, 0.7, M.glow, 0.15); core.castShadow = false; hub.add(core);
    const sats: THREE.Mesh[] = []; const pulses: THREE.Mesh[] = [];
    const spots: [number, number][] = [[-2.2, -1.7], [2.2, -1.7], [-2.2, 1.7], [2.2, 1.7]];
    spots.forEach(([x, z], i) => {
        const s = RB(0.95, 0.95, 0.95, M.dark, 0.16); root.add(place(s, x, 0.55, z)); sats.push(s);
        const a = new THREE.Vector3(0, 1.2, 0), b = new THREE.Vector3(x, 0.55, z);
        const len = a.distanceTo(b); const tube = cyl(0.045, len, M.glow, 12); tube.castShadow = false;
        tube.position.copy(a).lerp(b, 0.5); tube.lookAt(b); tube.rotateX(Math.PI / 2); root.add(tube);
        const p = sph(0.13, M.glow); p.castShadow = false; p.userData = { a, b, i }; root.add(p); pulses.push(p);
    });
    return {
        root,
        tick: (t, h) => {
            hub.rotation.y = t * 0.5; hub.position.y = 1.2 + Math.sin(t * 1.2) * 0.1 + h * 0.15;
            sats.forEach((s, i) => { s.position.y = 0.55 + Math.sin(t * 1.4 + i * 1.7) * 0.07; s.rotation.y = Math.sin(t * 0.7 + i) * 0.25; });
            pulses.forEach((p) => { const { a, b, i } = p.userData as { a: THREE.Vector3; b: THREE.Vector3; i: number }; const k = (t * 0.55 + i * 0.25) % 1; p.position.copy(a).lerp(b, k); p.scale.setScalar(0.6 + Math.sin(k * Math.PI) * 0.6); });
        },
    };
}

function ia({ accent, M }: Ctx): Built {
    const root = new THREE.Group();
    root.add(place(cyl(1.5, 0.28, M.navy, 64), 0, 0.14, 0));
    root.add(place(addRing(root, 1.5, 0.03, M.glow), 0, 0.3, 0));
    const core = new THREE.Group(); root.add(place(core, 0, 1.85, 0));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), M.glass); crystal.castShadow = true; core.add(crystal);
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), M.glow); core.add(inner);
    const rings = [0.2, 1.2, 2.1].map((rx, i) => { const r = addRing(core, 1.5 + i * 0.28, 0.025, i === 1 ? M.hot : M.glow, rx); core.add(r); return r; });
    const agents = Array.from({ length: 5 }, (_, i) => { const s = sph(0.12, i % 2 ? M.hot : M.glow); s.castShadow = false; core.add(s); return s; });
    return {
        root,
        tick: (t, h) => {
            core.position.y = 1.85 + Math.sin(t * 1.1) * 0.12 + h * 0.15;
            crystal.rotation.y = t * 0.7; crystal.rotation.x = Math.sin(t * 0.5) * 0.3;
            inner.rotation.y = -t * 1.2; inner.scale.setScalar(1 + Math.sin(t * 2.6) * 0.12);
            rings.forEach((r, i) => { r.rotation.z = t * (0.5 + i * 0.25) * (i % 2 ? -1 : 1); });
            agents.forEach((a, i) => { const k = t * (0.7 + i * 0.12) + i * 1.3; const R = 1.5 + (i % 3) * 0.28; a.position.set(Math.cos(k) * R, Math.sin(k * 1.3) * 0.5, Math.sin(k) * R); });
            void accent;
        },
    };
}

function soc({ M }: Ctx): Built {
    const root = new THREE.Group();
    const racks: THREE.Group[] = []; const leds: { m: THREE.Mesh; i: number }[] = [];
    [-1.7, 0, 1.7].forEach((x, ri) => {
        const rack = new THREE.Group(); root.add(place(rack, x, 1.35, -0.4));
        rack.add(RB(1.25, 2.7, 1.2, M.dark, 0.1));
        for (let r = 0; r < 6; r++) {
            const blade = RB(1.05, 0.28, 0.06, M.navy, 0.03); place(blade, 0, 1.0 - r * 0.38, 0.62); rack.add(blade);
            for (let k = 0; k < 3; k++) {
                const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), (r + k + ri) % 5 === 0 ? M.hot : M.green);
                led.position.set(-0.4 + k * 0.12, 1.0 - r * 0.38, 0.67); rack.add(led); leds.push({ m: led, i: ri * 18 + r * 3 + k });
            }
            rack.add(place(RB(0.4, 0.05, 0.04, M.glow, 0.015), 0.28, 1.0 - r * 0.38, 0.66));
        }
        racks.push(rack);
    });
    const radar = new THREE.Group(); root.add(place(radar, 0, 0.03, 2.2));
    radar.add(addRing(radar, 1.25, 0.025, M.glow)); radar.add(addRing(radar, 0.75, 0.018, M.glow)); radar.add(addRing(radar, 0.25, 0.018, M.glow));
    const sweep = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48, 0, 0.9), new THREE.MeshBasicMaterial({ color: 0xff2d78, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }));
    sweep.rotation.x = -Math.PI / 2; radar.add(sweep);
    return {
        root,
        tick: (t, h) => {
            sweep.rotation.z = -t * 2.2;
            leds.forEach(({ m, i }) => { const on = Math.sin(t * 5 + i * 1.7) > -0.25; (m.material as THREE.MeshStandardMaterial); m.scale.setScalar(on ? 1 : 0.55); });
            racks.forEach((r, i) => { r.position.y = 1.35 + Math.sin(t * 1.2 + i) * 0.03 + h * 0.06; });
        },
    };
}

function auditorias({ M }: Ctx): Built {
    const root = new THREE.Group();
    const board = new THREE.Group(); root.add(place(board, 0, 1.7, 0)); board.rotation.y = -0.45;
    board.add(RB(2.6, 3.3, 0.2, M.dark, 0.14));
    const sheet = RB(2.3, 2.95, 0.06, M.paper, 0.05); sheet.position.z = 0.12; board.add(sheet);
    board.add(place(RB(1.0, 0.34, 0.22, M.steel, 0.1), 0, 1.7, 0.1));
    const ticks: THREE.Group[] = [];
    [0.85, 0.15, -0.55].forEach((y, i) => {
        const box = RB(0.36, 0.36, 0.05, M.navy, 0.07); place(box, -0.75, y, 0.17); board.add(box);
        const line = RB(1.15, 0.1, 0.03, M.dark, 0.04); place(line, 0.25, y + 0.06, 0.16); board.add(line);
        const line2 = RB(0.8, 0.07, 0.03, M.steel, 0.03); place(line2, 0.08, y - 0.1, 0.16); board.add(line2);
        const tk = new THREE.Group(); tk.position.set(-0.75, y, 0.22);
        const a = RB(0.1, 0.26, 0.05, i === 2 ? M.hot : M.green, 0.03); a.rotation.z = -0.8; a.position.set(-0.07, -0.03, 0);
        const b = RB(0.1, 0.46, 0.05, i === 2 ? M.hot : M.green, 0.03); b.rotation.z = 0.7; b.position.set(0.08, 0.02, 0);
        tk.add(a, b); board.add(tk); ticks.push(tk);
    });
    const lens = new THREE.Group(); root.add(lens);
    lens.add(addRing(lens, 0.62, 0.07, M.gloss, 0)); lens.add(place(cyl(0.065, 0.9, M.dark, 16), 0.62, -0.6, 0));
    lens.children[1].rotation.z = Math.PI / 4;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.58, 32), M.glass); lens.add(disc);
    return {
        root,
        tick: (t, h) => {
            board.position.y = 1.7 + Math.sin(t * 1.1) * 0.07 + h * 0.1;
            ticks.forEach((tk, i) => { const k = sstep(0.1 + i * 0.22, 0.32 + i * 0.22, (t * 0.4) % 1.6) * (1 - sstep(1.35, 1.5, (t * 0.4) % 1.6)); tk.scale.setScalar(Math.max(0.001, k)); });
            const a = t * 0.8; lens.position.set(1.9 + Math.cos(a) * 0.25, 1.4 + Math.sin(a * 1.3) * 0.35, 1.2); lens.rotation.z = Math.sin(a) * 0.15;
        },
    };
}

function community({ M }: Ctx): Built {
    const root = new THREE.Group();
    const tiles: { m: THREE.Mesh; c: number; r: number }[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        const hot = (r * 4 + c) % 5 === 1;
        const m = RB(0.92, 0.2, 0.92, hot ? M.gloss : M.dark, 0.1); place(m, (c - 1.5) * 1.1, 0.1, (r - 1) * 1.1 - 0.2); root.add(m); tiles.push({ m, c, r });
    }
    const play = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.45, -0.55); s.lineTo(0.6, 0); s.lineTo(-0.45, 0.55); s.closePath(); return s; })(), { depth: 0.25, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }), M.glow);
    play.castShadow = true; root.add(place(play, 0, 2.5, -0.3));
    return {
        root,
        tick: (t, h) => {
            tiles.forEach(({ m, c, r }) => { const k = Math.max(0, Math.sin(t * 1.8 - (c + r * 1.2) * 0.65)); m.position.y = 0.1 + k * 0.5; });
            play.rotation.y = t * 0.8; play.position.y = 2.5 + Math.sin(t * 1.3) * 0.12 + h * 0.15;
        },
    };
}

function publicidad({ M }: Ctx): Built {
    const root = new THREE.Group();
    const bars: THREE.Mesh[] = []; const H = [1.2, 1.9, 1.5, 2.6, 3.5];
    H.forEach((h, i) => { const b = RB(0.78, h, 0.78, i === 4 ? M.gloss : M.dark, 0.12); root.add(place(b, -2.2 + i * 1.1, h / 2, 0.4)); bars.push(b); });
    const target = new THREE.Group(); root.add(place(target, 0.2, 2.5, -1.9));
    target.add(addRing(target, 1.35, 0.07, M.glow, 0)); target.add(addRing(target, 0.85, 0.06, M.hot, 0)); target.add(sph(0.3, M.glow));
    const ball = sph(0.2, M.glow); root.add(ball);
    return {
        root,
        tick: (t, h) => {
            const loop = (t * 0.35) % 1.4;
            bars.forEach((b, i) => { const k = sstep(i * 0.12, 0.45 + i * 0.12, loop); const hh = H[i]; b.scale.y = Math.max(0.05, k); b.position.y = (hh * Math.max(0.05, k)) / 2; });
            target.rotation.z = t * 0.4; target.position.y = 2.5 + Math.sin(t * 1.2) * 0.1 + h * 0.12;
            const top = bars[4].position.y * 2 + 0.3; ball.position.set(1.9, top + Math.abs(Math.sin(t * 2.2)) * 0.5, 0.4);
        },
    };
}

const SCENES: Record<ServiceSceneId, (c: Ctx) => Built> = {
    software, ia, soc, auditorias, community, publicidad,
};

/* ───────── componente ───────── */

interface Props {
    scene: ServiceSceneId;
    accent: number;
    fallback?: React.ReactNode;
    className?: string;
}

const Service3D: React.FC<Props> = ({ scene, accent, fallback, className }) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        let dispose: (() => void) | undefined;
        let started = false;
        const start = () => {
            if (started) return;
            started = true;
            dispose = init(root, scene, accent, () => setFailed(true));
        };
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { start(); io.disconnect(); } }, { rootMargin: '200px' });
        io.observe(root);
        return () => { io.disconnect(); dispose?.(); };
    }, [scene, accent]);

    if (failed && fallback) return <>{fallback}</>;
    return <div ref={rootRef} className={className ?? 'sv3d'} role="img" aria-label="Ilustración 3D del servicio" />;
};

function init(root: HTMLElement, scene: ServiceSceneId, accentHex: number, onFail: () => void): () => void {
    let renderer: THREE.WebGLRenderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch { onFail(); return () => {}; }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
    const camBase = new THREE.Vector3(8.2, 6.6, 9.4);
    const look = new THREE.Vector3(0, 1.25, 0);

    const pm = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04); sc.environment = env.texture; sc.environmentIntensity = 0.55;
    room.dispose(); pm.dispose();

    sc.add(new THREE.HemisphereLight(0xcfd6ff, 0x1a1626, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 9, 6); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 7; key.shadow.camera.bottom = -7; key.shadow.bias = -0.0004; key.shadow.radius = 5;
    sc.add(key);
    const rim = new THREE.PointLight(accentHex, 28, 18, 2); rim.position.set(4, 3, -4); sc.add(rim);
    const fill = new THREE.PointLight(0x8b7bff, 10, 16, 2); fill.position.set(-5, 2, 4); sc.add(fill);

    // piso: sombra suave + halo de color
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    const glowTex = canvasTex(256, 256, (c) => {
        const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
        const col = new THREE.Color(accentHex);
        g.addColorStop(0, `rgba(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0},.55)`); g.addColorStop(0.55, `rgba(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0},.12)`); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.002; sc.add(halo);

    const ctx: Ctx = { accent: new THREE.Color(accentHex), accentHex, M: makeMats(accentHex) };
    const built = SCENES[scene](ctx);
    sc.add(built.root);

    const size = () => {
        const w = root.clientWidth || 1, h = root.clientHeight || 1;
        renderer.setSize(w, h, false); cam.aspect = w / h;
        // encuadre: si el lienzo es angosto, la cámara se aleja
        const k = Math.max(1, 1.45 / cam.aspect);
        cam.position.copy(camBase).multiplyScalar(k * 1.24); cam.lookAt(look); cam.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(root);

    // pointer: parallax suave + elevación al hover
    const host = (root.closest('a') as HTMLElement | null) ?? root;
    let px = 0, py = 0, tx = 0, ty = 0, hover = 0, hoverT = 0;
    const onMove = (e: PointerEvent) => { const b = host.getBoundingClientRect(); tx = (e.clientX - b.left) / b.width - 0.5; ty = (e.clientY - b.top) / b.height - 0.5; };
    const onEnter = () => { hoverT = 1; };
    const onLeave = () => { hoverT = 0; tx = 0; ty = 0; };
    host.addEventListener('pointermove', onMove); host.addEventListener('pointerenter', onEnter); host.addEventListener('pointerleave', onLeave);

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, running = true, visible = true;
    const clock = new THREE.Clock();
    const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!running || !visible) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = reduce ? 1.5 : clock.elapsedTime;
        hover += (hoverT - hover) * Math.min(1, dt * 6);
        px += (tx - px) * Math.min(1, dt * 4); py += (ty - py) * Math.min(1, dt * 4);
        built.root.rotation.y = px * 0.32 + Math.sin(t * 0.25) * 0.06;
        built.root.rotation.x = py * 0.12;
        built.tick(t, hover);
        renderer.render(sc, cam);
    };
    frame();

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.02 });
    io.observe(root);
    const onVis = () => { running = !document.hidden; };
    document.addEventListener('visibilitychange', onVis);

    return () => {
        cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
        host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerenter', onEnter); host.removeEventListener('pointerleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
        sc.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
            const mat = m.material as THREE.Material | THREE.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
        });
        glowTex.dispose(); env.texture.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
}

export default Service3D;
