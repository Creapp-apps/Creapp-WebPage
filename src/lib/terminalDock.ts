export const TERM_MIN = 320;
const TERM_MAX_ABS = 1000;

/** Ancho por defecto del cajón (el que había antes: 42 % de la ventana, tope 560 px). */
export function defaultTermWidth(viewport: number): number {
  return Math.round(Math.max(TERM_MIN, Math.min(viewport * 0.42, 560)));
}

/** Limita el ancho: mínimo usable y nunca más de ~70 % de la ventana (siempre queda contenido visible). */
export function clampTermWidth(w: number, viewport: number): number {
  const max = Math.max(TERM_MIN, Math.min(TERM_MAX_ABS, Math.round(viewport * 0.7)));
  if (!Number.isFinite(w)) return defaultTermWidth(viewport);
  return Math.round(Math.max(TERM_MIN, Math.min(w, max)));
}

/** En pantallas angostas no se acopla (empujar el contenido lo dejaría inservible): se superpone. */
export const DOCK_MIN_VIEWPORT = 1100;
export function canDock(viewport: number): boolean {
  return viewport >= DOCK_MIN_VIEWPORT;
}
