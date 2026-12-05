import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Link2, Loader2, Phone, Plus, Trash2 } from 'lucide-react';
import {
  addNumber, listClientsLite, listNumbers, normalizePhone, removeNumber,
  type ClientLite, type SupportNumber,
} from '@/lib/supportService';

const inputCls = 'rounded-lg border border-white/10 bg-[#17171F] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600';

export const LinkedNumbers: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [numbers, setNumbers] = useState<SupportNumber[]>([]);
  const [clients, setClients] = useState<ClientLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('');
  const [clientId, setClientId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [n, c] = await Promise.all([listNumbers(), listClientsLite()]);
      setNumbers(n); setClients(c); setError(null);
    } catch (e) {
      console.error('Error cargando números:', e);
      setError('No se pudieron cargar los números.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const normalized = normalizePhone(phone);
  const canSave = !!normalized && !!clientId && !saving;

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await addNumber({ phone, clientId, label });
      setPhone(''); setLabel(''); setError(null);
      await load();
    } catch (err) {
      console.error('Error vinculando número:', err);
      setError('No se pudo vincular el número.');
    } finally { setSaving(false); }
  };

  const onRemove = async (p: string) => {
    if (!window.confirm(`¿Desvincular el número ${p}?`)) return;
    try { await removeNumber(p); await load(); }
    catch (err) { console.error('Error desvinculando número:', err); setError('No se pudo desvincular el número.'); }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} aria-label="Volver" className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:bg-white/5"><ArrowLeft size={16} /></button>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><Link2 size={18} className="text-purple-400" /> Números vinculados</h2>
      </div>
      <p className="text-xs text-zinc-500">Guardá el número exactamente como lo informa WhatsApp (solo dígitos, con código de país; en Argentina puede llegar con o sin el 9). El primer ticket de un número desconocido muestra el teléfono para copiarlo.</p>

      <form onSubmit={onAdd} className="flex flex-wrap items-end gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <label className="flex flex-col gap-1 text-[11px] text-zinc-400">Teléfono
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="5491122334455" inputMode="numeric" className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-zinc-400">Cliente
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputCls}>
            <option value="">Elegir cliente</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-zinc-400">Etiqueta (opcional)
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Dueño, recepción..." className={inputCls} />
        </label>
        <button type="submit" disabled={!canSave} className="flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-40">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Vincular
        </button>
        {phone && !normalized && <span className="text-[11px] text-amber-300">Debe tener entre 8 y 15 dígitos.</span>}
      </form>

      {loading && <Loader2 className="animate-spin text-zinc-500" />}
      {error && <p className="text-sm text-rose-400">{error}</p>}
      {!loading && numbers.length === 0 && <p className="text-sm text-zinc-500">Todavía no hay números vinculados.</p>}

      <ul className="space-y-2">
        {numbers.map((n) => (
          <li key={n.phone} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-mono text-sm text-white"><Phone size={13} className="text-zinc-500" />{n.phone}</p>
              <p className="mt-0.5 truncate text-xs text-zinc-400">{n.clientName}{n.label ? ` · ${n.label}` : ''}</p>
            </div>
            <button onClick={() => onRemove(n.phone)} aria-label={`Desvincular ${n.phone}`} className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300"><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default LinkedNumbers;
