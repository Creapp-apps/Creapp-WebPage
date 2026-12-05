// Herramientas de LECTURA para el bot de soporte. clientId (uuid de clients.id) queda
// capturado en el cierre; ninguna función lo recibe. Solo .select().
// Ojo: content_jobs/content_campaigns.client_id es uuid, scheduled_posts.client_id es SLUG.
export type ToolResult = { tool: string; data: unknown };
export type PieceStatus = {
  title: string;
  status: string;
  scheduledAt: Date | null;
  channel: string | null;
};
export type CampaignStatus = { title: string; month: string | null; status: string };
export type ReadTools = {
  getPieceStatus(query: string): Promise<PieceStatus | null>;
  getCampaignStatus(): Promise<CampaignStatus[]>;
  getNextPublication(): Promise<{ title: string; when: Date; channel: string } | null>;
};

// Superficie mínima de Supabase (builder encadenable y awaitable).
type Row = Record<string, any>;
export interface SupabaseLike {
  from(table: string): {
    select(cols: string): QueryLike;
  };
}
interface QueryLike extends PromiseLike<{ data: Row[] | null; error: unknown }> {
  eq(col: string, val: unknown): QueryLike;
  in(col: string, vals: unknown[]): QueryLike;
}

const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function createReadTools(supabase: SupabaseLike, clientId: string): ReadTools {
  let slugP: Promise<string | null> | null = null;
  const slug = () =>
    (slugP ??= (async () => {
      const { data } = await supabase.from('clients').select('id, slug').eq('id', clientId);
      return data?.find((r) => r.id === clientId)?.slug ?? null;
    })());

  const jobs = async (): Promise<Row[]> => {
    const { data } = await supabase.from('content_jobs').select('id, title, client_id, job_id_motor').eq('client_id', clientId);
    return (data ?? []).filter((r) => r.client_id === clientId);
  };

  const posts = async (): Promise<Row[]> => {
    const s = await slug();
    if (!s) return [];
    const { data } = await supabase
      .from('scheduled_posts')
      .select('job_id, status, scheduled_at, platform, client_id')
      .eq('client_id', s);
    return (data ?? []).filter((r) => r.client_id === s);
  };

  return {
    async getPieceStatus(query) {
      const q = norm(query);
      if (!q) return null;
      const matches = (await jobs()).filter((j) => norm(String(j.title ?? '')).includes(q));
      if (matches.length !== 1) return null;
      const job = matches[0];
      const mine = (await posts()).filter((p) => p.job_id === job.job_id_motor);
      const p = mine.sort((a, b) => String(b.scheduled_at).localeCompare(String(a.scheduled_at)))[0];
      return {
        title: job.title,
        status: p?.status ?? 'sin_programar',
        scheduledAt: p?.scheduled_at ? new Date(p.scheduled_at) : null,
        channel: p?.platform ?? null,
      };
    },

    async getCampaignStatus() {
      const { data } = await supabase
        .from('content_campaigns')
        .select('title, month, status, client_id')
        .eq('client_id', clientId);
      return (data ?? [])
        .filter((r) => r.client_id === clientId)
        .map((r) => ({ title: r.title, month: r.month ?? null, status: r.status }));
    },

    async getNextPublication() {
      const now = Date.now();
      const js = await jobs();
      const titles = new Map(js.map((j) => [j.job_id_motor, j.title as string]));
      const next = (await posts())
        .filter((p) => p.scheduled_at && Date.parse(p.scheduled_at) > now && p.status !== 'published' && p.status !== 'cancelled')
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))[0];
      if (!next) return null;
      return { title: titles.get(next.job_id) ?? 'Pieza programada', when: new Date(next.scheduled_at), channel: next.platform ?? '' };
    },
  };
}
