import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildClientHealth, nextAgencyPublication, formatCountdown } from './dashboardHoy.ts';

const now = new Date('2026-12-01T12:00:00Z');
const inH = (h: number) => new Date(now.getTime() + h * 3600000).toISOString();
const inMin = (m: number) => new Date(now.getTime() + m * 60000).toISOString();

const piece = (o: Record<string, unknown> = {}): any => ({
  id: 'p1', clientId: 'cardoso', clientName: 'Cardoso', jobId: 'j1', title: 'Reel Elordi', type: 'reel',
  coverUrl: 'c.jpg', status: 'queued', scheduledAt: inH(5), updatedAt: now.toISOString(),
  errorMessage: null, permalink: null, stuck: false, mediaUrls: [], caption: 'copy', platform: 'instagram_reel', ...o,
});
const client = (o: Record<string, unknown> = {}): any => ({
  id: 'c1', slug: 'cardoso', name: 'Cardoso', logoUrl: null,
  campaigns: [{ id: 'k1', title: 'Diciembre', month: '2026-12', slug: 'dic', status: 'active', pieces: [
    { clientVisible: true, status: 'approved' }, { clientVisible: true, status: 'approved' },
  ] }],
  counts: { total: 2, approved: 2, changes: 0, pending: 0, drafts: 0 }, ...o,
});
const run = (pieces: any[], clients: any[], cronState: any = 'ok') => buildClientHealth({ pieces, clients, cronState, now });

test('pieza en error → rojo con título y detalle', () => {
  const [h] = run([piece({ status: 'error', errorMessage: 'Token vencido' })], [client()]);
  assert.equal(h.semaforo, 'red');
  assert.match(h.motivos[0], /Reel Elordi/);
  assert.match(h.motivos[0], /Token vencido/);
});

test('error sin errorMessage usa texto por defecto', () => {
  const [h] = run([piece({ status: 'error', errorMessage: null })], [client()]);
  assert.match(h.motivos[0], /sin detalle/);
  assert.doesNotMatch(h.motivos[0], /null/);
});

test('pieza trabada → rojo', () => {
  const [h] = run([piece({ stuck: true })], [client()]);
  assert.equal(h.semaforo, 'red');
  assert.match(h.motivos[0], /trabada/);
});

test('cron caído con piezas programadas → rojo; sin piezas → no rojo', () => {
  const [a] = run([piece()], [client()], 'down');
  assert.equal(a.semaforo, 'red');
  assert.match(a.motivos.join(' '), /cron/i);
  const [b] = run([], [client()], 'down');
  assert.notEqual(b.semaforo, 'red');
});

test('cambios pedidos y sin revisar → amarillo', () => {
  const [a] = run([piece()], [client({ counts: { total: 3, approved: 0, changes: 1, pending: 0, drafts: 0 } })]);
  assert.equal(a.semaforo, 'yellow');
  assert.ok(a.motivos.includes('1 pidió cambios'));
  const [b] = run([piece()], [client({ counts: { total: 3, approved: 0, changes: 0, pending: 3, drafts: 0 } })]);
  assert.equal(b.semaforo, 'yellow');
  assert.ok(b.motivos.includes('3 sin revisar'));
});

test('publicación inminente sin portada → amarillo; lejana → no', () => {
  const [a] = run([piece({ scheduledAt: inH(10), coverUrl: null })], [client()]);
  assert.equal(a.semaforo, 'yellow');
  const [b] = run([piece({ scheduledAt: inH(30), coverUrl: null })], [client()]);
  assert.equal(b.semaforo, 'green');
});

test('historia inminente sin portada ni caption → NO alerta (tapa = frame 0)', () => {
  const [a] = run([piece({ scheduledAt: inH(5), coverUrl: null, caption: null, platform: 'instagram_story', type: 'story' })], [client()]);
  assert.equal(a.semaforo, 'green');
  assert.deepEqual(a.motivos, []);
  const [b] = run([piece({ scheduledAt: inH(5), coverUrl: null, caption: null, platform: null, type: 'story' })], [client()]);
  assert.equal(b.semaforo, 'green');
});

test('todo ok → verde con progreso y campaña', () => {
  const [h] = run([piece()], [client()]);
  assert.equal(h.semaforo, 'green');
  assert.equal(h.campaignTitle, 'Diciembre');
  assert.deepEqual(h.progress, { approved: 2, total: 2 });
});

test('sin campaña activa ni piezas no terminales → gris', () => {
  const [h] = run([piece({ status: 'published' })], [client({ campaigns: [] })]);
  assert.equal(h.semaforo, 'gray');
  assert.equal(h.next, null);
});

test('next: el más cercano entre no terminales; ignora published, cancelled y sin fecha', () => {
  const [h] = run([
    piece({ id: 'a', title: 'Lejana', scheduledAt: inH(20) }),
    piece({ id: 'b', title: 'Cercana', scheduledAt: inH(3) }),
    piece({ id: 'c', title: 'Publicada', status: 'published', scheduledAt: inH(1) }),
    piece({ id: 'd', title: 'Cancelada', status: 'cancelled', scheduledAt: inH(1) }),
    piece({ id: 'e', title: 'Sin fecha', scheduledAt: null }),
  ], [client()]);
  assert.equal(h.next?.pieceTitle, 'Cercana');
});

test('cliente solo en lanzamientos aparece sin progreso', () => {
  const list = run([piece({ clientId: 'otro', clientName: 'Otro' })], []);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Otro');
  assert.equal(list[0].progress, null);
});

test('orden: rojo, amarillo, verde; verdes por próxima publicación', () => {
  const list = run([
    piece({ id: '1', clientId: 'g2', clientName: 'G2', scheduledAt: inH(8) }),
    piece({ id: '2', clientId: 'g1', clientName: 'G1', scheduledAt: inH(2) }),
    piece({ id: '3', clientId: 'r', clientName: 'R', status: 'error' }),
    piece({ id: '4', clientId: 'y', clientName: 'Y', scheduledAt: inH(4), coverUrl: null }),
  ], []);
  assert.deepEqual(list.map((h) => h.name), ['R', 'Y', 'G1', 'G2']);
});

test('formatCountdown', () => {
  assert.equal(formatCountdown(inMin(3 * 60 + 12), now), 'en 3 h 12 min');
  assert.equal(formatCountdown(inMin(25), now), 'en 25 min');
  assert.equal(formatCountdown(inH(50), now), 'en 2 días');
  assert.equal(formatCountdown(inMin(-40), now), 'atrasada 40 min');
});

test('nextAgencyPublication', () => {
  const list = run([
    piece({ clientId: 'a', clientName: 'A', scheduledAt: inH(6) }),
    piece({ clientId: 'b', clientName: 'B', scheduledAt: inH(2), title: 'Primera' }),
  ], []);
  const n = nextAgencyPublication(list);
  assert.equal(n?.clientName, 'B');
  assert.equal(n?.pieceTitle, 'Primera');
  assert.equal(nextAgencyPublication([]), null);
});
