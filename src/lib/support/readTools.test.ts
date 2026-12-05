import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReadTools, type SupabaseLike } from './readTools.js';

function fake(db: Record<string, any[]>): SupabaseLike {
  return {
    from: (t) => ({
      select: () => {
        let rows = [...(db[t] ?? [])];
        const q: any = {
          eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
          in: (c: string, vs: unknown[]) => ((rows = rows.filter((r) => vs.includes(r[c]))), q),
          then: (res: any, rej: any) => Promise.resolve({ data: rows, error: null }).then(res, rej),
        };
        return q;
      },
    }),
  };
}
const future = (d: number) => new Date(Date.now() + d * 864e5).toISOString();
const db = {
  clients: [{ id: 'A', slug: 'a' }, { id: 'B', slug: 'b' }],
  content_jobs: [
    { id: 'u1', job_id_motor: 'j1', client_id: 'A', title: 'Reel 3 mate' },
    { id: 'u2', job_id_motor: 'j2', client_id: 'A', title: 'Reel 3 playa' },
    { id: 'u3', job_id_motor: 'j3', client_id: 'B', title: 'Reel otro' },
  ],
  scheduled_posts: [
    { job_id: 'j1', client_id: 'a', status: 'scheduled', scheduled_at: future(5), platform: 'instagram' },
    { job_id: 'j3', client_id: 'b', status: 'scheduled', scheduled_at: future(1), platform: 'instagram' },
  ],
};

test('getNextPublication: próxima futura del cliente, nunca de otro', async () => {
  const n = await createReadTools(fake(db), 'A').getNextPublication();
  assert.equal(n?.title, 'Reel 3 mate');
});

test('getPieceStatus: null si hay coincidencia ambigua', async () => {
  assert.equal(await createReadTools(fake(db), 'A').getPieceStatus('reel 3'), null);
});
