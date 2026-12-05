import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upcomingBillings, billingCountdown } from './upcomingBillings.ts';

const now = new Date(2026, 11, 4, 12);
const sub = (o: Record<string, unknown>): any => ({ id: 'x', clientName: 'A', companyName: '', planName: 'P', amount: 100, currency: 'USD', status: 'active', nextBillingDate: '2026-12-06', ...o });

test('filtra por ventana, estado y ordena', () => {
  const r = upcomingBillings([
    sub({ id: 'far', nextBillingDate: '2027-01-30' }),
    sub({ id: 'soon', nextBillingDate: '2026-12-08' }),
    sub({ id: 'late', nextBillingDate: '2026-12-01', status: 'overdue' }),
    sub({ id: 'paused', status: 'paused' }),
  ], now);
  assert.deepEqual(r.map((b) => b.id), ['late', 'soon']);
  assert.equal(r[0].daysLeft, -3);
  assert.equal(r[1].daysLeft, 4);
});
test('countdown', () => {
  assert.equal(billingCountdown(0), 'Hoy');
  assert.equal(billingCountdown(-2), 'Vencido hace 2 d');
});
