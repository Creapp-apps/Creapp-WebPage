import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySignature, parseWebhook } from './waWebhook.js';

const sign = (b: string, s: string) => 'sha256=' + createHmac('sha256', s).update(b).digest('hex');
const wrap = (value: unknown) => ({ entry: [{ changes: [{ value }] }] });

test('verifySignature', () => {
  const body = '{"a":1}';
  assert.equal(verifySignature(body, sign(body, 'k'), 'k'), true);
  assert.equal(verifySignature(body, sign('{"a":2}', 'k'), 'k'), false);
  assert.equal(verifySignature(body, undefined, 'k'), false);
  assert.equal(verifySignature(body, sign(body, 'k').slice(7), 'k'), false);
  assert.equal(verifySignature(body, 'sha256=abc', 'k'), false);
});

test('parseWebhook texto, audio, orden', () => {
  const r = parseWebhook(wrap({ messages: [
    { id: 'a', from: '549111', timestamp: '1700000000', type: 'text', text: { body: 'hola' } },
    { id: 'b', from: '549111', timestamp: '1700000001', type: 'audio', audio: { id: 'm1', mime_type: 'audio/ogg' } },
  ] }));
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].waMessageId, r[0].kind, r[0].text, r[0].from], ['a', 'text', 'hola', '549111']);
  assert.equal(r[0].timestamp.getTime(), 1700000000000);
  assert.deepEqual([r[1].kind, r[1].mediaId, r[1].mimeType], ['audio', 'm1', 'audio/ogg']);
});

test('parseWebhook ignora statuses, sticker y malformados', () => {
  assert.deepEqual(parseWebhook(wrap({ statuses: [{ id: 'x', status: 'read' }] })), []);
  assert.deepEqual(parseWebhook(wrap({ messages: [{ id: 's', from: '1', timestamp: '1', type: 'sticker', sticker: { id: 'z' } }] })), []);
  assert.deepEqual(parseWebhook(null), []);
  assert.deepEqual(parseWebhook({}), []);
});
