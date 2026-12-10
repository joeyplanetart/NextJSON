const { test, expect } = require('bun:test')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createRecordingStore, fileStamp } = require('./recordingStore.cjs')

test('streams chunks in order and finalizes a WebM file', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-record-test-'))
  try {
    const store = createRecordingStore(folder)
    const started = await store.begin(1)
    expect(started.name).toMatch(/^NextJSON-recording-.*\.webm$/)
    await store.append(1, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))
    await store.append(1, new Uint8Array([1, 2, 3]))
    const saved = await store.finish(1)
    expect(saved.bytes).toBe(7)
    expect(store.savedPath(1)).toBe(saved.path)
    expect([...await fs.readFile(saved.path)]).toEqual([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])
    expect((await fs.readdir(folder)).some(name => name.endsWith('.part'))).toBe(false)
  } finally { await fs.rm(folder, { recursive: true, force: true }) }
})

test('aborting discards partial recording and invalid writes are rejected', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-record-test-'))
  try {
    const store = createRecordingStore(folder)
    await store.begin(1)
    await expect(store.begin(1)).rejects.toThrow('已有录屏')
    await expect(store.append(1, new Uint8Array())).rejects.toThrow('无效')
    await store.append(1, new Uint8Array([1, 2]))
    await store.abort(1)
    expect(await fs.readdir(folder)).toEqual([])
    await expect(store.finish(1)).rejects.toThrow('不存在')
  } finally { await fs.rm(folder, { recursive: true, force: true }) }
})

test('formats local recording timestamp', () => {
  expect(fileStamp(new Date(2026, 11, 10, 9, 8, 7))).toBe('20261210-090807')
})
