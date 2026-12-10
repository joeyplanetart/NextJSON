const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

const MAX_CHUNK = 12 * 1024 * 1024
const MAX_RECORDING = 500 * 1024 * 1024
const MAX_DURATION_MS = 15 * 60 * 1000

function fileStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function createRecordingStore(downloadsDir = () => path.join(os.homedir(), 'Downloads')) {
  const sessions = new Map()
  const saved = new Map()
  const directory = () => typeof downloadsDir === 'function' ? downloadsDir() : downloadsDir

  async function begin(owner) {
    if (sessions.has(owner)) throw new Error('已有录屏正在进行')
    const folder = directory()
    await fs.mkdir(folder, { recursive: true })
    const name = `NextJSON-recording-${fileStamp()}-${randomUUID().slice(0, 6)}.webm`
    const tempPath = path.join(folder, `${name}.part`)
    const handle = await fs.open(tempPath, 'wx', 0o600)
    sessions.set(owner, { name, tempPath, finalPath: path.join(folder, name), handle, bytes: 0, startedAt: Date.now(), pending: Promise.resolve(), finishing: false, failed: null })
    return { name, maxDurationMs: MAX_DURATION_MS, maxBytes: MAX_RECORDING }
  }

  async function append(owner, bytes) {
    const session = sessions.get(owner)
    if (!session || session.finishing) throw new Error('录屏会话不存在')
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_CHUNK) throw new Error('录屏数据块无效或过大')
    if (Date.now() - session.startedAt > MAX_DURATION_MS + 15_000) throw new Error('录屏超过 15 分钟上限')
    if (session.bytes + bytes.byteLength > MAX_RECORDING) throw new Error('录屏超过 500 MB 上限')
    session.bytes += bytes.byteLength
    session.pending = session.pending.then(async () => {
      const buffer = Buffer.from(bytes)
      let offset = 0
      while (offset < buffer.length) {
        const { bytesWritten } = await session.handle.write(buffer, offset, buffer.length - offset, null)
        if (!bytesWritten) throw new Error('无法写入录屏文件')
        offset += bytesWritten
      }
    }).catch(error => { session.failed = error; throw error })
    await session.pending
    return session.bytes
  }

  async function finish(owner) {
    const session = sessions.get(owner)
    if (!session || session.finishing) throw new Error('录屏会话不存在')
    session.finishing = true
    try {
      await session.pending
      if (session.failed || session.bytes === 0) throw session.failed || new Error('录屏没有产生视频数据')
      await session.handle.close()
      await fs.rename(session.tempPath, session.finalPath)
      sessions.delete(owner)
      saved.set(owner, session.finalPath)
      return { name: session.name, path: session.finalPath, bytes: session.bytes }
    } catch (error) {
      await session.handle.close().catch(() => {})
      await fs.rm(session.tempPath, { force: true })
      sessions.delete(owner)
      throw error
    }
  }

  async function abort(owner) {
    const session = sessions.get(owner)
    if (!session) return
    sessions.delete(owner)
    session.finishing = true
    await session.pending.catch(() => {})
    await session.handle.close().catch(() => {})
    await fs.rm(session.tempPath, { force: true })
  }

  function savedPath(owner) { return saved.get(owner) || null }
  return { begin, append, finish, abort, savedPath }
}

module.exports = { createRecordingStore, fileStamp, MAX_RECORDING, MAX_DURATION_MS }
