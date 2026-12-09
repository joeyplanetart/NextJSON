const { test, expect } = require('bun:test')
const { repeatRequests, validateRepeatOptions } = require('./repeatRequest.cjs')

const request = { method: 'GET', url: 'http://127.0.0.1:43188/test', headers: [], body: '' }

test('bounds repetition and concurrency in the main process', async () => {
  expect(() => validateRepeatOptions({ request, count: 101, concurrency: 1 })).toThrow('1–100')
  expect(() => validateRepeatOptions({ request, count: 5, concurrency: 6 })).toThrow('1–5')
  let active = 0
  let peak = 0
  let calls = 0
  const report = await repeatRequests({ request, count: 7, concurrency: 2 }, { send: async () => {
    active++; peak = Math.max(peak, active); const call = ++calls
    await new Promise(resolve => setTimeout(resolve, 2))
    active--
    return { status: call === 7 ? 500 : 200, durationMs: 12 }
  } })
  expect(peak).toBe(2)
  expect(report.completed).toBe(7)
  expect(report.succeeded).toBe(6)
  expect(report.failed).toBe(1)
})

test('cancellation stops scheduling new requests and preserves completed results', async () => {
  const controller = new AbortController()
  const report = await repeatRequests({ request, count: 10, concurrency: 1 }, { signal: controller.signal, onProgress: progress => { if (progress.completed === 3) controller.abort() }, send: async () => ({ status: 200, durationMs: 3 }) })
  expect(report.cancelled).toBe(true)
  expect(report.completed).toBe(3)
  expect(report.attempts).toHaveLength(3)
})
