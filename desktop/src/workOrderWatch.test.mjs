import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffPending, makeApprovalToken, initApprovalToken, startWorkOrderWatch, workOrderDeepLink } from './workOrderWatch.mjs';

test('diffPending: nuevas + badge', () => {
  const r = diffPending(new Set(['a']), [{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(r.toNotify, [{ id: 'b' }]);
  assert.equal(r.badge, 2);
});

test('makeApprovalToken: largo suficiente y distinto cada vez', () => {
  const a = makeApprovalToken(); const b = makeApprovalToken();
  assert.ok(a.length >= 24);
  assert.notEqual(a, b);
});

test('deep link al tab del Studio', () => {
  assert.equal(workOrderDeepLink('http://x/'), 'http://x/admin?tab=content_creator');
});

test('startWorkOrderWatch notifica una vez por solicitud', async () => {
  const notified = []; let badge = -1;
  const stop = startWorkOrderWatch({
    fetchJson: async () => ({ requests: [{ id: 'r1', wo_id: 'w', stage: 'brief' }] }),
    notify: (r) => notified.push(r.id), setBadge: (n) => { badge = n; }, intervalMs: 999999,
  });
  await new Promise((r) => setTimeout(r, 20));
  stop();
  assert.deepEqual(notified, ['r1']);
  assert.equal(badge, 1);
});

test('initApprovalToken: true en 2xx, false si el motor no responde', async () => {
  const okReq = (opts, cb) => {
    const handlers = {};
    return { on: (e, f) => { handlers[e] = f; }, write: () => {}, end: () => cb({ statusCode: 200, resume() {} }) };
  };
  assert.equal(await initApprovalToken(8000, 't'.repeat(30), { request: okReq }), true);
  const failReq = () => { let h; return { on: (e, f) => { h = f; }, write() {}, end: () => h(new Error('x')) }; };
  assert.equal(await initApprovalToken(8000, 't'.repeat(30), { request: failReq }), false);
});
