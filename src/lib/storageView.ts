export type StorageState = 'published' | 'scheduled' | 'error' | 'unused';
export type Recommendation = 'purge_now' | 'wait' | 'protected' | 'review';
export type Target = 'cloud' | 'local';

export interface StorageItem {
  job_id: string;
  title: string;
  client_id: string | null;
  campaign_id: string | null;
  type: string;
  state: StorageState;
  published_days: number | null;
  scheduled_at: string | null;
  cloud_bytes: number;
  local_bytes: number;
  recommendation: Recommendation;
}

export interface Filters {
  client: string;
  state: StorageState | 'all';
  minDays: number;
  location: 'all' | 'cloud' | 'local';
}

export function filterItems(items: StorageItem[], f: Filters): StorageItem[] {
  return items.filter((i) => {
    if (f.client !== 'all' && (i.client_id ?? '') !== f.client) return false;
    if (f.state !== 'all' && i.state !== f.state) return false;
    if (f.minDays > 0 && (i.published_days == null || i.published_days < f.minDays)) return false;
    if (f.location === 'cloud' && i.cloud_bytes <= 0) return false;
    if (f.location === 'local' && i.local_bytes <= 0) return false;
    return true;
  });
}

function bytesFor(i: StorageItem, targets: Target[]): number {
  return (targets.includes('cloud') ? i.cloud_bytes : 0) + (targets.includes('local') ? i.local_bytes : 0);
}

export function releasableBytes(items: StorageItem[], targets: Target[]): number {
  return items.filter((i) => i.recommendation === 'purge_now').reduce((s, i) => s + bytesFor(i, targets), 0);
}

export function selectionBytes(items: StorageItem[], ids: Set<string>, targets: Target[]): number {
  return items.filter((i) => ids.has(i.job_id)).reduce((s, i) => s + bytesFor(i, targets), 0);
}

export function formatBytes(b: number): string {
  const n = Number(b) || 0;
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return n + ' B';
}

export function defaultSort(items: StorageItem[]): StorageItem[] {
  return [...items].sort((a, b) => {
    const pa = a.recommendation === 'protected' ? 1 : 0;
    const pb = b.recommendation === 'protected' ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return b.cloud_bytes + b.local_bytes - (a.cloud_bytes + a.local_bytes);
  });
}
