const { test, expect } = require('bun:test')
const { createTransferSession } = require('./transferServer.cjs')

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl8WxUAAAAASUVORK5CYII=', 'base64')

test('phone and Mac exchange images only during an authorized session', async () => {
  const session = createTransferSession()
  const { port, token } = await session.start()
  const base = `http://127.0.0.1:${port}`
  try {
    expect((await fetch(`${base}/api/state`)).status).toBe(404)
    expect((await fetch(`${base}/t/wrong`)).status).toBe(404)
    expect((await fetch(`${base}/t/${token}`)).status).toBe(200)

    const upload = await fetch(`${base}/api/upload?name=phone.png`, { method: 'POST', headers: { 'X-Transfer-Token': token }, body: png })
    expect(upload.status).toBe(201)
    const incoming = session.state().files.find(file => file.direction === 'incoming')
    expect(incoming.name).toBe('phone.png')
    expect(session.getIncoming(incoming.id).bytes.equals(png)).toBe(true)

    const id = session.addOutgoing(png, 'mac.png')
    const listing = await fetch(`${base}/api/state`, { headers: { 'X-Transfer-Token': token } })
    expect((await listing.json()).length).toBe(2)
    expect((await fetch(`${base}/api/file/${id}`)).status).toBe(404)
    const download = await fetch(`${base}/api/file/${id}?token=${token}`)
    expect(download.status).toBe(200)
    expect(Buffer.from(await download.arrayBuffer()).equals(png)).toBe(true)
    expect((await fetch(`${base}/api/file/${incoming.id}?token=${token}`)).status).toBe(404)
  } finally { await session.stop() }
  expect(session.state().files).toHaveLength(0)
  expect(session.state().token).toBe('')
})

test('rejects oversized and non-image uploads', async () => {
  const session = createTransferSession()
  const { port, token } = await session.start()
  const base = `http://127.0.0.1:${port}`
  try {
    const bad = await fetch(`${base}/api/upload?name=script.svg`, { method: 'POST', headers: { 'X-Transfer-Token': token }, body: '<svg onload="alert(1)"></svg>' })
    expect(bad.status).toBe(400)
    const large = await fetch(`${base}/api/upload?name=large.png`, { method: 'POST', headers: { 'X-Transfer-Token': token }, body: Buffer.alloc(21 * 1024 * 1024) })
    expect(large.status).toBe(413)
    expect(session.state().files).toHaveLength(0)
  } finally { await session.stop() }
})
