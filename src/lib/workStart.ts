// Puente Studio (iframe) -> terminal embebida: arranque de un Trabajo.
// Spec (repo del motor): docs/superpowers/specs/2026-12-08-workflow-trabajos-design.md
// El iframe solo manda el id del trabajo; la línea que se escribe la arma ESTE módulo
// (nunca texto del iframe), así un mensaje externo no puede inyectar comandos al pty.

const WO_ID_RE = /^[A-Za-z0-9_-]{3,64}$/;

export function isValidWoId(id: unknown): id is string {
  return typeof id === 'string' && WO_ID_RE.test(id);
}

/** Línea corta que apunta al brief en disco (el master prompt vive en el archivo, no en la terminal). */
export function buildWorkStartLine(woId: string): string {
  return `Nuevo trabajo ${woId}. Leé storage/work_orders/${woId}/brief.md y seguí el protocolo.`;
}

/** Bracketed paste: los saltos de línea no se interpretan como envíos. */
export function toBracketedPaste(text: string): string {
  return '\x1b[200~' + text + '\x1b[201~';
}

type TermBridge = { write?: (d: string) => void };

export type WorkStartResult = { ok: boolean; reason?: string };

type Deps = {
  openTerminal?: () => Promise<void>;
  bridge?: () => TermBridge | undefined;
  sleep?: (ms: number) => Promise<void>;
};

async function writeLine(line: string, deps: Deps): Promise<WorkStartResult> {
  const openTerminal = deps.openTerminal ?? defaultOpenTerminal;
  const bridge = deps.bridge ?? (() => (globalThis as unknown as { creappTerm?: TermBridge }).creappTerm);
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  if (!bridge()?.write) return { ok: false, reason: 'la terminal solo existe en la app de escritorio' };
  await openTerminal();
  const write = bridge()?.write;
  if (!write) return { ok: false, reason: 'terminal no disponible' };
  write(toBracketedPaste(line));
  await sleep(150);
  write('\r');
  return { ok: true };
}

/**
 * Abre la terminal, espera a que el PTY exista y escribe la línea de arranque + Enter.
 * `deps` permite testear sin DOM.
 */
export async function sendWorkStart(woId: string, deps: Deps = {}): Promise<WorkStartResult> {
  if (!isValidWoId(woId)) return { ok: false, reason: 'id inválido' };
  return writeLine(buildWorkStartLine(woId), deps);
}

const STAGE_RE = /^[a-z_]{3,32}$/;
const STATUS_LABEL: Record<string, string> = {
  aprobada: 'APROBADA', rechazada: 'RECHAZADA', en_revision: 'EN REVISIÓN (faltan piezas por aprobar)',
};

/** Quita saltos de línea y caracteres de control: el comentario del usuario viaja en UNA línea. */
export function sanitizeComment(c: unknown): string {
  return String(c ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
}

/** Línea que el shell le escribe al CLI cuando el humano decidió en la UI. */
export function buildDecisionLine(woId: string, stage: string, status: string, comment: unknown, answers: unknown = ''): string {
  const estado = STATUS_LABEL[status] ?? 'ACTUALIZADA';
  const c = sanitizeComment(comment);
  const a = sanitizeComment(answers);
  return `Decisión registrada en el trabajo ${woId}: etapa ${stage} ${estado}.`
    + (a ? ` Respuestas del usuario: ${a}.` : '')
    + (c ? ` Comentario del usuario: ${c}.` : '')
    + ` Consultá ver_trabajo y continuá con el protocolo.`;
}

export async function sendDecision(
  woId: string, stage: string, status: string, comment: unknown, deps: Deps = {}, answers: unknown = '',
): Promise<WorkStartResult> {
  if (!isValidWoId(woId) || !STAGE_RE.test(stage)) return { ok: false, reason: 'datos inválidos' };
  return writeLine(buildDecisionLine(woId, stage, status, comment, answers), deps);
}

export type RoundPiece = { id?: unknown; titulo?: unknown; n?: unknown };

/** Línea para el CLI al cerrar una ronda de revisión: lista las piezas con comentarios (una sola línea). */
export function buildRoundClosedLine(ronda: unknown, piezas: unknown): string {
  const r = Number(ronda);
  const nro = Number.isFinite(r) && r > 0 ? Math.floor(r) : 1;
  const lista = (Array.isArray(piezas) ? piezas : []).slice(0, 40).map((p: RoundPiece) => {
    const t = sanitizeComment(p?.titulo || p?.id).slice(0, 80);
    const n = Number(p?.n);
    return `«${t}»` + (Number.isFinite(n) && n > 0 ? ` (${Math.floor(n)})` : '');
  }).filter((x) => x !== '«»');
  return `He finalizado la ronda ${nro} de corrección y te dejé comentarios y modificaciones, por favor revisalos. Piezas con comentarios: ${lista.join(', ')}.`
    + ` Leelos con leer_comentarios (abrí las imágenes con Read), proponeme los cambios con las preguntas y decisiones que necesites antes de ejecutar, y recién con mi OK corregí y marcá cada comentario con resolver_comentario.`;
}

export async function sendRoundClosed(ronda: unknown, piezas: unknown, deps: Deps = {}): Promise<WorkStartResult> {
  if (!Array.isArray(piezas) || piezas.length === 0) return { ok: false, reason: 'sin piezas con comentarios' };
  return writeLine(buildRoundClosedLine(ronda, piezas), deps);
}

/** Línea al pedir "Programar campaña": pide verificación y OK; nunca autoriza a encolar por sí sola. */
export function buildScheduleRequestLine(campaignId: unknown, nombre: unknown, piezas: unknown): string {
  const n = Number(piezas);
  return `Confirmando que la campaña ${String(campaignId)} («${sanitizeComment(nombre).slice(0, 80)}»${Number.isFinite(n) && n > 0 ? `, ${Math.floor(n)} piezas` : ''}) está lista para encolar y programar.`
    + ` Corré preflight_campana, resumime qué se va a encolar y con qué fechas, y pedime el OK: no programes nada sin mi confirmación.`;
}

export async function sendScheduleRequest(campaignId: unknown, nombre: unknown, piezas: unknown, deps: Deps = {}): Promise<WorkStartResult> {
  if (!/^[a-zA-Z0-9_-]{3,120}$/.test(String(campaignId))) return { ok: false, reason: 'campaña inválida' };
  return writeLine(buildScheduleRequestLine(campaignId, nombre, piezas), deps);
}

function defaultOpenTerminal(): Promise<void> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('creapp:open-terminal', { detail: { done: () => resolve() } }));
    setTimeout(resolve, 6000);
  });
}
