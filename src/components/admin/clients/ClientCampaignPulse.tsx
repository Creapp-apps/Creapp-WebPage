import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getCampaignCalendarPieces } from '@/lib/adminCalendarService';
import { subscribeTracker } from '@/lib/contentTrackerService';
import { pickActiveCampaign, monthLabel } from '@/lib/contentTrackerView';
import type { CalendarPiece } from '@/lib/calendarTypes';
import type { TrackerClient } from '@/lib/contentTrackerTypes';
import { CampaignPulseStrip } from '../campaigns/CampaignPulseStrip';

interface Props { client: TrackerClient; onOpenCampaign: (campaignId: string) => void }

/** Seguimiento de la campaña vigente arriba de la ficha del cliente (la ficha hace de home del cliente). */
export const ClientCampaignPulse: React.FC<Props> = ({ client, onOpenCampaign }) => {
  const campaign = pickActiveCampaign(client);
  const [pieces, setPieces] = useState<CalendarPiece[]>([]);

  const load = useCallback(() => {
    if (!campaign) return;
    getCampaignCalendarPieces(client.slug, campaign.id, campaign.live === true).then(setPieces).catch(() => setPieces([]));
  }, [client.slug, campaign?.id, campaign?.live]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPieces([]);
    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeTracker(() => { if (timer) clearTimeout(timer); timer = setTimeout(load, 300); });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  }, [load]);

  if (!campaign) {
    return <div className="rounded-2xl border border-white/5 bg-[#0e0e12] p-4 text-xs text-zinc-500">No hay una campaña vigente para este cliente.</div>;
  }
  const name = campaign.live ? monthLabel(campaign.month) : campaign.title || campaign.slug;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-mono uppercase tracking-wide text-zinc-500">Campaña vigente · {name}</h3>
        <button type="button" onClick={() => onOpenCampaign(campaign.id)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-purple-400 hover:text-purple-300">
          Abrir calendario <ChevronRight size={14} />
        </button>
      </div>
      <CampaignPulseStrip pieces={pieces} tracker={campaign.pieces} />
    </div>
  );
};

export default ClientCampaignPulse;
