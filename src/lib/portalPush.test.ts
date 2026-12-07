import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPublishedPayload, runPortalPush } from './portalPush.ts';

test('payload usa el nombre de la pieza y deep link', () => {
  const p = buildPublishedPayload('Una torre, varias unidades', 'abc-1');
  assert.match(p.body, /Tu pieza «Una torre, varias unidades» ha sido publicada correctamente! Tocá acá para verla!/);
  assert.equal(p.url, '/portal?section=piezas&piece=abc-1');
});

test('payload sin título cae a "tu pieza"', () => {
  assert.match(buildPublishedPayload('  ', 'x').body, /«tu pieza»/);
});

function fakeDb(state: any) {
  const q = (table: string) => {
    const b: any = { _f: [] as any[] };
    b.select = () => b; b.is = () => b; b.lt = () => b; b.order = () => b; b.limit = () => b;
    b.eq = (c: string, v: any) => { b._eq = [c, v]; return b; };
    b.in = () => b;
    b.maybeSingle = async () => ({ data: state.client });
    b.update = (u: any) => { b._u = u; return b; };
    b.delete = () => { b._d = true; return b; };
    b.then = (res: any) => {
      if (b._u) { state.updates.push([table, b._u, b._eq]); return res({ error: null }); }
      if (b._d) { state.deletes.push([table, b._eq]); return res({ error: null }); }
      const data = table === 'portal_push_outbox' ? state.outbox : table === 'client_members' ? state.members : state.subs;
      return res({ data, error: null });
    };
    return b;
  };
  return { from: q };
}

test('envía a cada suscripción, borra las 410 y cierra la fila', async () => {
  const state: any = {
    client: { id: 'c1' }, members: [{ user_id: 'u1' }],
    subs: [{ id: 's1', endpoint: 'e1', p256dh: 'p', auth: 'a' }, { id: 's2', endpoint: 'gone', p256dh: 'p', auth: 'a' }],
    outbox: [{ id: 'o1', post_id: 'p1', client_slug: 'cardoso', piece_title: 'Pieza', attempts: 0 }],
    updates: [], deletes: [],
  };
  const sent: string[] = [];
  const wp = { sendNotification: async (s: any) => { if (s.endpoint === 'gone') throw Object.assign(new Error('gone'), { statusCode: 410 }); sent.push(s.endpoint); } };
  const r = await runPortalPush(fakeDb(state), wp);
  assert.deepEqual(r, { processed: 1, sent: 1, removed: 1, failed: 0 });
  assert.deepEqual(sent, ['e1']);
  assert.equal(state.deletes.length, 1);
  assert.ok(state.updates.some((u: any) => u[0] === 'portal_push_outbox' && u[1].sent_at));
});

test('error transitorio: reintenta (no marca sent_at)', async () => {
  const state: any = {
    client: { id: 'c1' }, members: [{ user_id: 'u1' }], subs: [{ id: 's1', endpoint: 'e1', p256dh: 'p', auth: 'a' }],
    outbox: [{ id: 'o1', post_id: 'p1', client_slug: 'x', piece_title: 'P', attempts: 0 }], updates: [], deletes: [],
  };
  const wp = { sendNotification: async () => { throw Object.assign(new Error('boom'), { statusCode: 500 }); } };
  const r = await runPortalPush(fakeDb(state), wp);
  assert.equal(r.failed, 1);
  assert.ok(!state.updates.some((u: any) => u[1].sent_at));
  assert.ok(state.updates.some((u: any) => u[1].attempts === 1));
});
