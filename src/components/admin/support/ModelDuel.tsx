import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getDuelStats, type DuelStat } from '@/lib/supportService';

export const ModelDuel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [rows, setRows] = useState<DuelStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    getDuelStats().then(setRows).catch((e) => { console.error('Error cargando duelo:', e); setError(true); }).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} aria-label="Volver" className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:bg-white/5"><ArrowLeft size={16} /></button>
        <h2 className="text-lg font-semibold text-white">Duelo de modelos</h2>
      </div>
      {loading && <Loader2 className="animate-spin text-zinc-500" />}
      {error && <p className="text-sm text-rose-400">No se pudieron cargar las estadísticas.</p>}
      {!loading && !error && rows.length === 0 && <p className="text-sm text-zinc-500">Todavía no hay corridas registradas.</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm text-zinc-200">
            <thead className="text-[11px] uppercase text-zinc-500">
              <tr><th className="p-3">Modelo</th><th className="p-3">Corridas</th><th className="p-3">Éxito</th><th className="p-3">Latencia prom.</th><th className="p-3">Tokens prom.</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.model} className="border-t border-white/10">
                  <td className="p-3 font-mono">{r.model}</td>
                  <td className="p-3">{r.runs}</td>
                  <td className="p-3">{Math.round(r.okRate * 100)}%</td>
                  <td className="p-3">{r.avgLatencyMs} ms</td>
                  <td className="p-3">{r.avgTokens}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ModelDuel;
