// =========================================================================
// CreAPP — Webhook de WhatsApp Cloud API (soporte con triage).
// GET: handshake de Meta. POST: firma X-Hub-Signature-256 (fail-closed),
// responde 200 al instante y procesa cada mensaje en orden con waitUntil.
// =========================================================================

import { waitUntil } from '@vercel/functions';
import { serviceClient } from '../_lib/serviceClient.js';
import { readRawBody } from '../_lib/rawBody.js';
import { verifySignature, parseWebhook } from '../../src/lib/support/waWebhook.js';
import { createWaClient } from '../../src/lib/support/waClient.js';
import { createGeminiTriageAi, createGeminiResponderAi } from '../../src/lib/support/aiTriage.js';
import { createResponder } from '../../src/lib/support/responder.js';
import { createReadTools } from '../../src/lib/support/readTools.js';
import { processIncoming } from '../../src/lib/support/processMessage.js';
import { createSupabaseSupportDb } from '../../src/lib/support/supabaseSupportDb.js';

export const config = { api: { bodyParser: false } };

const last4 = (p: string) => `***${String(p).slice(-4)}`;

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const q = req.query ?? {};
    const expected = process.env.WHATSAPP_VERIFY_TOKEN;
    if (expected && q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === expected) {
      return res.status(200).send(String(q['hub.challenge'] ?? ''));
    }
    return res.status(403).end();
  }
  if (req.method !== 'POST') return res.status(405).end();

  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return res.status(401).json({ error: 'Unauthorized' });
  const raw = await readRawBody(req);
  const sig = req.headers['x-hub-signature-256'];
  if (!verifySignature(raw, Array.isArray(sig) ? sig[0] : sig, secret)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  let messages;
  try {
    messages = parseWebhook(JSON.parse(raw));
  } catch {
    return res.status(200).json({ ok: true, messages: 0 });
  }

  res.status(200).json({ ok: true, messages: messages.length });
  if (!messages.length) return;

  waitUntil(
    (async () => {
      const token = process.env.WHATSAPP_TOKEN;
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!token || !phoneNumberId || !apiKey) {
        console.error('[support-webhook] faltan WHATSAPP_TOKEN/WHATSAPP_PHONE_NUMBER_ID/GEMINI_API_KEY');
        return;
      }
      const supabase = serviceClient();
      const deps = {
        db: createSupabaseSupportDb(supabase),
        wa: createWaClient({ token, phoneNumberId }),
        ai: createGeminiTriageAi({ apiKey }),
        responder: createResponder(createGeminiResponderAi({ apiKey })),
        makeTools: (clientId: string) => createReadTools(supabase as any, clientId),
        now: () => new Date(),
      };
      for (const msg of messages) {
        try {
          await processIncoming(msg, deps);
        } catch (e: any) {
          console.error('[support-webhook] fallo', last4(msg.from), e?.name ?? 'error');
        }
      }
    })(),
  );
}
