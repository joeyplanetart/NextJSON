const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')

function trimRange(start, end, duration) {
  if (![start, end, duration].every(Number.isFinite) || start < 0 || end <= start || duration <= 0 || end > duration + .1 || end - start < .1) throw new Error('请选择有效的裁剪范围')
  return { start: Number(start.toFixed(3)), length: Number((end - start).toFixed(3)) }
}

function exportArgs(input, output, range) {
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', input,
    '-ss', String(range.start), '-t', String(range.length), '-map', '0:v:0', '-map', '0:a:0?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-progress', 'pipe:1', '-y', output]
}

function runFfmpeg(binary, args, onProgress = () => {}, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], signal })
    let stderr = ''
    let pending = ''
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-4000) })
    child.stdout.on('data', chunk => {
      pending += chunk.toString()
      const lines = pending.split('\n')
      pending = lines.pop() || ''
      for (const line of lines) {
        const match = /^out_time=(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(line.trim())
        if (match) onProgress(Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]))
      }
    })
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve() : reject(new Error(stderr.trim() || `视频转换失败（${code}）`)))
  })
}

async function normalizeWebm(binary, filePath) {
  const temporary = `${filePath}.normalized.webm`
  try {
    await runFfmpeg(binary, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', filePath, '-map', '0', '-c', 'copy', '-y', temporary])
    await fs.rename(temporary, filePath)
  } finally { await fs.rm(temporary, { force: true }).catch(() => {}) }
}

async function exportMp4(binary, input, output, range, onProgress, signal) {
  const temporary = path.join(path.dirname(output), `.${path.basename(output)}.nextjson-part.mp4`)
  try {
    await runFfmpeg(binary, exportArgs(input, temporary, range), onProgress, signal)
    await fs.rename(temporary, output)
    return fs.stat(output)
  } finally { await fs.rm(temporary, { force: true }).catch(() => {}) }
}

module.exports = { trimRange, exportArgs, normalizeWebm, exportMp4 }
