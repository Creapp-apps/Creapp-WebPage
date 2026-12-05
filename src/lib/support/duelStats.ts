export type AiRunRow = {
  model: string;
  ok: boolean;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
};
export type DuelStat = { model: string; runs: number; okRate: number; avgLatencyMs: number; avgTokens: number };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function aggregateDuel(rows: AiRunRow[]): DuelStat[] {
  const by = new Map<string, AiRunRow[]>();
  for (const r of rows) by.set(r.model, [...(by.get(r.model) ?? []), r]);
  return [...by.entries()]
    .map(([model, rs]) => ({
      model,
      runs: rs.length,
      okRate: rs.filter((r) => r.ok).length / rs.length,
      avgLatencyMs: Math.round(avg(rs.filter((r) => r.latency_ms != null).map((r) => r.latency_ms as number))),
      avgTokens: Math.round(avg(rs.map((r) => (r.input_tokens ?? 0) + (r.output_tokens ?? 0)))),
    }))
    .sort((a, b) => b.runs - a.runs);
}
