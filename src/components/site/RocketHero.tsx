// RocketHero — SPIKE / prototipo descartable (2026-11-27).
// Cohete de marca 3D procedural (three.js crudo, sin modelos ni texturas) que arranca
// desarmado y se ensambla solo al cargar. Arrastrá = orbitar · Click = re-ensamblar.
// Mismo paradigma que TriFrontPavilion3D. NO es código final: sin tests, para decidir.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRocket, ROCKET_SCALE } from './rocketModel';
import { onSplash } from '../../lib/splashGate';

export default function RocketHero({ height = '100%', className, fullscreen = false, scrollProgress, takeoffProgress }: { height?: number | string; className?: string; fullscreen?: boolean; scrollProgress?: { current: number }; takeoffProgress?: { current: number } }) {
    const rootRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        let dispose: (() => void) | undefined;
        let cancelled = false;
        let idleId = 0;
        const start = () => { if (!cancelled) dispose = initRocket(root, scrollProgress, takeoffProgress); };
        // Arranque diferido: esperamos fuentes + `load` + un hueco del hilo principal. Compilar shaders y generar el entorno (PMREM)
        // en el medio de la carga era lo que "trababa" el inicio en celular.
        const idle = () => { const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }; idleId = w.requestIdleCallback ? w.requestIdleCallback(start, { timeout: 1200 }) : window.setTimeout(start, 350); };
        const go = () => { if (!cancelled) idle(); };
        // Y además esperamos a que la splash de bienvenida libere la GPU (su despegue 3D terminó): dos escenas WebGL
        // compitiendo por frames hacían tironear el despegue en celular.
        const unsplash = onSplash('quiet', () => {
            document.fonts.ready.then(() => { if (cancelled) return; if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true }); });
        });
        return () => { cancelled = true; unsplash(); window.removeEventListener('load', go); if (idleId) { (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(idleId); window.clearTimeout(idleId); } dispose?.(); };
    }, []);
    return (
        <div ref={rootRef} className={['rocket-hero', fullscreen && 'rk-full', className].filter(Boolean).join(' ')} style={{ height }}>
            <style dangerouslySetInnerHTML={{ __html: STYLES }} />
            <div id="rkscene" role="img" aria-label="Cohete 3D de CreAPP que se ensambla a partir de sus piezas. Arrastrá para girar, tocá para re-ensamblar." />
            <div className="rk-fallback" aria-hidden="true">🚀</div>
        </div>
    );
}

const VIOLET = 0x8b5cf6, MAGENTA = 0xff2d78, CYAN = 0x00f0ff;
const easeOutBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

type Part = { mesh: THREE.Object3D; to: THREE.Vector3; from: THREE.Vector3; baseRot: THREE.Euler; spin: THREE.Vector3; delay: number; flash?: THREE.MeshStandardMaterial; baseEmissive?: number };

function initRocket(root: HTMLElement, scrollProgress?: { current: number }, takeoffProgress?: { current: number }): () => void {
    const cleanups: Array<() => void> = [];
    const fw = () => root.clientWidth;
    const fh = () => root.clientHeight;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, fw() / fh(), 0.1, 100);
    // fullscreen: el canvas ocupa todo el hero y el cohete se encuadra igual que antes
    // (cámara más lejos + view offset hacia abajo), así las piezas vuelan por TODO el espacio.
    const FULL = root.classList.contains('rk-full');
    const COARSE = matchMedia('(pointer: coarse)').matches || fw() < 860;   // celular / tablet: se prioriza el scroll de la página y el rendimiento
    const CAM_Z = FULL ? 16.3 : 10.9;
    const SHIFT = FULL ? 0.135 : 0; // fracción del alto que baja el cohete
    camera.position.set(0, 0.2, CAM_Z);
    camera.lookAt(0, 0.1, 0);
    const applyView = () => {
        if (!SHIFT) return;
        camera.setViewOffset(fw(), fh(), 0, -SHIFT * fh(), fw(), fh());
    };
    applyView();

    let renderer: THREE.WebGLRenderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
        root.classList.add('rk-nogl');
        return () => {};
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.25 : 1.75));
    renderer.setSize(fw(), fh());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const sceneEl = root.querySelector('#rkscene') as HTMLElement;
    sceneEl.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.enablePan = false; controls.enableZoom = false;
    controls.rotateSpeed = 0.55;
    // OrbitControls pone touch-action:none y se come los gestos: en táctil no se orbita (el dedo scrollea la página); con mouse sí.
    renderer.domElement.style.touchAction = 'pan-y';
    if (COARSE) controls.enabled = false;
    controls.target.set(0, 0.1, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04, 0.1, 100, { size: COARSE ? 64 : 256 });   // en celular, un entorno más chico: se ve igual y cuesta una fracción
    scene.environment = env.texture;
    scene.environmentIntensity = 0.55;
    room.dispose(); pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x1a1626, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 7, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9a6ff, 2.2); rim.position.set(5, 3, -6); scene.add(rim);
    const flameLight = new THREE.PointLight(VIOLET, 0, 8, 2); flameLight.position.set(0, -1.9, 0); scene.add(flameLight);

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => { disposables.push(x); return x; };
    const std = (o: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(o));

    // ── Cohete (apunta a +Y). Grupo que luego flota/gira. ──
    const rocket = new THREE.Group();
    scene.add(rocket);
    const parts: Part[] = [];
    const add = (mesh: THREE.Object3D, from: [number, number, number], delay: number, flashMat?: THREE.MeshStandardMaterial) => {
        const to = mesh.position.clone();
        parts.push({ mesh, to, from: new THREE.Vector3(...from), baseRot: mesh.rotation.clone(), spin: new THREE.Vector3(), delay, flash: flashMat, baseEmissive: flashMat?.emissiveIntensity });
        rocket.add(mesh);
        return mesh;
    };

    const TAU = Math.PI * 2;
    const coneGeo = (r: number, h: number, s = 40) => track(new THREE.ConeGeometry(r, h, s));
    const cylGeo = (rt: number, rb: number, h: number, s = 48) => track(new THREE.CylinderGeometry(rt, rb, h, s));
    const torusGeo = (r: number, t: number, rs: number, ts: number) => track(new THREE.TorusGeometry(r, t, rs, ts));
    const sphGeo = (r: number) => track(new THREE.SphereGeometry(r, 10, 8));

    // Modelo realista compartido con el cierre (fuselaje pintado, interetapa, ojiva, cluster de 5 toberas, aletas, logo).
    const model = buildRocket();
    disposables.push({ dispose: model.dispose });
    rocket.scale.copy(ROCKET_SCALE);
    model.parts.forEach(({ obj, from, delay, flash }) => add(obj, from, delay, flash));

    // Llama + estela (emisiva aditiva) — más corta, se "enciende" al final.
    const flame = new THREE.Group();
    const flameCone = new THREE.Mesh(coneGeo(0.32, 0.95, 24), track(new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    flameCone.rotation.x = Math.PI; flameCone.position.set(0, -1.95, 0);
    const flameCore = new THREE.Mesh(coneGeo(0.16, 0.6, 20), track(new THREE.MeshBasicMaterial({ color: 0xe9d5ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    flameCore.rotation.x = Math.PI; flameCore.position.set(0, -1.8, 0);
    flame.add(flameCone, flameCore);
    // Capas de ignición (se ven solo al despegar): resplandor naranja + núcleo blanco-cálido, como en el splash.
    const flameOuter = new THREE.Mesh(coneGeo(0.5, 1.5, 24), track(new THREE.MeshBasicMaterial({ color: 0xff6a2b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    flameOuter.rotation.x = Math.PI; flameOuter.position.set(0, -2.2, 0);
    const flameHot = new THREE.Mesh(coneGeo(0.2, 1.0, 20), track(new THREE.MeshBasicMaterial({ color: 0xfff0cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
    flameHot.rotation.x = Math.PI; flameHot.position.set(0, -2.0, 0);
    flame.add(flameOuter, flameHot);
    rocket.add(flame);

    // Fullscreen: cada pieza nace fuera del encuadre, repartida alrededor de todo el hero.
    const scatter = () => {
        if (!FULL) return;
        const halfH = CAM_Z * Math.tan((camera.fov * Math.PI) / 360);
        const halfW = halfH * (fw() / fh());
        const n = parts.length;
        const off = Math.random() * TAU;
        parts.forEach((p, i) => {
            const a = off + (i / n) * TAU + (Math.random() - 0.5) * 0.5;
            const sy = Math.sin(a);
            const ey = sy > 0 ? halfH * (1 + SHIFT * 2) * 1.35 : halfH * (1 - SHIFT * 2) * 1.35;
            p.from.set(Math.cos(a) * halfW * 1.3, 0.1 + sy * ey, -4 + Math.random() * 11);
            p.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 7);
        });
    };
    scatter();

    // ── Ensamblado ──
    // El ensamblado arranca cuando la splash se desvanece (gate 'done'): así el visitante VE llegar las piezas
    // en vez de encontrarse el cohete ya armado detrás del overlay. Hasta entonces las piezas quedan ocultas.
    let assembleStart = Number.POSITIVE_INFINITY;
    cleanups.push(onSplash('done', () => { assembleStart = performance.now() + 250; })); // pequeño beat antes de armar
    const DUR = FULL ? 1500 : 900; // ms por pieza
    const total = () => 250 + (parts.reduce((m, p) => Math.max(m, p.delay), 0) * 1000) + DUR;

    // Fases: 'in' = las piezas llegan corriendo desde los márgenes; 'out' = salen disparadas hacia
    // los márgenes (al click). Nunca hay reinicio brusco: out parte de la pose actual de cada pieza.
    type Phase = 'in' | 'out';
    let phase: Phase = 'in';
    let outStart = 0;
    const OUT = 850;            // ms de vuelo de salida por pieza
    const OUT_STAGGER = 0.28;   // s entre la primera y la última pieza
    const startPos: THREE.Vector3[] = parts.map((p) => p.mesh.position.clone());
    const startRot: THREE.Euler[] = parts.map((p) => p.mesh.rotation.clone());
    const easeInCubic = (x: number) => x * x * x;
    const setRot = (i: number, p: Part, k: number) => {
        p.mesh.rotation.set(p.baseRot.x + p.spin.x * k, p.baseRot.y + p.spin.y * k, p.baseRot.z + p.spin.z * k);
    };

    const applyIn = (now: number) => {
        const t = now - assembleStart;
        let allDone = true;
        parts.forEach((p, i) => {
            const local = clamp01((t - p.delay * 1000) / DUR);
            if (local < 1) allDone = false;
            if (t < 0 || local === 0) { p.mesh.position.copy(p.from); p.mesh.visible = t >= 0; return; }
            p.mesh.visible = true;
            const e = reduceMotion ? 1 : easeOutBack(local);
            p.mesh.position.lerpVectors(p.from, p.to, e);
            p.mesh.scale.setScalar(0.6 + 0.4 * clamp01(local * 1.4));
            if (FULL) setRot(i, p, reduceMotion ? 0 : 1 - e);
            if (p.flash && p.baseEmissive != null) {
                const f = local > 0.72 && local < 1 ? (1 - Math.abs((local - 0.86) / 0.14)) : 0;
                p.flash.emissiveIntensity = p.baseEmissive * (1 + f * 1.8);
            }
        });
        return allDone;
    };

    // Devuelve true cuando la última pieza salió; ahí se re-dispersa y arranca 'in'.
    const applyOut = (now: number) => {
        const t = now - outStart;
        let allDone = true;
        parts.forEach((p, i) => {
            const d = (i / Math.max(1, parts.length - 1)) * OUT_STAGGER * 1000;
            const local = clamp01((t - d) / OUT);
            if (local < 1) allDone = false;
            const e = easeInCubic(local); // arranca despacio y acelera hacia afuera
            p.mesh.position.lerpVectors(startPos[i], p.from, e);
            p.mesh.scale.setScalar(1 - 0.35 * e);
            if (FULL) {
                p.mesh.rotation.set(startRot[i].x + p.spin.x * e, startRot[i].y + p.spin.y * e, startRot[i].z + p.spin.z * e);
            }
        });
        return allDone;
    };

    // ── Humo / estela de escape (partículas en espacio mundo: quedan atrás y forman la columna) ──
    const MAXP = 360;
    const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3);
    const pAge = new Float32Array(MAXP).fill(1), pLife = new Float32Array(MAXP).fill(1), pSize0 = new Float32Array(MAXP);
    const aAgeArr = new Float32Array(MAXP).fill(1), aSizeArr = new Float32Array(MAXP);
    const smokeGeo = track(new THREE.BufferGeometry());
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    smokeGeo.setAttribute('aAge', new THREE.BufferAttribute(aAgeArr, 1));
    smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(aSizeArr, 1));
    const smokeMat = track(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        uniforms: { uScale: { value: 1 } },
        vertexShader: `attribute float aAge; attribute float aSize; uniform float uScale; varying float vAge;
            void main(){ vAge = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / -mv.z; }`,
        fragmentShader: `varying float vAge;
            void main(){
                vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0; if (d > 1.0) discard;
                float soft = pow(1.0 - d, 1.7);
                vec3 hot = vec3(1.0, 0.55, 0.18); vec3 warm = vec3(0.78, 0.36, 0.62); vec3 smoke = vec3(0.52, 0.47, 0.70);
                vec3 col = mix(hot, warm, smoothstep(0.0, 0.22, vAge));
                col = mix(col, smoke, smoothstep(0.18, 0.62, vAge));
                float a = soft * (1.0 - smoothstep(0.5, 1.0, vAge)) * smoothstep(0.0, 0.06, vAge) * 0.55;
                gl_FragColor = vec4(col, a);
            }`,
    }));
    const smoke = new THREE.Points(smokeGeo, smokeMat);
    smoke.frustumCulled = false; smoke.renderOrder = 5;
    scene.add(smoke);
    const setSmokeScale = () => { smokeMat.uniforms.uScale.value = (fh() * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360)); };
    setSmokeScale();
    let pHead = 0, pAcc = 0, prevRocketY = 0;
    const engineWorld = new THREE.Vector3();
    let smokeLiveUntil = 0;
    const stepSmoke = (dt: number, rate: number, rocketVy: number) => {
        const t = performance.now();
        if (rate > 0) smokeLiveUntil = t + 4500;           // vida máxima de una partícula ≈ 3,9 s
        smoke.visible = t < smokeLiveUntil;
        if (!smoke.visible) { pAcc = 0; return; }
        pAcc += rate * dt;
        rocket.updateMatrixWorld(true);
        engineWorld.set(0, -2.1, 0).applyMatrix4(rocket.matrixWorld);
        while (pAcc >= 1) {
            pAcc -= 1;
            const i = pHead++ % MAXP;
            const a = Math.random() * TAU, r = Math.random() * 0.22;
            pPos[i * 3] = engineWorld.x + Math.cos(a) * r; pPos[i * 3 + 1] = engineWorld.y; pPos[i * 3 + 2] = engineWorld.z + Math.sin(a) * r;
            const spread = 1.1 + Math.random() * 1.7;
            pVel[i * 3] = Math.cos(a) * spread; pVel[i * 3 + 1] = -(1.4 + Math.random() * 2.2) + rocketVy * 0.25; pVel[i * 3 + 2] = Math.sin(a) * spread;
            pAge[i] = 0; pLife[i] = 2.0 + Math.random() * 1.9; pSize0[i] = 0.85 + Math.random() * 0.9;
        }
        for (let i = 0; i < MAXP; i++) {
            if (pAge[i] >= 1) { aSizeArr[i] = 0; aAgeArr[i] = 1; continue; }
            pAge[i] += dt / pLife[i];
            const drag = Math.max(0, 1 - 1.7 * dt);
            pVel[i * 3] *= drag; pVel[i * 3 + 1] = pVel[i * 3 + 1] * drag + 0.4 * dt; pVel[i * 3 + 2] *= drag;
            pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
            aAgeArr[i] = Math.min(1, pAge[i]); aSizeArr[i] = pSize0[i] * (1 + pAge[i] * 3.4);
        }
        smokeGeo.attributes.position.needsUpdate = true;
        smokeGeo.attributes.aAge.needsUpdate = true;
        smokeGeo.attributes.aSize.needsUpdate = true;
    };

    // ── Desarme por scroll ──
    // sp 0→1: las piezas se sueltan del cohete y quedan flotando por todo el "universo" (el hero entero).
    // Al volver sp→0 se reensamblan solas. Posición de reposo determinista (ángulo áureo) para que no cambie.
    const floatTo: THREE.Vector3[] = parts.map(() => new THREE.Vector3());
    const tumble: THREE.Vector3[] = parts.map((_, i) => new THREE.Vector3(Math.sin(i * 1.7) * 0.5, Math.cos(i * 2.3) * 0.5, Math.sin(i * 3.1) * 0.35));
    const layoutFloat = () => {
        const halfH = CAM_Z * Math.tan((camera.fov * Math.PI) / 360);
        const halfW = halfH * (fw() / fh());
        parts.forEach((_, i) => {
            const a = i * 2.399963 + 0.6;
            const r = 0.38 + 0.55 * ((i * 0.618034) % 1);
            floatTo[i].set(Math.cos(a) * halfW * r, 0.1 + Math.sin(a) * halfH * r * 0.95, -5 + ((i * 37) % 11) / 11 * 9);
        });
    };
    layoutFloat();
    let scrolled = false;
    let spS = 0;
    let tkS = 0;
    const liftDist = () => CAM_Z * Math.tan((camera.fov * Math.PI) / 360) * 3.8;
    const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
    const applyScroll = (now: number, sp: number) => {
        const n = parts.length;
        parts.forEach((p, i) => {
            const d = (i / Math.max(1, n - 1)) * 0.35;       // cada pieza se suelta en un momento distinto
            const e = easeOutCubic(clamp01((sp - d * 0.5) / 0.55));
            const dr = 0.22 * e;                                // deriva suave una vez suelta
            const px = floatTo[i].x + Math.sin(now * 0.00031 + i * 1.3) * dr * 3;
            const py = floatTo[i].y + Math.cos(now * 0.00027 + i * 0.9) * dr * 3;
            const pz = floatTo[i].z + Math.sin(now * 0.00022 + i * 2.1) * dr * 2;
            p.mesh.visible = true;
            p.mesh.position.set(p.to.x + (px - p.to.x) * e, p.to.y + (py - p.to.y) * e, p.to.z + (pz - p.to.z) * e);
            p.mesh.scale.setScalar(1);
            const t = now * 0.001 * e;
            p.mesh.rotation.set(p.baseRot.x + tumble[i].x * (e * 3 + t), p.baseRot.y + tumble[i].y * (e * 3 + t), p.baseRot.z + tumble[i].z * (e * 3 + t));
        });
    };

    // ── Loop ──
    const clock = new THREE.Clock();
    let assembled = false;
    let raf = 0; let running = true;
    const renderOnce = () => {
        const now = performance.now();
        const dt = clock.getDelta();
        // suavizado: el scroll empuja el objetivo y las piezas lo siguen con inercia
        spS += ((scrollProgress ? scrollProgress.current : 0) - spS) * Math.min(1, dt * 7);
        if (spS < 0.0005) spS = 0;
        tkS += ((takeoffProgress ? takeoffProgress.current : 0) - tkS) * Math.min(1, dt * 7);
        if (tkS < 0.0005) tkS = 0;
        // Despegue: primero las piezas vuelven y se ensamblan (gather), después el cohete arranca hacia arriba y sale de cuadro.
        const gather = easeOutCubic(clamp01(tkS / 0.08));       // el cohete ya llega entero: solo cierra cualquier resto
        const ig = clamp01(tkS / 0.3);                          // ignición inmediata: tiembla, la llama crece, sale humo (aún en el pad)
        const lift = easeInCubic(clamp01((tkS - 0.3) / 0.7));   // despegue: acelera hacia arriba
        const sp = spS * (1 - gather);
        const scrollMode = sp > 0.002 && (assembled || scrolled) && phase === 'in';
        if (scrollMode) { scrolled = true; applyScroll(now, sp); }
        else if (phase === 'out') {
            if (applyOut(now)) {
                scatter(); // nuevos márgenes de origen para el regreso
                parts.forEach((p) => { p.mesh.visible = false; p.mesh.position.copy(p.from); });
                phase = 'in'; assembleStart = now + 160; assembled = false;
            }
        } else { scrolled = false; if (applyIn(now) && !assembled) assembled = true; }

        if (!reduceMotion) {
            rocket.rotation.y = Math.sin(now * 0.00055) * 0.42 * (1 - 0.7 * clamp01(sp)); // vaivén suave: el logo vive de frente
            const shake = ig * 0.75 + lift * 0.55;
            const jx = (Math.sin(now * 0.093) + Math.sin(now * 0.151) * 0.7) * 0.03 * shake;
            const jz = Math.sin(now * 0.117) * 0.025 * shake;
            rocket.position.y = Math.sin(now * 0.0013) * 0.12 + lift * liftDist();
            rocket.position.x = Math.sin(now * 0.0009) * 0.04 + jx;
            rocket.position.z = jz;
            rocket.rotation.z = Math.sin(now * 0.131) * 0.014 * shake;
            // llama encendida tras ensamblar
            // la llama acompaña al cohete mientras se lo ve y se apaga antes de que salga de cuadro (si no queda 'anclada')
            const burnout = 1 - clamp01((lift - 0.12) / 0.2);
            const on = burnout * (1 - clamp01(sp * 5)) * (phase === 'out' ? clamp01(1 - (now - outStart) / 260) : assembled ? 1 : clamp01((now - assembleStart - (total() - 400)) / 400));
            const flick = 0.75 + Math.sin(now * 0.05) * 0.12 + Math.sin(now * 0.11) * 0.08;
            (flameCone.material as THREE.MeshBasicMaterial).opacity = on * 0.6 * flick;
            (flameCore.material as THREE.MeshBasicMaterial).opacity = on * 0.8 * flick;
            (flameOuter.material as THREE.MeshBasicMaterial).opacity = on * ig * 0.55 * flick;
            (flameHot.material as THREE.MeshBasicMaterial).opacity = on * ig * 0.9 * flick;
            const fy = (0.8 + flick * 0.5) * (1 + ig * 0.9 + lift * 2.4);
            const fx = 1 + ig * 0.35 + lift * 0.5;
            flame.scale.set(fx, fy, fx);
            flameLight.position.set(rocket.position.x, rocket.position.y - 1.9, rocket.position.z);
            flameLight.intensity = on * (6 + flick * 4 + ig * 10 + lift * 8);
            // humo: arranca con la ignición y se intensifica al despegar; queda atrás en el espacio
            const vy = (rocket.position.y - prevRocketY) / Math.max(dt, 0.001);
            prevRocketY = rocket.position.y;
            stepSmoke(dt, tkS > 0.01 ? (ig * 70 + Math.min(lift, 0.4) * 280) * (1 - clamp01((lift - 0.3) / 0.15)) : 0, vy);
        } else {
            (flameCone.material as THREE.MeshBasicMaterial).opacity = 0.5;
            (flameCore.material as THREE.MeshBasicMaterial).opacity = 0.7;
            flameLight.intensity = 7;
        }
        controls.update();
        renderer.render(scene, camera);
    };
    const loop = () => { raf = requestAnimationFrame(loop); if (running) renderOnce(); };
    loop();

    // Click = re-ensamblar
    // Solo click "limpio" (no arrastre) y solo con el cohete armado: sale disparado y vuelve corriendo.
    let downX = 0, downY = 0, dragged = false;
    const onDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; dragged = false; };
    const onMove = (e: PointerEvent) => { if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragged = true; };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    cleanups.push(() => { renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointermove', onMove); });
    const onClick = () => {
        if (dragged || !assembled || phase !== 'in' || (scrollProgress && scrollProgress.current > 0.02) || (takeoffProgress && takeoffProgress.current > 0.01)) return;
        parts.forEach((p, i) => { startPos[i].copy(p.mesh.position); startRot[i].copy(p.mesh.rotation); });
        scatter(); // destino de salida = márgenes repartidos por todo el hero
        phase = 'out'; outStart = performance.now(); assembled = false;
    };
    renderer.domElement.addEventListener('click', onClick);
    cleanups.push(() => renderer.domElement.removeEventListener('click', onClick));

    // Pausa fuera de viewport / pestaña oculta
    const io = new IntersectionObserver(([e]) => { running = e.isIntersecting && !document.hidden; }, { threshold: 0.05 });
    io.observe(root);
    const onVis = () => { running = !document.hidden; };
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => { io.disconnect(); document.removeEventListener('visibilitychange', onVis); });

    // Resize
    const onResize = () => { camera.aspect = fw() / fh(); applyView(); layoutFloat(); setSmokeScale(); camera.updateProjectionMatrix(); renderer.setSize(fw(), fh()); };
    const ro = new ResizeObserver(onResize); ro.observe(root);
    cleanups.push(() => ro.disconnect());

    return () => {
        cancelAnimationFrame(raf);
        for (const fn of cleanups.reverse()) fn();
        controls.dispose();
        disposables.forEach((d) => d.dispose());
        env.texture.dispose();
        renderer.dispose();
        renderer.domElement.remove();
    };
}

const STYLES = `
.rocket-hero { position: relative; width: 100%; min-height: 460px; }
.rocket-hero #rkscene { position: absolute; inset: 0; touch-action: pan-y; }
@media (pointer: fine) { .rocket-hero #rkscene { cursor: grab; } .rocket-hero #rkscene:active { cursor: grabbing; } }
.rocket-hero #rkscene canvas { display: block; }
.rocket-hero::before {
    content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
    background: radial-gradient(58% 55% at 50% 44%, rgba(139,92,246,.16), transparent 70%);
}
.rocket-hero .rk-fallback { display: none; }
.rocket-hero.rk-nogl #rkscene { display: none; }
.rocket-hero.rk-nogl .rk-fallback { display: grid; place-items: center; position: absolute; inset: 0; font-size: 120px; filter: drop-shadow(0 0 30px rgba(139,92,246,.5)); }
@media (max-width: 860px) { .rocket-hero { min-height: 360px; } }
`;
