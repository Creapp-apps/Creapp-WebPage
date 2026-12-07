// Lógica pura del home del portal: próximas publicaciones (futuras, ordenadas).
// Ver spec §5.2. Genérico sobre cualquier ítem con `date: Date | null`.

/** La publicación futura más cercana (date > now), o null. */
export function nextPublication<T extends { date: Date | null }>(items: T[], now: Date): T | null {
  return upcomingPublications(items, now, 1)[0] ?? null;
}

/** Las publicaciones futuras ordenadas ascendente, hasta `limit` (default 3). */
export function upcomingPublications<T extends { date: Date | null }>(items: T[], now: Date, limit = 3): T[] {
  return items
    .filter((x): x is T & { date: Date } => x.date != null && x.date.getTime() > now.getTime())
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, limit);
}

const TZ = 'America/Argentina/Buenos_Aires';
const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** "YYYY-MM-DD" del día calendario en hora de Buenos Aires. */
export const dayKey = (d: Date): string => dayKeyFmt.format(d);

/** La última pieza ya publicada (fecha más reciente), o null. */
export function lastPublished<T extends { date: Date | null; published: boolean }>(items: T[]): T | null {
  return items
    .filter((x): x is T & { date: Date } => x.published && x.date != null)
    .sort((a, b) => b.date.getTime() - a.date.getTime())[0] ?? null;
}

/** "hace 5 min", "hace 3 h", "hace 2 días"… */
export function agoLabel(d: Date, now: Date): string {
  const s = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return 'hace instantes';
  const m = Math.floor(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

export type WeekDay<T> = { key: string; wd: string; num: string; today: boolean; items: T[] };

/** Los 7 días desde hoy (hora de Buenos Aires), con las piezas que caen en cada uno. */
export function weekDays<T extends { date: Date | null }>(items: T[], now: Date): WeekDay<T>[] {
  const wdFmt = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'short' });
  const numFmt = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: 'numeric' });
  const todayKey = dayKey(now);
  const byDay = new Map<string, T[]>();
  for (const it of items) {
    if (!it.date) continue;
    const k = dayKey(it.date);
    byDay.set(k, [...(byDay.get(k) ?? []), it]);
  }
  const out: WeekDay<T>[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const k = dayKey(d);
    out.push({ key: k, wd: wdFmt.format(d).replace('.', ''), num: numFmt.format(d), today: k === todayKey, items: byDay.get(k) ?? [] });
  }
  return out;
}
