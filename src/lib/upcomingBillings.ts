import type { Subscription } from './financeService';

export interface UpcomingBilling {
  id: string;
  clientName: string;
  planName: string;
  amount: number;
  currency: 'USD' | 'ARS';
  date: string;      // YYYY-MM-DD
  daysLeft: number;  // negativo = vencido
}

const BILLABLE = new Set(['active', 'pending_payment', 'overdue']);
const DAY = 86400000;

const dayStart = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Suscripciones cuyo cobro cae dentro de `windowDays` (o ya vencido), ordenadas por fecha. */
export function upcomingBillings(subs: Subscription[], now: Date, windowDays = 10): UpcomingBilling[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return subs
    .filter((s) => BILLABLE.has(s.status) && /^\d{4}-\d{2}-\d{2}/.test(s.nextBillingDate))
    .map((s) => ({
      id: s.id,
      clientName: s.companyName || s.clientName,
      planName: s.planName,
      amount: s.amount,
      currency: s.currency,
      date: s.nextBillingDate.slice(0, 10),
      daysLeft: Math.round((dayStart(s.nextBillingDate) - today) / DAY),
    }))
    .filter((b) => b.daysLeft <= windowDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function billingCountdown(daysLeft: number): string {
  if (daysLeft < 0) return `Vencido hace ${-daysLeft} d`;
  if (daysLeft === 0) return 'Hoy';
  if (daysLeft === 1) return 'Mañana';
  return `En ${daysLeft} días`;
}
