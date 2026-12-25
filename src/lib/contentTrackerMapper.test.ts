import test from 'node:test';
import assert from 'node:assert/strict';
import { mapTracker } from './contentTrackerMapper.ts';

const clients = [
  { id: 'c1', slug: 'cardoso', name: 'Cardoso', logo_url: 'https://r2/l.png' },
  { id: 'c2', slug: 'vacio', name: 'Vacío', logo_url: null },
];
const campaigns = [
  { id: 'k1', client_id: 'c1', title: 'Noviembre', month: '2026-11-01', slug: 'noviembre', status: 'active' },
  { id: 'k2', client_id: 'c1', title: null, month: null, slug: 'sin-mes', status: 'closed' },
];
const jobs = [
  { id: 'j1', campaign_id: 'k1', client_id: 'c1', type: 'reel', title: 'R1', client_visible: true, sent_at: null, production_stage: null, rendered: true, job_id_motor: 'm' },
  { id: 'j2', campaign_id: 'k1', client_id: 'c1', type: 'carousel', title: 'C1', client_visible: true, sent_at: null, production_stage: null, rendered: true, job_id_motor: 'm' },
  { id: 'j3', campaign_id: 'k2', client_id: 'c1', type: 'reel', title: 'R2', client_visible: true, sent_at: null, production_stage: null, rendered: true, job_id_motor: 'm' },
];
const assets = [
  { job_id: 'j1', kind: 'mp4', url: 'https://r2/j1.mp4' },
  { job_id: 'j1', kind: 'cover_9_16', url: 'https://r2/j1.png' },
  { job_id: 'j2', kind: 'slide', url: 'https://r2/j2-s1.png' },
];
const approvals = [
  { job_id: 'j1', client_user_id: 'u1', decision: 'changes_requested', comment: 'viejo', created_at: '2026-11-01T10:00:00Z' },
  { job_id: 'j1', client_user_id: 'u1', decision: 'approved', comment: 'ok', created_at: '2026-11-02T10:00:00Z' },
  { job_id: 'j2', client_user_id: 'u2', decision: 'changes_requested', comment: 'cambiar', created_at: '2026-11-03T10:00:00Z' },
];
const profiles = [
  { id: 'u1', email: 'a@x.com', full_name: 'Ana' },
  { id: 'u2', email: 'b@x.com', full_name: null },
];

test('mapTracker agrupa cliente→campaña→pieza', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles);
  assert.equal(r.clients.length, 2);
  const c = r.clients[0];
  assert.equal(c.logoUrl, 'https://r2/l.png');
  assert.equal(c.campaigns.length, 2);
  assert.deepEqual(c.campaigns[0].pieces.map(p => p.id), ['j1', 'j2']);
  assert.equal(r.clients[1].campaigns.length, 0);
});

test('estado por última approval; sin approval = sent', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles);
  const [j1, j2] = r.clients[0].campaigns[0].pieces;
  assert.equal(j1.status, 'approved');
  assert.equal(j1.lastComment, 'ok');
  assert.equal(j1.lastDecisionAt, '2026-11-02T10:00:00Z');
  assert.equal(j1.lastDecisionBy, 'Ana');
  assert.equal(j2.status, 'changes_requested');
  assert.equal(j2.lastDecisionBy, 'b@x.com');
  const j3 = r.clients[0].campaigns[1].pieces[0];
  assert.equal(j3.status, 'sent');
  assert.equal(j3.lastComment, null);
  assert.equal(j3.lastDecisionAt, null);
  assert.equal(j3.lastDecisionBy, null);
});

test('coverUrl: primera cover/slide, sino null', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles);
  const [j1, j2] = r.clients[0].campaigns[0].pieces;
  assert.equal(j1.coverUrl, 'https://r2/j1.png');
  assert.equal(j2.coverUrl, 'https://r2/j2-s1.png');
  assert.equal(r.clients[0].campaigns[1].pieces[0].coverUrl, null);
});

test('counts por cliente y totals', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles);
  assert.deepEqual(r.clients[0].counts, { total: 3, approved: 1, changes: 1, pending: 1, drafts: 0, scheduled: 0 });
  assert.deepEqual(r.clients[1].counts, { total: 0, approved: 0, changes: 0, pending: 0, drafts: 0, scheduled: 0 });
  assert.deepEqual(r.totals, { clients: 2, total: 3, approved: 1, changes: 1, pending: 1, drafts: 0, scheduled: 0 });
});

const jb = (id: string, over: any = {}): any => ({ id, campaign_id: 'k1', client_id: 'c1', type: 'reel', title: id, client_visible: true, sent_at: null, production_stage: null, rendered: true, job_id_motor: 'm', ...over });

test('borrador: client_visible=false cuenta en drafts y no en buckets', () => {
  const r = mapTracker(clients, campaigns, [jb('d1', { client_visible: false }), jb('s1')], [], [], []);
  assert.deepEqual(r.clients[0].counts, { total: 2, approved: 0, changes: 0, pending: 1, drafts: 1, scheduled: 0 });
});

test('nueva versión: sent_at posterior a la última approval => sent', () => {
  const ap = [{ job_id: 'v1', client_user_id: 'u1', decision: 'approved', comment: null, created_at: '2026-11-02T10:00:00Z' }];
  const r = mapTracker(clients, campaigns, [jb('v1', { sent_at: '2026-11-05T10:00:00Z' }), jb('v2', { sent_at: '2026-11-01T10:00:00Z' })],
    [], [...ap, { ...ap[0], job_id: 'v2' }], profiles);
  const [v1, v2] = r.clients[0].campaigns[0].pieces;
  assert.equal(v1.status, 'sent');
  assert.equal(v2.status, 'approved');
});

test('campaña lleva slug y status normalizado', () => {
  const r = mapTracker(clients, campaigns, [], [], [], []);
  assert.equal(r.clients[0].campaigns[0].slug, 'noviembre');
  assert.equal(r.clients[0].campaigns[0].status, 'active');
  assert.equal(r.clients[0].campaigns[1].status, 'closed');
  const r2 = mapTracker(clients, [{ ...campaigns[0], status: 'raro' }], [], [], [], []);
  assert.equal(r2.clients[0].campaigns[0].status, 'active');
});

// jb() ya existe más arriba en este archivo (helper de fixture).
const jobsDistinct = [jb('p1', { job_id_motor: 'motor-1' }), jb('p2', { job_id_motor: 'motor-2' })];

test('publishStatus se resuelve por slug del cliente + job_id_motor, sin cruzarse entre piezas', () => {
  // scheduled_posts.client_id es el SLUG ('cardoso'), no el uuid de clients.id
  // ('c1') — a propósito distintos acá, para que este test de verdad
  // ejercite la traducción slug<->uuid del join (y no un falso positivo).
  const rows = [
    { client_id: 'cardoso', job_id: 'motor-1', status: 'containerizing', error_message: null },
    { client_id: 'cardoso', job_id: 'motor-2', status: 'published', error_message: null },
  ];
  const r = mapTracker(clients, campaigns, jobsDistinct, [], [], [], rows);
  const [p1, p2] = r.clients[0].campaigns[0].pieces;
  assert.equal(p1.publishStatus, 'containerizing');
  assert.equal(p2.publishStatus, 'published');
});

test('publishStatus es null si no hay fila en scheduled_posts (sin programar)', () => {
  const r = mapTracker(clients, campaigns, jobsDistinct, [], [], [], []);
  const [p1, p2] = r.clients[0].campaigns[0].pieces;
  assert.equal(p1.publishStatus, null);
  assert.equal(p2.publishStatus, null);
  assert.equal(p1.publishErrorMessage, null);
});

test('publishStatus error expone error_message', () => {
  const rows = [{ client_id: 'cardoso', job_id: 'motor-1', status: 'error', error_message: 'Falta META_ACCESS_TOKEN__dental_ia' }];
  const r = mapTracker(clients, campaigns, jobsDistinct, [], [], [], rows);
  const [p1, p2] = r.clients[0].campaigns[0].pieces;
  assert.equal(p1.publishStatus, 'error');
  assert.equal(p1.publishErrorMessage, 'Falta META_ACCESS_TOKEN__dental_ia');
  assert.equal(p2.publishStatus, null);
});

test('mapTracker sin scheduledPosts (parámetro omitido) sigue funcionando — retrocompatible', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles);
  assert.equal(r.clients[0].campaigns[0].pieces[0].publishStatus, null);
});

// --- Modo en vivo: cliente que publicó directo (scheduled_posts sin content_campaigns) ---
const liveRows: any[] = [
  { id: 'sp1', client_id: 'vacio', job_id: 'mv1', status: 'published', error_message: null, cover_r2_url: 'https://r2/v1.png', scheduled_at: '2026-11-28T16:00:00Z', platform: 'instagram_reel', caption: 'Hola' },
  { id: 'sp2', client_id: 'vacio', job_id: 'mv2', status: 'queued', error_message: null, cover_r2_url: null, scheduled_at: '2026-11-30T20:00:00Z', platform: 'instagram_carousel', caption: null },
];

test('modo en vivo: cliente sin content_campaigns + con scheduled_posts => 1 campaña live', () => {
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, liveRows);
  const vacio = r.clients[1]; // c2 'vacio' no tiene content_campaigns
  assert.equal(vacio.campaigns.length, 1);
  const cg = vacio.campaigns[0];
  assert.equal(cg.live, true);
  assert.equal(cg.id, 'live:vacio');
  assert.equal(cg.slug, 'vacio');
  assert.equal(cg.month, '2026-11');
  assert.equal(cg.pieces.length, 2);
  const [a, b] = cg.pieces;
  assert.equal(a.id, 'sp1');
  assert.equal(a.live, true);
  assert.equal(a.coverUrl, 'https://r2/v1.png');
  assert.equal(a.publishStatus, 'published');
  assert.equal(a.type, 'reel');
  assert.equal(b.type, 'carousel');
  assert.equal(b.publishStatus, 'queued');
  // Las piezas en vivo NO inflan los counts de review.
  assert.deepEqual(vacio.counts, { total: 0, approved: 0, changes: 0, pending: 0, drafts: 0, scheduled: 0 });
});

test('modo en vivo: filas canceladas se excluyen del grupo en vivo', () => {
  const rows: any[] = [
    { id: 'sp1', client_id: 'vacio', job_id: 'mv1', status: 'published', error_message: null, cover_r2_url: null, scheduled_at: '2026-11-28T16:00:00Z', platform: 'instagram_reel', caption: null },
    { id: 'sp2', client_id: 'vacio', job_id: 'mv2', status: 'cancelled', error_message: null, cover_r2_url: null, scheduled_at: '2026-11-29T16:00:00Z', platform: 'instagram_reel', caption: null },
  ];
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, rows);
  const vacio = r.clients[1];
  assert.equal(vacio.campaigns.length, 1);
  assert.deepEqual(vacio.campaigns[0].pieces.map(p => p.id), ['sp1']);
});

test('modo en vivo: si todas las filas están canceladas, no hay grupo en vivo', () => {
  const rows: any[] = [{ id: 'x', client_id: 'vacio', job_id: 'y', status: 'cancelled', error_message: null, cover_r2_url: null, scheduled_at: null, platform: null, caption: null }];
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, rows);
  assert.equal(r.clients[1].campaigns.length, 0);
});

test('modo en vivo: cliente CON content_campaigns recibe grupo en vivo SOLO por las programadas huérfanas', () => {
  const known = jobs.find((j) => j.job_id_motor)!.job_id_motor;
  const rows: any[] = [
    { id: 'x', client_id: 'cardoso', job_id: 'huerfana', status: 'queued', error_message: null, cover_r2_url: null, scheduled_at: '2026-11-10T10:00:00Z', platform: 'instagram_reel', caption: null },
    { id: 'y', client_id: 'cardoso', job_id: known, status: 'queued', error_message: null, cover_r2_url: null, scheduled_at: '2026-11-11T10:00:00Z', platform: 'instagram_reel', caption: null },
  ];
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, rows);
  const live = r.clients[0].campaigns.filter((c) => c.live);
  assert.equal(live.length, 1);
  assert.deepEqual(live[0].pieces.map((p) => p.jobIdMotor), ['huerfana']); // la que ya es content_job no se duplica
  assert.equal(r.clients[0].campaigns.length, 3);
});

test('modo en vivo: la pieza lleva mediaUrls, caption, permalink, publishAt y platform (preview/countdown)', () => {
  const rows: any[] = [{ id: 'sp1', client_id: 'vacio', job_id: 'mv1', status: 'queued', error_message: null, cover_r2_url: null, scheduled_at: '2026-12-01T18:00:00Z', platform: 'instagram_story', caption: 'Hola', media_r2_urls: ['https://r2/final.mp4'], permalink: 'https://ig/p/x' }];
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, rows);
  const p = r.clients[1].campaigns[0].pieces[0];
  assert.deepEqual(p.mediaUrls, ['https://r2/final.mp4']);
  assert.equal(p.caption, 'Hola');
  assert.equal(p.permalink, 'https://ig/p/x');
  assert.equal(p.publishAt, '2026-12-01T18:00:00Z');
  assert.equal(p.platform, 'instagram_story');
  assert.equal(p.type, 'story');
});

test('awaitingReply: último mensaje del cliente sin respuesta del equipo', () => {
  const msgs = [
    { job_id: 'j1', author_role: 'client', body: 'Revisate la descripción', created_at: '2026-11-04T10:00:00Z' },
    { job_id: 'j2', author_role: 'client', body: 'hola', created_at: '2026-11-04T10:00:00Z' },
    { job_id: 'j2', author_role: 'team', body: 'listo', created_at: '2026-11-04T11:00:00Z' },
  ];
  const r = mapTracker(clients, campaigns, jobs, assets, approvals, profiles, [], msgs);
  const pieces = r.clients[0].campaigns.flatMap((k) => k.pieces);
  const j1 = pieces.find((p) => p.id === 'j1')!;
  const j2 = pieces.find((p) => p.id === 'j2')!;
  assert.equal(j1.awaitingReply, true);
  assert.equal(j1.pendingClientMessage, 'Revisate la descripción');
  assert.equal(j2.awaitingReply, false);
  assert.equal(pieces.find((p) => p.id === 'j3')!.awaitingReply, false);
});

test('pieza programada o publicada no cuenta como sin revisar', () => {
  const sp = (job_id: string, status: string) => ({ client_id: 'cardoso', job_id, status, error_message: null });
  const mk = (id: string, visible: boolean) => ({ ...jobs[0], id, job_id_motor: id, client_visible: visible });
  const r = mapTracker(clients, campaigns, [mk('q', true), mk('p', false), mk('e', true), mk('x', true), mk('n', true)], [], [], [], [
    sp('q', 'queued'), sp('p', 'published'), sp('e', 'error'), sp('x', 'cancelled'),
  ]);
  const c = r.clients[0].counts;
  assert.equal(c.pending, 3); // error, cancelada y sin programar siguen esperando revisión
  assert.equal(c.scheduled, 2); // cuenta también la programada que el cliente no ve
  assert.equal(r.totals.scheduled, 2);
});

test('una fila cancelada no tapa a la programada vigente', () => {
  const sp = (status: string) => ({ client_id: 'cardoso', job_id: 'm', status, error_message: null });
  const r = mapTracker(clients, campaigns, [jobs[0]], [], [], [], [sp('cancelled'), sp('queued')]);
  assert.equal(r.clients[0].campaigns[0].pieces[0].publishStatus, 'queued');
});
