export type WaClient = {
  downloadMedia(mediaId: string): Promise<{ data: Uint8Array; mimeType: string }>
  sendText(to: string, body: string): Promise<{ waMessageId: string }>
}

export class WaMediaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WaMediaError'
  }
}

export function createWaClient(opts: {
  token: string
  phoneNumberId: string
  fetchImpl?: typeof fetch
  apiVersion?: string
}): WaClient {
  const f = opts.fetchImpl ?? fetch
  const base = `https://graph.facebook.com/${opts.apiVersion ?? 'v21.0'}`
  const auth = { Authorization: `Bearer ${opts.token}` }

  return {
    async downloadMedia(mediaId) {
      const meta = await f(`${base}/${encodeURIComponent(mediaId)}`, { headers: auth })
      if (!meta.ok) throw new WaMediaError(`WhatsApp media metadata failed (${meta.status})`)
      const info = (await meta.json()) as { url?: string; mime_type?: string }
      if (!info.url) throw new WaMediaError('WhatsApp media metadata without url')
      const res = await f(info.url, { headers: auth })
      if (!res.ok) throw new WaMediaError(`WhatsApp media download failed (${res.status})`)
      const data = new Uint8Array(await res.arrayBuffer())
      return { data, mimeType: info.mime_type ?? res.headers.get('content-type') ?? 'application/octet-stream' }
    },
    async sendText(to, body) {
      const res = await f(`${base}/${encodeURIComponent(opts.phoneNumberId)}/messages`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
      })
      if (!res.ok) throw new Error(`WhatsApp send failed (${res.status})`)
      const json = (await res.json()) as { messages?: { id?: string }[] }
      const id = json.messages?.[0]?.id
      if (!id) throw new Error('WhatsApp send response without message id')
      return { waMessageId: id }
    },
  }
}
