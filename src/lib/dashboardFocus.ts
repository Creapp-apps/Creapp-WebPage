// Foco de navegación desde el Dashboard: la pestaña destino lo consume una sola vez al montarse.
export interface DashboardFocus {
  tab: 'launches' | 'content_campaigns';
  clientSlug: string;
  clientName: string;
}
const KEY = 'creapp.dashboardFocus';

export function setDashboardFocus(f: DashboardFocus): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(f)); } catch { /* sin storage: navega sin foco */ }
}

export function consumeDashboardFocus(tab: DashboardFocus['tab']): DashboardFocus | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as DashboardFocus;
    if (f.tab !== tab) return null;
    sessionStorage.removeItem(KEY);
    return f;
  } catch { return null; }
}
