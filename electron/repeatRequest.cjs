const { replayRequest, validateReplayRequest } = require('./replayRequest.cjs')

const MAX_ATTEMPTS = 100
const MAX_CONCURRENCY = 5

function validateRepeatOptions(input) {
  if (!input || typeof input !== 'object') throw new Error('重复测试参数无效')
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > MAX_ATTEMPTS) throw new Error(`请求次数须为 1–${MAX_ATTEMPTS}`)
  if (!Number.isInteger(input.concurrency) || input.concurrency < 1 || input.concurrency > MAX_CONCURRENCY) throw new Error(`并发数须为 1–${MAX_CONCURRENCY}`)
  validateReplayRequest(input.request)
  return { request: input.request, count: input.count, concurrency: Math.min(input.concurrency, input.count) }
}

async function repeatRequests(input, { signal, onProgress = () => {}, send = (request, runSignal) => replayRequest(request, fetch, runSignal) } = {}) {
  const { request, count, concurrency } = validateRepeatOptions(input)
  const attempts = new Array(count)
  let nextIndex = 0
  let completed = 0
  let succeeded = 0
  const started = performance.now()
  const worker = async () => {
    while (!signal?.aborted && nextIndex < count) {
      const index = nextIndex++
      const requestStarted = performance.now()
      let attempt
      try {
        const response = await send(request, signal)
        if (signal?.aborted) break
        attempt = { index: index + 1, status: response.status, durationMs: response.durationMs, ok: response.status >= 200 && response.status < 300, error: '' }
      } catch (cause) {
        if (signal?.aborted) break
        attempt = { index: index + 1, status: 0, durationMs: performance.now() - requestStarted, ok: false, error: cause instanceof Error ? cause.message : '请求失败' }
      }
      attempts[index] = attempt
      completed++
      if (attempt.ok) succeeded++
      onProgress({ completed, total: count, succeeded, failed: completed - succeeded })
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  return { total: count, completed, succeeded, failed: completed - succeeded, cancelled: Boolean(signal?.aborted), elapsedMs: performance.now() - started, attempts: attempts.filter(Boolean) }
}

module.exports = { repeatRequests, validateRepeatOptions }
