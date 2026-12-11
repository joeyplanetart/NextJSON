const { test, expect } = require('bun:test')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const binary = require('ffmpeg-static')
const { trimRange, exportArgs, normalizeWebm, exportMp4 } = require('./recordingExport.cjs')

test('validates trims and selects H.264/AAC MP4 encoding', () => {
  expect(trimRange(.5, 1.5, 2)).toEqual({ start: .5, length: 1 })
  expect(() => trimRange(1.5, .5, 2)).toThrow('有效')
  expect(() => trimRange(0, 3, 2)).toThrow('有效')
  const args = exportArgs('/tmp/source.webm', '/tmp/output.mp4', { start: .5, length: 1 })
  expect(args).toContain('libx264')
  expect(args).toContain('aac')
})

test('normalizes a WebM and exports the chosen segment as playable MP4', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'nextjson-export-test-'))
  const source = path.join(folder, 'source.webm')
  const output = path.join(folder, 'output.mp4')
  try {
    const generated = spawnSync(binary, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=128x72:rate=15', '-t', '2', '-c:v', 'libvpx', '-y', source], { timeout: 30_000 })
    expect(generated.status).toBe(0)
    await normalizeWebm(binary, source)
    const progress = []
    const stat = await exportMp4(binary, source, output, trimRange(.5, 1.5, 2), seconds => progress.push(seconds))
    expect(stat.size).toBeGreaterThan(1000)
    const bytes = await fs.readFile(output)
    expect(bytes.toString('ascii', 4, 8)).toBe('ftyp')
    expect(progress.length).toBeGreaterThan(0)
  } finally { await fs.rm(folder, { recursive: true, force: true }) }
})
