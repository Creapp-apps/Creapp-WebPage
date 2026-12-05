import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approveDraft } from './approveDraft.js';
import { aggregateDuel } from './duelStats.js';

function mk(lastAt: Date) {
  const sent: string[] = [];
  let cleared = false;
  const deps = {
    db: {
      getDraftTicket: async () => ({ phone: '549', draft_reply: 'borrador', last_client_message_at: lastAt }),
      recordOutbound: async () => {},
      clearDraft: async () => { cleared = true; },
    },
    wa: { sendText: async (_to: string, b: string) => { sent.push(b); return { waMessageId: 'w1' }; } },
    now: () => new Date('2026-12-05T12:00:00Z'),
  };
  return { deps, sent, isCleared: () => cleared };
}

test('ventana cerrada: no envía', async () => {
  const m = mk(new Date('2026-12-03T12:00:00Z'));
  assert.deepEqual(await approveDraft(m.deps, 't1'), { sent: false, reason: 'window_closed' });
  assert.equal(m.sent.length, 0);
  assert.equal(m.isCleared(), false);
});

test('envía el texto editado y limpia el borrador', async () => {
  const m = mk(new Date('2026-12-05T11:00:00Z'));
  assert.deepEqual(await approveDraft(m.deps, 't1', 'editado'), { sent: true });
  assert.deepEqual(m.sent, ['editado']);
  assert.equal(m.isCleared(), true);
});

test('aggregateDuel agrupa por modelo', () => {
  const r = aggregateDuel([
    { model: 'a', ok: true, latency_ms: 100, input_tokens: 10, output_tokens: 10 },
    { model: 'a', ok: false, latency_ms: 300, input_tokens: 0, output_tokens: 0 },
    { model: 'b', ok: true, latency_ms: null, input_tokens: null, output_tokens: null },
  ]);
  assert.deepEqual(r[0], { model: 'a', runs: 2, okRate: 0.5, avgLatencyMs: 200, avgTokens: 10 });
  assert.equal(r[1].runs, 1);
});
