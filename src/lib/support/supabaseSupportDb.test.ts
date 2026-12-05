import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseSupportDb } from './supabaseSupportDb.js';
import { finalizeSilentTickets } from './finalizeSilent.js';

test('insertMessageIfNew devuelve false ante violación de unicidad (23505)', async () => {
  const sb = { from: () => ({ insert: async () => ({ error: { code: '23505' } }) }) };
  const db = createSupabaseSupportDb(sb);
  const ok = await db.insertMessageIfNew({ waMessageId: 'w1', from: '5491111', timestamp: new Date(), kind: 'text', text: 'hola' });
  assert.equal(ok, false);
});

test('finalizeSilentTickets mueve solo recopilando con 10+ min de silencio', async () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const ago = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
  const rows = [
    { id: 'a', status: 'recopilando', clarifications_asked: 0, last_client_message_at: ago(11) },
    { id: 'b', status: 'recopilando', clarifications_asked: 0, last_client_message_at: ago(3) },
    { id: 'c', status: 'en_curso', clarifications_asked: 0, last_client_message_at: ago(60) },
  ];
  const updated: string[] = [];
  const sb = {
    from: () => ({
      select: () => ({ eq: async (_c: string, v: string) => ({ data: rows.filter((r) => r.status === v), error: null }) }),
      update: () => ({ eq: (_c: string, id: string) => ({ eq: async () => (updated.push(id), { error: null }) }) }),
    }),
  };
  const r = await finalizeSilentTickets(sb, now);
  assert.deepEqual(updated, ['a']);
  assert.equal(r.finalized, 1);
});
