// Datos de la sección "Clientes" (admin): marca, cuentas de Instagram vistas en
// scheduled_posts y credenciales del Vault (projects) del cliente. Solo lectura
// bajo RLS de equipo; el Vault lo ve únicamente el admin (decisión de UI).

import { getSupabase } from './supabaseClient';
import { getAllProjects, type Project } from './projectsService';

export interface ClientBrand {
  niche: string | null;
  brandColors: string[];
  brandFont: string | null;
}

export interface ClientHubDetail {
  brand: ClientBrand;
  /** Cuentas de IG distintas con las que se programaron piezas (ig_account_id). */
  igAccounts: string[];
  lastScheduledAt: string | null;
}

const toColors = (raw: unknown): string[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === 'string');
  if (typeof raw === 'object') {
    return Object.values(raw as Record<string, unknown>).filter(
      (x): x is string => typeof x === 'string' && x.startsWith('#'),
    );
  }
  return [];
};

export async function getClientHubDetail(clientId: string, slug: string): Promise<ClientHubDetail> {
  const sb = getSupabase();
  const [cl, sp] = await Promise.all([
    sb.from('clients').select('niche, brand_colors, brand_font').eq('id', clientId).maybeSingle(),
    sb.from('scheduled_posts').select('ig_account_id, scheduled_at').eq('client_id', slug)
      .order('scheduled_at', { ascending: false }).limit(200),
  ]);
  const brand: ClientBrand = {
    niche: (cl.data as { niche?: string | null } | null)?.niche ?? null,
    brandColors: toColors((cl.data as { brand_colors?: unknown } | null)?.brand_colors),
    brandFont: (cl.data as { brand_font?: string | null } | null)?.brand_font ?? null,
  };
  const rows = (sp.error ? [] : sp.data ?? []) as { ig_account_id: string | null; scheduled_at: string | null }[];
  const igAccounts = [...new Set(rows.map((r) => r.ig_account_id).filter((x): x is string => !!x))];
  return { brand, igAccounts, lastScheduledAt: rows[0]?.scheduled_at ?? null };
}

const norm = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Proyectos del Vault cuyo campo `client` coincide con el nombre del cliente. */
export async function getClientVaultProjects(clientName: string): Promise<Project[]> {
  const all = await getAllProjects();
  const n = norm(clientName);
  return all.filter((p) => {
    const c = norm(p.client ?? '');
    return c !== '' && (c === n || c.includes(n) || n.includes(c));
  });
}
