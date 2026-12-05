import { parseTriage } from './triage.js';
import { AiError, type TriageAi } from './aiTriage.js';

// Verificado en api-docs.deepseek.com: base OpenAI-compatible, POST /chat/completions,
// response_format {type:'json_object'} (el prompt debe pedir JSON), usage.prompt_tokens/completion_tokens.
export const DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
export const DEEPSEEK_DEFAULT_MODEL = 'deepseek-flash';

export type DeepseekClassifier = Pick<TriageAi, 'classify'> & {
  model: string;
  /** Tokens de la última llamada (si la API los informó). */
  lastUsage(): { input: number | null; output: number | null } | null;
};

export function createDeepseekClassifier(opts: {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): DeepseekClassifier {
  const f = opts.fetchImpl ?? fetch;
  const model = opts.model ?? DEEPSEEK_DEFAULT_MODEL;
  const url = `${opts.baseUrl ?? DEEPSEEK_BASE_URL}/chat/completions`;
  let usage: { input: number | null; output: number | null } | null = null;

  return {
    model,
    lastUsage: () => usage,
    async classify(prompt) {
      usage = null;
      let body: any;
      try {
        const res = await f(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
          }),
        });
        // Nunca incluir el cuerpo ni la clave en el mensaje de error.
        if (!res.ok) throw new Error(`http_${res.status}`);
        body = await res.json();
      } catch (e) {
        throw new AiError(`Falló DeepSeek (${e instanceof Error ? e.message.slice(0, 40) : 'error'})`);
      }
      const u = body?.usage;
      usage = u ? { input: Number(u.prompt_tokens) || null, output: Number(u.completion_tokens) || null } : null;
      try {
        return parseTriage(JSON.parse(body?.choices?.[0]?.message?.content ?? ''));
      } catch {
        return null;
      }
    },
  };
}
