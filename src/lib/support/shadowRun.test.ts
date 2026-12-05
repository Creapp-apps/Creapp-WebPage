import test from 'node:test';
import assert from 'node:assert/strict';
import { runWithShadow, type AiRun } from './shadowRun.js';

const tri: any = { summary: 's' };

test('devuelve el primario aunque el sombra lance', async () => {
  const runs: AiRun[] = [];
  const pend: Promise<void>[] = [];
  const out = await runWithShadow(
    { classify: async () => tri },
    { classify: async () => { throw new Error('boom'); } },
    'p',
    async (r) => void runs.push(r),
    { track: (p) => pend.push(p) },
  );
  await Promise.all(pend);
  assert.equal(out, tri);
  assert.deepEqual(runs.map((r) => [r.role, r.ok]).sort(), [['primary', true], ['shadow', false]]);
});

test('sin sombra registra solo el primario', async () => {
  const runs: AiRun[] = [];
  await runWithShadow({ classify: async () => tri }, null, 'p', async (r) => void runs.push(r));
  assert.deepEqual(runs.map((r) => r.role), ['primary']);
});
