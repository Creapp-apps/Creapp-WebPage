import React, { useEffect, useState } from 'react';
import { ArrowLeft, FileText, Loader2, Mic, Phone, Terminal as TerminalIcon } from 'lucide-react';
import {
  getTicket, mediaSignedUrl, setTicketStatus, STATUS_LABEL,
  type TicketDetail as Detail, type TicketMessage, type TicketStatus,
} from '@/lib/supportService';
import { buildConsolePrompt } from '@/lib/support/consolePrompt';
import { isDesktop } from '@/lib/desktopBridge';

const STATUSES = Object.keys(STATUS_LABEL) as TicketStatus[];
const fmt = (iso: string) => new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });

type TermBridge = { write?: (d: string) => void };
const termBridge = (): TermBridge | undefined =>
  (window as unknown as { creappTerm?: TermBridge }).creappTerm;

/** Abre el cajón de terminal (AdminLayout escucha el evento) y espera a que el PTY exista. */
function openTerminal(): Promise<void> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('creapp:open-terminal', { detail: { done: () => resolve() } }));
    setTimeout(resolve, 6000);
  });
}

/** Escribe el prompt como bracketed paste, sin Enter final. Único punto a ajustar tras la prueba en desktop. */
function pasteToTerminal(text: string): boolean {
  const w = termBridge()?.write;
  if (!w) return false;
  w('\x1b[200~' + text + '\x1b[201~');
  return true;
}

const MediaBlock: React.FC<{ m: TicketMessage }> = ({ m }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!m.mediaPath) return;
    mediaSignedUrl(m.mediaPath).then((u) => { if (alive) { setUrl(u); setFailed(!u); } }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [m.mediaPath]);
  if (!m.mediaPath) return null;
  if (failed) return <p className="text-[11px] text-amber-400">No se pudo cargar el archivo adjunto.</p>;
  if (!url) return <Loader2 size={14} className="animate-spin text-zinc-500" />;
  if (m.kind === 'audio') return <audio controls src={url} className="h-9 w-full max-w-xs" />;
  if (m.kind === 'image') return <img src={url} alt="Captura enviada por el cliente" className="max-h-64 rounded-lg border border-white/10" />;
  if (m.kind === 'video') return <video controls src={url} className="max-h-64 rounded-lg border border-white/10" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-purple-300 hover:underline">
      <FileText size={13} /> Abrir documento
    </a>
  );
};

export const TicketDetail: React.FC<{ ticketId: string; onBack: () => void; onChanged: () => void }> = ({ ticketId, onBack, onChanged }) => {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<'ok' | 'fail' | null>(null);
  const desktop = isDesktop() && !!termBridge()?.write;

  useEffect(() => {
    let alive = true;
    setData(null); setError(null); setSent(null);
    getTicket(ticketId)
      .then((d) => { if (alive) setData(d); })
      .catch(() => { if (alive) setError('No se pudo cargar el ticket.'); });
    return () => { alive = false; };
  }, [ticketId]);

  if (error) return <p className="p-6 text-sm text-rose-400">{error}</p>;
  if (!data) return <div className="p-6"><Loader2 className="animate-spin text-zinc-500" /></div>;
  const { ticket: t, messages } = data;
  const s = t.structured;

  const changeStatus = async (status: TicketStatus) => {
    try {
      await setTicketStatus(t.id, status);
      setData({ ...data, ticket: { ...t, status, statusLabel: STATUS_LABEL[status] } });
      onChanged();
    } catch { setError('No se pudo cambiar el estado.'); }
  };

  const sendToConsole = async () => {
    setSending(true);
    try {
      const inbound = messages.filter((m) => m.direction === 'in');
      const prompt = buildConsolePrompt({
        id: t.id,
        branch: t.branchLabel,
        summary: t.summary,
        structured: { what: s.what ?? t.summary, where: s.where, expected: s.expected, steps: s.steps },
        repoTarget: t.repoTarget,
        clientName: t.clientName,
        transcript: inbound.map((m) => m.transcript).filter(Boolean).join('\n') || undefined,
        messages: inbound.map((m) => m.body).filter((b): b is string => !!b),
        mediaNames: inbound.filter((m) => m.mediaPath).map((m) => m.mediaPath!.split('/').pop() ?? m.mediaPath!),
      });
      await openTerminal();
      setSent(pasteToTerminal(prompt) ? 'ok' : 'fail');
    } finally { setSending(false); }
  };

  return (
    <div className="space-y-5 p-4 md:p-6">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white">
        <ArrowLeft size={14} /> Volver a la lista
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-white">{t.clientName}</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500"><Phone size={12} /> {t.phone} · {t.branchLabel} · Urgencia {t.urgencyLabel.toLowerCase()}</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Estado
          <select value={t.status} onChange={(e) => changeStatus(e.target.value as TicketStatus)}
            className="rounded-lg border border-white/10 bg-[#17171F] px-2 py-1.5 text-xs text-zinc-100">
            {STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
          </select>
        </label>
      </div>

      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <h3 className="mb-1 text-[11px] font-mono uppercase tracking-wider text-zinc-500">Resumen</h3>
        <p className="text-sm text-zinc-100">{t.summary}</p>
        <dl className="mt-3 space-y-1.5 text-xs text-zinc-300">
          {s.what && <div><dt className="inline text-zinc-500">Qué: </dt><dd className="inline">{s.what}</dd></div>}
          {s.where && <div><dt className="inline text-zinc-500">Dónde: </dt><dd className="inline">{s.where}</dd></div>}
          {s.expected && <div><dt className="inline text-zinc-500">Esperado: </dt><dd className="inline">{s.expected}</dd></div>}
          {s.steps && s.steps.length > 0 && (
            <div><dt className="text-zinc-500">Pasos</dt><dd><ol className="ml-4 list-decimal">{s.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></dd></div>
          )}
        </dl>
      </section>

      <section>
        <button onClick={sendToConsole} disabled={!desktop || sending}
          className="inline-flex items-center gap-2 rounded-lg border border-purple-500/30 bg-purple-600/20 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-600/30 disabled:cursor-not-allowed disabled:opacity-50">
          {sending ? <Loader2 size={14} className="animate-spin" /> : <TerminalIcon size={14} />} Enviar a consola
        </button>
        {!desktop && <p className="mt-1.5 text-[11px] text-zinc-500">Solo disponible en la suite de escritorio (necesita la terminal embebida).</p>}
        {sent === 'ok' && <p className="mt-1.5 text-[11px] text-emerald-400">Prompt enviado a la terminal. Si no aparece, pegalo de nuevo. Revisalo y apretá Enter para ejecutarlo.</p>}
        {sent === 'fail' && <p className="mt-1.5 text-[11px] text-amber-400">No se pudo escribir en la terminal. Probá de nuevo.</p>}
      </section>

      <section>
        <h3 className="mb-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">Mensajes</h3>
        <div className="space-y-2">
          {messages.length === 0 && <p className="text-xs text-zinc-500">Todavía no hay mensajes.</p>}
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.direction === 'out' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] space-y-1.5 rounded-xl border px-3 py-2 text-sm ${m.direction === 'out' ? 'border-purple-500/20 bg-purple-600/10' : 'border-white/10 bg-white/[0.04]'}`}>
                {m.body && <p className="whitespace-pre-wrap text-zinc-100">{m.body}</p>}
                <MediaBlock m={m} />
                {m.kind === 'audio' && (
                  <p className="flex items-start gap-1.5 text-xs text-zinc-300">
                    <Mic size={12} className="mt-0.5 shrink-0 text-zinc-500" />
                    {m.transcript ? m.transcript : 'Sin transcripción'}
                  </p>
                )}
                {m.processingError && <p className="text-[11px] text-amber-400">Error de procesamiento: {m.processingError}</p>}
                <p className="text-[10px] text-zinc-500">{m.direction === 'out' ? 'Enviado' : 'Recibido'} · {fmt(m.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default TicketDetail;
