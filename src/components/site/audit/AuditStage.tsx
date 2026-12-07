// AuditStage — "El expediente". Canvas 2D cuyo estado es FUNCIÓN PURA del progreso p (0..1) + el tiempo (idle perpetuo).
// Protagonista: la evidencia y el inspector (no un atacante, no un guardia): se examina contra un estándar y se emite un veredicto sellado.
//   0.00–0.16  Evidencia: lo que el cliente YA tiene (registros, escáneres, configuraciones, políticas) cae sobre la pila
//   0.16–0.46  Capas: un barrido recorre Aplicaciones → Infraestructura → Procesos; los controles se resuelven celda por celda
//   0.46–0.60  Hallazgos: 5 puntos quedan marcados, ubicados en su capa y con severidad
//   0.60–0.84  Plan: los hallazgos se ordenan por severidad y se van cerrando (re-test)
//   0.84–1.00  Sello: la postura sube de 41 a 92 y el sello AUDITADO cae con impacto
// Objeto puente: el hallazgo crítico se siembra como celda roja en el barrido, es el punto marcado, el primer renglón del plan y la primera casilla que cierra.
// Datos 100% de ejemplo (nota en pantalla). Canvas 2D: no suma otro contexto WebGL.

import React, { useEffect, useRef } from 'react';

const MAG = '#ff2d78', MAG2 = '#ff7ab0', VIO = '#a78bfa', CY = '#00f0ff';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mix = (h1: string, h2: string, t: number) => {
    const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
    const c = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
};
const font = (px: number, w = 500) => `${w} ${px}px "Geist Mono", ui-monospace, SFMono-Regular, monospace`;
const fitCache = new Map<string, number>();
function fit(c: CanvasRenderingContext2D, text: string, maxW: number, px: number, w = 500) {
    const key = `${text}|${Math.round(maxW)}|${px}|${w}`;
    const hit = fitCache.get(key);
    if (hit !== undefined) { c.font = font(hit, w); return; }
    let s = px; c.font = font(s, w);
    while (s > 8.5 && c.measureText(text).width > maxW) { s -= 0.5; c.font = font(s, w); }
    if (fitCache.size > 400) fitCache.clear();
    fitCache.set(key, s);
}

const N = 6;
const LAYERS = ['APLICACIONES', 'INFRAESTRUCTURA', 'PROCESOS'];
const SRC = ['REGISTROS', 'ESCÁNERES', 'CONFIGURACIONES', 'POLÍTICAS'];
const SRC_N = ['REGISTROS', 'ESCÁNERES', 'CONFIG.', 'POLÍTICAS'];
const FIND = [
    { l: 0, r: 1, c: 4, sev: 'CRÍTICO', col: MAG, t: 'Panel de administración expuesto' },
    { l: 1, r: 3, c: 1, sev: 'CRÍTICO', col: MAG, t: 'Puerto de gestión abierto a internet' },
    { l: 1, r: 4, c: 4, sev: 'ALTO', col: MAG2, t: 'Copias de seguridad sin cifrar' },
    { l: 2, r: 2, c: 2, sev: 'ALTO', col: MAG2, t: 'Accesos sin revisión periódica' },
    { l: 2, r: 5, c: 3, sev: 'MEDIO', col: VIO, t: 'Sin plan de respuesta documentado' },
];
const findAt = (l: number, r: number, c: number) => FIND.findIndex((f) => f.l === l && f.r === r && f.c === c);

function drawScene(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean, narrow: boolean) {
    const x0 = narrow ? W * 0.05 : W * 0.03;
    const status = p < 0.6 ? 'Examinando' : p < 0.9 ? 'En remediación' : 'Sellado';
    const rem = (k: number) => sstep(0.76 + k * 0.014, 0.8 + k * 0.014, p);   // cierre de cada hallazgo

    // ── cabecera ──
    const controls = Math.round(108 * sstep(0.16, 0.46, p));
    c.textAlign = 'left';
    c.font = font(narrow ? 30 : 38, 600); c.fillStyle = '#fff';
    c.fillText(String(controls), x0, narrow ? 38 : 50);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = font(9);
    c.fillText('CONTROLES REVISADOS', x0, narrow ? 52 : 66);
    const stat = (label: string, value: string, x: number, y: number, a: number, col = '#fff') => {
        if (a <= 0) return;
        c.globalAlpha = a; c.textAlign = 'left';
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(10); c.fillText(label, x, y);
        c.fillStyle = col; c.font = font(narrow ? 16 : 20, 600); c.fillText(value, x, y + (narrow ? 19 : 22));
        c.globalAlpha = 1;
    };
    const sx = narrow ? x0 + 128 : x0 + 220, sy = narrow ? 24 : 30, sg = narrow ? 76 : 150;
    const closedCrit = rem(0) > 0.5 ? (rem(1) > 0.5 ? 2 : 1) : 0;
    stat('HALLAZGOS', String(Math.round(5 * sstep(0.4, 0.5, p))), sx, sy, sstep(0.4, 0.46, p));
    stat('CRÍTICOS', String(2 - closedCrit), sx + sg, sy, sstep(0.46, 0.52, p), closedCrit === 2 ? CY : MAG);
    if (!narrow) stat('POSTURA', `${Math.round(lerp(41, 92, sstep(0.84, 0.96, p)))}`, sx + sg * 2, sy, sstep(0.82, 0.88, p), p > 0.95 ? CY : '#fff');
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = font(9); c.fillText('ESTADO', W - x0, narrow ? 24 : 30);
    c.fillStyle = p >= 0.9 ? CY : 'rgba(255,255,255,0.62)'; c.font = font(narrow ? 12 : 14, 600);
    c.fillText(status, W - x0, narrow ? 40 : 49);
    c.textAlign = 'left';

    // ── geometría de la pila (nace centrada, se corre a la izquierda cuando entra el plan) ──
    const a = narrow ? Math.min(W * 0.26, 92) : Math.min(W * 0.2, 196), b = a * 0.3;
    const sep = narrow ? b * 2.43 : b * 1.8;
    const top0 = narrow ? 104 : 132;
    const cx = narrow ? W / 2 : lerp(W / 2, W * 0.33, sstep(0.58, 0.68, p));
    const cyL = (i: number) => top0 + b + i * sep;
    const P = (i: number, u: number, v: number, rise: number): [number, number] => [cx - a + a * (u + v), cyL(i) + (1 - rise) * 36 + b * (v - u)];

    // ── evidencia que ya tenés: cae sobre la pila ──
    const chipY0 = narrow ? 84 : 96;
    c.font = font(narrow ? 8.5 : 10, 600);
    const names = narrow ? SRC_N : SRC;
    const widths = names.map((n) => c.measureText(n).width + 16);
    const gapC = narrow ? 10 : 30;
    const rowW = widths.reduce((s, w) => s + w, 0) + gapC * (names.length - 1);
    let chx = (W - rowW) / 2;
    const drop = sstep(0.07, 0.16, p);
    names.forEach((n, i) => {
        const al = sstep(i * 0.012, i * 0.012 + 0.04, p) * (1 - sstep(0.13, 0.17, p));
        const w = widths[i];
        if (al > 0) {
            const bob = Math.sin(t * 1.8 + i) * 1.5 * (1 - drop);
            const tx = lerp(chx + w / 2, cx, drop * drop), ty = lerp(chipY0, top0 + b, easeOut(drop)) + bob;
            c.globalAlpha = al; c.textAlign = 'center';
            c.fillStyle = CY; c.beginPath(); c.arc(tx - w / 2 + 4, ty - 3, 2.4, 0, TAU); c.fill();
            c.fillStyle = '#fff'; c.fillText(n, tx + 4, ty);
            if (drop > 0 && drop < 1) { c.strokeStyle = rgba(CY, 0.3); c.lineWidth = 1; c.beginPath(); c.moveTo(chx + w / 2, chipY0 + 6); c.lineTo(tx, ty + 6); c.stroke(); }
            c.globalAlpha = 1; c.textAlign = 'left';
        }
        chx += w + gapC;
    });
    if (p < 0.17) {
        c.globalAlpha = sstep(0.01, 0.06, p) * (1 - sstep(0.1, 0.15, p)); c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = font(9); c.textAlign = 'center';
        c.fillText('LO QUE YA TENÉS', W / 2, chipY0 - 16); c.globalAlpha = 1; c.textAlign = 'left';
    }

    // ── la pila de capas (de atrás hacia adelante: la de arriba se dibuja al final) ──
    const pins: [number, number][] = [];
    for (let i = 2; i >= 0; i--) {
        const rise = sstep(0.05 + (2 - i) * 0.02, 0.13 + (2 - i) * 0.02, p);
        if (rise <= 0) continue;
        const ss = 0.16 + i * 0.1, sc = clamp((p - ss) / 0.1);
        const scanning = sc > 0 && sc < 1;
        c.globalAlpha = rise;
        // losa
        const [lx, ly] = P(i, 0, 0, rise), [tx, ty] = P(i, 1, 0, rise), [rx, ry] = P(i, 1, 1, rise), [bx, by] = P(i, 0, 1, rise);
        c.beginPath(); c.moveTo(lx, ly); c.lineTo(tx, ty); c.lineTo(rx, ry); c.lineTo(bx, by); c.closePath();
        c.fillStyle = 'rgba(8,6,18,0.72)'; c.fill();
        c.strokeStyle = scanning ? rgba(MAG, 0.7) : 'rgba(255,255,255,0.2)'; c.lineWidth = scanning ? 1.4 : 1; c.stroke();
        // celdas
        for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
            const u0 = q / N + 0.018, u1 = (q + 1) / N - 0.018, v0 = r / N + 0.018, v1 = (r + 1) / N - 0.018;
            const pos = (r + q + 1) / (2 * N);
            const on = sstep(pos - 0.05, pos + 0.02, sc);
            const f = findAt(i, r, q);
            const flash = on > 0 ? Math.max(0, 1 - (sc - pos) / 0.14) * (sc < 1 ? 1 : 0) : 0;
            let fill: string;
            if (on <= 0) fill = 'rgba(255,255,255,0.07)';
            else if (f >= 0) fill = rgba(FIND[f].col, lerp(0.1, 0.88, on)).replace(/rgba\((\d+),(\d+),(\d+),/, (_m, rr, gg, bb) => { const k = rem(f); return `rgba(${Math.round(lerp(+rr, 0, k))},${Math.round(lerp(+gg, 240, k))},${Math.round(lerp(+bb, 255, k))},`; });
            else fill = rgba(CY, 0.1 + 0.26 * on + flash * 0.4);
            c.fillStyle = fill;
            const p1 = P(i, u0, v0, rise), p2 = P(i, u1, v0, rise), p3 = P(i, u1, v1, rise), p4 = P(i, u0, v1, rise);
            c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]); c.lineTo(p4[0], p4[1]); c.closePath(); c.fill();
            if (f >= 0 && on > 0.5) { const m = P(i, (q + 0.5) / N, (r + 0.5) / N, rise); pins[f] = m; }
        }
        // barrido: línea vertical que cruza la losa de izquierda a derecha (con halo concéntrico, sin filtros)
        if (scanning) {
            const k = sc * 1.0, xs = cx - a + 2 * a * k;
            const half = b * (1 - Math.abs(2 * k - 1));
            const yc = cyL(i) + (1 - rise) * 36;
            c.strokeStyle = rgba(MAG, 0.25); c.lineWidth = 9; c.beginPath(); c.moveTo(xs, yc - half); c.lineTo(xs, yc + half); c.stroke();
            c.strokeStyle = MAG; c.lineWidth = 1.6; c.beginPath(); c.moveTo(xs, yc - half); c.lineTo(xs, yc + half); c.stroke();
        }
        // rótulo de la capa
        const done = sstep(0.98, 1, sc + (p > ss + 0.1 ? 1 : 0));
        c.textAlign = narrow ? 'center' : 'right';
        c.font = font(narrow ? 9 : 11, 600);
        c.fillStyle = scanning ? '#fff' : done > 0.5 ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)';
        const lblX = narrow ? cx : cx - a - 14, lblY = narrow ? cyL(i) + b + 11 : cyL(i) + 4;
        c.fillText(`0${i + 1} ${LAYERS[i]}`, lblX, lblY + (1 - rise) * 36);
        if (done > 0.5 && !narrow) {
            const tw = c.measureText(`0${i + 1} ${LAYERS[i]}`).width, tx0 = lblX - tw - 20, ty0 = lblY + (1 - rise) * 36;
            c.strokeStyle = CY; c.lineWidth = 1.6; c.lineCap = 'round'; c.lineJoin = 'round';
            c.beginPath(); c.moveTo(tx0 - 4, ty0 - 4); c.lineTo(tx0 - 1, ty0); c.lineTo(tx0 + 5, ty0 - 8); c.stroke();
        }
        c.textAlign = 'left'; c.globalAlpha = 1;
    }

    // ── hallazgos: puntos marcados sobre su capa ──
    const pinA = sstep(0.44, 0.5, p);
    FIND.forEach((f, k) => {
        const m = pins[k]; if (!m || pinA <= 0) return;
        const open = 1 - rem(k);
        if (open <= 0.02) return;
        const ph = (t * 0.9 + k * 0.23) % 1;
        c.globalAlpha = pinA * open;
        c.strokeStyle = f.col; c.lineWidth = 1.3;
        c.beginPath(); c.arc(m[0], m[1], 5 + ph * 16, 0, TAU); c.globalAlpha = pinA * open * (1 - ph) * 0.7; c.stroke(); c.globalAlpha = pinA * open;
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(m[0], m[1]); c.lineTo(m[0], m[1] - 22); c.stroke();
        c.fillStyle = f.col; c.beginPath(); c.arc(m[0], m[1] - 29, 8.5, 0, TAU); c.fill();
        c.fillStyle = '#fff'; c.font = font(10, 700); c.textAlign = 'center'; c.fillText(String(k + 1), m[0], m[1] - 25.5); c.textAlign = 'left';
        c.globalAlpha = 1;
    });

    // ── plan priorizado (columna derecha / debajo de la pila en celular) ──
    const colX = narrow ? x0 : W * 0.64, colW = narrow ? W - x0 * 2 : W * 0.34;
    const colY = narrow ? 336 : top0;
    const rowH = narrow ? 30 : 46;
    const la = sstep(0.58, 0.64, p);
    if (la > 0) {
        c.globalAlpha = la; c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = font(10);
        c.fillText('HALLAZGOS PRIORIZADOS', colX, colY - 4);
        c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(colX, colY + 6); c.lineTo(colX + colW, colY + 6); c.stroke();
        c.globalAlpha = 1;
    }
    FIND.forEach((f, k) => {
        const ra = sstep(0.6 + k * 0.035, 0.64 + k * 0.035, p);
        if (ra <= 0) return;
        const y = colY + 30 + k * rowH + (1 - ra) * 10, closed = rem(k);
        const col = closed > 0.5 ? CY : f.col;
        // hilo desde el punto marcado hasta su renglón
        const m = pins[k];
        if (m && !narrow) {
            const th = easeOut(sstep(0.6 + k * 0.035, 0.67 + k * 0.035, p)) * (1 - sstep(0.74 + k * 0.01, 0.78 + k * 0.01, p));
            if (th > 0) {
                const x1 = m[0] + 10, y1 = m[1] - 29, x2 = colX - 8, y2 = y - 4, mx = (x1 + x2) / 2;
                c.strokeStyle = rgba(f.col, 0.45); c.lineWidth = 1; c.beginPath();
                for (let s = 0; s <= 24; s++) {
                    const u = (s / 24) * th, v = 1 - u;
                    const px = v * v * v * x1 + 3 * v * v * u * mx + 3 * v * u * u * mx + u * u * u * x2, py = v * v * v * y1 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y2;
                    if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
                }
                c.stroke();
            }
        }
        c.globalAlpha = ra; c.textAlign = 'left';
        c.fillStyle = col; c.font = font(9.5, 700); c.fillText(closed > 0.5 ? 'CERRADO' : f.sev, colX + 26, y - (narrow ? 4 : 6));
        c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = font(9); c.textAlign = 'right'; c.fillText(LAYERS[f.l], colX + colW, y - (narrow ? 4 : 6)); c.textAlign = 'left';
        c.fillStyle = closed > 0.5 ? 'rgba(255,255,255,0.55)' : '#fff'; fit(c, f.t, colW - 28, narrow ? 11.5 : 14); c.fillText(f.t, colX + 26, y + (narrow ? 9 : 12));
        // número → tilde
        const ix = colX + 8, iy = y + (narrow ? 1 : 2);
        if (closed < 0.5) { c.fillStyle = f.col; c.beginPath(); c.arc(ix, iy, 8, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = font(9.5, 700); c.textAlign = 'center'; c.fillText(String(k + 1), ix, iy + 3.4); c.textAlign = 'left'; }
        else { c.strokeStyle = CY; c.lineWidth = 1.8; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(ix - 4.5, iy); c.lineTo(ix - 1.2, iy + 3.4); c.lineTo(ix + 4.8, iy - 3.8); c.stroke(); }
        c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 1; c.beginPath(); c.moveTo(colX, y + (narrow ? 15 : 22)); c.lineTo(colX + colW, y + (narrow ? 15 : 22)); c.stroke();
        c.globalAlpha = 1;
    });

    // ── postura + sello ──
    const ga = sstep(0.8, 0.86, p);
    if (ga > 0 && !narrow) {
        const gx = colX + 64, gy = colY + 30 + 5 * rowH + 78, R = 54;
        const v = lerp(0.41, 0.92, sstep(0.84, 0.96, p)), gc = mix(MAG, CY, sstep(0.84, 0.96, p));
        c.globalAlpha = ga; c.lineCap = 'round';
        c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 8; c.beginPath(); c.arc(gx, gy, R, Math.PI, TAU); c.stroke();
        c.strokeStyle = rgba(CY, 0.0);
        c.lineWidth = 18; c.strokeStyle = gc.replace('rgb', 'rgba').replace(')', ',0.28)'); c.beginPath(); c.arc(gx, gy, R, Math.PI, Math.PI + Math.PI * v); c.stroke();
        c.lineWidth = 8; c.strokeStyle = gc; c.beginPath(); c.arc(gx, gy, R, Math.PI, Math.PI + Math.PI * v); c.stroke();
        c.fillStyle = '#fff'; c.font = font(26, 600); c.textAlign = 'center'; c.fillText(String(Math.round(v * 100)), gx, gy - 4);
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9); c.fillText('POSTURA / 100', gx, gy + 18);
        c.textAlign = 'left'; c.globalAlpha = 1;
    }
    const su = clamp((p - 0.9) / 0.06);
    if (su > 0) {
        const sxp = narrow ? W * 0.76 : colX + colW * 0.78, syp = narrow ? cyL(1) : colY + 30 + 5 * rowH + 74;
        const s = (1 + 1.8 * (1 - easeOut(su))) * (1 + (su >= 1 ? 0.015 * Math.sin(t * 2.4) : 0));
        const rot = lerp(-26, -8, easeOut(su)) * Math.PI / 180;
        c.save(); c.translate(sxp, syp); c.rotate(rot); c.scale(s, s); c.globalAlpha = sstep(0, 0.2, su);
        const w = narrow ? 128 : 160, h = narrow ? 46 : 58;
        c.lineWidth = 5; c.strokeStyle = rgba(CY, 0.22); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 6); c.stroke();
        c.lineWidth = 2; c.strokeStyle = CY; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 6); c.stroke();
        c.fillStyle = CY; c.font = font(narrow ? 16 : 21, 800); c.textAlign = 'center'; c.fillText('AUDITADO', 0, narrow ? 0 : 1);
        c.font = font(narrow ? 7.5 : 9, 600); c.fillText('RE-TEST CERRADO', 0, narrow ? 13 : 17);
        c.restore();
        if (su > 0.55 && su < 1) { const k = (su - 0.55) / 0.45; c.strokeStyle = rgba(CY, 0.5 * (1 - k)); c.lineWidth = 1.5; c.beginPath(); c.arc(sxp, syp, 40 + k * 90, 0, TAU); c.stroke(); }
        c.globalAlpha = 1; c.textAlign = 'left';
    }

    const na = sstep(0.02, 0.1, p);
    c.globalAlpha = 0.45 * na; c.fillStyle = '#fff'; c.font = font(10); c.textAlign = narrow ? 'center' : 'left';
    c.fillText('DATOS DE EJEMPLO · ILUSTRATIVO', narrow ? W / 2 : x0, H - 12); c.globalAlpha = 1; c.textAlign = 'left';
    void still;
}

function draw(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean) {
    c.clearRect(0, 0, W, H);
    const narrow = W < 700;
    const dawn = sstep(0.9, 1, p);
    if (dawn > 0) {
        const rr = H * 0.85;
        c.save(); c.translate(W / 2, H); c.scale((W * 0.62) / rr, 1);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rr);
        g.addColorStop(0, `rgba(0,240,255,${0.12 * dawn})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(-rr, -rr, rr * 2, rr * 2); c.restore();
    }
    const Ws = narrow ? W * 0.92 : Math.min(W * 0.76, 1180);
    const top = narrow ? 190 : Math.max(236, H * 0.27), bottom = H - (narrow ? 104 : 112);
    const Hs = Math.max(narrow ? 520 : 300, bottom - top);
    c.save(); c.translate((W - Ws) / 2, top);
    drawScene(c, Ws, Hs, p, t, still, narrow);
    c.restore();
}

export const AuditStage: React.FC<{ progress: { current: number; paused?: boolean }; className?: string }> = ({ progress, className }) => {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const cv = ref.current; const c = cv?.getContext('2d');
        if (!cv || !c) return;
        let W = 0, H = 0, raf = 0, vis = true, shown = 0;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const resize = () => {
            const r = cv.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        const ro = new ResizeObserver(resize); ro.observe(cv);
        const t0 = performance.now();
        const loop = (now: number) => {
            raf = 0;
            if (!vis || document.hidden) return;
            if (progress.paused) { raf = requestAnimationFrame(loop); return; }
            const target = progress.current;
            shown += (target - shown) * (reduced ? 1 : 0.14);
            if (Math.abs(target - shown) < 0.0005) shown = target;
            draw(c, W, H, shown, reduced ? 3 : (now - t0) / 1000, reduced);
            raf = requestAnimationFrame(loop);
        };
        const kick = () => { if (!raf && vis && !document.hidden) raf = requestAnimationFrame(loop); };
        const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; kick(); }); io.observe(cv);
        document.addEventListener('visibilitychange', kick);
        kick();
        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', kick); };
    }, [progress]);
    return <canvas ref={ref} className={className} role="img" aria-label="Un expediente de auditoría: la evidencia que el cliente ya tiene cae sobre tres capas (aplicaciones, infraestructura y procesos); un barrido revisa los controles, cinco hallazgos quedan marcados y priorizados, se cierran uno a uno y el expediente queda sellado. Datos de ejemplo." />;
};

export default AuditStage;
