// SocStage — "Una noche en el SOC". Canvas 2D cuyo estado es FUNCIÓN PURA del progreso de scroll p (0..1) + el
// tiempo (idle perpetuo: torrente de logs, barrido, latidos). Reversible y sin timers.
// Protagonistas: agentes autónomos (VIGÍA · ANALISTA · RESPUESTA) que hacen guardia mientras el equipo humano duerme.
//   0.00–0.20  Torrente: logs a velocidad ilegible, el reloj corre desde las 23:40
//   0.20–0.38  Ruido: el 94% se apaga y se tacha
//   0.38–0.58  Correlación: 4 líneas de un mismo origen se marcan y se funden en un incidente (hora 03:12)
//   0.58–0.82  Respuesta: los agentes actúan, una acción por vez; los eventos pasan de magenta a cian
//   0.82–1.00  Amanecer: el reloj llega a 08:00, la consola se condensa y el equipo despierta con todo al día
// Objeto puente: la hora 03:12 de la última línea es la hora del incidente y es el reloj que llega a las 08:00.
// Datos 100% de ejemplo (nota en pantalla). Sin cifras de tiempo de respuesta. Canvas 2D: sin otro contexto WebGL.

import React, { useEffect, useRef } from 'react';

const MAG = '#ff2d78', VIO = '#a78bfa', CY = '#00f0ff';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

const font = (px: number, w = 500) => `${w} ${px}px "Geist Mono", ui-monospace, SFMono-Regular, monospace`;
const fitCache = new Map<string, number>();
function fit(c: CanvasRenderingContext2D, text: string, maxW: number, px: number, w = 500) {
    const key = `${text}|${Math.round(maxW)}|${px}|${w}`;
    const hit = fitCache.get(key);
    if (hit !== undefined) { c.font = font(hit, w); return; }
    let s = px; c.font = font(s, w);
    while (s > 8.5 && c.measureText(text).width > maxW) { s -= 0.5; c.font = font(s, w); }
    if (fitCache.size > 600) fitCache.clear();
    fitCache.set(key, s);
}
const pad2 = (n: number) => String(n).padStart(2, '0');
const hms = (sec: number) => { const s = ((Math.floor(sec) % 86400) + 86400) % 86400; return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`; };
const hash = (i: number) => { let x = Math.imul(i + 1, 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; };

const NOISE: [string, string][] = [
    ['auth', 'Inicio de sesión correcto'], ['firewall', 'Conexión permitida 443'], ['sistema', 'Servicio reiniciado'],
    ['red', 'Tráfico saliente normal'], ['datos', 'Consulta lenta 1,2 s'], ['firewall', 'Paquete descartado'],
    ['auth', 'Sesión cerrada'], ['sistema', 'Actualización programada'], ['app', 'Solicitud 200 /api/estado'], ['copias', 'Copia completada'],
];
const IP = '185.220.101.47';
const INC = [
    { ts: '03:02:11', src: 'auth', msg: 'Login fallido · admin' },
    { ts: '03:05:20', src: 'auth', msg: 'Login fallido · soporte' },
    { ts: '03:08:47', src: 'auth', msg: 'Login fallido · root' },
    { ts: '03:12:05', src: 'auth', msg: 'Login desde lugar desconocido' },
];
const ACTS = [
    { who: 'VIGÍA', col: CY, text: 'Rastreó el origen de los 4 logins' },
    { who: 'ANALISTA', col: VIO, text: 'Lo envió a triage' },
    { who: 'ANALISTA', col: VIO, text: 'Confirmó el intento de infiltración' },
    { who: 'RESPUESTA', col: MAG, text: 'Bloqueó el origen al instante' },
    { who: 'RESPUESTA', col: MAG, text: 'Dejó el reporte detallado listo' },
];

const rgba = (hex: string, a: number) => {
    const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

function drawScene(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean, narrow: boolean) {
    const x0 = narrow ? W * 0.05 : W * 0.03;
    const top = narrow ? 128 : 128, bottom = H - 34;
    const avail = bottom - top;
    const gap = 14;
    // El torrente nace centrado (100% de la atención) y se corre a la izquierda cuando entra el incidente.
    const panW = W * 0.55;
    const pan = narrow ? { x: x0, y: top, w: W - x0 * 2, h: avail * 0.32 } : { x: lerp((W - panW) / 2, x0, sstep(0.4, 0.52, p)), y: top, w: panW, h: avail };
    const card = narrow
        ? { x: x0, y: top + pan.h + gap, w: W - x0 * 2, h: avail * 0.68 - gap }
        : { x: W * 0.62, y: top, w: W * 0.35, h: avail };
    const lineH = narrow ? 19 : 22;
    const px = narrow ? 10 : 12;
    const dawn = sstep(0.84, 1, p);
    const f = sstep(0.3, 0.4, p);            // del torrente a la pantalla fija
    const dim = sstep(0.2, 0.34, p);         // ruido que se apaga
    const resolved = sstep(0.74, 0.82, p);   // magenta → cian

    // reloj: 23:40 → 03:12 (hasta p=.4), se queda, y 03:12 → 08:00 (amanecer)
    const clockMin = lerp(1420, 1632, sstep(0, 0.4, p)) + lerp(0, 288, dawn);
    const cm = Math.floor(clockMin) % 1440;
    const clockTxt = `${pad2(Math.floor(cm / 60))}:${pad2(cm % 60)}`;
    const hot = sstep(0.4, 0.46, p) * (1 - sstep(0.8, 0.86, p));
    c.textAlign = 'left';
    c.font = font(narrow ? 30 : 38, 600);
    c.fillStyle = dawn > 0.5 ? CY : hot > 0.3 ? MAG : '#fff';
    c.globalAlpha = hot > 0.3 && dawn < 0.5 ? 0.78 + 0.22 * Math.sin(t * 3.2) : 1;
    c.fillText(clockTxt, x0, narrow ? 40 : 50);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = font(9);
    c.fillText('HORA LOCAL · EJEMPLO', x0, narrow ? 54 : 66);

    // contadores
    const stat = (label: string, value: string, x: number, y: number, a: number, col = '#fff') => {
        if (a <= 0) return;
        c.globalAlpha = a; c.textAlign = 'left';
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(10); c.fillText(label, x, y);
        c.fillStyle = col; c.font = font(narrow ? 16 : 20, 600); c.fillText(value, x, y + (narrow ? 19 : 22));
        c.globalAlpha = 1;
    };
    const ev = Math.round(1284 * easeOut(sstep(0, 0.4, p)));
    const sx = narrow ? x0 + 120 : x0 + 190, sy = narrow ? 24 : 30, sg = narrow ? 80 : 150;
    stat('EVENTOS', ev.toLocaleString('es-AR'), sx, sy, sstep(0, 0.05, p));
    stat('RUIDO', `${Math.round(94 * sstep(0.2, 0.34, p))}%`, sx + sg, sy, sstep(0.2, 0.3, p));
    if (!narrow) stat('INCIDENTES', `${Math.round(sstep(0.5, 0.56, p))}`, sx + sg * 2, sy, sstep(0.5, 0.56, p), dawn > 0.5 ? CY : MAG);

    // equipo humano
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = font(9); c.fillText('EQUIPO', W - x0, narrow ? 24 : 30);
    const awake = sstep(0.86, 0.94, p);
    c.fillStyle = awake > 0.5 ? CY : 'rgba(255,255,255,0.62)'; c.font = font(narrow ? 12 : 14, 600);
    c.fillText(awake > 0.5 ? 'Al día' : 'Durmiendo', W - x0, narrow ? 40 : 49);

    // agentes en guardia
    const ay = narrow ? 82 : 94;
    c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9);
    const lbl = 'AGENTES EN GUARDIA'; c.fillText(lbl, x0, ay + 3);
    let axp = x0 + c.measureText(lbl).width + 16;
    const act = [1 - sstep(0.34, 0.42, p) * 0.65, 0.35 + 0.65 * sstep(0.36, 0.44, p) * (1 - sstep(0.58, 0.64, p) * 0.65), 0.35 + 0.65 * sstep(0.56, 0.62, p) * (1 - sstep(0.8, 0.86, p) * 0.65)];
    ['VIGÍA', 'ANALISTA', 'RESPUESTA'].forEach((n, i) => {
        const col = [CY, VIO, MAG][i];
        const a = dawn > 0 ? lerp(act[i], 0.9, dawn) : act[i];
        const pulse = 0.55 + 0.45 * Math.sin(t * 3 + i * 1.7);
        c.globalAlpha = a;
        c.fillStyle = col; c.beginPath(); c.arc(axp + 3, ay, 3 + pulse * 0.8, 0, TAU); c.fill();
        c.strokeStyle = rgba(col, 0.5 * pulse); c.lineWidth = 1; c.beginPath(); c.arc(axp + 3, ay, 6 + pulse * 3, 0, TAU); c.stroke();
        c.fillStyle = '#fff'; c.font = font(narrow ? 9.5 : 10.5, 600); c.fillText(n, axp + 14, ay + 3);
        axp += 14 + c.measureText(n).width + 16;
        c.globalAlpha = 1;
    });

    // ───────── panel de logs ─────────
    c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(pan.x, pan.y - 8); c.lineTo(pan.x + pan.w, pan.y - 8); c.stroke();
    c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = font(9);
    c.fillText('REGISTRO DE EVENTOS', pan.x, pan.y - 15);
    const tsW = narrow ? 56 : 66, srcW = narrow ? 50 : 66;
    const row = (y: number, ts: string, src: string, msg: string, ip: string | null, a: number, col: string | null, strike: number) => {
        if (a <= 0.01) return;
        c.globalAlpha = a; c.textAlign = 'left';
        c.font = font(px); c.fillStyle = col ? rgba(col, 0.9) : 'rgba(190,205,255,1)';
        c.fillText(ts, pan.x, y);
        c.fillStyle = col ?? 'rgba(190,205,255,1)'; c.fillText(src, pan.x + tsW, y);
        const ipW = ip ? (narrow ? 0 : 108) : 0;
        c.fillStyle = col ? '#fff' : 'rgba(255,255,255,0.85)';
        const maxW = pan.w - tsW - srcW - ipW - 6;
        fit(c, msg, maxW, px);
        const mw = c.measureText(msg).width;
        c.fillText(msg, pan.x + tsW + srcW, y);
        if (ip && !narrow) { c.font = font(px, 600); c.fillStyle = col ?? '#fff'; c.textAlign = 'right'; c.fillText(ip, pan.x + pan.w, y); c.textAlign = 'left'; }
        if (strike > 0) { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(pan.x + tsW + srcW, y - px * 0.32); c.lineTo(pan.x + tsW + srcW + mw * strike, y - px * 0.32); c.stroke(); }
        c.globalAlpha = 1;
    };

    // torrente (se desvanece al fijarse)
    if (f < 1) {
        const Sl = still ? 40 : t * 22;
        const newest = Math.floor(Sl), frac = Sl - newest;
        const rowsN = Math.floor(pan.h / lineH) + 2;
        const sec = Math.floor(clockMin) * 60;
        for (let k = 0; k < rowsN; k++) {
            const i = newest - k;
            const y = pan.y + pan.h - (k + frac) * lineH;
            if (y < pan.y + 4) continue;
            const edge = clamp((y - pan.y) / (lineH * 3));
            const h = hash(i); const n = NOISE[h % NOISE.length];
            const a = lerp(0.72, 0.17, dim) * (1 - f) * edge;
            row(y, hms(sec + (i - newest) * 3), n[0], n[1], null, a, null, dim);
        }
    }

    // pantalla fija: ruido tachado + las 4 líneas del mismo origen
    const R = Math.min(24, Math.floor(pan.h / lineH));
    const incRow = [0.16, 0.38, 0.6, 0.82].map((q) => Math.round(R * q));
    const rowY = (r: number) => pan.y + (r + 1) * lineH - 4 + (narrow ? (pan.h - R * lineH) / 2 : 0);
    if (f > 0) {
        const incSec = [10931, 11268, 11370, 11525]; // 03:02:11, 03:07:48, 03:09:30, 03:12:05
        const anchors: [number, number][] = [[0, 10800], ...incRow.map((r, j): [number, number] => [r, incSec[j]]), [R, 11560]];
        const tsAt = (r: number) => { for (let k = 0; k < anchors.length - 1; k++) { const [r0, t0] = anchors[k], [r1, t1] = anchors[k + 1]; if (r <= r1) return lerp(t0, t1, (r - r0) / Math.max(1, r1 - r0)); } return 11560; };
        for (let r = 0; r < R; r++) {
            const j = incRow.indexOf(r);
            const y = rowY(r);
            if (j < 0) {
                const h = hash(900 + r); const n = NOISE[h % NOISE.length];
                row(y, hms(tsAt(r)), n[0], n[1], null, 0.17 * f, null, 1);
            } else {
                const mark = sstep(0.36 + j * 0.03, 0.42 + j * 0.03, p);
                const col = resolved > 0.5 ? CY : MAG;
                const base = lerp(0.17, 1, mark);
                if (mark > 0) { c.fillStyle = rgba(col, 0.07 * mark * f); c.fillRect(pan.x - 6, y - px - 3, pan.w + 12, lineH); c.fillStyle = col; c.globalAlpha = mark * f; c.fillRect(pan.x - 8, y - px - 3, 2, lineH); c.globalAlpha = 1; }
                row(y, INC[j].ts, INC[j].src, INC[j].msg, IP, base * f, mark > 0.4 ? col : null, 1 - mark);
            }
        }
        // barrido idle (nada se queda quieto)
        const sw = ((t * 0.22) % 1) * pan.h;
        const gg = c.createLinearGradient(0, pan.y + sw - 26, 0, pan.y + sw + 26);
        gg.addColorStop(0, 'rgba(255,45,120,0)'); gg.addColorStop(0.5, `rgba(255,45,120,${0.07 * f * (1 - dawn)})`); gg.addColorStop(1, 'rgba(255,45,120,0)');
        c.fillStyle = gg; c.fillRect(pan.x - 6, pan.y + sw - 26, pan.w + 12, 52);
    }

    // ───────── correlación: hilos hacia el incidente ─────────
    const anchor = narrow ? { x: card.x + card.w - 2, y: card.y + 10 } : { x: card.x, y: card.y + 34 };
    const colTh = resolved > 0.5 ? CY : MAG;
    incRow.forEach((r, j) => {
        const th = easeOut(sstep(0.44 + j * 0.03, 0.55 + j * 0.03, p)) * (1 - sstep(0.62, 0.7, p));
        if (th <= 0) return;
        const x1 = pan.x + pan.w + 6, y1 = rowY(r) - px * 0.35;
        const mx = narrow ? x1 : (x1 + anchor.x) / 2;
        const bez = (u: number): [number, number] => {
            const v = 1 - u;
            const cx1 = narrow ? x1 + 10 : mx, cy1 = y1, cx2 = narrow ? anchor.x + 10 : mx, cy2 = anchor.y;
            return [v * v * v * x1 + 3 * v * v * u * cx1 + 3 * v * u * u * cx2 + u * u * u * anchor.x, v * v * v * y1 + 3 * v * v * u * cy1 + 3 * v * u * u * cy2 + u * u * u * anchor.y];
        };
        c.strokeStyle = rgba(colTh, 0.55); c.lineWidth = 1.2; c.beginPath();
        for (let s = 0; s <= 28; s++) { const [bx, by] = bez((s / 28) * th); if (s === 0) c.moveTo(bx, by); else c.lineTo(bx, by); }
        c.stroke();
        const [dx, dy] = bez(((t * 0.7 + j * 0.25) % 1) * th);
        c.fillStyle = colTh; c.beginPath(); c.arc(dx, dy, 2.6, 0, TAU); c.fill();
    });

    // ───────── incidente / consola ─────────
    const ca = sstep(0.5, 0.58, p);
    if (ca > 0) {
        const pop = 0.94 + 0.06 * easeOut(sstep(0.5, 0.6, p));
        c.save(); c.translate(card.x, card.y); c.scale(pop, pop); c.translate(-card.x, -card.y);
        c.globalAlpha = ca;
        const cc = resolved > 0.5 ? CY : MAG;
        c.fillStyle = cc; c.fillRect(card.x - 10, card.y - 8, 2, narrow ? 56 : 66);
        c.textAlign = 'left'; c.font = font(10, 700); c.fillStyle = cc;
        c.fillText(resolved > 0.5 ? 'INCIDENTE · CONTENIDO' : 'INCIDENTE · ALTO', card.x, card.y + 4);
        c.fillStyle = '#fff'; fit(c, 'Cuatro intentos de login, un solo origen.', card.w, narrow ? 15 : 22, 600);
        c.fillText('Cuatro intentos de login, un solo origen.', card.x, card.y + (narrow ? 26 : 34));
        c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = font(narrow ? 10 : 11);
        c.fillText(`${IP} · 03:12`, card.x, card.y + (narrow ? 42 : 56));
        c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 1;
        const hy = card.y + (narrow ? 52 : 70);
        c.beginPath(); c.moveTo(card.x, hy); c.lineTo(card.x + card.w, hy); c.stroke();
        c.globalAlpha = 1;
        c.restore();

        // acciones de los agentes, una por vez
        const rh = narrow ? Math.min(34, (card.h - 70) / 5) : Math.min(58, (card.h - 104) / 5);
        const listA = 1 - sstep(0.82, 0.88, p);
        ACTS.forEach((a, i) => {
            const ra = sstep(0.59 + i * 0.045, 0.63 + i * 0.045, p) * listA;
            if (ra <= 0) return;
            const y = hy + (narrow ? 20 : 34) + i * rh + (1 - ra) * 10;
            const done = sstep(0.62 + i * 0.045, 0.665 + i * 0.045, p);
            c.globalAlpha = ra; c.textAlign = 'left';
            c.fillStyle = a.col; c.font = font(9.5, 700); c.fillText(a.who, card.x + 22, y - (narrow ? 4 : 6));
            c.fillStyle = '#fff'; fit(c, a.text, card.w - 30, narrow ? 12 : 14); c.fillText(a.text, card.x + 22, y + (narrow ? 9 : 12));
            // spinner → tilde vectorial
            const ix = card.x + 6, iy = y - (narrow ? 1 : 2);
            if (done < 1) {
                c.strokeStyle = a.col; c.lineWidth = 1.6; c.beginPath(); c.arc(ix, iy, 5, t * 6, t * 6 + 4.2); c.stroke();
            } else {
                c.strokeStyle = CY; c.lineWidth = 1.8; c.lineCap = 'round'; c.lineJoin = 'round';
                c.beginPath(); c.moveTo(ix - 4.5, iy); c.lineTo(ix - 1.2, iy + 3.4); c.lineTo(ix + 4.8, iy - 3.8); c.stroke();
            }
            c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 1; c.beginPath(); c.moveTo(card.x, y + (narrow ? 15 : 22)); c.lineTo(card.x + card.w, y + (narrow ? 15 : 22)); c.stroke();
            c.globalAlpha = 1;
        });

        // amanecer: resumen
        const sa = sstep(0.86, 0.94, p);
        if (sa > 0) {
            const big = narrow ? 26 : 40, sy0 = hy + (narrow ? 28 : 48);
            const items: [string, string][] = [['1.284', 'eventos revisados'], ['1', 'intento mitigado']];
            items.forEach(([v, l], i) => {
                const yy = sy0 + i * (narrow ? 44 : 78) + (1 - sa) * 12;
                c.globalAlpha = sa; c.textAlign = 'left';
                c.fillStyle = '#fff'; c.font = font(big, 600); c.fillText(v, card.x, yy);
                c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = font(narrow ? 11 : 13); c.fillText(l, card.x, yy + (narrow ? 15 : 22));
                c.globalAlpha = 1;
            });
            const gy = sy0 + 2 * (narrow ? 44 : 78) + 4;
            const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
            c.globalAlpha = sa;
            c.fillStyle = CY; c.beginPath(); c.arc(card.x + 5, gy, 3.6, 0, TAU); c.fill();
            c.strokeStyle = rgba(CY, 0.45 * (1 - pulse)); c.lineWidth = 1.2; c.beginPath(); c.arc(card.x + 5, gy, 6 + pulse * 9, 0, TAU); c.stroke();
            c.fillStyle = CY; c.font = font(narrow ? 11 : 13, 700); c.fillText('EN GUARDIA', card.x + 20, gy + 4);
            if (!narrow || card.h > 170) { c.fillStyle = 'rgba(255,255,255,0.7)'; c.font = font(narrow ? 10.5 : 12); c.fillText('Quedó en un susto. Todo documentado.', card.x, gy + (narrow ? 20 : 28)); }
            c.globalAlpha = 1;
        }
    }

    // nota de ejemplo (siempre)
    const na = sstep(0.02, 0.1, p);
    c.globalAlpha = 0.45 * na; c.fillStyle = '#fff'; c.font = font(10); c.textAlign = narrow ? 'center' : 'left';
    c.fillText('DATOS DE EJEMPLO · ILUSTRATIVO', narrow ? W / 2 : x0, H - 12); c.globalAlpha = 1;
}

// Alto (px, desde el tope del canvas) que ocupa el titular del escenario: la escena se baja lo necesario para no pisarlo, sea cual sea el
// largo del texto o el tamaño de la ventana. Lo actualiza el componente midiendo el DOM.
let clearTop = 0;

function draw(c: CanvasRenderingContext2D, W: number, H: number, p: number, t: number, still: boolean) {
    c.clearRect(0, 0, W, H);
    const narrow = W < 700;
    // amanecer: resplandor desde abajo, sobre todo el escenario (el canvas ocupa todo el escenario: sin bordes visibles)
    const dawn = sstep(0.84, 1, p);
    if (dawn > 0) {
        const rr = H * 0.85;
        c.save(); c.translate(W / 2, H); c.scale((W * 0.62) / rr, 1);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rr);
        g.addColorStop(0, `rgba(0,240,255,${0.16 * dawn})`); g.addColorStop(0.5, `rgba(255,184,107,${0.06 * dawn})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(-rr, -rr, rr * 2, rr * 2); c.restore();
    }
    // La escena vive centrada: recuadro al medio, con las esquinas del escenario libres para el texto.
    const Ws = narrow ? W * 0.92 : Math.min(W * 0.76, 1180);
    const top = narrow ? Math.max(206, clearTop - 13) : Math.max(236, H * 0.27, clearTop - 13), bottom = H - (narrow ? 128 : 112);
    const Hs = Math.max(300, bottom - top);
    c.save(); c.translate((W - Ws) / 2, top);
    drawScene(c, Ws, Hs, p, t, still, narrow);
    c.restore();
}


export const SocStage: React.FC<{ progress: { current: number; paused?: boolean }; className?: string }> = ({ progress, className }) => {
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
            if (progress.paused) { raf = requestAnimationFrame(loop); return; }   // tapado por una persiana: no se dibuja
            const target = progress.current;
            shown += (target - shown) * (reduced ? 1 : 0.14);
            if (Math.abs(target - shown) < 0.0005) shown = target;
            // medir dónde termina el titular (la parte alta de la columna de texto) y reservarle ese espacio
            const tl = cv.parentElement?.querySelector('.soc-tl');
            if (tl) { const cr = cv.getBoundingClientRect(); clearTop = Math.max(0, tl.getBoundingClientRect().bottom - cr.top + 14); }
            draw(c, W, H, shown, reduced ? 3 : (now - t0) / 1000, reduced);
            raf = requestAnimationFrame(loop);
        };
        const kick = () => { if (!raf && vis && !document.hidden) raf = requestAnimationFrame(loop); };
        const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; kick(); }); io.observe(cv);
        document.addEventListener('visibilitychange', kick);
        kick();
        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', kick); };
    }, [progress]);
    return <canvas ref={ref} className={className} role="img" aria-label="Una noche de guardia: miles de eventos, casi todos ruido; cuatro se correlacionan en un solo incidente que los agentes contienen mientras el equipo duerme; a las 08:00 todo está en orden. Datos de ejemplo." />;
};

export default SocStage;
