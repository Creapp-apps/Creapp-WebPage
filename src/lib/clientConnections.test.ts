import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientConnections } from './clientConnections.ts';

const cl = (statuses: (string | null)[]): any => ({ campaigns: [{ pieces: statuses.map((publishStatus) => ({ publishStatus })) }] });

test('instagram: con cuenta → ok; sin cuenta → warn con pista', () => {
  assert.equal(clientConnections(cl([]), ['1784']).find((i) => i.id === 'instagram')?.tone, 'ok');
  const w = clientConnections(cl([]), []).find((i) => i.id === 'instagram')!;
  assert.equal(w.tone, 'warn');
  assert.ok(w.hint);
});
test('publicaciones: error → bad con conteo', () => {
  const p = clientConnections(cl(['error', 'error', 'published']), ['1']).find((i) => i.id === 'publishing')!;
  assert.equal(p.tone, 'bad');
  assert.equal(p.text, '2 piezas con error');
  assert.equal(clientConnections(cl(['error']), ['1']).find((i) => i.id === 'publishing')?.text, '1 pieza con error');
});
test('publicaciones: publicadas sin error → ok; nada → idle', () => {
  assert.equal(clientConnections(cl(['published']), []).find((i) => i.id === 'publishing')?.tone, 'ok');
  assert.equal(clientConnections(cl([null]), []).find((i) => i.id === 'publishing')?.tone, 'idle');
});
