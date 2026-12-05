import test from 'node:test';
import assert from 'node:assert/strict';
import { mapTicket, sortTickets, type RawTicket } from './supportService.ts';

const raw = (o: Partial<RawTicket>): RawTicket => ({
  id: 'x', client_id: null, phone: '549111', branch: 'software', status: 'nuevo', summary: 's',
  structured: null, urgency: 'media', repo_target: null, created_at: '2026-12-01T10:00:00Z', ...o,
});

test('orden: urgencia alta primero, luego más reciente', () => {
  const rows = [
    raw({ id: 'a', urgency: 'media', created_at: '2026-12-03T00:00:00Z' }),
    raw({ id: 'b', urgency: 'alta', created_at: '2026-12-01T00:00:00Z' }),
    raw({ id: 'c', urgency: 'media', created_at: '2026-12-04T00:00:00Z' }),
    raw({ id: 'd', urgency: 'alta', created_at: '2026-12-02T00:00:00Z' }),
  ].map(mapTicket);
  assert.deepEqual(sortTickets(rows).map((r) => r.id), ['d', 'b', 'c', 'a']);
});

test('mapper: etiquetas en español y "Sin cliente asignado"', () => {
  const sin = mapTicket(raw({ branch: 'contenido', status: 'en_curso' }));
  assert.equal(sin.clientName, 'Sin cliente asignado');
  assert.equal(sin.hasClient, false);
  assert.equal(sin.branchLabel, 'Contenido');
  assert.equal(sin.statusLabel, 'En curso');
  assert.equal(mapTicket(raw({ clients: { name: 'Cardoso' } })).clientName, 'Cardoso');
});
