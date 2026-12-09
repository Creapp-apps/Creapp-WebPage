import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizePiece, pickMediaUrl, safeFilename } from './downloadProxy';

test('authorizePiece: inexistente 404, ajeno 403, cancelada 404, propia (publicada o no) ok', () => {
  const row = (c: string, s: string) => ({ client_id: c, status: s, media_r2_urls: ['u'] });
  assert.deepEqual(authorizePiece(null, ['a']), { ok: false, status: 404 });
  assert.deepEqual(authorizePiece(row('b', 'published'), ['a']), { ok: false, status: 403 });
  assert.deepEqual(authorizePiece(row('a', 'cancelled'), ['a']), { ok: false, status: 404 });
  assert.deepEqual(authorizePiece(row('a', 'queued'), ['a']), { ok: true });
  assert.deepEqual(authorizePiece(row('a', 'published'), ['a']), { ok: true });
});

test('authorizePiece: programada liberada ok; programada con job oculto 404; publicada siempre ok', () => {
  const row = (s: string) => ({ client_id: 'a', status: s, media_r2_urls: ['u'] });
  assert.deepEqual(authorizePiece(row('queued'), ['a'], { jobHidden: false }), { ok: true });
  assert.deepEqual(authorizePiece(row('queued'), ['a'], { jobHidden: true }), { ok: false, status: 404 });
  assert.deepEqual(authorizePiece(row('published'), ['a'], { jobHidden: true }), { ok: true });
});

test('authorizePiece: ownership 403 se evalua antes que published 404', () => {
  assert.deepEqual(authorizePiece({ client_id: 'b', status: 'draft', media_r2_urls: null }, ['a']), { ok: false, status: 403 });
});

test('pickMediaUrl devuelve el media por indice o null', () => {
  assert.equal(pickMediaUrl({ client_id: 'a', status: 'published', media_r2_urls: ['x', 'y'] }, 1), 'y');
  assert.equal(pickMediaUrl({ client_id: 'a', status: 'published', media_r2_urls: ['x'] }, 5), null);
  assert.equal(pickMediaUrl({ client_id: 'a', status: 'published', media_r2_urls: null }, 0), null);
});

test('safeFilename arma slug-type-fecha.ext', () => {
  assert.equal(
    safeFilename({ brand: 'Cardoso Propiedades', type: 'reel', date: '2026-11-20T12:00:00Z', url: 'https://r2/x/final.mp4' }),
    'cardoso-propiedades-reel-2026-11-20.mp4',
  );
});

test('safeFilename: date null usa pieza, ext default mp4, slug solo [a-z0-9-]', () => {
  assert.equal(
    safeFilename({ brand: 'Acme & Co. (Ñandú)!', type: 'carousel', date: null, url: 'https://r2/x/archivo' }),
    'acme-co-nandu-carousel-pieza.mp4',
  );
});

test('safeFilename: ext tomada del path ignorando query', () => {
  assert.equal(
    safeFilename({ brand: 'X', type: 'story', date: '2026-01-02', url: 'https://r2/x/a.png?v=3' }),
    'x-story-2026-01-02.png',
  );
});

test('safeFilename trata guion bajo como separador', () => {
  assert.equal(
    safeFilename({ brand: 'cardoso_propiedades', type: 'reel', date: '2026-11-20T12:00:00Z', url: 'https://r2/x/final.mp4' }),
    'cardoso-propiedades-reel-2026-11-20.mp4',
  );
});

import { pickMedia } from './downloadProxy.ts';

test('pickMedia: share usa la copia liviana si existe', () => {
  const row = { client_id: 'c', status: 'published', media_r2_urls: ['o.mp4'], share_r2_urls: ['s.mp4'] };
  assert.deepEqual(pickMedia(row, 0, 'share'), { url: 's.mp4', variant: 'share' });
  assert.deepEqual(pickMedia(row, 0, 'original'), { url: 'o.mp4', variant: 'original' });
});

test('pickMedia: share cae al original si no hay copia (columna null, vacía o sin entrada)', () => {
  for (const share of [null, undefined, [], [null]]) {
    const row = { client_id: 'c', status: 'published', media_r2_urls: ['o.mp4'], share_r2_urls: share as any };
    assert.deepEqual(pickMedia(row, 0, 'share'), { url: 'o.mp4', variant: 'original' });
  }
  assert.equal(pickMedia({ client_id: 'c', status: 'published', media_r2_urls: null }, 0, 'share'), null);
});
