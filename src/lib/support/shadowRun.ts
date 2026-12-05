import type { TriageAi } from './aiTriage.js';
import type { Triage } from './triage.js';

export type AiRun = {
  ticketId: string | null;
  messageId: string | null;
  model: string;
  role: 'primary' | 'shadow';
  output: Triage | null;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  ok: boolean;
  error: string | null;
};

export type ShadowClassifier = Pick<TriageAi, 'classify'> & {
  model?: string;
  lastUsage?: () => { input: number | null; output: number | null } | null;
};

export type ShadowOpts = {
  primaryModel?: string;
  ticketId?: string | null;
  messageId?: string | null;
  /** El llamador conserva esta promesa viva (waitUntil) hasta que el sombra termine. */
  track?: (p: Promise<void>) => void;
};

const safeErr = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 120) : 'error');

async function timed(
  c: ShadowClassifier,
  prompt: string,
  base: Pick<AiRun, 'ticketId' | 'messageId' | 'model' | 'role'>,
): Promise<{ run: AiRun; result: Triage | null; thrown?: unknown }> {
  const t0 = Date.now();
  let result: Triage | null = null;
  let thrown: unknown;
  let failed = false;
  try {
    result = await c.classify(prompt);
  } catch (e) {
    failed = true;
    thrown = e;
  }
  const u = c.lastUsage?.() ?? null;
  return {
    result,
    thrown: failed ? thrown : undefined,
    run: {
      ...base,
      output: result,
      latencyMs: Date.now() - t0,
      inputTokens: u?.input ?? null,
      outputTokens: u?.output ?? null,
      ok: !failed,
      error: failed ? safeErr(thrown) : null,
    },
  };
}

/**
 * Devuelve SIEMPRE el resultado del primario (relanza su error). El sombra recibe el mismo
 * prompt, corre en paralelo y solo se registra; nunca lanza hacia el llamador.
 */
export async function runWithShadow(
  primary: Pick<TriageAi, 'classify'>,
  shadow: ShadowClassifier | null,
  prompt: string,
  record: (run: AiRun) => Promise<void>,
  opts: ShadowOpts = {},
): Promise<Triage | null> {
  const ids = { ticketId: opts.ticketId ?? null, messageId: opts.messageId ?? null };
  const safeRecord = async (r: AiRun) => {
    try {
      await record(r);
    } catch {
      /* best effort */
    }
  };

  if (shadow) {
    const p = timed(shadow, prompt, { ...ids, model: shadow.model ?? 'deepseek', role: 'shadow' })
      .then((o) => safeRecord(o.run))
      .catch(() => undefined);
    opts.track?.(p);
  }

  const o = await timed(primary, prompt, { ...ids, model: opts.primaryModel ?? 'gemini', role: 'primary' });
  await safeRecord(o.run);
  if (o.thrown !== undefined) throw o.thrown;
  return o.result;
}
