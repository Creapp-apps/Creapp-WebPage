// Lógica pura del proxy de descarga de "Mis Piezas". Sin IO, sin DOM, sin Supabase.

export type ProxyRow = { client_id: string; status: string; media_r2_urls: string[] | null; share_r2_urls?: (string | null)[] | null };

export type PieceAuth = { ok: true } | { ok: false; status: 403 | 404 };

export function authorizePiece(row: ProxyRow | null, memberSlugs: string[]): PieceAuth {
  if (!row) return { ok: false, status: 404 };
  if (!memberSlugs.includes(row.client_id)) return { ok: false, status: 403 };
  // Todas las piezas de la campaña son accesibles al cliente (publicadas o no); solo las canceladas no.
  if (row.status === 'cancelled') return { ok: false, status: 404 };
  return { ok: true };
}

export type MediaVariant = 'original' | 'share';

/** Elige la URL a servir. variant='share' usa la copia liviana si existe y si no, el original. */
export function pickMedia(row: ProxyRow, index: number, variant: MediaVariant = 'original'): { url: string; variant: MediaVariant } | null {
  if (variant === 'share') {
    const s = row.share_r2_urls?.[index];
    if (s) return { url: s, variant: 'share' };
  }
  const o = row.media_r2_urls?.[index];
  return o ? { url: o, variant: 'original' } : null;
}

export function pickMediaUrl(row: ProxyRow, index: number): string | null {
  return pickMedia(row, index, 'original')?.url ?? null;
}

function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'pieza';
}

function extFromUrl(url: string): string {
  let pathname = url;
  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url.split(/[?#]/)[0];
  }
  const match = pathname.match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : 'mp4';
}

export function safeFilename(opts: { brand: string; type: string; date: string | null; url: string }): string {
  const datePart = opts.date && /^\d{4}-\d{2}-\d{2}/.test(opts.date) ? opts.date.slice(0, 10) : 'pieza';
  return `${slugify(opts.brand)}-${slugify(opts.type)}-${datePart}.${extFromUrl(opts.url)}`;
}
