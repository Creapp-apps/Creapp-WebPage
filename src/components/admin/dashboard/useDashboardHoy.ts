import { useCallback, useEffect, useState } from 'react';
import { getLaunchesOverview, subscribeLaunches, type LaunchesOverview } from '@/lib/launchesService';
import { attentionPieces } from '@/lib/contentTrackerView';
import { getTrackerOverview, subscribeTracker, type TrackerOverview } from '@/lib/contentTrackerService';
import type { LaunchPiece } from '@/lib/launchesTypes';
import { computeCronHealth, type CronHealth } from '@/lib/launchesView';
import { buildClientHealth, nextAgencyPublication, nextAgencyBatch, type ClientHealth } from '@/lib/dashboardHoy';

const UNKNOWN_CRON: CronHealth = { state: 'stale', lastRunAt: null, ageMin: null };

export interface DashboardHoy {
  loading: boolean;
  clients: ClientHealth[];
  next: ReturnType<typeof nextAgencyPublication>;
  batch: LaunchPiece[];
  cron: CronHealth;
  warnings: string[];
  attention: ReturnType<typeof attentionPieces>;
  now: Date;
}

/** Datos del tablero "Hoy": lanzamientos + tracker de campañas, con realtime y tolerancia a que falle una fuente. */
export function useDashboardHoy(): DashboardHoy {
  const [launches, setLaunches] = useState<LaunchesOverview | null>(null);
  const [tracker, setTracker] = useState<TrackerOverview | null>(null);
  const [failed, setFailed] = useState<{ launches: boolean; tracker: boolean }>({ launches: false, tracker: false });
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const [l, t] = await Promise.allSettled([getLaunchesOverview(), getTrackerOverview()]);
    if (l.status === 'fulfilled') setLaunches(l.value);
    if (t.status === 'fulfilled') setTracker(t.value);
    setFailed({ launches: l.status === 'rejected', tracker: t.status === 'rejected' });
    setNow(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const offL = subscribeLaunches(() => { void load(); });
    const offT = subscribeTracker(() => { void load(); });
    const tick = setInterval(() => setNow(new Date()), 30_000);
    return () => { offL(); offT(); clearInterval(tick); };
  }, [load]);

  const cron = launches ? computeCronHealth(launches.cronRuns, now) : UNKNOWN_CRON;
  const clients = buildClientHealth({
    pieces: launches?.pieces ?? [],
    clients: tracker?.clients ?? [],
    cronState: launches ? cron.state : 'ok', // sin datos de lanzamientos no se acusa al cron
    now,
  });
  const warnings: string[] = [];
  if (failed.launches) warnings.push('No se pudieron leer las publicaciones');
  if (failed.tracker) warnings.push('No se pudieron leer las campañas');

  return { loading, attention: attentionPieces(tracker?.clients ?? []), clients, next: nextAgencyPublication(clients), batch: nextAgencyBatch(launches?.pieces ?? []), cron, warnings, now };
}
