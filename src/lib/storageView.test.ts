import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSort, filterItems, formatBytes, releasableBytes, selectionBytes, type StorageItem } from './storageView.ts';

const it = (o: Partial<StorageItem>): StorageItem => ({
  job_id: 'j', title: 't', client_id: 'c1', campaign_id: 'k', type: 'reel', state: 'published',
  published_days: 20, scheduled_at: null, cloud_bytes: 100, local_bytes: 1000, recommendation: 'purge_now', ...o,
});
const F = { client: 'all', state: 'all', minDays: 0, location: 'all' } as const;

test('formatBytes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(1048576), '1.0 MB');
  assert.equal(formatBytes(1073741824), '1.00 GB');
});

test('filterItems: cliente, estado, antigüedad y ubicación', () => {
  const a = it({ job_id: 'a' });
  const b = it({ job_id: 'b', client_id: 'c2', state: 'unused', published_days: null, cloud_bytes: 0 });
  const xs = [a, b];
  assert.deepEqual(filterItems(xs, { ...F, client: 'c2' }).map((i) => i.job_id), ['b']);
  assert.deepEqual(filterItems(xs, { ...F, state: 'published' }).map((i) => i.job_id), ['a']);
  assert.deepEqual(filterItems(xs, { ...F, minDays: 14 }).map((i) => i.job_id), ['a']);
  assert.deepEqual(filterItems(xs, { ...F, location: 'cloud' }).map((i) => i.job_id), ['a']);
  assert.deepEqual(filterItems(xs, { ...F, location: 'local' }).map((i) => i.job_id), ['a', 'b']);
});

test('releasableBytes solo cuenta purge_now y respeta destinos', () => {
  const xs = [it({}), it({ job_id: 'w', recommendation: 'wait' }), it({ job_id: 'p', recommendation: 'protected' })];
  assert.equal(releasableBytes(xs, ['cloud', 'local']), 1100);
  assert.equal(releasableBytes(xs, ['cloud']), 100);
  assert.equal(releasableBytes(xs, []), 0);
});

test('selectionBytes suma solo lo seleccionado', () => {
  const xs = [it({ job_id: 'a' }), it({ job_id: 'b', local_bytes: 50 })];
  assert.equal(selectionBytes(xs, new Set(['b']), ['local']), 50);
  assert.equal(selectionBytes(xs, new Set(['a', 'b']), ['cloud', 'local']), 1250);
});

test('defaultSort: protegidas al final, mayor peso primero', () => {
  const xs = [
    it({ job_id: 'p', recommendation: 'protected', local_bytes: 99999 }),
    it({ job_id: 's', local_bytes: 10 }),
    it({ job_id: 'g', local_bytes: 5000 }),
  ];
  assert.deepEqual(defaultSort(xs).map((i) => i.job_id), ['g', 's', 'p']);
});
