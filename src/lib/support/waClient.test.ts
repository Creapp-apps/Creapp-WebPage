import test from 'node:test'
import assert from 'node:assert/strict'
import { createWaClient, WaMediaError } from './waClient.js'

const TOKEN = 'SECRET_TOKEN_123'

test('sendText posts body and headers, returns message id', async () => {
  let call: { url: string; init: RequestInit } | undefined
  const fetchImpl = (async (url: string, init: RequestInit) => {
    call = { url, init }
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 })
  }) as unknown as typeof fetch
  const wa = createWaClient({ token: TOKEN, phoneNumberId: '555', fetchImpl })
  const r = await wa.sendText('5491100000000', 'hola')
  assert.equal(r.waMessageId, 'wamid.1')
  assert.match(call!.url, /\/555\/messages$/)
  assert.equal((call!.init.headers as Record<string, string>).Authorization, `Bearer ${TOKEN}`)
  assert.deepEqual(JSON.parse(call!.init.body as string), {
    messaging_product: 'whatsapp', to: '5491100000000', type: 'text', text: { body: 'hola' },
  })
})

test('downloadMedia throws WaMediaError on non-2xx without leaking token', async () => {
  let n = 0
  const fetchImpl = (async () => {
    n++
    return n === 1
      ? new Response(JSON.stringify({ url: 'https://x/m', mime_type: 'image/jpeg' }), { status: 200 })
      : new Response('nope', { status: 404 })
  }) as unknown as typeof fetch
  const wa = createWaClient({ token: TOKEN, phoneNumberId: '555', fetchImpl })
  await assert.rejects(wa.downloadMedia('m1'), (e: Error) => {
    assert.ok(e instanceof WaMediaError)
    assert.ok(!e.message.includes(TOKEN))
    return true
  })
})
