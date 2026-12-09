import type { ReplayRequest } from './httpTools'

export type RepeatOptions = { request: ReplayRequest; count: number; concurrency: number }
export type RepeatProgress = { completed: number; total: number; succeeded: number; failed: number }
export type RepeatAttempt = { index: number; status: number; durationMs: number; ok: boolean; error: string }
export type RepeatReport = RepeatProgress & { cancelled: boolean; elapsedMs: number; attempts: RepeatAttempt[] }

const ranges = [
  { label: '<100 ms', min: 0, max: 100 },
  { label: '100–299 ms', min: 100, max: 300 },
  { label: '300–999 ms', min: 300, max: 1000 },
  { label: '1–3 s', min: 1000, max: 3000 },
  { label: '≥3 s', min: 3000, max: Infinity },
]

export function summarizeRepeat(report: RepeatReport) {
  const times = report.attempts.map(item => item.durationMs).sort((a, b) => a - b)
  const percentile = (p: number) => times.length ? times[Math.ceil(times.length * p) - 1] : null
  return {
    failureRate: report.completed ? report.failed / report.completed : 0,
    min: times[0] ?? null,
    p50: percentile(0.5),
    p95: percentile(0.95),
    max: times.at(-1) ?? null,
    buckets: ranges.map(range => ({ label: range.label, count: times.filter(time => time >= range.min && time < range.max).length })),
  }
}
