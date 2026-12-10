import { expect, test } from 'bun:test'
import { buildCron, cronCases, defaultBuilder, evaluateCron } from './cron'

test('generates daily, weekly and interval expressions', () => {
  expect(buildCron(defaultBuilder)).toBe('0 9 * * *')
  expect(buildCron({ ...defaultBuilder, mode: 'weekly', weekday: 5, hour: 18, minute: 30 })).toBe('30 18 * * 5')
  expect(buildCron({ ...defaultBuilder, mode: 'minute-interval', interval: 15 })).toBe('*/15 * * * *')
})

test('previews scheduled dates in the selected timezone', () => {
  const result = evaluateCron('0 9 * * *', 'Asia/Shanghai', new Date('2026-12-09T02:00:00Z'))
  expect(result.next[0].toISOString()).toBe('2026-12-10T01:00:00.000Z')
  expect(result.next).toHaveLength(5)
})

test('rejects other dialects and invalid fields', () => {
  expect(() => evaluateCron('0 0 9 * * *', 'UTC')).toThrow('5 字段')
  expect(() => evaluateCron('60 * * * *', 'UTC')).toThrow()
  expect(() => evaluateCron('0 9 ? * MON', 'UTC')).toThrow('5 字段')
})

test('warns when day of month and weekday are both fixed', () => {
  expect(evaluateCron('0 9 1 * 1', 'UTC').warning).toContain('任一条件')
  for (const item of cronCases) expect(evaluateCron(item.expression, 'UTC').next).toHaveLength(5)
})
