// RocketLanding — cierre de la página: el cohete vuelve y aterriza con un descenso controlado (retro-propulsión,
// patas que se despliegan, polvo al tocar y motor que se apaga), sin torre. Todo es función del progreso de scroll
// (0 = arriba del cuadro, 1 = posado en la plataforma): reversible y sin timers. three.js crudo, sin modelos.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRocket, ROCKET_SCALE } from './rocketModel';

const VIOLET = 0x8b5cf6, MAGENTA = 0xff2d78, CYAN = 0x00f0ff;
const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

export default function RocketLanding({ progress, className }: { progress: { current: number }; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const root = ref.current;
        if (!root) return;
        let dispose: (() => void) | undefined;
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !dispose) { dispose = init(root, progress); io.disconnect(); } }, { rootMargin: '300px' });
        io.observe(root);
        return () => { io.disconnect(); dispose?.(); };
    }, [progress]);
    return <div ref={ref} className={className ?? 'rkland'} role="img" aria-label="Un cohete aterriza con control sobre una plataforma." />;
}

function init(root: HTMLElement, progress: { current: number }): () => void {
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
    const camPos = new THREE.Vector3(0, 1.4, 19); const look = new THREE.Vector3(0, 1.7, 0);

    const pm = new THREE.PMREMGenerator(renderer); const room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04); scene.environment = env.texture; scene.environmentIntensity = 0.55; room.dispose(); pm.dispose();
    scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x1a1626, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 9, 7); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 9; key.shadow.camera.bottom = -4; key.shadow.bias = -0.0004; key.shadow.radius = 5;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9a6ff, 2.0); rim.position.set(6, 3, -6); scene.add(rim);
    const engineLight = new THREE.PointLight(0xffa24a, 0, 14, 2); scene.add(engineLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => { disposables.push(x); return x; };
    const std = (o: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(o));

    // ── materiales de la plataforma ──
    const padMat = std({ color: 0x12101f, metalness: 0.7, roughness: 0.35 });
    const padLine = std({ color: 0x1a0f33, emissive: VIOLET, emissiveIntensity: 1.6 });

    const cyl = (rt: number, rb: number, h: number, m: THREE.Material, s = 40) => { const o = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, h, s)), m); o.castShadow = true; o.receiveShadow = true; return o; };
    const tor = (r: number, t: number, m: THREE.Material) => { const o = new THREE.Mesh(track(new THREE.TorusGeometry(r, t, 12, 56)), m); o.rotation.x = Math.PI / 2; return o; };

    // ── cohete: modelo realista compartido con el hero, con patas ──
    const model = buildRocket({ legs: true });
    disposables.push({ dispose: model.dispose });
    const rocket = model.group; scene.add(rocket);
    const legs = model.legs.map((l) => ({ pivot: l.hinge, foot: l.foot }));
    const LEG = model.legLen;
    const FOOT_Y = (model.legPivotY - Math.cos(0.62) * LEG - 0.07) * ROCKET_SCALE.y; // y del apoyo con las patas abiertas
    const bandMat = model.brandRing;
    const glassMat = { emissiveIntensity: 1 } as { emissiveIntensity: number }; // la ventana ya no existe: se conserva la interfaz de reposo

    // ── llama (3 capas) ──
    const flame = new THREE.Group(); flame.position.y = -1.62; rocket.add(flame);
    const fMat = (c: number, o: number) => track(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }));
    const fOuter = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 1.9, 28, 1, true)), fMat(0xff6a2b, 0)); fOuter.rotation.x = Math.PI; fOuter.position.y = -0.95;
    const fMid = new THREE.Mesh(track(new THREE.ConeGeometry(0.3, 1.5, 24, 1, true)), fMat(VIOLET, 0)); fMid.rotation.x = Math.PI; fMid.position.y = -0.75;
    const fCore = new THREE.Mesh(track(new THREE.ConeGeometry(0.15, 0.95, 20, 1, true)), fMat(0xfff0cc, 0)); fCore.rotation.x = Math.PI; fCore.position.y = -0.48;
    flame.add(fOuter, fMid, fCore);

    // ── plataforma ──
    const pad = new THREE.Group(); scene.add(pad);
    const base = cyl(2.9, 3.1, 0.34, padMat, 64); base.position.y = FOOT_Y - 0.17; pad.add(base);
    const ring = tor(2.45, 0.03, padLine); ring.position.y = FOOT_Y + 0.012; pad.add(ring);
    const ring2 = tor(1.2, 0.022, padLine); ring2.position.y = FOOT_Y + 0.012; pad.add(ring2);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; const l = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.03, 0.1)), padLine); l.position.set(Math.cos(a) * 2.7, FOOT_Y + 0.02, Math.sin(a) * 2.7); l.rotation.y = -a; pad.add(l); }
    const halo = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 14)), track(new THREE.MeshBasicMaterial({ map: radial(VIOLET), transparent: true, depthWrite: false })));
    halo.rotation.x = -Math.PI / 2; halo.position.y = FOOT_Y + 0.005; pad.add(halo);
    const shadowFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(20, 20)), track(new THREE.ShadowMaterial({ opacity: 0.55 }))); shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = FOOT_Y + 0.003; shadowFloor.receiveShadow = true; pad.add(shadowFloor);

    // ── partículas: estela de escape + polvo de aterrizaje (espacio mundo) ──
    const MAXP = 420;
    const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3);
    const pAge = new Float32Array(MAXP).fill(1), pLife = new Float32Array(MAXP).fill(1), pSize0 = new Float32Array(MAXP), pGrow = new Float32Array(MAXP), pBuoy = new Float32Array(MAXP);
    const aAge = new Float32Array(MAXP).fill(1), aSize = new Float32Array(MAXP);
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); geo.setAttribute('aAge', new THREE.BufferAttribute(aAge, 1)); geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    const smokeMat = track(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uScale: { value: 1 } },
        vertexShader: `attribute float aAge; attribute float aSize; uniform float uScale; varying float vAge;
            void main(){ vAge = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / -mv.z; }`,
        fragmentShader: `varying float vAge;
            void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0; if (d > 1.0) discard;
                float soft = pow(1.0 - d, 1.7);
                vec3 hot = vec3(1.0, 0.55, 0.18); vec3 warm = vec3(0.78, 0.36, 0.62); vec3 smoke = vec3(0.52, 0.47, 0.70);
                vec3 col = mix(hot, warm, smoothstep(0.0, 0.2, vAge)); col = mix(col, smoke, smoothstep(0.16, 0.6, vAge));
                float a = soft * (1.0 - smoothstep(0.5, 1.0, vAge)) * smoothstep(0.0, 0.05, vAge) * 0.3;
                gl_FragColor = vec4(col, a); }`,
    }));
    const smoke = new THREE.Points(geo, smokeMat); smoke.frustumCulled = false; smoke.renderOrder = 5; scene.add(smoke);
    let head = 0;
    const spawn = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, buoy: number) => {
        const i = head++ % MAXP;
        pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
        pAge[i] = 0; pLife[i] = life; pSize0[i] = size; pGrow[i] = grow; pBuoy[i] = buoy;
    };
    const stepParticles = (dt: number) => {
        for (let i = 0; i < MAXP; i++) {
            if (pAge[i] >= 1) { aSize[i] = 0; aAge[i] = 1; continue; }
            pAge[i] += dt / pLife[i];
            const drag = Math.max(0, 1 - 1.6 * dt);
            pVel[i * 3] *= drag; pVel[i * 3 + 1] = pVel[i * 3 + 1] * drag + pBuoy[i] * dt; pVel[i * 3 + 2] *= drag;
            pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
            aAge[i] = Math.min(1, pAge[i]); aSize[i] = pSize0[i] * (1 + pAge[i] * pGrow[i]);
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.aAge.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
    };

    // ── encuadre ──
    let halfW = 6;
    const size = () => {
        const w = root.clientWidth || 1, h = root.clientHeight || 1;
        renderer.setSize(w, h, false); cam.aspect = w / h;
        const k = Math.max(1, 1.5 / cam.aspect);       // en pantallas angostas la cámara se aleja
        cam.position.copy(camPos).multiplyScalar(k); cam.lookAt(look);
        // en celular (vertical) se baja la escena: la plataforma aprovecha el espacio vacío sobre el pie y no choca con el texto
        if (cam.aspect < 0.8) cam.setViewOffset(w, h, 0, -0.14 * h, w, h); else cam.clearViewOffset();
        cam.updateProjectionMatrix();
        halfW = cam.position.z * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect;
        smokeMat.uniforms.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    };
    size(); const ro = new ResizeObserver(size); ro.observe(root);

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const Y0 = 15;
    let ps = 0, prevY = Y0, raf = 0, running = true, visible = true;
    let acc = 0, dustDone = false;
    const clock = new THREE.Clock();

    const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!running || !visible) return;
        const dt = Math.min(clock.getDelta(), 0.05); const now = clock.elapsedTime;
        ps += (progress.current - ps) * Math.min(1, dt * (reduce ? 20 : 6));
        const p = ps;

        // posición: el cohete se corre a la derecha para dejar el texto a la izquierda
        const px = halfW * (cam.aspect > 1.2 ? 0.42 : 0.0);
        pad.position.x = px; rocket.position.x = px;

        // descenso: desacelera de forma continua hasta velocidad cero en el apoyo (quemado de aterrizaje)
        const d = clamp01(p / 0.8);
        const descent = 1 - easeOutCubic(d);                     // 1 arriba → 0 abajo
        const settle = sstep(0.78, 0.9, p);                      // compresión + rebote al tocar
        const y = descent * Y0 - Math.sin(settle * Math.PI) * 0.06;
        rocket.position.y = y;
        rocket.rotation.z = Math.sin(d * 11) * 0.035 * (1 - d) * (1 - d);   // correcciones finas de actitud
        rocket.rotation.x = Math.sin(d * 7 + 1) * 0.02 * (1 - d);
        rocket.rotation.y = (1 - d) * 1.1;                      // llega girando y apoya con el logo exactamente de frente
        const vy = (y - prevY) / Math.max(dt, 0.001); prevY = y;

        // patas
        const open = sstep(0.34, 0.62, p);
        legs.forEach((l) => { l.pivot.rotation.z = 0.05 + open * 0.57; l.foot.rotation.z = -(0.05 + open * 0.57); });

        // empuje: pleno en el descenso, baja al frenar, se corta al apoyar
        const thr = (1 - sstep(0.62, 0.82, p) * 0.6) * (1 - sstep(0.84, 0.9, p));
        const flick = 0.82 + Math.sin(now * 47) * 0.1 + Math.sin(now * 91) * 0.07;
        const reveal = sstep(0.0, 0.08, p);
        (fOuter.material as THREE.MeshBasicMaterial).opacity = thr * 0.5 * flick * reveal;
        (fMid.material as THREE.MeshBasicMaterial).opacity = thr * 0.7 * flick * reveal;
        (fCore.material as THREE.MeshBasicMaterial).opacity = thr * 0.9 * flick * reveal;
        flame.scale.set(0.8 + thr * 0.3, Math.max(0.001, thr * (0.8 + flick * 0.5) * (1 + descent * 0.8)), 0.8 + thr * 0.3);
        engineLight.position.set(rocket.position.x, y - 2.2, 0.5); engineLight.intensity = thr * 40 * flick;

        // estela de escape mientras empuja; polvo radial cuando se acerca al suelo
        if (!reduce) {
            acc += dt * thr * (36 + descent * 40) * reveal;
            while (acc >= 1) {
                acc -= 1; const a = Math.random() * TAU, r = Math.random() * 0.25;
                spawn(rocket.position.x + Math.cos(a) * r, y - 1.9, Math.sin(a) * r, Math.cos(a) * (0.9 + Math.random() * 1.2), -(1.2 + Math.random() * 2) + vy * 0.2, Math.sin(a) * (0.9 + Math.random() * 1.2), 1.2 + Math.random() * 1.2, 0.45 + Math.random() * 0.45, 2.2, 0.3);
            }
            const near = 1 - clamp01((y - FOOT_Y - 1.4) / 7);       // 0 lejos → 1 cerca del piso
            if (near > 0.25 && thr > 0.1 && Math.random() < dt * 34 * near) {
                const a = Math.random() * TAU, sp = 1.6 + Math.random() * 2.2;
                spawn(rocket.position.x + Math.cos(a) * 0.6, FOOT_Y + 0.08, Math.sin(a) * 0.6, Math.cos(a) * sp, 0.15, Math.sin(a) * sp, 1.2 + Math.random() * 1.0, 0.5 + Math.random() * 0.5, 2.0, 0.1);
            }
            if (p > 0.84 && !dustDone) { dustDone = true; for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU + Math.random() * 0.2, sp = 2 + Math.random() * 2.2; spawn(rocket.position.x + Math.cos(a) * 0.9, FOOT_Y + 0.1, Math.sin(a) * 0.9, Math.cos(a) * sp, 0.15 + Math.random() * 0.2, Math.sin(a) * sp, 1.6 + Math.random() * 0.9, 0.55 + Math.random() * 0.4, 2.4, 0.08); } }
            if (p < 0.6) dustDone = false;
        }
        stepParticles(dt);

        // en reposo: ventana y banda respiran, plataforma enciende
        const idle = sstep(0.9, 1, p);
        glassMat.emissiveIntensity = 0.95 + idle * Math.sin(now * 2.2) * 0.35;
        bandMat.emissiveIntensity = 1.4 + idle * Math.sin(now * 2) * 0.5;
        padLine.emissiveIntensity = 1.2 + idle * (1 + Math.sin(now * 2.4) * 0.5);

        renderer.render(scene, cam);
    };
    frame();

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
