import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeepseekClassifier } from './deepseekTriage.js';

const valid = { branch: 'software', intent: 'reporte', summary: 's', urgency: 'media', missingInfo: [], repoTarget: null, structured: { what: 'algo' } };

test('parsea el JSON y la clave nunca aparece en errores', async () => {
  let auth = '';
  const ok = createDeepseekClassifier({
    apiKey: 'SECRET-KEY',
    fetchImpl: (async (_u: any, init: any) => {
      auth = init.headers.authorization;
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(valid) } }], usage: { prompt_tokens: 5, completion_tokens: 2 } }) };
    }) as any,
  });
  const t = await ok.classify('p');
  assert.equal(auth, 'Bearer SECRET-KEY');
  assert.deepEqual(ok.lastUsage(), { input: 5, output: 2 });
  assert.equal(t?.summary, 's');

  const bad = createDeepseekClassifier({ apiKey: 'SECRET-KEY', fetchImpl: (async () => ({ ok: false, status: 401, json: async () => ({}) })) as any });
  await assert.rejects(bad.classify('p'), (e: Error) => !e.message.includes('SECRET-KEY'));
});
