// RocketCatch — pieza de la pantalla de cierre: el cohete 3D de CreAPP (el mismo modelo de la Home) desciende frenando con su motor,
// los brazos de una torre de lanzamiento lo atrapan en el aire por los pernos y lo dejan abrazado sobre la plataforma (queda así: es el cierre).
// Reemplaza al sello giratorio "remote-first". three.js crudo, por TIEMPO (~6 s hasta quedar sostenido), sin modelos ni texturas externas.
// Se crea recién cuando la capa de cierre se hace visible y la secuencia arranca de cero en cada revelado.
// Con movimiento reducido queda un cuadro fijo "atrapado".
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRocket, ROCKET_SCALE } from '../rocketModel';
import './rocketcatch.css';

const VIOLET = 0x8b5cf6, MAGENTA = 0xff2d78;
const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const HOLD_Y = 1.9;        // altura (mundo) a la que el brazo sostiene al cohete
const TOWER_X = 3.55;

const RocketCatch: React.FC<{ compact?: boolean }> = ({ compact }) => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const root = ref.current;
        if (!root) return;
        let stop: (() => void) | undefined, raf = 0, dead = false;
        // espera a que la capa de cierre sea visible para crear el contexto WebGL (no antes)
        const poll = () => {
            if (dead) return;
            if (getComputedStyle(root).visibility === 'visible') { stop = init(root); return; }
            raf = requestAnimationFrame(poll);
        };
        poll();
        return () => { dead = true; cancelAnimationFrame(raf); stop?.(); };
    }, []);
    return <div ref={ref} className="rc" data-compact={compact ? '1' : '0'} aria-hidden="true" />;
};
export default RocketCatch;

function init(root: HTMLElement): () => void {
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return () => {}; }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
    const camPos = new THREE.Vector3(-2.2, 2.0, 16.6), look = new THREE.Vector3(1.2, 1.35, 0);

    const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.55; room.dispose(); pm.dispose();
    scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x1a1626, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 9, 7); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -8; key.shadow.camera.right = 8; key.shadow.camera.top = 10; key.shadow.camera.bottom = -5; key.shadow.bias = -0.0004; key.shadow.radius = 5;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9a6ff, 2.0); rim.position.set(6, 3, -6); scene.add(rim);
    const engineLight = new THREE.PointLight(0xffa24a, 0, 14, 2); scene.add(engineLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => { disposables.push(x); return x; };
    const std = (o: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(o));
    const box = (w: number, h: number, d: number, m: THREE.Material, shadow = true) => { const o = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), m); o.castShadow = shadow; o.receiveShadow = true; return o; };
    const cyl = (rt: number, rb: number, h: number, m: THREE.Material, s = 40) => { const o = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, h, s)), m); o.castShadow = true; o.receiveShadow = true; return o; };
    const tor = (r: number, t: number, m: THREE.Material) => { const o = new THREE.Mesh(track(new THREE.TorusGeometry(r, t, 12, 56)), m); o.rotation.x = Math.PI / 2; return o; };

    // ── cohete (modelo compartido con la Home), patas recogidas ──
    const model = buildRocket({ legs: true });
    disposables.push({ dispose: model.dispose });
    const rig = new THREE.Group(); scene.add(rig);          // cohete + pernos + llama: se mueve junto
    rig.add(model.group);
    model.legs.forEach((l) => { l.hinge.rotation.z = 0.05; l.foot.rotation.z = -0.05; });
    const LEG = model.legLen;
    const FOOT_Y = (model.legPivotY - Math.cos(0.62) * LEG - 0.07) * ROCKET_SCALE.y;   // piso de la plataforma (mismo que el aterrizaje)

    const steelM = std({ color: 0x5b5880, metalness: 0.8, roughness: 0.36 });
    const darkM = std({ color: 0x1d1a33, metalness: 0.7, roughness: 0.42 });
    const chromeM = std({ color: 0xc4c9d4, metalness: 0.95, roughness: 0.22 });
    const lightV = std({ color: 0x1a0f33, emissive: VIOLET, emissiveIntensity: 1.6 });
    const lightM = std({ color: 0x2a1030, emissive: MAGENTA, emissiveIntensity: 1.3 });

    // pernos de captura (a ambos lados, sobre la ojiva)
    const PIN_Y = 1.2;
    const pin = cyl(0.075, 0.075, 1.9, chromeM, 18); pin.rotation.x = Math.PI / 2; pin.position.y = PIN_Y; rig.add(pin);
    for (const s of [-1, 1]) { const cap = cyl(0.11, 0.11, 0.07, lightV, 18); cap.rotation.x = Math.PI / 2; cap.position.set(0, PIN_Y, s * 0.95); rig.add(cap); }

    // llama (3 capas) bajo las toberas
    const flame = new THREE.Group(); flame.position.y = -1.62 * ROCKET_SCALE.y; rig.add(flame);
    const fMat = (c: number) => track(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const fOuter = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 1.9, 28, 1, true)), fMat(0xff6a2b)); fOuter.rotation.x = Math.PI; fOuter.position.y = -0.95;
    const fMid = new THREE.Mesh(track(new THREE.ConeGeometry(0.3, 1.5, 24, 1, true)), fMat(VIOLET)); fMid.rotation.x = Math.PI; fMid.position.y = -0.75;
    const fCore = new THREE.Mesh(track(new THREE.ConeGeometry(0.15, 0.95, 20, 1, true)), fMat(0xfff0cc)); fCore.rotation.x = Math.PI; fCore.position.y = -0.48;
    flame.add(fOuter, fMid, fCore);

    // ── plataforma (igual a la del aterrizaje de la Home) ──
    const padMat = std({ color: 0x12101f, metalness: 0.7, roughness: 0.35 });
    const padLine = std({ color: 0x1a0f33, emissive: VIOLET, emissiveIntensity: 1.6 });
    const pad = new THREE.Group(); scene.add(pad);
    const base = cyl(2.9, 3.1, 0.34, padMat, 64); base.position.y = FOOT_Y - 0.17; pad.add(base);
    const ring = tor(2.45, 0.03, padLine); ring.position.y = FOOT_Y + 0.012; pad.add(ring);
    const ring2 = tor(1.2, 0.022, padLine); ring2.position.y = FOOT_Y + 0.012; pad.add(ring2);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; const l = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.03, 0.1)), padLine); l.position.set(Math.cos(a) * 2.7, FOOT_Y + 0.02, Math.sin(a) * 2.7); l.rotation.y = -a; pad.add(l); }
    const halo = new THREE.Mesh(track(new THREE.PlaneGeometry(5, 5)), track(new THREE.MeshBasicMaterial({ map: radial(VIOLET), transparent: true, depthWrite: false })));
    halo.rotation.x = -Math.PI / 2; halo.position.y = FOOT_Y + 0.005; pad.add(halo);
    const shadowFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(20, 20)), track(new THREE.ShadowMaterial({ opacity: 0.55 }))); shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = FOOT_Y + 0.003; shadowFloor.receiveShadow = true; pad.add(shadowFloor);

    // ── torre: 4 columnas, aros y diagonales ──
    const tower = new THREE.Group(); tower.position.set(TOWER_X, 0, -0.1); scene.add(tower);
    const T0 = FOOT_Y - 0.1, T1 = 6.0, TW = 0.86, LV = 0.8;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = box(0.1, T1 - T0, 0.1, steelM); c.position.set(sx * TW / 2, (T0 + T1) / 2, sz * TW / 2); tower.add(c); }
    const dLen = Math.hypot(LV, TW), dAng = Math.atan2(LV, TW);
    for (let y = T0; y <= T1 - 0.05; y += LV) {
        for (const s of [-1, 1]) {
            const rx = box(TW, 0.06, 0.06, darkM, false); rx.position.set(0, y, s * TW / 2); tower.add(rx);
            const rz = box(0.06, 0.06, TW, darkM, false); rz.position.set(s * TW / 2, y, 0); tower.add(rz);
        }
        if (y + LV <= T1) {
            const d1 = box(dLen, 0.045, 0.045, darkM, false); d1.position.set(0, y + LV / 2, TW / 2); d1.rotation.z = dAng; tower.add(d1);
            const d2 = box(0.045, 0.045, dLen, darkM, false); d2.position.set(TW / 2, y + LV / 2, 0); d2.rotation.x = -dAng; tower.add(d2);
        }
    }
    const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.1, 16, 12)), track(new THREE.MeshBasicMaterial({ color: MAGENTA }))); beacon.position.set(0, T1 + 0.15, 0); tower.add(beacon);

    // ── carro + brazos (se mueven juntos al bajar) ──
    const carriage = new THREE.Group(); carriage.position.set(TOWER_X, HOLD_Y + PIN_Y - 0.3, 0); scene.add(carriage);
    const body = box(0.7, 1.5, 2.3, darkM); body.position.x = -0.45; carriage.add(body);
    const stripA = box(0.05, 0.1, 1.9, lightV, false); stripA.position.set(-0.82, 0.5, 0); carriage.add(stripA);
    const stripB = box(0.05, 0.1, 1.9, lightM, false); stripB.position.set(-0.82, -0.5, 0); carriage.add(stripB);
    const ARM_LEN = 3.45, ARM_Z = 0.95;
    const mkArm = (side: number) => {
        const pivot = new THREE.Group(); pivot.position.set(-0.8, 0, side * ARM_Z); carriage.add(pivot);
        const beam = box(ARM_LEN, 0.3, 0.22, steelM); beam.position.x = -ARM_LEN / 2; pivot.add(beam);
        const edge = box(ARM_LEN * 0.9, 0.04, 0.23, lightV, false); edge.position.set(-ARM_LEN / 2, 0.15, 0); pivot.add(edge);
        // cuna que sostiene el perno
        const lip = box(0.3, 0.2, 0.26, chromeM); lip.position.set(-ARM_LEN + 0.05, 0.25, 0); pivot.add(lip);
        const lipIn = box(0.07, 0.3, 0.26, chromeM); lipIn.position.set(-ARM_LEN - 0.12, 0.3, 0); pivot.add(lipIn);
        // pistón
        const ram = cyl(0.045, 0.045, 2.3, chromeM, 12); ram.rotation.z = Math.PI / 2 - 0.1; ram.position.set(-1.0, -0.42, 0); pivot.add(ram);
        return pivot;
    };
    const armF = mkArm(1), armB = mkArm(-1);

    // ── encuadre ──
    // El lienzo cubre TODA la capa de cierre (sin márgenes rectos que recorten la plataforma ni el vuelo). La escena se encuadra en una
    // "ventana virtual" (donde va la pieza, medida contra la caja 16:9 del cierre) y la cámara proyecta fuera de ella con un view offset.
    const compact = root.dataset.compact === '1';
    let descentH = 24;     // altura (unidades de mundo) desde la que baja el cohete: lo justo para entrar desde afuera de la pantalla
    const size = () => {
        const w = root.clientWidth || 1, h = root.clientHeight || 1;
        renderer.setSize(w, h, false);
        const lr = root.getBoundingClientRect();
        const bx = root.parentElement?.querySelector('.sw-cta-box')?.getBoundingClientRect();
        const cw = (bx ? bx.width : w) / 100, bl = bx ? bx.left - lr.left : 0, bt = bx ? bx.top - lr.top : 0, bw = bx ? bx.width : w, bh = bx ? bx.height : h;
        const rw = (compact ? 13 : 18.4) * cw, rh = rw * 380 / 320;
        const rx = compact ? bl + bw - 15 * cw : bl + bw - (3.6 + 18.4) * cw;
        const ry = compact ? bt + bh - cw - rh : bt + 22.4 * cw;
        cam.aspect = rw / rh;
        cam.position.copy(camPos); cam.lookAt(look);
        cam.setViewOffset(rw, rh, -rx, -ry, w, h);
        cam.updateProjectionMatrix();
        const pxPerUnit = rh / (2 * Math.tan((cam.fov * Math.PI) / 360) * camPos.distanceTo(look));
        descentH = Math.max(12, (ry + rh * 0.4) / pxPerUnit + 5);   // hasta salir por arriba del lienzo
    };
    size(); const ro = new ResizeObserver(size); ro.observe(root);

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, running = true, visible = true;
    let t0 = performance.now(), wasHidden = false;
    const cap = HOLD_Y;

    const setFrame = (t: number) => {
        // brazos: abiertos al llegar, cierran sobre los pernos, abren para soltarlo
        const open = 0.5 * (1 - sstep(2.7, 3.8, t));
        armF.rotation.y = open; armB.rotation.y = -open;
        // carro: baja un poco con el cohete tomado y vuelve
        const lower = -0.5 * sstep(4.1, 5.6, t);
        carriage.position.y = HOLD_Y + PIN_Y - 0.3 + lower;
        // cohete
        let y: number, thr = 0;
        if (t < 3.0) {
            const d = clamp01(t / 2.9); y = cap + descentH * (1 - easeOutCubic(d));
            thr = (1 - sstep(2.0, 2.9, t) * 0.55) * sstep(0, 0.4, t) * (1 - sstep(2.9, 3.2, t));
        } else {
            y = cap + lower - 0.07 * Math.sin(sstep(2.9, 3.6, t) * Math.PI);   // se asienta en los brazos y queda sostenido
        }
        rig.position.set(0, y, 0);
        const hold = sstep(3.3, 3.9, t);
        rig.rotation.z = Math.sin(t * 1.7) * 0.012 * hold + Math.sin(t * 9) * 0.004 * hold;
        rig.rotation.y = (1 - sstep(0, 2.9, t)) * 0.9 * (t < 3.5 ? 1 : 0);   // llega girando y apoya con el logo de frente
        // llama
        const flick = 0.82 + Math.sin(t * 47) * 0.1 + Math.sin(t * 91) * 0.07;
        (fOuter.material as THREE.MeshBasicMaterial).opacity = thr * 0.5 * flick;
        (fMid.material as THREE.MeshBasicMaterial).opacity = thr * 0.7 * flick;
        (fCore.material as THREE.MeshBasicMaterial).opacity = thr * 0.9 * flick;
        flame.scale.set(0.8 + thr * 0.3, Math.max(0.001, thr * (0.8 + flick * 0.5) * 1.2), 0.8 + thr * 0.3);
        engineLight.position.set(0, y - 2.2, 0.5); engineLight.intensity = thr * 40 * flick;
        // luces: la plataforma y la banda de marca se encienden con el cohete tomado
        padLine.emissiveIntensity = 1.2 + hold * (1.2 + Math.sin(t * 3) * 0.5);
        model.brandRing.emissiveIntensity = 1.4 + hold * Math.sin(t * 2.4) * 0.5;
        beacon.visible = Math.sin(t * 2.6) > -0.4;
    };

    const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!running || !visible) return;
        // corre solo con la persiana ya abierta (la capa expone data-open); al cerrarse se reinicia
        const hidden = getComputedStyle(root).visibility !== 'visible' || root.parentElement?.dataset.open !== '1';
        if (hidden) { wasHidden = true; return; }
        const now = performance.now();
        if (wasHidden) { t0 = now; wasHidden = false; }     // cada revelado arranca la secuencia de cero
        setFrame((now - t0) / 1000);   // sin bucle: queda sostenido (el cierre es esto)
        renderer.render(scene, cam);
    };
    if (reduce) { setFrame(8); renderer.render(scene, cam); } else { setFrame(0); renderer.render(scene, cam); frame(); }

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 }); io.observe(root);
    const onVis = () => { running = !document.hidden; }; document.addEventListener('visibilitychange', onVis);

    return () => {
        cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
        disposables.forEach((d) => d.dispose()); env.texture.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
}

function radial(hex: number) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
    const col = new THREE.Color(hex); const rgb = `${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0}`;
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, `rgba(${rgb},.5)`); gr.addColorStop(0.6, `rgba(${rgb},.1)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
