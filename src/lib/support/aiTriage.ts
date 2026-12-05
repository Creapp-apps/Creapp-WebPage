import { GoogleGenAI } from '@google/genai';
import { parseTriage, type Triage } from './triage';

export type TriageAi = {
  transcribe(audio: Uint8Array, mimeType: string): Promise<string>;
  classify(prompt: string): Promise<Triage | null>;
};

// Mínima superficie de @google/genai que usamos (inyectable en tests).
export type GenAiLike = {
  models: { generateContent(args: any): Promise<{ text?: string }> };
};

export class AiError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'AiError';
  }
}

const DEFAULT_MODEL = 'gemini-3.6-flash';
const TRANSCRIBE_PROMPT = 'Transcribí fielmente este audio en español rioplatense. Devolvé solo el texto.';

// "audio/ogg; codecs=opus" -> "audio/ogg"
const baseMime = (m: string) => m.split(';')[0].trim().toLowerCase();

export function createGeminiTriageAi(opts: { apiKey: string; model?: string; client?: GenAiLike }): TriageAi {
  const client: GenAiLike = opts.client ?? (new GoogleGenAI({ apiKey: opts.apiKey }) as unknown as GenAiLike);
  const model = opts.model ?? DEFAULT_MODEL;

  return {
    async transcribe(audio, mimeType) {
      try {
        const res = await client.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: TRANSCRIBE_PROMPT },
                { inlineData: { mimeType: baseMime(mimeType), data: Buffer.from(audio).toString('base64') } },
              ],
            },
          ],
        });
        return (res.text ?? '').trim();
      } catch (e) {
        throw new AiError('Falló la transcripción', e);
      }
    },
    async classify(prompt) {
      let text: string;
      try {
        const res = await client.models.generateContent({
          model,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        text = res.text ?? '';
      } catch (e) {
        throw new AiError('Falló la clasificación', e);
      }
      try {
        return parseTriage(JSON.parse(text));
      } catch {
        return null;
      }
    },
  };
}
