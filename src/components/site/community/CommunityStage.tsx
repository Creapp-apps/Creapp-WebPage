// CommunityStage — "La redacción que nunca cierra". Canvas 2D cuyo estado es FUNCIÓN PURA del progreso p (0..1) + el tiempo.
// Protagonistas: un equipo de agentes (ESTRATEGA · PRODUCTOR · PUBLICADOR · COMUNIDAD); la persona solo APRUEBA.
// Un teléfono vertical al medio: la pieza se fabrica, se aprueba con un toque, se publica y se conversa. Marca GENÉRICA, sin nombre.
//   0.00–0.16  Estrategia: el estratega propone el gancho y se tipea en el teléfono
//   0.16–0.40  Producción: el gancho se vuelve el título; se arma el reel capa por capa y se multiplica en reel, carrusel e historia
//   0.40–0.56  Tu OK: todo queda en revisión; un toque aprueba (el único gesto humano)
//   0.56–0.78  Publicación: las piezas caen en el calendario del mes y los días pasan: el portal en vivo, día tras día
//   0.78–1.00  Comunidad: el agente responde en tu tono y deriva a una persona lo que lo requiere; reporte mensual
// Objeto puente: el gancho del paso 1 es el título de la pieza, lo que se aprueba y lo que alguien comenta.
// Datos 100% de ejemplo (nota en pantalla). Sin cifras de alcance ni métricas de resultado. Canvas 2D: sin otro contexto WebGL.

import React, { useEffect, useRef } from 'react';

const MAG = '#ff2d78', VIO = '#a78bfa', CY = '#00f0ff';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;
const pad2 = (n: number) => String(n).padStart(2, '0');
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const font = (px: number, w = 500) => `${w} ${px}px "Geist Mono", ui-monospace, SFMono-Regular, monospace`;
function wrap(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
    const out: string[] = []; let line = '';
    for (const w of text.split(' ')) {
        const t = line ? `${line} ${w}` : w;
        if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
    return out;
}

const REAL_PHONE = true;
const HOOK = 'El error más común de tu rubro, explicado en 20 segundos.';
const KIND = [CY, VIO, MAG];                       // reel · carrusel · historia
const KIND_N = ['REEL', 'CARRUSEL', 'HISTORIA'];
const PIECES = [{ d: 2, k: 0 }, { d: 4, k: 1 }, { d: 5, k: 2 }, { d: 8, k: 0 }, { d: 10, k: 1 }, { d: 12, k: 2 }, { d: 15, k: 0 }, { d: 17, k: 1 }, { d: 19, k: 2 }, { d: 22, k: 0 }, { d: 24, k: 1 }, { d: 26, k: 2 }, { d: 29, k: 0 }];
const ROSTER = [
    { n: 'ESTRATEGA', col: CY, t: 'Define el tema y el gancho', a: 0, b: 0.16 },
    { n: 'PRODUCTOR', col: VIO, t: 'Arma reel, carrusel e historia', a: 0.16, b: 0.4 },
    { n: 'VOS', col: '#ffffff', t: 'Aprobás con un toque', a: 0.4, b: 0.56 },
    { n: 'PUBLICADOR', col: CY, t: 'Programa y publica a su hora', a: 0.56, b: 0.78 },
    { n: 'COMUNIDAD', col: MAG, t: 'Responde en tu tono', a: 0.78, b: 1.01 },
];
const STATUS = ['Planificando', 'Produciendo', 'En revisión', 'Publicando', 'En vivo'];
const SPARK = [0.18, 0.22, 0.2, 0.3, 0.34, 0.33, 0.44, 0.5, 0.48, 0.6, 0.66, 0.72, 0.8];

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
    c.beginPath(); c.moveTo(x, y + s * 0.35);
    c.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.55, y - s * 1.05, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s, y - s * 0.4, x, y + s * 0.35); c.closePath();
}

function drawScene(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean, narrow: boolean) {
    const x0 = narrow ? W * 0.05 : W * 0.03;
    const today = p < 0.62 ? 1 : Math.min(30, Math.max(1, Math.round(lerp(1, 30, sstep(0.62, 0.9, p)))));
    const published = p >= 0.62 ? PIECES.filter((q) => q.d <= today).length : 0;
    const planned = Math.round(PIECES.length * sstep(0.54, 0.6, p));
    const replies = p >= 0.88 ? 1 : 0;
    const sIdx = p < 0.16 ? 0 : p < 0.4 ? 1 : p < 0.56 ? 2 : p < 0.78 ? 3 : 4;

    // ── cabecera ──
    c.textAlign = 'left';
    c.font = font(narrow ? 28 : 38, 600); c.fillStyle = '#fff';
    c.fillText(`DÍA ${pad2(today)}`, x0, narrow ? 36 : 50);
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = font(9);
    c.fillText('DE TU CAMPAÑA · EJEMPLO', x0, narrow ? 50 : 66);
    const stat = (label: string, value: string, x: number, y: number, a: number, col = '#fff') => {
        if (a <= 0) return;
        c.globalAlpha = a; c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(10); c.fillText(label, x, y);
        c.fillStyle = col; c.font = font(narrow ? 16 : 20, 600); c.fillText(value, x, y + (narrow ? 19 : 22));
        c.globalAlpha = 1;
    };
    const sx0 = narrow ? x0 + 118 : x0 + 220, sy0 = narrow ? 22 : 30, sg = narrow ? 72 : 150;
    stat('PIEZAS', String(planned), sx0, sy0, sstep(0.54, 0.6, p));
    stat('PUBLICADAS', String(published), sx0 + sg, sy0, sstep(0.62, 0.68, p), CY);
    if (!narrow) stat('RESPUESTAS', String(replies), sx0 + sg * 2, sy0, sstep(0.86, 0.9, p), MAG);
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = font(9); c.fillText('ESTADO', W - x0, narrow ? 22 : 30);
    c.fillStyle = sIdx === 4 ? CY : 'rgba(255,255,255,0.62)'; c.font = font(narrow ? 12 : 14, 600);
    c.fillText(STATUS[sIdx], W - x0, narrow ? 38 : 49);
    c.textAlign = 'left';

    // ── geometría ──
    const pw = narrow ? 118 : 190, ph = Math.round((pw * 16) / 9), top0 = narrow ? 84 : 104;
    const cx = W / 2, px = cx - pw / 2;
    const fl = still ? 0 : Math.sin(t * 1.2) * 3;
    const rp = narrow ? { x: x0, y: top0 + ph + 18, w: W - x0 * 2 } : { x: px + pw + 60, y: top0, w: W - (px + pw + 60) - x0 };
    const lp = narrow ? rp : { x: x0, y: top0 + 150, w: px - 60 - x0 };

    // ── roster de agentes (izquierda; en celular el titular de la esquina lo cuenta) ──
    if (!narrow) {
        const ra = sstep(0, 0.05, p);
        ROSTER.forEach((r, i) => {
            const y = top0 + 10 + i * 27, active = p >= r.a && p < r.b, done = p >= r.b;
            const pulse = 0.55 + 0.45 * Math.sin(t * 3 + i);
            c.globalAlpha = ra * (active ? 1 : done ? 0.6 : 0.35);
            c.fillStyle = r.col; c.beginPath(); c.arc(x0 + 5, y - 3, active ? 3.4 + pulse * 0.8 : 2.6, 0, TAU); c.fill();
            if (active) { c.strokeStyle = rgba(r.col === '#ffffff' ? CY : r.col, 0.5 * pulse); c.lineWidth = 1; c.beginPath(); c.arc(x0 + 5, y - 3, 6 + pulse * 4, 0, TAU); c.stroke(); }
            c.fillStyle = '#fff'; c.font = font(10.5, 700); c.fillText(r.n, x0 + 20, y);
            c.fillStyle = active ? '#fff' : 'rgba(255,255,255,0.6)'; c.font = font(10.5, 400); c.fillText(r.t, x0 + 112, y);
            if (done) { c.strokeStyle = CY; c.lineWidth = 1.6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x0 + lp.w - 14, y - 4); c.lineTo(x0 + lp.w - 11, y - 1); c.lineTo(x0 + lp.w - 5, y - 8); c.stroke(); }
            c.globalAlpha = 1;
        });
    }

    // ── el teléfono ── (con REAL_PHONE lo pone el componente 21st mg-dev-phone-feed, detrás de este canvas)
    if (!REAL_PHONE) {
    c.save(); c.translate(0, fl);
    c.fillStyle = 'rgba(8,6,18,0.88)'; c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 1.2;
    c.beginPath(); c.roundRect(px, top0, pw, ph, narrow ? 16 : 22); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.roundRect(cx - 18, top0 + 7, 36, 6, 3); c.fill();
    const sx = px + 7, sy = top0 + 20, sw = pw - 14, sh = ph - 34;
    c.save(); c.beginPath(); c.roundRect(sx, sy, sw, sh, narrow ? 10 : 14); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.04)'; c.fillRect(sx, sy, sw, sh);

    // producción: capas
    const bgA = sstep(0.17, 0.23, p);
    if (bgA > 0) {
        const g = c.createLinearGradient(sx, sy, sx + sw, sy + sh);
        g.addColorStop(0, `rgba(0,240,255,${0.34 * bgA})`); g.addColorStop(1, `rgba(255,45,120,${0.3 * bgA})`);
        c.fillStyle = g; c.fillRect(sx, sy, sw, sh);
    }
    const gA = sstep(0.24, 0.32, p);
    if (gA > 0) {
        const gx = cx, gy = sy + sh * (narrow ? 0.7 : 0.56), rr = sw * (narrow ? 0.15 : 0.2);
        c.globalAlpha = gA; c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(gx, gy, rr, 0, TAU); c.stroke();
        c.strokeStyle = '#fff'; c.lineCap = 'round'; c.beginPath(); c.arc(gx, gy, rr, -Math.PI / 2, -Math.PI / 2 + TAU * 0.74 * easeOut(gA)); c.stroke();
        [0.5, 0.8, 0.62].forEach((hh, i) => { const bh = rr * 0.9 * hh * easeOut(gA); c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(gx - rr * 0.5 + i * rr * 0.38, gy + rr * 0.3 - bh, rr * 0.2, bh); });
        c.globalAlpha = 1;
    }
    const subA = sstep(0.3, 0.38, p);
    [0.34, 0.24, 0.4].forEach((wf, i) => {
        const k = clamp(subA * 3 - i); if (k <= 0) return;
        const bw = sw * wf, bx = sx + sw * (0.12 + [0, 0.36, 0.64][i] * 0.7), by = sy + sh * 0.86, s = easeBack(k);
        c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.roundRect(bx + bw * (1 - s) / 2, by + 4 * (1 - s), Math.max(1, bw * s), 8, 4); c.fill();
    });
    // el gancho: se tipea y después es el título de la pieza
    const e = sstep(0.15, 0.24, p);
    c.font = font(lerp(narrow ? 9 : 11, narrow ? 9.5 : 12.5, e), 600);
    const hookShown = HOOK.slice(0, Math.floor(HOOK.length * sstep(0.02, 0.14, p)));
    if (hookShown) {
        const lines = wrap(c, hookShown, sw - 22);
        const ty = lerp(sy + sh * 0.42, sy + 50, e);
        c.fillStyle = '#fff';
        lines.forEach((ln, i) => c.fillText(ln, sx + 11, ty + i * (narrow ? 13 : 17)));
        if (p < 0.16 && Math.floor((still ? 0 : t) * 2.4) % 2 === 0 && lines.length) { const lw = c.measureText(lines[lines.length - 1]).width; c.fillStyle = CY; c.fillRect(sx + 11 + lw + 2, ty + (lines.length - 1) * (narrow ? 13 : 17) - 11, 2, 13); }
    }
    c.font = font(8.5, 700);
    if (p < 0.16) { c.fillStyle = CY; c.globalAlpha = sstep(0, 0.03, p); c.fillText('GANCHO · ESTRATEGA', sx + 11, sy + 14); c.globalAlpha = 1; }
    else { c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillText(KIND_N[0], sx + 11, sy + 14); }
    // revisión / aprobación
    const rv = sstep(0.4, 0.44, p) * (1 - sstep(0.6, 0.64, p));
    if (rv > 0) {
        const ap = sstep(0.5, 0.52, p);
        c.fillStyle = `rgba(5,7,15,${0.38 * rv})`; c.fillRect(sx, sy, sw, sh);
        c.globalAlpha = rv; c.textAlign = 'center'; c.font = font(narrow ? 9.5 : 11.5, 700);
        c.fillStyle = ap > 0.5 ? CY : '#fff'; c.fillText(ap > 0.5 ? 'APROBADO' : 'EN REVISIÓN', cx, sy + sh * 0.5);
        if (ap > 0.5) { c.strokeStyle = CY; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(cx - 8, sy + sh * 0.5 + 16); c.lineTo(cx - 2, sy + sh * 0.5 + 22); c.lineTo(cx + 10, sy + sh * 0.5 + 9); c.stroke(); }
        c.textAlign = 'left'; c.globalAlpha = 1;
    }
    // publicada: barra tipo historia + corazón
    if (p > 0.62) {
        const prog = still ? 0.5 : (t * 0.22) % 1;
        c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(sx + 6, sy + 5, sw - 12, 2); c.fillStyle = '#fff'; c.fillRect(sx + 6, sy + 5, (sw - 12) * prog, 2);
        const pb = sstep(0.62, 0.68, p);
        c.globalAlpha = pb; c.fillStyle = 'rgba(5,7,15,0.7)'; c.beginPath(); c.roundRect(sx + sw - 78, sy + 12, 70, 16, 8); c.fill();
        c.fillStyle = CY; c.font = font(8.5, 700); c.textAlign = 'center'; c.fillText('PUBLICADA', sx + sw - 43, sy + 23.5); c.textAlign = 'left'; c.globalAlpha = 1;
    }
    if (p > 0.78) {
        const hb = sstep(0.78, 0.82, p), pul = 1 + (still ? 0 : 0.1 * Math.sin(t * 4));
        c.globalAlpha = hb; c.fillStyle = MAG; heart(c, sx + sw - 16, sy + sh - 42, 7 * pul); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.arc(sx + sw - 16, sy + sh - 18, 6, 0, TAU); c.stroke(); c.globalAlpha = 1;
    }
    c.restore();
    c.restore();

    }

    // ── tres piezas: formatos que salen del teléfono ──
    const fw = narrow ? 30 : 54, fhR = Math.round((fw * 16) / 9), gapF = narrow ? 18 : 22;
    const fx = (k: number) => rp.x + (narrow ? rp.w / 2 - (3 * fw + 2 * gapF) / 2 : 12) + k * (fw + gapF);
    const fy = rp.y + (narrow ? 0 : 8);
    const calA = sstep(0.54, 0.6, p);
    const cell = { w: rp.w / 7, h: narrow ? 14 : 26 }, calY = rp.y + (narrow ? 0 : 10) + (narrow ? 22 : 40);
    const dayPos = (d: number): [number, number] => { const i = d - 1 + 2; return [rp.x + (i % 7) * cell.w + cell.w / 2, calY + Math.floor(i / 7) * cell.h + cell.h / 2]; };
    for (let k = 0; k < 3; k++) {
        const em = easeOut(sstep(0.3 + k * 0.03, 0.4 + k * 0.03, p));
        if (em <= 0) continue;
        const fly = sstep(0.56 + k * 0.03, 0.64 + k * 0.03, p);
        const tx = lerp(cx, fx(k) + fw / 2, em), ty = lerp(top0 + ph / 2, fy + fhR / 2, em);
        const [dx, dy] = dayPos(PIECES[k].d);
        const X = lerp(tx, dx, easeOut(fly)), Y = lerp(ty, dy, easeOut(fly)), sc = lerp(1, 0.2, easeOut(fly));
        const al = em * (1 - sstep(0.9, 1, fly)), col = KIND[k];
        if (al <= 0.01) continue;
        c.save(); c.translate(X, Y + (still || fly > 0 ? 0 : Math.sin(t * 1.6 + k) * 2)); c.scale(sc, sc); c.globalAlpha = al;
        c.strokeStyle = col; c.lineWidth = 1.6; c.fillStyle = rgba(col, 0.12);
        if (k === 1) { for (let s = 2; s >= 0; s--) { c.beginPath(); c.roundRect(-fw / 2 + s * 4, -fhR * 0.35 - s * 3, fw * 0.8, fhR * 0.7, 4); if (s === 0) c.fill(); c.stroke(); } }
        else { c.beginPath(); c.roundRect(-fw / 2, -fhR / 2, fw, fhR, 6); c.fill(); c.stroke(); if (k === 0) { c.beginPath(); c.moveTo(-5, -7); c.lineTo(7, 0); c.lineTo(-5, 7); c.closePath(); c.fillStyle = col; c.fill(); } else { c.beginPath(); c.arc(0, -fhR / 2 + 10, 6, 0, TAU); c.stroke(); } }
        if (fly < 0.2) { c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = font(8.5, 700); c.textAlign = 'center'; c.fillText(KIND_N[k], 0, fhR / 2 + 13); c.textAlign = 'left'; }
        c.restore();
    }

    // ── tu OK: el único gesto humano ──
    const apA = sstep(0.4, 0.44, p) * (1 - sstep(0.56, 0.6, p));
    if (apA > 0) {
        const bw = narrow ? rp.w * 0.7 : rp.w * 0.62, bh = narrow ? 26 : 34;
        const bx = rp.x + (rp.w - bw) / 2, by = rp.y + (narrow ? fhR + 36 : 168);
        const press = sstep(0.495, 0.51, p);
        c.globalAlpha = apA;
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9); c.textAlign = 'center'; c.fillText('TU OK · UN TOQUE', bx + bw / 2, by - 10);
        c.fillStyle = rgba(CY, 0.1 + 0.8 * press); c.strokeStyle = CY; c.lineWidth = 1.4;
        c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill(); c.stroke();
        c.fillStyle = press > 0.5 ? '#05070f' : CY; c.font = font(narrow ? 10 : 12, 700); c.fillText(press > 0.5 ? 'APROBADO' : 'APROBAR', bx + bw / 2, by + bh / 2 + 4.2);
        if (press > 0 && press < 1) { c.strokeStyle = rgba(CY, 0.6 * (1 - press)); c.lineWidth = 1.5; c.beginPath(); c.roundRect(bx - press * 14, by - press * 14, bw + press * 28, bh + press * 28, (bh + press * 28) / 2); c.stroke(); }
        // cursor
        const cu = easeOut(sstep(0.44, 0.49, p)), curX = lerp(bx + bw + 70, bx + bw * 0.62, cu), curY = lerp(by + bh + 50, by + bh * 0.55, cu) + (press > 0 ? press * 2 : 0);
        c.fillStyle = '#fff'; c.strokeStyle = '#05070f'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(curX, curY); c.lineTo(curX, curY + 15); c.lineTo(curX + 4, curY + 11.5); c.lineTo(curX + 8, curY + 18); c.lineTo(curX + 10.5, curY + 17); c.lineTo(curX + 6.5, curY + 10.5); c.lineTo(curX + 11.5, curY + 10.5); c.closePath(); c.fill(); c.stroke();
        c.textAlign = 'left'; c.globalAlpha = 1;
    }

    // ── el portal en vivo: calendario del mes, día tras día ──
    const calAlpha = calA * (narrow ? 1 - sstep(0.78, 0.82, p) : 1);
    if (calAlpha > 0) {
        c.globalAlpha = calAlpha;
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = font(10); c.fillText('TU PORTAL', rp.x, rp.y + (narrow ? 8 : 18));
        const live = 0.5 + 0.5 * Math.sin(t * 3);
        c.fillStyle = CY; c.beginPath(); c.arc(rp.x + rp.w - 62, rp.y + (narrow ? 5 : 15), 3 + live, 0, TAU); c.fill();
        c.fillStyle = CY; c.font = font(9.5, 700); c.textAlign = 'right'; c.fillText('EN VIVO', rp.x + rp.w, rp.y + (narrow ? 8 : 18)); c.textAlign = 'left';
        c.font = font(8.5); c.fillStyle = 'rgba(255,255,255,0.35)';
        ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach((d, i) => { c.textAlign = 'center'; c.fillText(d, rp.x + i * cell.w + cell.w / 2, calY - 5); });
        c.textAlign = 'left';
        for (let d = 1; d <= 30; d++) {
            const [dx, dy] = dayPos(d);
            c.fillStyle = d === today ? '#fff' : d < today ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.28)'; c.font = font(narrow ? 7.5 : 9, d === today ? 700 : 400); c.textAlign = 'center';
            c.fillText(String(d), dx, dy + 3 - (narrow ? 0 : 5));
            const pi = PIECES.findIndex((q) => q.d === d);
            if (pi >= 0) {
                const sh = sstep(0.54 + pi * 0.004, 0.58 + pi * 0.004, p) * (pi < 3 ? sstep(0.62 + pi * 0.03, 0.66 + pi * 0.03, p) : 1);
                if (sh > 0) {
                    const col = KIND[PIECES[pi].k], done = p >= 0.62 && d <= today, r0 = narrow ? 2.6 : 4;
                    c.fillStyle = done ? col : rgba(col, 0.25); c.strokeStyle = col; c.lineWidth = 1.2;
                    c.beginPath(); c.arc(dx, dy + (narrow ? 6 : 7), r0 * sh, 0, TAU); c.fill(); if (!done) c.stroke();
                }
            }
        }
        c.textAlign = 'left';
        // hoy
        if (p >= 0.62 && p < 0.92) { const [dx, dy] = dayPos(today), pu = 0.5 + 0.5 * Math.sin(t * 4); c.strokeStyle = rgba('#ffffff', 0.5 + 0.4 * pu); c.lineWidth = 1.2; c.beginPath(); c.roundRect(dx - cell.w / 2 + 2, dy - cell.h / 2 + 1, cell.w - 4, cell.h - 2, 4); c.stroke(); }
        c.globalAlpha = 1;
    }
    // reporte mensual
    const rpA = sstep(0.93, 0.98, p);
    if (rpA > 0 && !narrow) {
        const y = calY + 5 * cell.h + 28, w = rp.w;
        c.globalAlpha = rpA; c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9); c.fillText('REPORTE MENSUAL · TENDENCIA DE EJEMPLO', rp.x, y);
        c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 1; c.beginPath(); c.moveTo(rp.x, y + 70); c.lineTo(rp.x + w, y + 70); c.stroke();
        const n = easeOut(rpA) * (SPARK.length - 1), last = Math.floor(n);
        c.strokeStyle = CY; c.lineWidth = 1.8; c.lineJoin = 'round'; c.beginPath();
        for (let i = 0; i <= last; i++) { const X = rp.x + (i / (SPARK.length - 1)) * w, Y = y + 70 - SPARK[i] * 56; if (i === 0) c.moveTo(X, Y); else c.lineTo(X, Y); }
        c.stroke(); c.globalAlpha = 1;
    }

    // ── comunidad: el agente responde en tu tono y deriva lo delicado ──
    const cmA = sstep(0.78, 0.82, p);
    if (cmA > 0) {
        const cp = narrow ? { x: rp.x, y: rp.y, w: rp.w } : lp;
        const fs = narrow ? 9.5 : 11, lh = narrow ? 12 : 14;
        c.font = font(fs, 400);
        const bubble = (y: number, text: string, col: string | null, right: boolean, a: number) => {
            if (a <= 0) return 0;
            const bw = Math.min(cp.w * (narrow ? 0.86 : 0.88), 320), lines = wrap(c, text, bw - 18), bh = lines.length * lh + 10;
            const bx = right ? cp.x + cp.w - bw : cp.x;
            c.globalAlpha = a * cmA; c.strokeStyle = col ? rgba(col, 0.7) : 'rgba(255,255,255,0.22)'; c.fillStyle = col ? rgba(col, 0.08) : 'rgba(255,255,255,0.04)'; c.lineWidth = 1;
            c.beginPath(); c.roundRect(bx, y + (1 - a) * 8, bw, bh, 9); c.fill(); c.stroke();
            c.fillStyle = '#fff'; lines.forEach((ln, i) => c.fillText(ln, bx + 9, y + (1 - a) * 8 + 14 + i * lh));
            c.globalAlpha = 1; return bh;
        };
        const y1 = cp.y + (narrow ? 0 : 0);
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9); c.globalAlpha = cmA; c.fillText('COMUNIDAD · EN TU TONO', cp.x, y1 - 6); c.globalAlpha = 1;
        c.font = font(fs, 400);
        const h1 = bubble(y1 + 4, '¿Hacen envíos a todo el país?', null, false, sstep(0.79, 0.83, p));
        const typ = sstep(0.84, 0.85, p) * (1 - sstep(0.86, 0.87, p));
        const y2 = y1 + 4 + h1 + 8;
        if (typ > 0) { for (let i = 0; i < 3; i++) { c.fillStyle = rgba(CY, 0.4 + 0.5 * Math.max(0, Math.sin(t * 6 - i))); c.beginPath(); c.arc(cp.x + cp.w - 14 - i * 9, y2 + 8, 2.6, 0, TAU); c.fill(); } }
        const h2 = bubble(y2, 'Sí, llegamos a todo el país. Te escribimos por privado.', CY, true, sstep(0.86, 0.9, p));
        const y3 = y2 + h2 + 8;
        const h3 = bubble(y3, 'Me llegó roto y quiero mi plata.', null, false, sstep(0.9, 0.93, p));
        const tg = sstep(0.94, 0.97, p);
        if (tg > 0) {
            const ty = y3 + h3 + 6 + (1 - tg) * 6;
            c.globalAlpha = tg * cmA; c.strokeStyle = MAG; c.fillStyle = MAG; c.lineWidth = 1.4;
            c.beginPath(); c.arc(cp.x + 8, ty + 6, 3.2, 0, TAU); c.stroke(); c.beginPath(); c.arc(cp.x + 8, ty + 15, 6, Math.PI, TAU); c.stroke();
            c.font = font(fs - 0.5, 700); c.fillStyle = MAG; c.fillText('DERIVADO A UNA PERSONA', cp.x + 22, ty + 13); c.globalAlpha = 1;
        }
    }

    const na = sstep(0.02, 0.1, p);
    c.globalAlpha = 0.45 * na; c.fillStyle = '#fff'; c.font = font(10); c.textAlign = narrow ? 'center' : 'left';
    c.fillText('DATOS DE EJEMPLO · MARCA GENÉRICA · ILUSTRATIVO', narrow ? W / 2 : x0, H - 12); c.globalAlpha = 1; c.textAlign = 'left';
}

function draw(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean) {
    c.clearRect(0, 0, W, H);
    const narrow = W < 700;
    const Ws = narrow ? W * 0.92 : Math.min(W * 0.78, 1200);
    const top = narrow ? 190 : Math.max(232, H * 0.26), bottom = H - (narrow ? 96 : 108);
    const Hs = Math.max(narrow ? 540 : 300, bottom - top);
    c.save(); c.translate((W - Ws) / 2, top);
    drawScene(c, Ws, Hs, p, t, still, narrow);
    c.restore();
}

export const CommunityStage: React.FC<{ progress: { current: number; paused?: boolean }; className?: string }> = ({ progress, className }) => {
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
    return <canvas ref={ref} className={className} role="img" aria-label="Un equipo de agentes produce una pieza para una marca genérica: el estratega propone el gancho, el productor arma reel, carrusel e historia, la persona aprueba con un toque, el publicador las programa en un calendario que se ve en vivo día tras día y el agente de comunidad responde en tu tono y deriva lo delicado a una persona. Datos de ejemplo." />;
};

export default CommunityStage;
