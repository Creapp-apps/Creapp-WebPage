import http from 'node:http';
import crypto from 'node:crypto';

// Watcher de "decisiones pendientes" del workflow de Trabajos (fase 3).
// Clona previewWatch.mjs: el agente (CLI) deja una solicitud en el motor con
// solicitar_decision y la suite avisa con Notification nativa + badge del dock.
// Spec: Creador de Contenidos/docs/superpowers/specs/2026-12-08-workflow-trabajos-design.md

export function workOrderDeepLink(base) {
  return `${base}admin?tab=content_creator`;
}

export function diffPending(prevIds, curr) {
  const currIds = new Set(curr.map((r) => r.id));
  const toNotify = curr.filter((r) => !prevIds.has(r.id));
  return { toNotify, nextIds: currIds, badge: currIds.size };
}

export function startWorkOrderWatch({
  motorPort = 8000,
  intervalMs = 8000,
  fetchJson,
  notify,
  setBadge,
  timers = globalThis,
} = {}) {
  let notifiedIds = new Set();
  const doFetch = fetchJson || defaultFetchJson;

  async function tick() {
    let data;
    try {
      data = await doFetch(`http://127.0.0.1:${motorPort}/api/work-orders/pending-requests`);
    } catch {
      return;
    }
    if (!data || !Array.isArray(data.requests)) return;
    const { toNotify, nextIds, badge } = diffPending(notifiedIds, data.requests);
    notifiedIds = nextIds;
    for (const r of toNotify) {
      try { notify?.(r); } catch { /* una notificación fallida no corta el tick */ }
    }
    try { setBadge?.(badge); } catch { /* idem */ }
  }

  const id = timers.setInterval(tick, intervalMs);
  tick();
  return () => timers.clearInterval(id);
}

// Token de aprobación: vive en memoria del main y se le pasa al motor por HTTP (loopback),
// nunca por env ni disco, para que el CLI embebido no pueda leerlo.
export function makeApprovalToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function initApprovalToken(motorPort, token, { request = http.request } = {}) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ token });
    const req = request({
      host: '127.0.0.1', port: motorPort, path: '/api/work-orders/auth/init', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => { res.resume(); resolve(res.statusCode >= 200 && res.statusCode < 300); });
    req.on('error', () => resolve(false));
    req.write(body);
    req.end();
  });
}

function defaultFetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error('status ' + res.statusCode));
      }
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}
