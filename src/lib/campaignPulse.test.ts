import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campaignPulse } from './campaignPulse.ts';

const now = new Date('2026-12-10T15:00:00-03:00');
const cp = (id: string, iso: string | null, published = false): any => ({
  id, jobIdMotor: id, campaignId: 'k', date: iso ? new Date(iso) : null,
  type: 'reel', platform: null, coverUrl: null, mediaUrls: [], caption: null, permalink: null, published,
});
const tr = (id: string, publishStatus: string | null, msg: string | null = null): any => ({
  id, jobIdMotor: id, title: `T-${id}`, publishStatus, publishErrorMessage: msg,
});

test('vacío', () => {
  const p = campaignPulse([], [], now);
  assert.equal(p.phase, 'empty');
  assert.equal(p.totalDays, 0);
});

test('en curso: día 10 de 30', () => {
  const p = campaignPulse([cp('a', '2026-12-01T10:00:00-03:00'), cp('b', '2026-12-30T10:00:00-03:00')], [], now);
  assert.equal(p.phase, 'running');
  assert.equal(p.totalDays, 30);
  assert.equal(p.day, 10);
});

test('antes del inicio: upcoming', () => {
  const p = campaignPulse([cp('a', '2026-12-01T10:00:00-03:00'), cp('b', '2026-12-30T10:00:00-03:00')], [], new Date('2026-11-28T12:00:00-03:00'));
  assert.equal(p.phase, 'upcoming');
  assert.equal(p.daysToStart, 3);
  assert.equal(p.day, 0);
});

test('después del fin: finished', () => {
  const p = campaignPulse([cp('a', '2026-12-01T10:00:00-03:00'), cp('b', '2026-12-30T10:00:00-03:00', true)], [], new Date('2027-01-05T12:00:00-03:00'));
  assert.equal(p.phase, 'finished');
  assert.ok(p.day <= p.totalDays);
});

test('next y lastPublished', () => {
  const p = campaignPulse([
    cp('p1', '2026-12-08T10:00:00-03:00', true), cp('p2', '2026-12-09T10:00:00-03:00', true),
    cp('n1', '2026-12-11T10:00:00-03:00'), cp('n2', '2026-12-15T10:00:00-03:00'),
  ], [], now);
  assert.equal(p.next?.jobIdMotor, 'n1');
  assert.equal(p.lastPublished?.jobIdMotor, 'p2');
  assert.equal(p.published, 2);
  assert.equal(p.total, 4);
});

test('todo publicado: next null', () => {
  const p = campaignPulse([cp('a', '2026-12-08T10:00:00-03:00', true)], [], now);
  assert.equal(p.next, null);
});

test('trabada solo pasados 30 min', () => {
  const ok = campaignPulse([cp('a', '2026-12-10T14:40:00-03:00')], [], now);
  assert.equal(ok.stuck.length, 0);
  const late = campaignPulse([cp('a', '2026-12-10T14:20:00-03:00')], [], now);
  assert.equal(late.stuck.length, 1);
});

test('errores desde el tracker', () => {
  const p = campaignPulse([cp('a', '2026-12-12T10:00:00-03:00')], [tr('a', 'error', 'token vencido'), tr('b', 'published')], now);
  assert.deepEqual(p.errors, [{ jobIdMotor: 'a', title: 'T-a', message: 'token vencido' }]);
});

test('piezas sin fecha se ignoran', () => {
  const p = campaignPulse([cp('a', null), cp('b', '2026-12-12T10:00:00-03:00')], [], now);
  assert.equal(p.total, 1);
});
