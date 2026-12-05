import type { StorageItem, Target } from './storageView';

const BASE = 'http://localhost:8000';

export interface Inventory {
  available: { cloud: boolean; local: boolean; state: boolean };
  jobs: StorageItem[];
  totals: { cloud_bytes: number; local_bytes: number };
}
export interface PurgeResult {
  freed_cloud_bytes: number;
  freed_local_bytes: number;
  results: { job_id: string; purged: boolean; reason?: string | null }[];
}
export interface HistoryEntry { ts: string; job_id: string; targets: Target[]; freed_cloud_bytes: number; freed_local_bytes: number }
export interface TrashItem { job_id: string; ts: string; bytes: number }
export interface R2Usage { available: boolean; total_bytes: number; limit_bytes: number; pct: number; alert: boolean }

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(BASE + path, { ...init, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}
const post = (body: unknown): RequestInit => ({
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export const fetchInventory = () => call<Inventory>('/api/storage/inventory');
export const fetchUsage = () => call<{ usage: R2Usage }>('/api/storage/usage').then((r) => r.usage);
export const purgeJobs = (jobIds: string[], targets: Target[], forceUnused = false) =>
  call<PurgeResult>('/api/storage/purge', post({ job_ids: jobIds, targets, force_unused: forceUnused, confirm: true }));
export const restoreJob = (jobId: string) => call<{ restored: boolean; reason: string }>('/api/storage/restore', post({ job_id: jobId }));
export const fetchHistory = () => call<{ items: HistoryEntry[] }>('/api/storage/history').then((r) => r.items);
export const fetchTrash = () => call<{ items: TrashItem[] }>('/api/storage/trash').then((r) => r.items);
