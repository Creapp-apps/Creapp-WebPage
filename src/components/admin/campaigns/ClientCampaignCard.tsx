import React from 'react';
import { ExternalLink, Eye } from 'lucide-react';
import type { TrackerClient } from '@/lib/contentTrackerTypes';
import { plural, sortCampaignsByAttention } from '@/lib/contentTrackerView';
import { CampaignGroup } from './CampaignGroup';
import { PortalAccessControl } from './PortalAccessControl';

// Base pública del portal: evita que la suite desktop (origin local 127.0.0.1:4599)
// arme un link local que rebota a /admin/login. El preview sigue siendo admin-only.
const PORTAL_BASE = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? 'https://creapp.com.ar';

export const ClientCampaignCard: React.FC<{ client: TrackerClient; onChanged: () => void }> = ({ client, onChanged }) => {
  const { counts } = client;
  return (
    <section id={`campaign-client-${client.id}`} className="rounded-2xl bg-[#0e0e12] border border-white/5 p-5 space-y-4 scroll-mt-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {client.logoUrl ? (
            <img src={client.logoUrl} alt={client.name} className="h-9 max-w-[140px] object-contain" />
          ) : (
            <h3 className="text-base font-bold text-white truncate">{client.name}</h3>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <a href={`${PORTAL_BASE}/admin/portal-preview/${client.id}`} target="_blank" rel="noopener noreferrer"
            title="Vista previa read-only de cómo ve el cliente su campaña (usa tu sesión de admin)"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white transition-colors">
            <Eye size={12} /> Ver como cliente
          </a>
          <a href={`${PORTAL_BASE}/portal/login`} target="_blank" rel="noopener noreferrer"
            title="Abre la puerta del portal donde el cliente ingresa con las credenciales que le damos"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white transition-colors">
            <ExternalLink size={12} /> Portal del cliente
          </a>
        </div>
        <PortalAccessControl clientId={client.id} brandName={client.name} />
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          {counts.approved > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{plural(counts.approved, 'aprobada', 'aprobadas')}</span>}
          {counts.changes > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{plural(counts.changes, 'pidió cambios', 'pidieron cambios')}</span>}
          {counts.scheduled > 0 && <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">{plural(counts.scheduled, 'programada o publicada', 'programadas o publicadas')}</span>}
          {counts.pending > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">{counts.pending} sin revisar</span>}
        </div>
      </header>
      {client.campaigns.length === 0 ? (
        <p className="text-xs text-zinc-500">Este cliente todavía no tiene campañas</p>
      ) : (
        <div className="space-y-3">
          {sortCampaignsByAttention(client.campaigns).map((camp) => <CampaignGroup key={camp.id} campaign={camp} brandName={client.name} onChanged={onChanged} />)}
        </div>
      )}
    </section>
  );
};
