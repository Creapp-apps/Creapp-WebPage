import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextPublication, upcomingPublications, agoLabel, dayKey, lastPublished, weekDays } from './portalHome';

const now = new Date('2026-11-25T12:00:00Z');
const mk = (iso: string | null) => ({ date: iso ? new Date(iso) : null, id: iso });

test('nextPublication: la futura más cercana, ignora pasadas y null', () => {
  const items = [mk('2026-11-20T12:00:00Z'), mk('2026-11-30T12:00:00Z'), mk('2026-11-28T12:00:00Z'), mk(null)];
  assert.equal(nextPublication(items, now)?.id, '2026-11-28T12:00:00Z');
});

test('nextPublication: sin futuras → null', () => {
  assert.equal(nextPublication([mk('2026-11-20T12:00:00Z'), mk(null)], now), null);
});

test('upcomingPublications: solo futuras, asc, top N', () => {
  const items = [mk('2026-12-05T12:00:00Z'), mk('2026-11-20T12:00:00Z'), mk('2026-11-28T12:00:00Z'), mk('2026-11-30T12:00:00Z')];
  const out = upcomingPublications(items, now, 2);
  assert.deepEqual(out.map((x) => x.id), ['2026-11-28T12:00:00Z', '2026-11-30T12:00:00Z']);
});

const at = (iso: string) => new Date(iso);

test('lastPublished toma la publicada más reciente e ignora las futuras', () => {
  const items = [
    { id: 'a', date: at('2026-12-01T15:00:00Z'), published: true },
    { id: 'b', date: at('2026-12-05T15:00:00Z'), published: true },
    { id: 'c', date: at('2026-12-20T15:00:00Z'), published: false },
  ];
  assert.equal(lastPublished(items)?.id, 'b');
  assert.equal(lastPublished([{ date: at('2026-12-20T15:00:00Z'), published: false }]), null);
});

test('agoLabel', () => {
  const now = at('2026-12-07T12:00:00Z');
  assert.equal(agoLabel(at('2026-12-07T11:59:40Z'), now), 'hace instantes');
  assert.equal(agoLabel(at('2026-12-07T11:30:00Z'), now), 'hace 30 min');
  assert.equal(agoLabel(at('2026-12-07T09:00:00Z'), now), 'hace 3 h');
  assert.equal(agoLabel(at('2026-12-06T09:00:00Z'), now), 'ayer');
  assert.equal(agoLabel(at('2026-12-02T09:00:00Z'), now), 'hace 5 días');
});

test('dayKey usa hora de Buenos Aires (UTC-3): 01:00Z del 8 es todavía el 7', () => {
  assert.equal(dayKey(at('2026-12-08T01:00:00Z')), '2026-12-07');
});

test('weekDays: 7 días desde hoy, marca hoy y agrupa piezas por día local', () => {
  const now = at('2026-12-07T15:00:00Z');
  const items = [
    { id: 'x', date: at('2026-12-07T23:30:00Z') }, // 20:30 AR hoy
    { id: 'y', date: at('2026-12-09T13:00:00Z') },
    { id: 'z', date: at('2026-12-30T13:00:00Z') }, // fuera de la semana
    { id: 'n', date: null },
  ];
  const w = weekDays(items, now);
  assert.equal(w.length, 7);
  assert.equal(w[0].today, true);
  assert.deepEqual(w[0].items.map((i) => i.id), ['x']);
  assert.deepEqual(w[2].items.map((i) => i.id), ['y']);
  assert.equal(w.flatMap((d) => d.items).length, 2);
});
