import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiTriageAi } from './aiTriage.js';

test('transcribe envía audio inline con mime base y devuelve el texto', async () => {
  let args: any;
  const client = { models: { generateContent: async (a: any) => ((args = a), { text: ' hola ' }) } };
  const ai = createGeminiTriageAi({ apiKey: 'k', client });
  const out = await ai.transcribe(new Uint8Array([1, 2, 3]), 'audio/ogg; codecs=opus');
  assert.equal(out, 'hola');
  const part = args.contents[0].parts[1].inlineData;
  assert.equal(part.mimeType, 'audio/ogg');
  assert.equal(part.data, 'AQID');
});

test('classify devuelve null si la respuesta no valida', async () => {
  const client = { models: { generateContent: async () => ({ text: '{"branch":"nada"}' }) } };
  const ai = createGeminiTriageAi({ apiKey: 'k', client });
  assert.equal(await ai.classify('x'), null);
});
