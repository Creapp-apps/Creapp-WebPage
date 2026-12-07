// rocketModel — el cohete de CreAPP, ahora con diseño de lanzador real (tipo NASA, no un cilindro con cono):
// fuselaje pintado con costuras, remaches y mapa de normales; interetapa negra con anillos; ojiva tangente con
// torre de escape; cluster de 5 toberas de cobre con placa térmica y tuberías; aletas de cola; pods RCS; y el logo
// de CreAPP (isotipo + wordmark) como calcomanía curva en ambos lados. Todo procedural (sin modelos ni texturas externas).
// Lo comparten el ensamblado del hero (por partes) y el aterrizaje del cierre (con patas).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const VIOLET = 0x8b5cf6, MAGENTA = 0xff2d78, CYAN = 0x00f0ff;
const R = 0.58;
/** Proporción de lanzador: más esbelto que ancho (se aplica al grupo contenedor). */
export const ROCKET_SCALE = new THREE.Vector3(0.84, 1.08, 0.84);

export interface RocketPart { obj: THREE.Object3D; from: [number, number, number]; delay: number; flash?: THREE.MeshStandardMaterial }
export interface RocketLeg { hinge: THREE.Group; foot: THREE.Mesh }
export interface RocketModel {
    group: THREE.Group;
    parts: RocketPart[];
    legs: RocketLeg[];
    /** y (local) donde nace la llama: boca de las toberas. */
    flameY: number;
    legPivotY: number;
    legLen: number;
    /** Material de la banda de marca (para pulsarla). */
    brandRing: THREE.MeshStandardMaterial;
    dispose: () => void;
}

/* ───────── texturas procedurales ───────── */

function paintMaps() {
    const W = 1024, H = 1024;
    const col = document.createElement('canvas'); col.width = W; col.height = H;
    const c = col.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f1f2f6'); g.addColorStop(0.7, '#e2e4ea'); g.addColorStop(1, '#cfd2da');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // paneles con leves variaciones de tono
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r < 4; r++) for (let q = 0; q < 8; q++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.015 + rnd() * 0.03})`; c.fillRect(q * 128, 70 + r * 197, 128, 197); }
    // banda negra inferior (rollo) con filo de marca y tope superior negro
    c.fillStyle = '#15161c'; c.fillRect(0, 880, W, H - 880); c.fillRect(0, 0, W, 64);
    const bl = c.createLinearGradient(0, 0, W, 0); bl.addColorStop(0, '#8b5cf6'); bl.addColorStop(1, '#ff2d78');
    c.fillStyle = bl; c.fillRect(0, 872, W, 8); c.fillRect(0, 64, W, 4);
    // suciedad / quemado hacia las toberas
    const sg = c.createLinearGradient(0, 700, 0, H); sg.addColorStop(0, 'rgba(20,18,26,0)'); sg.addColorStop(1, 'rgba(20,18,26,0.35)'); c.fillStyle = sg; c.fillRect(0, 700, W, H - 700);
    // costuras (color) + remaches
    c.strokeStyle = 'rgba(120,124,140,0.7)'; c.lineWidth = 2;
    for (const y of [270, 470, 670]) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let q = 0; q < 8; q++) { c.beginPath(); c.moveTo(q * 128, 68); c.lineTo(q * 128, 880); c.stroke(); }
    c.fillStyle = 'rgba(110,114,128,0.9)';
    for (const y of [270, 470, 670]) for (let x = 6; x < W; x += 28) { c.beginPath(); c.arc(x, y - 7, 2.2, 0, TAU); c.arc(x, y + 7, 2.2, 0, TAU); c.fill(); }

    // altura → normales (surcos en las costuras, remaches en relieve)
    const hc = document.createElement('canvas'); hc.width = W; hc.height = H; const h = hc.getContext('2d')!;
    h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
    h.strokeStyle = '#404040'; h.lineWidth = 4;
    for (const y of [270, 470, 670, 68, 880]) { h.beginPath(); h.moveTo(0, y); h.lineTo(W, y); h.stroke(); }
    for (let q = 0; q < 8; q++) { h.beginPath(); h.moveTo(q * 128, 68); h.lineTo(q * 128, 880); h.stroke(); }
    h.fillStyle = '#d0d0d0';
    for (const y of [270, 470, 670]) for (let x = 6; x < W; x += 28) { h.beginPath(); h.arc(x, y - 7, 2.6, 0, TAU); h.arc(x, y + 7, 2.6, 0, TAU); h.fill(); }
    const src = h.getImageData(0, 0, W, H).data; const out = h.createImageData(W, H);
    const at = (x: number, y: number) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
        const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
        const nx = -dx * 2.2, ny = dy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz); const i = (y * W + x) * 4;
        out.data[i] = (nx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; out.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
    }
    h.putImageData(out, 0, 0);
    const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = THREE.RepeatWrapping;
    const normal = new THREE.CanvasTexture(hc); normal.anisotropy = 8; normal.wrapS = THREE.RepeatWrapping;
    return { map, normal };
}

/** Calcomanía: isotipo del cohete + wordmark. Se redibuja cuando carga la imagen y las fuentes. */
function decalTexture() {
    const W = 512, H = 800;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const img = new Image(); img.src = '/creapp-rocket-mark.png';
    const draw = () => {
        c.clearRect(0, 0, W, H);
        if (img.complete && img.naturalWidth) { const ih = 470, iw = ih * (img.naturalWidth / img.naturalHeight); c.drawImage(img, (W - iw) / 2, 40, iw, ih); }
        const grad = c.createLinearGradient(40, 0, W - 40, 0); grad.addColorStop(0, '#8b5cf6'); grad.addColorStop(1, '#ff2d78');
        c.fillStyle = grad; c.font = '800 112px Montserrat, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        (c as unknown as { letterSpacing: string }).letterSpacing = '4px';
        c.fillText('CREAPP', W / 2, 660);
        c.fillStyle = '#15161c'; c.font = '600 30px "Geist Mono", ui-monospace, monospace'; (c as unknown as { letterSpacing: string }).letterSpacing = '9px';
        c.fillText('SOFTWARE LAB', W / 2, 722);
        tex.needsUpdate = true;
    };
    draw(); img.onload = draw; document.fonts?.ready.then(draw);
    return tex;
}

/* ───────── ensamblado del modelo ───────── */

export function buildRocket(opts: { legs?: boolean } = {}): RocketModel {
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T): T => { disposables.push(x); return x; };
    const std = (o: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(o));
    const phys = (o: THREE.MeshPhysicalMaterialParameters) => track(new THREE.MeshPhysicalMaterial(o));
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => { const o = new THREE.Mesh(track(g), m); o.castShadow = shadow; o.receiveShadow = true; return o; };

    const { map, normal } = paintMaps(); track(map); track(normal);
    const decalTex = track(decalTexture());
    const paint = phys({ map, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9), color: 0xffffff, metalness: 0.12, roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.35 });
    const black = phys({ color: 0x15161c, metalness: 0.35, roughness: 0.4, clearcoat: 0.4 });
    const chrome = std({ color: 0xc4c9d4, metalness: 0.95, roughness: 0.2 });
    const steel = std({ color: 0x4a4d5a, metalness: 0.85, roughness: 0.38 });
    const copper = std({ color: 0xa8713c, metalness: 0.92, roughness: 0.34, side: THREE.DoubleSide });
    const brandRing = std({ color: 0x1a0c2e, emissive: VIOLET, emissiveIntensity: 1.5, metalness: 0.3, roughness: 0.4 });
    const hot = std({ color: 0x2a1030, emissive: MAGENTA, emissiveIntensity: 1.1, roughness: 0.4 });
    const cyan = std({ color: 0x06161c, emissive: CYAN, emissiveIntensity: 1.2 });
    const decalMat = track(new THREE.MeshStandardMaterial({ map: decalTex, transparent: true, roughness: 0.42, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));

    const group = new THREE.Group(); group.scale.copy(ROCKET_SCALE);
    const parts: RocketPart[] = [];
    const part = (obj: THREE.Object3D, from: [number, number, number], delay: number, flash?: THREE.MeshStandardMaterial) => { group.add(obj); parts.push({ obj, from, delay, flash }); return obj; };
    const ring = (r: number, t: number, m: THREE.Material, y: number) => { const o = mesh(new THREE.TorusGeometry(r, t, 10, 72), m, false); o.rotation.x = Math.PI / 2; o.position.y = y; return o; };

    // ── fuselaje pintado ──
    const core = new THREE.Group();
    const hull = mesh(new THREE.CylinderGeometry(R, R, 1.8, 96, 1, true), paint); hull.position.y = -0.05; core.add(hull);
    core.add(ring(R + 0.006, 0.014, steel, 0.55)); core.add(ring(R + 0.006, 0.014, steel, -0.35));
    // cable tray y anclajes
    const tray = mesh(new THREE.BoxGeometry(0.035, 1.55, 0.05), steel); tray.position.set(Math.sin(2.35) * (R + 0.02), -0.05, Math.cos(2.35) * (R + 0.02)); tray.rotation.y = 2.35; core.add(tray);
    for (let i = 0; i < 6; i++) { const cl = mesh(new THREE.BoxGeometry(0.06, 0.03, 0.06), chrome, false); cl.position.set(Math.sin(2.35) * (R + 0.03), -0.7 + i * 0.28, Math.cos(2.35) * (R + 0.03)); cl.rotation.y = 2.35; core.add(cl); }
    part(core, [0, -1.9, 0], 0);

    // ── calcomanía de marca (ambos lados) ──
    const decals = new THREE.Group();
    for (const base of [0, Math.PI]) {
        const arc = 1.08;
        const d = new THREE.Mesh(track(new THREE.CylinderGeometry(R + 0.005, R + 0.005, 0.86, 48, 1, true, base - arc / 2, arc)), decalMat);
        d.position.y = 0.14; d.renderOrder = 2; decals.add(d);
    }
    part(decals, [0, 0.2, 3.4], 0.78);

    // ── interetapa negra + anillos + banda de marca ──
    const inter = new THREE.Group();
    inter.add(mesh(new THREE.CylinderGeometry(R - 0.04, R, 0.17, 72, 1, false), black));
    inter.children[0].position.y = 0.935;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const rib = mesh(new THREE.BoxGeometry(0.03, 0.15, 0.03), steel, false); rib.position.set(Math.cos(a) * (R - 0.01), 0.935, Math.sin(a) * (R - 0.01)); inter.add(rib); }
    inter.add(ring(R + 0.004, 0.02, chrome, 0.85)); inter.add(ring(R - 0.036, 0.02, chrome, 1.02));
    inter.add(ring(R + 0.012, 0.022, brandRing, 0.86));
    part(inter, [0, 3.6, 0], 0.5, brandRing);

    // ── ojiva tangente + torre de escape + pods RCS ──
    const nose = new THREE.Group();
    const prof: THREE.Vector2[] = []; const N = 36;
    for (let i = 0; i <= N; i++) { const t = i / N; prof.push(new THREE.Vector2(Math.max(0.0005, (R - 0.06) * Math.pow(1 - t * t, 0.78)), 1.02 + 1.08 * t)); }
    nose.add(mesh(new THREE.LatheGeometry(prof, 96), paint));
    nose.add(ring(R - 0.058, 0.012, steel, 1.03));
    const tower = mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 14), chrome); tower.position.y = 2.34; nose.add(tower);
    const motor = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 20), black); motor.position.y = 2.2; nose.add(motor);
    const tip = mesh(new THREE.SphereGeometry(0.026, 14, 10), hot); tip.position.y = 2.6; nose.add(tip);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        const pod = mesh(new THREE.BoxGeometry(0.07, 0.1, 0.06), steel); pod.position.set(Math.cos(a) * (R - 0.02), 1.12, Math.sin(a) * (R - 0.02)); pod.rotation.y = -a + Math.PI / 2; nose.add(pod);
        const dot = mesh(new THREE.SphereGeometry(0.014, 8, 6), cyan, false); dot.position.set(Math.cos(a) * (R + 0.012), 1.12, Math.sin(a) * (R + 0.012)); nose.add(dot);
    }
    part(nose, [0.4, 4.8, 0.2], 0.22);

    // ── aletas de cola (4) con filo luminoso ──
    const fs = new THREE.Shape(); fs.moveTo(0, 0.5); fs.lineTo(0.5, -0.22); fs.lineTo(0.66, -0.66); fs.lineTo(0, -0.66); fs.closePath();
    const finGeo = track(new THREE.ExtrudeGeometry(fs, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 })); finGeo.translate(0, 0, -0.025);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        const fin = new THREE.Group();
        const body = new THREE.Mesh(finGeo, black); body.castShadow = true; fin.add(body);
        const dx = 0.5, dy = -0.72, len = Math.hypot(dx, dy);
        const edge = mesh(new THREE.CylinderGeometry(0.011, 0.011, len, 8), hot, false);
        edge.position.set(dx / 2, 0.5 + dy / 2, 0.03); edge.rotation.z = -Math.atan2(dx, dy) + Math.PI; fin.add(edge);
        fin.position.set(Math.cos(a) * (R - 0.04), -0.3, -Math.sin(a) * (R - 0.04)); fin.rotation.y = a;
        part(fin, [Math.cos(a) * 3.4, -0.3, -Math.sin(a) * 3.4], 0.34 + i * 0.07);
    }

    // ── cluster de motores: placa térmica + 5 toberas de cobre + tuberías ──
    const engines = new THREE.Group();
    const plate = mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.02, 0.08, 64), steel); plate.position.y = -0.99; engines.add(plate);
    engines.add(ring(R - 0.02, 0.03, black, -1.03));
    const bell: THREE.Vector2[] = [[0.085, 0], [0.082, -0.05], [0.096, -0.16], [0.125, -0.32], [0.158, -0.48], [0.178, -0.6]].map(([x, y]) => new THREE.Vector2(x, y));
    const bellGeo = track(new THREE.LatheGeometry(bell, 40));
    const spots: Array<[number, number]> = [[0, 0], [0.29, 0], [-0.29, 0], [0, 0.29], [0, -0.29]];
    spots.forEach(([x, z]) => {
        const b = new THREE.Mesh(bellGeo, copper); b.castShadow = true; b.position.set(x, -1.03, z); engines.add(b);
        const rim = ring(0.18, 0.012, chrome, -1.63); rim.position.x = x; rim.position.z = z; engines.add(rim);
        const throat = mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 20), steel); throat.position.set(x, -1.0, z); engines.add(throat);
    });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; const pipe = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), chrome, false); pipe.position.set(Math.cos(a) * 0.42, -1.2, Math.sin(a) * 0.42); engines.add(pipe); }
    part(engines, [0, -4.4, 0], 0.62);

    // ── patas de aterrizaje (solo cierre) ──
    const legs: RocketLeg[] = []; const legPivotY = -0.78, legLen = 1.32;
    if (opts.legs) {
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU + Math.PI / 4;
            const pivot = new THREE.Group(); pivot.rotation.y = -a; pivot.position.set(0, legPivotY, 0); group.add(pivot);
            const hinge = new THREE.Group(); hinge.position.x = R - 0.02; pivot.add(hinge);
            const strut = mesh(new THREE.CylinderGeometry(0.045, 0.06, legLen, 14), chrome); strut.position.y = -legLen / 2; hinge.add(strut);
            const piston = mesh(new THREE.CylinderGeometry(0.028, 0.028, legLen * 0.55, 10), steel, false); piston.position.set(-0.07, -legLen * 0.3, 0); piston.rotation.z = 0.2; hinge.add(piston);
            const foot = mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.06, 24), black); foot.position.y = -legLen - 0.02; hinge.add(foot);
            legs.push({ hinge, foot });
        }
    }

    return { group, parts, legs, flameY: -1.62, legPivotY, legLen, brandRing, dispose: () => disposables.forEach((d) => d.dispose()) };
}
