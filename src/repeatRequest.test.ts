import { expect, test } from 'bun:test'
import { summarizeRepeat, type RepeatReport } from './repeatRequest'

test('summarizes failed responses and latency percentiles', () => {
  const report: RepeatReport = { total: 5, completed: 5, succeeded: 4, failed: 1, cancelled: false, elapsedMs: 1200, attempts: [50, 150, 350, 1200, 4000].map((durationMs, index) => ({ index: index + 1, durationMs, status: index === 4 ? 500 : 200, ok: index !== 4, error: '' })) }
  const summary = summarizeRepeat(report)
  expect(summary.failureRate).toBe(0.2)
  expect(summary.p50).toBe(350)
  expect(summary.p95).toBe(4000)
  expect(summary.buckets.map(item => item.count)).toEqual([1, 1, 1, 1, 1])
})
