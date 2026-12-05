import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, Search, Loader2, ArrowLeft, ChevronRight, Eye, ExternalLink, Copy, Check, EyeOff,
  KeyRound, Megaphone, Palette, Instagram, Globe, Github, Lock, Link2,
} from 'lucide-react';
import { getTrackerOverview, subscribeTracker } from '@/lib/contentTrackerService';
import type { TrackerClient, TrackerOverview } from '@/lib/contentTrackerTypes';
import { campaignProgress, livePublishedCount, monthLabel } from '@/lib/contentTrackerView';
import { getClientHubDetail, getClientVaultProjects, type ClientHubDetail } from '@/lib/clientsHubService';
import type { Project } from '@/lib/projectsService';
import { clientConnections, type Tone } from '@/lib/clientConnections';
import { ClientCampaignPulse } from './ClientCampaignPulse';
import { setCampaignFocus } from '@/lib/campaignFocus';
import { useAuth } from '@/context/AuthContext';
import { PortalAccessControl } from '@/components/admin/campaigns/PortalAccessControl';
import type { AdminTab } from '@/components/admin/AdminLayout';

const PORTAL_BASE = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ?? 'https://creapp.com.ar';

const CopyBtn: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => { /* sin permiso de portapapeles */ });
      }}
      className="p-1.5 rounded-md bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
    >
      {done ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
    </button>
  );
};

const SecretField: React.FC<{ value: string }> = ({ value }) => {
  const [show, setShow] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <code className="px-2 py-0.5 rounded bg-black/40 text-xs text-zinc-200 font-mono">{show ? value : '••••••••••'}</code>
      <button type="button" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShow((v) => !v)}
        className="p-1.5 rounded-md bg-white/5 border border-white/10 text-zinc-300 hover:bg-white/10">
        {show ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
      <CopyBtn value={value} label="Copiar contraseña" />
    </span>
  );
};

const Section: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <section className="rounded-2xl bg-[#0e0e12] border border-white/5 p-5 space-y-4">
    <h3 className="flex items-center gap-2 text-sm font-bold text-white">{icon}{title}</h3>
    {children}
  </section>
);

const VaultProject: React.FC<{ project: Project }> = ({ project }) => {
  const links: { href?: string; label: string; icon: React.ReactNode }[] = [
    { href: project.production_url, label: 'Producción', icon: <Globe size={12} /> },
    { href: project.admin_url, label: 'Admin', icon: <Lock size={12} /> },
    { href: project.github_url, label: 'GitHub', icon: <Github size={12} /> },
    { href: project.vercel_url, label: 'Vercel', icon: <Link2 size={12} /> },
  ];
  return (
    <div className="rounded-xl bg-white/[0.02] border border-white/5 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-white">{project.name}</p>
        <div className="flex flex-wrap gap-1.5">
          {links.filter((l) => l.href).map((l) => (
            <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 text-[11px] font-semibold">
              {l.icon} {l.label}
            </a>
          ))}
        </div>
      </div>
      {(project.credentials ?? []).length === 0 ? (
        <p className="text-xs text-zinc-500">Sin credenciales cargadas.</p>
      ) : (
        <ul className="space-y-2">
          {(project.credentials ?? []).map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <span className="font-semibold text-zinc-300 min-w-[70px]">{c.label}</span>
              <span className="inline-flex items-center gap-1.5 text-zinc-400">
                {c.email}
                {c.email && <CopyBtn value={c.email} label="Copiar usuario" />}
              </span>
              {c.password && <SecretField value={c.password} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const TONE_STYLE: Record<Tone, string> = {
  ok: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  warn: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  bad: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
  idle: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
};
const TONE_DOT: Record<Tone, string> = { ok: 'bg-emerald-400', warn: 'bg-amber-400', bad: 'bg-rose-400', idle: 'bg-zinc-500' };

const ClientDetail: React.FC<{ client: TrackerClient; onBack: () => void; onNavigateTab: (t: AdminTab) => void }> = ({ client, onBack, onNavigateTab }) => {
  const { isAdmin } = useAuth();
  const [detail, setDetail] = useState<ClientHubDetail | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [vaultError, setVaultError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getClientHubDetail(client.id, client.slug).then((d) => { if (!cancelled) setDetail(d); }).catch(() => { /* ficha parcial */ });
    if (isAdmin) {
      getClientVaultProjects(client.name)
        .then((p) => { if (!cancelled) setProjects(p); })
        .catch(() => { if (!cancelled) { setVaultError(true); setProjects([]); } });
    }
    return () => { cancelled = true; };
  }, [client.id, client.slug, client.name, isAdmin]);

  const openCampaign = (id: string) => { setCampaignFocus(id); onNavigateTab('content_campaigns'); };

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
        <ArrowLeft size={14} /> Todos los clientes
      </button>

      <div className="rounded-3xl p-5 bg-gradient-to-r from-indigo-950/30 via-[#0e0e14] to-purple-950/20 border border-indigo-500/20 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {client.logoUrl
            ? <img src={client.logoUrl} alt={client.name} className="h-12 max-w-[160px] object-contain" />
            : <div className="h-12 w-12 rounded-xl bg-white/5 grid place-items-center text-sm font-bold text-zinc-300">{client.name.slice(0, 2).toUpperCase()}</div>}
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-white truncate">{client.name}</h2>
            <p className="text-xs text-zinc-500 truncate">{detail?.brand.niche || client.slug}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <a href={`${PORTAL_BASE}/admin/portal-preview/${client.id}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white">
            <Eye size={12} /> Ver como cliente
          </a>
          <a href={`${PORTAL_BASE}/portal/login`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10 hover:text-white">
            <ExternalLink size={12} /> Portal del cliente
          </a>
        </div>
      </div>

      <ClientCampaignPulse client={client} onOpenCampaign={openCampaign} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Section icon={<KeyRound size={16} className="text-purple-400" />} title="Acceso al portal">
          <PortalAccessControl clientId={client.id} brandName={client.name} />
          <p className="text-[11px] text-zinc-500">Invitá al cliente, generá su clave y copiá el acceso desde acá.</p>
        </Section>

        <Section icon={<Palette size={16} className="text-pink-400" />} title="Marca y redes">
          <dl className="grid grid-cols-[110px_1fr] gap-y-2.5 text-xs">
            <dt className="text-zinc-500">Identificador</dt>
            <dd className="text-zinc-200 font-mono">{client.slug}</dd>
            <dt className="text-zinc-500">Rubro</dt>
            <dd className="text-zinc-200">{detail?.brand.niche || '—'}</dd>
            <dt className="text-zinc-500">Tipografía</dt>
            <dd className="text-zinc-200">{detail?.brand.brandFont || '—'}</dd>
            <dt className="text-zinc-500">Colores</dt>
            <dd className="flex flex-wrap gap-1.5">
              {detail && detail.brand.brandColors.length > 0
                ? detail.brand.brandColors.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-white/5 text-[11px] text-zinc-300 font-mono">
                    <i className="w-3 h-3 rounded-sm border border-white/20" style={{ background: c }} />{c}
                  </span>
                ))
                : <span className="text-zinc-500">—</span>}
            </dd>
            <dt className="text-zinc-500">Última pieza</dt>
            <dd className="text-zinc-200">
              {detail?.lastScheduledAt ? new Date(detail.lastScheduledAt).toLocaleString('es-AR') : '—'}
            </dd>
          </dl>
        </Section>
      </div>

      <Section icon={<Instagram size={16} className="text-emerald-400" />} title="Conexiones">
        <ul className="space-y-2.5">
          {clientConnections(client, detail?.igAccounts ?? []).map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">{c.label}</div>
                {c.hint && <div className="text-[11px] text-zinc-500">{c.hint}</div>}
              </div>
              <span className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${TONE_STYLE[c.tone]}`}>
                <i className={`w-1.5 h-1.5 rounded-full ${TONE_DOT[c.tone]}`} />{c.text}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section icon={<Megaphone size={16} className="text-indigo-400" />} title="Campañas">
        {client.campaigns.length === 0 ? (
          <p className="text-xs text-zinc-500">Este cliente todavía no tiene campañas.</p>
        ) : (
          <ul className="space-y-2">
            {client.campaigns.map((c) => {
              const live = c.live === true;
              const p = campaignProgress(c);
              const lp = livePublishedCount(c);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => openCampaign(c.id)}
                    className="w-full flex items-center justify-between gap-3 text-left rounded-xl bg-white/[0.02] border border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.04] px-3.5 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-white truncate">{live ? monthLabel(c.month) : (c.title || c.slug)}</span>
                      <span className="block text-[11px] text-zinc-500">
                        {live ? `${lp.published}/${lp.total} publicadas` : `${p.approved}/${p.total} aprobadas`}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${live || c.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'}`}>
                        {live ? 'En vivo' : c.status === 'active' ? 'Vigente' : 'Cerrada'}
                      </span>
                      <span className="text-[11px] text-zinc-400">Abrir calendario</span>
                      <ChevronRight size={15} className="text-zinc-600" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {isAdmin && (
        <Section icon={<Lock size={16} className="text-amber-400" />} title="Credenciales y proyectos (Vault)">
          {projects === null ? (
            <div className="flex items-center gap-2 text-xs text-zinc-500"><Loader2 size={14} className="animate-spin" /> Cargando…</div>
          ) : vaultError ? (
            <p className="text-xs text-rose-300">No se pudo leer el Vault.</p>
          ) : projects.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No hay proyectos cuyo cliente se llame “{client.name}”. Cargalos en Credenciales &amp; Proyectos con ese mismo nombre de cliente.
            </p>
          ) : (
            <div className="space-y-3">{projects.map((p) => <VaultProject key={p.id} project={p} />)}</div>
          )}
        </Section>
      )}
    </div>
  );
};

export const ClientsTab: React.FC<{ onNavigateTab: (t: AdminTab) => void }> = ({ onNavigateTab }) => {
  const [overview, setOverview] = useState<TrackerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await getTrackerOverview());
      setError(false);
    } catch (e) {
      console.error('Error cargando clientes:', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeTracker(() => { if (timer) clearTimeout(timer); timer = setTimeout(() => { load(); }, 500); });
    return () => { if (timer) clearTimeout(timer); unsub(); };
  }, [load]);

  const q = query.trim().toLowerCase();
  const clients = useMemo(
    () => (overview?.clients ?? []).filter((c) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)),
    [overview, q],
  );
  const current = openId ? overview?.clients.find((c) => c.id === openId) ?? null : null;

  if (current) return <ClientDetail client={current} onBack={() => setOpenId(null)} onNavigateTab={onNavigateTab} />;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl p-6 bg-gradient-to-r from-indigo-950/30 via-[#0e0e14] to-purple-950/20 border border-indigo-500/20 shadow-xl">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400"><Users size={20} /></div>
          <h2 className="text-xl font-bold text-white tracking-tight">Clientes</h2>
        </div>
        <p className="mt-2 text-xs text-zinc-400">Accesos, credenciales, marca y campañas de cada cliente en un solo lugar.</p>
      </div>

      <div className="relative max-w-md">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cliente…"
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0e0e12] border border-white/5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/40" />
      </div>

      {loading && <div className="flex items-center justify-center gap-2 py-16 text-zinc-500 text-sm"><Loader2 size={16} className="animate-spin" /> Cargando clientes…</div>}
      {!loading && error && !overview && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-sm text-rose-300 text-center">No pudimos cargar los clientes. Probá de nuevo en un rato.</div>
      )}
      {!loading && overview && clients.length === 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0e0e12] p-8 text-center text-sm text-zinc-500">
          {overview.clients.length === 0 ? 'Todavía no hay clientes.' : 'Ningún cliente coincide con la búsqueda.'}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {clients.map((c) => {
          const active = c.campaigns.filter((k) => k.live || k.status === 'active').length;
          return (
            <button key={c.id} type="button" onClick={() => setOpenId(c.id)}
              className="text-left rounded-2xl bg-[#0e0e12] border border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.03] p-4 space-y-3 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {c.logoUrl
                    ? <img src={c.logoUrl} alt="" className="h-10 w-10 object-contain rounded-lg bg-white/5 shrink-0" />
                    : <div className="h-10 w-10 rounded-lg bg-white/5 grid place-items-center text-xs font-bold text-zinc-400 shrink-0">{c.name.slice(0, 2).toUpperCase()}</div>}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{c.name}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{c.slug}</p>
                  </div>
                </div>
                <ChevronRight size={16} className="text-zinc-600 shrink-0" />
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  {c.campaigns.length} {c.campaigns.length === 1 ? 'campaña' : 'campañas'}
                </span>
                {active > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{active} {active === 1 ? 'vigente' : 'vigentes'}</span>}
                {c.counts.changes > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">{c.counts.changes} con cambios</span>}
                {c.counts.pending > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">{c.counts.pending} sin revisar</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ClientsTab;
