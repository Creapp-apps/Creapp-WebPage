import { createHmac, timingSafeEqual } from 'node:crypto';

export type IncomingMessage = {
  waMessageId: string;
  from: string;
  timestamp: Date;
  kind: 'text' | 'audio' | 'image' | 'video' | 'document';
  text?: string;
  mediaId?: string;
  mimeType?: string;
};

const KINDS = ['text', 'audio', 'image', 'video', 'document'] as const;

// Firma de Meta: header X-Hub-Signature-256 = "sha256=<hex HMAC del cuerpo crudo>".
export function verifySignature(rawBody: string, header: string | undefined, appSecret: string): boolean {
  if (!header || !header.startsWith('sha256=') || !appSecret) return false;
  const got = Buffer.from(header.slice(7), 'utf8');
  const want = Buffer.from(createHmac('sha256', appSecret).update(rawBody).digest('hex'), 'utf8');
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}

const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null;

// Cloud API: entry[].changes[].value.messages[]. Nunca lanza.
export function parseWebhook(payload: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  try {
    if (!isObj(payload) || !Array.isArray(payload.entry)) return out;
    for (const entry of payload.entry) {
      if (!isObj(entry) || !Array.isArray(entry.changes)) continue;
      for (const change of entry.changes) {
        const messages = isObj(change) && isObj(change.value) ? change.value.messages : undefined;
        if (!Array.isArray(messages)) continue;
        for (const m of messages) {
          if (!isObj(m) || typeof m.id !== 'string' || typeof m.from !== 'string') continue;
          const kind = KINDS.find((k) => k === m.type);
          if (!kind) continue;
          const secs = Number(m.timestamp);
          const msg: IncomingMessage = {
            waMessageId: m.id,
            from: m.from,
            timestamp: new Date(Number.isFinite(secs) ? secs * 1000 : 0),
            kind,
          };
          if (kind === 'text') {
            if (!isObj(m.text) || typeof m.text.body !== 'string') continue;
            msg.text = m.text.body;
          } else {
            const media = m[kind];
            if (!isObj(media) || typeof media.id !== 'string') continue;
            msg.mediaId = media.id;
            if (typeof media.mime_type === 'string') msg.mimeType = media.mime_type;
            if (typeof media.caption === 'string') msg.text = media.caption;
          }
          out.push(msg);
        }
      }
    }
  } catch {
    return [];
  }
  return out;
}
