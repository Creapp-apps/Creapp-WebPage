import type { Triage } from './triage.js';

export type TicketStatus = 'recopilando' | 'nuevo' | 'incompleto' | 'en_curso' | 'resuelto';
export type TicketState = {
  status: TicketStatus;
  clarificationsAsked: number;
  lastClientMessageAt: Date;
};
export type FlowAction = {
  reply: string | null;
  nextStatus: TicketStatus;
  clarificationsAsked: number;
};

export const ACK_TEXT =
  'Recibimos tu reporte. Lo estamos revisando y te avisamos apenas tengamos novedades.';
export const CLARIFY_TEXT =
  'Para poder ayudarte necesitamos entender mejor qué pasa. Contanos con el mayor detalle posible qué estás viendo o qué querés hacer. Si te resulta más fácil, mandanos un audio, sin importar cuánto dure.';
export const MAX_CLARIFICATIONS = 2;
export const SILENCE_MS = 600_000;
const WINDOW_MS = 24 * 60 * 60 * 1000;

export function decideNext(state: TicketState, triage: Triage, _now: Date): FlowAction {
  const asked = state.clarificationsAsked;
  if (triage.missingInfo.length > 0) {
    if (asked >= MAX_CLARIFICATIONS) {
      return { reply: null, nextStatus: 'incompleto', clarificationsAsked: asked };
    }
    return { reply: CLARIFY_TEXT, nextStatus: 'recopilando', clarificationsAsked: asked + 1 };
  }
  // Completo: acuse solo en el primer mensaje; luego sigue juntando hasta el silencio.
  const first = state.status === 'recopilando' && asked === 0;
  return { reply: first ? ACK_TEXT : null, nextStatus: 'recopilando', clarificationsAsked: asked };
}

export function isWindowOpen(lastClientMessageAt: Date, now: Date): boolean {
  return now.getTime() - lastClientMessageAt.getTime() < WINDOW_MS;
}

export function shouldFinalize(state: TicketState, now: Date): boolean {
  return (
    state.status === 'recopilando' &&
    now.getTime() - state.lastClientMessageAt.getTime() >= SILENCE_MS
  );
}
