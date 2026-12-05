import type { TrackerClient } from './contentTrackerTypes';

export type Tone = 'ok' | 'warn' | 'bad' | 'idle';
export interface ConnectionIndicator { id: 'instagram' | 'publishing'; label: string; tone: Tone; text: string; hint?: string }

/** Indicadores de conexión de un cliente, en lenguaje llano, a partir de lo que hay en Supabase. */
export function clientConnections(
  client: Pick<TrackerClient, 'campaigns'>,
  igAccounts: string[],
): ConnectionIndicator[] {
  const pieces = client.campaigns.flatMap((c) => c.pieces);
  const errors = pieces.filter((p) => p.publishStatus === 'error').length;
  const published = pieces.filter((p) => p.publishStatus === 'published').length;

  const instagram: ConnectionIndicator = igAccounts.length > 0
    ? { id: 'instagram', label: 'Instagram', tone: 'ok', text: 'Cuenta conectada' }
    : { id: 'instagram', label: 'Instagram', tone: 'warn', text: 'Sin cuenta vinculada', hint: 'Pedile a tu IA que conecte la cuenta de Instagram de este cliente.' };

  const publishing: ConnectionIndicator = errors > 0
    ? { id: 'publishing', label: 'Publicaciones', tone: 'bad', text: `${errors} ${errors === 1 ? 'pieza con error' : 'piezas con error'}`, hint: 'Revisalas en Lanzamientos.' }
    : published > 0
      ? { id: 'publishing', label: 'Publicaciones', tone: 'ok', text: 'Saliendo sin errores' }
      : { id: 'publishing', label: 'Publicaciones', tone: 'idle', text: 'Todavía no se publicó nada' };

  return [instagram, publishing];
}
