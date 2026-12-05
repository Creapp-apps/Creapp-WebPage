import { zipSync } from 'fflate';
import type { CalendarPiece } from './calendarTypes';

const extOf = (url: string, fallback: string): string => {
  const m = url.split('?')[0].match(/\.([a-z0-9]{2,4})$/i);
  return m ? m[1].toLowerCase() : fallback;
};

const baseName = (piece: CalendarPiece): string => {
  const day = piece.date ? piece.date.toISOString().slice(0, 10) : 'pieza';
  return `${day}_${piece.type}_${piece.jobIdMotor || piece.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
};

const fetchBytes = async (url: string): Promise<Uint8Array> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};

const saveBlob = (blob: Blob, filename: string): void => {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
};

/** Descarga el video (reel/historia) o las láminas sueltas. Si el bucket no permite fetch (CORS), abre el archivo directo. */
export async function downloadPieceMedia(piece: CalendarPiece): Promise<void> {
  const first = piece.mediaUrls[0];
  if (!first) throw new Error('La pieza no tiene archivos.');
  if (piece.type === 'carousel') return downloadPieceZip(piece);
  try {
    saveBlob(new Blob([await fetchBytes(first)], { type: 'video/mp4' }), `${baseName(piece)}.${extOf(first, 'mp4')}`);
  } catch {
    window.open(first, '_blank', 'noopener');
  }
}

/** ZIP con video/láminas + portada + copy. */
export async function downloadPieceZip(piece: CalendarPiece): Promise<void> {
  const name = baseName(piece);
  const files: Record<string, Uint8Array> = {};
  const jobs: Promise<void>[] = [];
  const add = (path: string, url: string) =>
    jobs.push(fetchBytes(url).then((b) => { files[`${name}/${path}`] = b; }));

  if (piece.type === 'carousel') {
    piece.mediaUrls.forEach((u, i) => add(`lamina_${String(i + 1).padStart(2, '0')}.${extOf(u, 'png')}`, u));
  } else if (piece.mediaUrls[0]) {
    add(`video.${extOf(piece.mediaUrls[0], 'mp4')}`, piece.mediaUrls[0]);
  }
  if (piece.coverUrl) add(`portada.${extOf(piece.coverUrl, 'jpg')}`, piece.coverUrl);
  await Promise.all(jobs);
  if (piece.caption) files[`${name}/copy.txt`] = new TextEncoder().encode(piece.caption);
  if (Object.keys(files).length === 0) throw new Error('La pieza no tiene archivos.');

  // store-only (nivel 0): video/JPG/PNG ya vienen comprimidos
  const zipped = zipSync(files, { level: 0 });
  saveBlob(new Blob([zipped], { type: 'application/zip' }), `${name}.zip`);
}
