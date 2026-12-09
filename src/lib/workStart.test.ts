import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDecisionLine, buildWorkStartLine, isValidWoId, sanitizeComment, sendDecision, sendWorkStart, toBracketedPaste } from './workStart.ts';

test('isValidWoId rechaza inyección y caracteres raros', () => {
  assert.equal(isValidWoId('wo_20261208_101500_ab12'), true);
  assert.equal(isValidWoId('wo_1; rm -rf /'), false);
  assert.equal(isValidWoId('../x'), false);
  assert.equal(isValidWoId(''), false);
  assert.equal(isValidWoId(42), false);
});

test('línea de arranque y bracketed paste', () => {
  const line = buildWorkStartLine('wo_abc');
  assert.match(line, /storage\/work_orders\/wo_abc\/brief\.md/);
  assert.equal(toBracketedPaste('x'), '\x1b[200~x\x1b[201~');
});

test('sendWorkStart escribe la línea y luego Enter', async () => {
  const writes: string[] = [];
  const res = await sendWorkStart('wo_abc', {
    openTerminal: async () => {},
    bridge: () => ({ write: (d: string) => { writes.push(d); } }),
    sleep: async () => {},
  });
  assert.equal(res.ok, true);
  assert.equal(writes.length, 2);
  assert.ok(writes[0].startsWith('\x1b[200~') && writes[0].includes('wo_abc'));
  assert.equal(writes[1], '\r');
});

test('sendWorkStart falla sin terminal (web) o con id inválido y no escribe', async () => {
  const sin = await sendWorkStart('wo_abc', { openTerminal: async () => {}, bridge: () => undefined, sleep: async () => {} });
  assert.equal(sin.ok, false);
  const writes: string[] = [];
  const mal = await sendWorkStart('x; ls', { bridge: () => ({ write: (d: string) => { writes.push(d); } }) });
  assert.equal(mal.ok, false);
  assert.equal(writes.length, 0);
});

test('sanitizeComment: una sola línea, sin control, recortado', () => {
  assert.equal(sanitizeComment('hola\nmundo\x1b[31m  x'), 'hola mundo [31m x');
  assert.equal(sanitizeComment('a'.repeat(900)).length, 500);
});

test('buildDecisionLine incluye etapa, estado y comentario', () => {
  const l = buildDecisionLine('wo_abc', 'brief', 'rechazada', 'Cambiá el tono');
  assert.match(l, /etapa brief RECHAZADA/);
  assert.match(l, /Cambiá el tono/);
  assert.ok(!l.includes('\n'));
});

test('sendDecision rechaza etapa/id inválidos y no escribe', async () => {
  const writes: string[] = [];
  const bridge = () => ({ write: (d: string) => { writes.push(d); } });
  assert.equal((await sendDecision('wo_abc', 'x;ls', 'aprobada', '', { bridge })).ok, false);
  assert.equal((await sendDecision('../x', 'brief', 'aprobada', '', { bridge })).ok, false);
  assert.equal(writes.length, 0);
  const ok = await sendDecision('wo_abc', 'brief', 'aprobada', '', { bridge, openTerminal: async () => {}, sleep: async () => {} });
  assert.equal(ok.ok, true);
  assert.equal(writes.length, 2);
});

test('buildDecisionLine incluye las respuestas a las preguntas', () => {
  const l = buildDecisionLine('wo_abc', 'brief', 'aprobada', '', '¿Quién firma? The Green God | ¿Estilo? Remotion');
  assert.match(l, /Respuestas del usuario: ¿Quién firma\? The Green God \| ¿Estilo\? Remotion\./);
});
