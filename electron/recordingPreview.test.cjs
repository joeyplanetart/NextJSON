const { test, expect } = require('bun:test')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createRecordingPreview, parseRange } = require('./recordingPreview.cjs')

test('parses byte ranges for seeking and rejects invalid ranges', () => {
  expect(parseRange('bytes=2-5', 10)).toEqual({ start: 2, end: 5, partial: true })
  expect(parseRange('bytes=9-', 10)).toEqual({ start: 9, end: 9, partial: true })
  expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9, partial: true })
  expect(parseRange('bytes=10-', 10)).toBeNull()
})

test('serves only the current recording over loopback with byte ranges', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-preview-test-'))
  const file = path.join(folder, 'sample.webm')
  const preview = createRecordingPreview()
  try {
    await fs.writeFile(file, Buffer.from('0123456789'))
    const first = await preview.open(1, file)
    expect(first).toStartWith('http://127.0.0.1:')
    const response = await fetch(first, { headers: { range: 'bytes=3-6' } })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 3-6/10')
    expect(await response.text()).toBe('3456')
    const second = await preview.open(1, file)
    expect((await fetch(first)).status).toBe(404)
    expect((await fetch(second)).status).toBe(200)
  } finally { preview.close(); await fs.rm(folder, { recursive: true, force: true }) }
})
