import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REVIEW_QUIET_MS, buildReviewPayload, runPortalReviewPush } from './portalPush.ts';

test('payload agrupa la cantidad y lleva a la sección de revisión', () => {
  const p = buildReviewPayload(['R1', 'R2', 'C1'], 'cli-1');
  assert.equal(p.title, 'CreAPP te envió 3 piezas para revisar');
  assert.equal(p.url, '/portal?section=revision');
  assert.equal(p.tag, 'review-cli-1');
});

test('payload en singular nombra la pieza', () => {
  const p = buildReviewPayload(['La puerta'], 'cli-1');
  assert.equal(p.title, 'CreAPP te envió 1 pieza para revisar');
  assert.match(p.body, /«La puerta»/);
});

function fakeDb(state: any) {
  return {
    from(table: string) {
      const b: any = {};
      b.select = () => b; b.is = () => b; b.lt = () => b; b.order = () => b; b.limit = () => b;
      b.eq = (c: string, v: any) => { b._w = [c, v]; return b; };
      b.in = (c: string, v: any) => { b._w = [c, v]; return b; };
      b.update = (u: any) => { b._u = u; return b; };
      b.delete = () => { b._d = true; return b; };
      b.then = (res: any) => {
        if (b._u) { state.updates.push([table, b._u, b._w]); return res({ error: null }); }
        if (b._d) { state.deletes.push([table, b._w]); return res({ error: null }); }
        const data = table === 'portal_review_push_outbox' ? state.outbox : table === 'client_members' ? state.members : state.subs;
        return res({ data, error: null });
      };
      return b;
    },
  };
}
const NOW = Date.parse('2026-12-08T15:00:00Z');
const row = (id: string, client: string, agoMs: number) => ({ id, client_id: client, piece_title: id, attempts: 0, created_at: new Date(NOW - agoMs).toISOString() });
const sub = { id: 's1', endpoint: 'https://push/1', p256dh: 'k', auth: 'a' };

test('una tanda de varias piezas manda UN solo aviso y cierra todas las filas', async () => {
  const state: any = { outbox: [row('a', 'c1', 300_000), row('b', 'c1', 200_000), row('c', 'c1', 120_000)], members: [{ user_id: 'u1' }], subs: [sub], updates: [], deletes: [] };
  const sent: string[] = [];
  const r = await runPortalReviewPush(fakeDb(state), { sendNotification: async (_s, body) => { sent.push(body); } }, NOW);
  assert.equal(sent.length, 1);
  assert.match(JSON.parse(sent[0]).title, /3 piezas/);
  assert.deepEqual([r.batches, r.pieces, r.sent, r.waiting], [1, 3, 1, 0]);
  const closed = state.updates.find((u: any) => u[0] === 'portal_review_push_outbox');
  assert.ok(closed[1].sent_at);
  assert.deepEqual(closed[2], ['id', ['a', 'b', 'c']]);
});

test('si la última pieza es reciente, la tanda espera', async () => {
  const state: any = { outbox: [row('a', 'c1', 300_000), row('b', 'c1', REVIEW_QUIET_MS - 5_000)], members: [{ user_id: 'u1' }], subs: [sub], updates: [], deletes: [] };
  let n = 0;
  const r = await runPortalReviewPush(fakeDb(state), { sendNotification: async () => { n++; } }, NOW);
  assert.equal(n, 0);
  assert.equal(r.waiting, 2);
  assert.equal(state.updates.length, 0);
});

test('suscripción vencida (410) se borra y la tanda queda cerrada', async () => {
  const state: any = { outbox: [row('a', 'c1', 300_000)], members: [{ user_id: 'u1' }], subs: [sub], updates: [], deletes: [] };
  const r = await runPortalReviewPush(fakeDb(state), { sendNotification: async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }); } }, NOW);
  assert.equal(r.removed, 1);
  assert.deepEqual(state.deletes[0], ['portal_push_subscriptions', ['id', 's1']]);
  assert.ok(state.updates.find((u: any) => u[0] === 'portal_review_push_outbox')[1].sent_at);
});

test('error transitorio deja la tanda pendiente con un intento más', async () => {
  const state: any = { outbox: [row('a', 'c1', 300_000)], members: [{ user_id: 'u1' }], subs: [sub], updates: [], deletes: [] };
  const r = await runPortalReviewPush(fakeDb(state), { sendNotification: async () => { throw Object.assign(new Error('boom'), { statusCode: 500 }); } }, NOW);
  assert.equal(r.failed, 1);
  const u = state.updates.find((x: any) => x[0] === 'portal_review_push_outbox')[1];
  assert.equal(u.sent_at, undefined);
  assert.equal(u.attempts, 1);
});
