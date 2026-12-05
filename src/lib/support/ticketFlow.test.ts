import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACK_TEXT, CLARIFY_TEXT, decideNext, isWindowOpen, shouldFinalize,
  type TicketState,
} from './ticketFlow.js';
import type { Triage } from './triage.js';

const t0 = new Date('2026-12-05T10:00:00Z');
const tri = (missingInfo: string[]): Triage => ({
  branch: 'software', intent: 'reporte', summary: 's', structured: { what: 'w' },
  urgency: 'media', repoTarget: null, missingInfo,
});
const st = (n: number, status: TicketState['status'] = 'recopilando'): TicketState => ({
  status, clarificationsAsked: n, lastClientMessageAt: t0,
});

test('completo y primer mensaje: acuse y sigue recopilando', () => {
  const a = decideNext(st(0), tri([]), t0);
  assert.equal(a.reply, ACK_TEXT);
  assert.equal(a.nextStatus, 'recopilando');
});

test('con faltantes: repregunta y suma contador', () => {
  const a = decideNext(st(0), tri(['dónde']), t0);
  assert.equal(a.reply, CLARIFY_TEXT);
  assert.match(a.reply!, /audio/);
  assert.equal(a.clarificationsAsked, 1);
});

test('tras 2 repreguntas: incompleto sin repregunta', () => {
  const a = decideNext(st(2), tri(['dónde']), t0);
  assert.equal(a.nextStatus, 'incompleto');
  assert.equal(a.reply, null);
});

test('shouldFinalize corta a los 10 min', () => {
  assert.equal(shouldFinalize(st(0), new Date(t0.getTime() + 599_000)), false);
  assert.equal(shouldFinalize(st(0), new Date(t0.getTime() + 600_000)), true);
});

test('isWindowOpen cierra a las 24 h exactas', () => {
  assert.equal(isWindowOpen(t0, new Date(t0.getTime() + 24 * 3600_000 - 1)), true);
  assert.equal(isWindowOpen(t0, new Date(t0.getTime() + 24 * 3600_000)), false);
});

test('ningún reply promete plazos ni costos', () => {
  for (const r of [ACK_TEXT, CLARIFY_TEXT]) assert.doesNotMatch(r, /hora|días|precio|\$/i);
});
