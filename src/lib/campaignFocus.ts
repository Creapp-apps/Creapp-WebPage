// Foco de navegación hacia una campaña concreta (ej. desde la ficha de Clientes).
// La pestaña "Campañas de Contenido" lo consume una sola vez al montarse.
const KEY = 'creapp.campaignFocus';

export function setCampaignFocus(campaignId: string): void {
  try { sessionStorage.setItem(KEY, campaignId); } catch { /* sin storage: navega sin foco */ }
}

export function consumeCampaignFocus(): string | null {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) sessionStorage.removeItem(KEY);
    return v;
  } catch { return null; }
}
