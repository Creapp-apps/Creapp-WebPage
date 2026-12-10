// splashLaunch — escena 3D del despegue de bienvenida. Usa EL MISMO cohete del hero (rocketModel: fuselaje
// pintado, interetapa, cluster de toberas, aletas, logo) sobre la plataforma del cierre (RocketLanding), así la
// web abre con un despegue y cierra con un aterrizaje del mismo vehículo. three.js crudo, sin modelos.
//
// Guion:
//   show()  → PRE-LANZAMIENTO (dura lo que dure la carga): venteo criogénico por los costados, motores que arrancan
//             con chisporroteo y van tomando potencia, humo de suelo cada vez más denso, leve vibración.
//   play()  → (segundos desde play)
//     0.00–0.45  potencia máxima: la llama se estira, el humo revienta en abanico; la cámara empieza el push-in
//     0.50       liftoff: ascenso con aceleración creciente, la cámara lo sigue inclinándose hacia arriba
//     ~1.75      onLogo(): el cohete está saliendo por arriba; el logo aparece sobre el humo
//     ~2.45      onFadeOut(): el canvas se desvanece (queda el logo sobre la nebulosa)
//     ~2.80      onQuiet(): la escena se libera (GPU libre para el hero)

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildRocket, ROCKET_SCALE } from '../site/rocketModel';

const VIOLET = 0x8b5cf6;
const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const T_FULL = 0.45, T_LIFT = 0.5, T_LOGO = 1.75, T_FADE = 2.45, T_QUIET = 2.8;
/** Potencia durante el pre-lanzamiento (tp = segundos desde show): arranca bajo y sube hasta ~65%. */
const preThrust = (tp: number) => 0.14 + 0.5 * sstep(0.2, 2.2, tp);

export interface LaunchHandlers {
    onLogo: () => void;
    onFadeOut: () => void;
    onQuiet: () => void;
}

export interface LaunchScene {
    /** Empieza a renderizar en vivo la pose de reposo (el loader): mismo encuadre que el still del index.html. */
    show: () => void;
    /** Arranca el guion. */
    play: () => void;
    /** Dev: renderiza la pose de reposo sin estrellas a w×h y devuelve un PNG (para regenerar public/splash-rocket.webp). */
    still: (w: number, h: number) => string;
    /** Libera todo (idempotente). */
    dispose: () => void;
}

/** Devuelve null si no hay WebGL: el llamador cae directo al logo. */
export function createLaunch(root: HTMLElement, h: LaunchHandlers): LaunchScene | null {
    let renderer: THREE.WebGLRenderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
        return null;
    }
    const COARSE = matchMedia('(pointer: coarse)').matches || root.clientWidth < 860;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(x: T): T => { disposables.push(x); return x; };

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

    const pm = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04, 0.1, 100, { size: COARSE ? 64 : 256 });
    scene.environment = env.texture; scene.environmentIntensity = 0.55;
    room.dispose(); pm.dispose();
    scene.add(new THREE.HemisphereLight(0xcfd6ff, 0x1a1626, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(-4, 8, 7); scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9a6ff, 2.2); rim.position.set(6, 3, -6); scene.add(rim);
    const engineLight = new THREE.PointLight(0xffa24a, 0, 16, 2); scene.add(engineLight);

    // ── cielo: estrellas reales en 3D (con la cámara que sube, se desplazan con parallax) ──
    const STARS = COARSE ? 380 : 750;
    const sPos = new Float32Array(STARS * 3);
    for (let i = 0; i < STARS; i++) {
        sPos[i * 3] = (Math.random() - 0.5) * 140;
        sPos[i * 3 + 1] = -30 + Math.random() * 150;
        sPos[i * 3 + 2] = -40 - Math.random() * 50;
    }
    const sGeo = track(new THREE.BufferGeometry()); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const dotTex = track(radialTexture('255,255,255', [[0, 1], [0.35, 0.6], [1, 0]]));
    const starMat = track(new THREE.PointsMaterial({ size: 0.42, map: dotTex, transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true }));
    const stars = new THREE.Points(sGeo, starMat); scene.add(stars);

    // ── plataforma (la misma estética del aterrizaje del cierre) ──
    const PAD_Y = -1.8;
    const pad = new THREE.Group(); scene.add(pad);
    const padMat = track(new THREE.MeshStandardMaterial({ color: 0x12101f, metalness: 0.7, roughness: 0.35 }));
    const padLine = track(new THREE.MeshStandardMaterial({ color: 0x1a0f33, emissive: VIOLET, emissiveIntensity: 1.5 }));
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(2.9, 3.1, 0.34, 64)), padMat); base.position.y = PAD_Y - 0.17; pad.add(base);
    for (const r of [2.45, 1.2]) {
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.03, 12, 64)), padLine);
        ring.rotation.x = Math.PI / 2; ring.position.y = PAD_Y + 0.012; pad.add(ring);
    }
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        const l = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.03, 0.1)), padLine);
        l.position.set(Math.cos(a) * 2.7, PAD_Y + 0.02, Math.sin(a) * 2.7); l.rotation.y = -a; pad.add(l);
    }
    const haloTex = track(radialTexture('139,92,246', [[0, 0.5], [0.6, 0.1], [1, 0]]));
    const halo = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 14)), track(new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false })));
    halo.rotation.x = -Math.PI / 2; halo.position.y = PAD_Y + 0.005; pad.add(halo);
    // destello cálido sobre la plataforma durante la ignición
    const blastTex = track(radialTexture('255,150,70', [[0, 0.9], [0.4, 0.25], [1, 0]]));
    const blastMat = track(new THREE.MeshBasicMaterial({ map: blastTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    const blast = new THREE.Mesh(track(new THREE.PlaneGeometry(9, 9)), blastMat);
    blast.rotation.x = -Math.PI / 2; blast.position.y = PAD_Y + 0.02; pad.add(blast);

    // ── cohete ──
    const model = buildRocket();
    disposables.push({ dispose: model.dispose });
    const rocket = model.group; scene.add(rocket);
    const NOZZLE_Y = model.flameY * ROCKET_SCALE.y;          // boca de toberas en coordenadas del mundo (relativa al cohete)
    const REST_Y = PAD_Y - NOZZLE_Y + 0.02;                  // apoyado sobre la plataforma

    // llama: 3 conos aditivos + resplandor tipo bloom en la tobera
    const flame = new THREE.Group(); flame.position.y = model.flameY; rocket.add(flame);
    const fMat = (c: number) => track(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const fOuter = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 1.9, 28, 1, true)), fMat(0xff6a2b)); fOuter.rotation.x = Math.PI; fOuter.position.y = -0.95;
    const fMid = new THREE.Mesh(track(new THREE.ConeGeometry(0.3, 1.5, 24, 1, true)), fMat(VIOLET)); fMid.rotation.x = Math.PI; fMid.position.y = -0.75;
    const fCore = new THREE.Mesh(track(new THREE.ConeGeometry(0.15, 0.95, 20, 1, true)), fMat(0xfff0cc)); fCore.rotation.x = Math.PI; fCore.position.y = -0.48;
    flame.add(fOuter, fMid, fCore);
    const glowTex = track(radialTexture('255,190,120', [[0, 1], [0.25, 0.55], [1, 0]]));
    const glowMat = track(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Sprite(glowMat); scene.add(glow);

    // ── humo / escape (partículas en espacio mundo, shader suave) ──
    const MAXP = COARSE ? 700 : 1400;
    const pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3);
    const pAge = new Float32Array(MAXP).fill(1), pLife = new Float32Array(MAXP).fill(1);
    const pSize0 = new Float32Array(MAXP), pGrow = new Float32Array(MAXP), pBuoy = new Float32Array(MAXP), pDrag = new Float32Array(MAXP);
    const aAge = new Float32Array(MAXP).fill(1), aSize = new Float32Array(MAXP), aSeed = new Float32Array(MAXP), aKind = new Float32Array(MAXP);
    for (let i = 0; i < MAXP; i++) aSeed[i] = Math.random();
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(aAge, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(aKind, 1));
    const smokeMat = track(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uScale: { value: 1 }, uFade: { value: 1 } },
        vertexShader: `attribute float aAge; attribute float aSize; attribute float aSeed; attribute float aKind; uniform float uScale; varying float vAge; varying float vSeed; varying float vKind;
            void main(){ vAge = aAge; vSeed = aSeed; vKind = aKind; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / -mv.z; }`,
        fragmentShader: `varying float vAge; varying float vSeed; varying float vKind; uniform float uFade;
            void main(){
                vec2 c = gl_PointCoord - 0.5;
                // borde irregular: la bocanada no es un círculo perfecto
                float ang = atan(c.y, c.x);
                float wob = 1.0 + 0.12 * sin(ang * 3.0 + vSeed * 6.283) + 0.07 * sin(ang * 5.0 - vSeed * 12.0);
                float d = length(c) * 2.0 * wob; if (d > 1.0) discard;
                float soft = pow(1.0 - d, 1.6);
                vec3 hot = vec3(1.0, 0.62, 0.26); vec3 warm = vec3(0.86, 0.38, 0.64); vec3 smoke = vec3(0.58, 0.53, 0.76);
                vec3 col = mix(hot, warm, smoothstep(0.0, 0.14, vAge)); col = mix(col, smoke, smoothstep(0.1, 0.5, vAge));
                col = mix(col, vec3(0.88, 0.86, 0.97), vKind);   // vapor criogénico: blanco frío, sin brasa
                float a = soft * (1.0 - smoothstep(0.45, 1.0, vAge)) * smoothstep(0.0, 0.04, vAge) * mix(0.32, 0.2, vKind) * uFade;
                gl_FragColor = vec4(col, a);
            }`,
    }));
    const smoke = new THREE.Points(geo, smokeMat); smoke.frustumCulled = false; smoke.renderOrder = 5; scene.add(smoke);
    let head = 0;
    const spawn = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, buoy: number, drag: number, kind = 0) => {
        const i = head++ % MAXP;
        aKind[i] = kind;
        pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
        pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
        pAge[i] = 0; pLife[i] = life; pSize0[i] = size; pGrow[i] = grow; pBuoy[i] = buoy; pDrag[i] = drag;
    };
    const stepParticles = (dt: number) => {
        for (let i = 0; i < MAXP; i++) {
            if (pAge[i] >= 1) { aSize[i] = 0; aAge[i] = 1; continue; }
            pAge[i] += dt / pLife[i];
            const drag = Math.max(0, 1 - pDrag[i] * dt);
            pVel[i * 3] *= drag; pVel[i * 3 + 1] = pVel[i * 3 + 1] * drag + pBuoy[i] * dt; pVel[i * 3 + 2] *= drag;
            pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
            // el humo no atraviesa la plataforma: rueda sobre ella
            if (pPos[i * 3 + 1] < PAD_Y + 0.15) { pPos[i * 3 + 1] = PAD_Y + 0.15; pVel[i * 3 + 1] = Math.abs(pVel[i * 3 + 1]) * 0.15; }
            aAge[i] = Math.min(1, pAge[i]); aSize[i] = pSize0[i] * (1 + pAge[i] * pGrow[i]);
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.aAge.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aKind.needsUpdate = true;
    };

    // ── encuadre ──
    // Reposo (loader): plano abierto, cohete + plataforma en la mitad superior y lugar para marca + barra abajo.
    // Este encuadre TIENE que coincidir con el still del index.html (public/splash-rocket.webp + su posición en el CSS inline).
    // Al despegar la cámara hace push-in hasta el plano cerrado del lanzamiento.
    const Z_BOOT = 19.5, LOOK_BOOT = -0.55;
    const CAM = new THREE.Vector3(0, -0.15, 12.6);
    let camK = 1;
    const size = () => {
        const w = root.clientWidth || 1, hh = root.clientHeight || 1;
        renderer.setSize(w, hh, false); cam.aspect = w / hh;
        camK = Math.max(1, 0.95 / cam.aspect) ** 0.55;   // en vertical la cámara se aleja un poco (la plataforma entra mejor)
        cam.updateProjectionMatrix();
        smokeMat.uniforms.uScale.value = (hh * renderer.getPixelRatio()) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(root);

    // ── guion ──
    let t = 0, tp = 0, thrAtPlay = preThrust(0), raf = 0, playing = false, live = false, disposed = false;
    let firedLogo = false, firedFade = false, firedQuiet = false;
    let acc = 0, accGround = 0, accVent = 0, prevY = REST_Y;
    let last = performance.now();
    const look = new THREE.Vector3();

    // tt = segundos desde play (0 durante el pre-lanzamiento); clk = reloj continuo para chisporroteo/vibración.
    const pose = (tt: number, dt: number, clk: number) => {
        const pre = !playing;
        // pre: potencia creciente con arranques irregulares (los motores "toman"); play: rampa a plena potencia
        const sputter = pre ? 0.82 + 0.18 * Math.sin(clk * 13) * Math.sin(clk * 5.3 + 1) : 1;
        const thr = pre ? preThrust(clk) * sputter : thrAtPlay + (1 - thrAtPlay) * sstep(0, T_FULL, tt);
        const tau = Math.max(0, tt - T_LIFT);
        const climb = 1.2 * tau * tau + 1.6 * tau * tau * tau;      // aceleración creciente
        const y = REST_Y + climb;
        // micro-oscilación de actitud al despegar (correcciones del guiado), se apaga al ganar velocidad
        const wob = sstep(T_LIFT - 0.1, T_LIFT + 0.4, tt) * (1 - sstep(T_LIFT + 0.6, T_LIFT + 1.4, tt));
        rocket.position.set(0, y, 0);
        rocket.rotation.z = Math.sin(tt * 9) * 0.02 * wob;
        rocket.rotation.x = Math.sin(tt * 7 + 1) * 0.012 * wob;
        rocket.rotation.y = -0.22 + sstep(0, T_LIFT + 0.6, tt) * 0.22;   // gira apenas y despega con el logo de frente
        const vy = dt > 0 ? (y - prevY) / dt : 0; prevY = y;

        // cámara: dolly lento + sigue al cohete inclinándose hacia arriba + temblor durante la ignición
        const shake = 0.03 * thr * thr * (1 - sstep(T_LIFT + 0.2, T_LIFT + 1.0, tt));
        const follow = climb * 0.55;
        const push = sstep(0, 1.25, tt);                                 // plano abierto del loader -> plano del lanzamiento
        const z = Z_BOOT + (CAM.z - sstep(0, 2.4, tt) * 0.9 - Z_BOOT) * push;
        cam.position.set(
            CAM.x + Math.sin(clk * 53) * shake,
            CAM.y + climb * 0.3 + Math.sin(clk * 61 + 2) * shake,
            z * camK,
        );
        look.set(0, LOOK_BOOT + (0.35 - LOOK_BOOT) * push + follow, 0);
        cam.lookAt(look);

        // llama + luz + resplandor
        const flick = 0.82 + Math.sin(clk * 47) * 0.1 + Math.sin(clk * 91) * 0.07;
        const boost = 1 + sstep(T_LIFT, T_LIFT + 0.8, tt) * 0.9;
        (fOuter.material as THREE.MeshBasicMaterial).opacity = thr * 0.5 * flick;
        (fMid.material as THREE.MeshBasicMaterial).opacity = thr * 0.7 * flick;
        (fCore.material as THREE.MeshBasicMaterial).opacity = thr * 0.95 * flick;
        const nozzleY = y + NOZZLE_Y;
        // apoyado en la plataforma la llama no puede atravesarla: se limita al espacio libre (el resto se abre en humo)
        const maxLen = Math.max(0.05, nozzleY - (PAD_Y - 0.25)) / (1.9 * ROCKET_SCALE.y);
        flame.scale.set(0.75 + thr * 0.35, Math.max(0.001, Math.min(thr * (0.8 + flick * 0.5) * boost, maxLen)), 0.75 + thr * 0.35);
        glow.position.set(0, nozzleY - 0.35, 0.3);
        glow.scale.setScalar(1.6 + thr * 2.6 * flick);
        glowMat.opacity = thr * 0.75;
        engineLight.position.set(0, nozzleY - 0.6, 0.8);
        engineLight.intensity = thr * 55 * flick;
        // el destello del suelo se apaga a medida que el cohete se aleja
        const near = 1 - clamp01((nozzleY - PAD_Y) / 6);
        blastMat.opacity = thr * near * 0.85 * flick;

        // humo: abanico de suelo en la ignición / primeros metros + columna de escape en el ascenso
        if (dt > 0) {
            accGround += dt * thr * near * (COARSE ? 85 : 170);
            while (accGround >= 1) {
                accGround -= 1;
                const a = Math.random() * TAU, sp = 2.2 + Math.random() * 3.4;
                spawn(Math.cos(a) * 0.5, PAD_Y + 0.2 + Math.random() * 0.2, Math.sin(a) * 0.5,
                    Math.cos(a) * sp, 0.25 + Math.random() * 0.6, Math.sin(a) * sp * 0.7,
                    2.0 + Math.random() * 1.6, 0.9 + Math.random() * 0.8, 2.6, 0.22, 1.1);
            }
            // venteo criogénico: vapor blanco que escapa por los costados y cae pesado (se corta al despegar)
            accVent += dt * (1 - sstep(T_LIFT, T_LIFT + 0.3, tt)) * (COARSE ? 14 : 26);
            while (accVent >= 1) {
                accVent -= 1;
                const side = Math.random() < 0.5 ? -1 : 1, hgt = 0.2 + Math.random() * 1.3;
                spawn(side * 0.56, y + hgt, (Math.random() - 0.5) * 0.3,
                    side * (0.35 + Math.random() * 0.45), -0.1 - Math.random() * 0.2, (Math.random() - 0.5) * 0.3,
                    1.6 + Math.random() * 1.0, 0.22 + Math.random() * 0.2, 3.0, -0.35, 0.9, 1);
            }
            const lifting = sstep(T_LIFT - 0.05, T_LIFT + 0.25, tt);
            acc += dt * thr * (COARSE ? 45 : 85) * (0.35 + lifting);
            while (acc >= 1) {
                acc -= 1;
                const a = Math.random() * TAU, r = Math.random() * 0.22;
                // se reparte a lo largo del recorrido del frame para que la estela no quede "punteada" a alta velocidad
                const back = Math.random() * vy * dt;
                spawn(Math.cos(a) * r, nozzleY - 0.5 - back, Math.sin(a) * r,
                    Math.cos(a) * (0.5 + Math.random() * 0.9), -(2.2 + Math.random() * 2.5) + vy * 0.15, Math.sin(a) * (0.5 + Math.random() * 0.9),
                    1.3 + Math.random() * 1.3, 0.5 + Math.random() * 0.45, 2.8, 0.35, 1.5);
            }
        }
        stepParticles(dt);
        padLine.emissiveIntensity = 1.4 + thr * near * (0.8 + Math.sin(clk * 30) * 0.3);
    };

    const frame = () => {
        raf = requestAnimationFrame(frame);
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 1 / 20); last = now;
        if (!live) return;
        tp += dt;
        if (playing) t += dt;
        pose(t, dt, tp);
        renderer.render(scene, cam);
        if (!firedLogo && t >= T_LOGO) { firedLogo = true; h.onLogo(); }
        if (!firedFade && t >= T_FADE) { firedFade = true; h.onFadeOut(); }
        if (!firedQuiet && t >= T_QUIET) { firedQuiet = true; dispose(); h.onQuiet(); }
    };

    // precompila shaders y deja el primer cuadro listo (el canvas aún es invisible): el despegue arranca sin tirones
    pose(0, 0, 0);
    renderer.compile(scene, cam);
    renderer.render(scene, cam);

    function dispose() {
        if (disposed) return;
        disposed = true; playing = false;
        cancelAnimationFrame(raf); ro.disconnect();
        disposables.forEach((d) => d.dispose());
        env.texture.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
    }

    const startLoop = () => {
        if (live) return;
        // pre-calentado: medio segundo simulado, así el 3D aparece con los motores ya tosiendo y algo de humo
        for (let i = 0; i < 15; i++) { tp += 1 / 30; pose(0, 1 / 30, tp); }
        live = true; last = performance.now(); raf = requestAnimationFrame(frame);
    };

    return {
        show: () => { if (!disposed) startLoop(); },
        play: () => {
            if (disposed || playing) return;
            startLoop();
            thrAtPlay = preThrust(tp); playing = true;
        },
        still: (w, hh) => {
            stars.visible = false;
            renderer.setPixelRatio(1); renderer.setSize(w, hh, false);
            cam.aspect = w / hh; camK = 1; cam.updateProjectionMatrix();
            pose(0, 0, 0); renderer.render(scene, cam);
            const url = renderer.domElement.toDataURL('image/png');
            stars.visible = true;
            renderer.setPixelRatio(Math.min(devicePixelRatio, COARSE ? 1.5 : 1.75)); size(); pose(t, 0, tp);
            return url;
        },
        dispose,
    };
}

function radialTexture(rgb: string, stops: Array<[number, number]>): THREE.CanvasTexture {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(${rgb},${a})`));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
}
