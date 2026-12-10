import { CronExpressionParser } from 'cron-parser'

export type CronMode = 'every-minute' | 'minute-interval' | 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom'
export interface CronBuilder { mode: CronMode; interval: number; minute: number; hour: number; weekday: number; monthday: number }
export interface CronCase { title: string; expression: string; detail: string }

export const defaultBuilder: CronBuilder = { mode: 'daily', interval: 5, minute: 0, hour: 9, weekday: 1, monthday: 1 }

export const cronCases: CronCase[] = [
  { title: '每分钟', expression: '* * * * *', detail: '每分钟执行一次' },
  { title: '每 5 分钟', expression: '*/5 * * * *', detail: '在 00、05、10…分钟执行' },
  { title: '每 15 分钟', expression: '*/15 * * * *', detail: '在 00、15、30、45 分钟执行' },
  { title: '每小时整点', expression: '0 * * * *', detail: '每小时 00 分执行' },
  { title: '每天 09:00', expression: '0 9 * * *', detail: '每天早上 9 点执行' },
  { title: '每天午夜', expression: '0 0 * * *', detail: '每天 00:00 执行' },
  { title: '工作日 09:00', expression: '0 9 * * 1-5', detail: '周一至周五早上执行' },
  { title: '每周一 09:00', expression: '0 9 * * 1', detail: '每周一早上执行' },
  { title: '每周日 02:00', expression: '0 2 * * 0', detail: '每周日凌晨执行' },
  { title: '每月 1 日 09:00', expression: '0 9 1 * *', detail: '每月第一天执行' },
  { title: '每月 15 日 18:30', expression: '30 18 15 * *', detail: '每月 15 日傍晚执行' },
  { title: '每年 1 月 1 日', expression: '0 0 1 1 *', detail: '每年元旦午夜执行' },
]

const integer = (value: number, min: number, max: number, label: string) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label}应在 ${min}–${max} 之间`)
  return value
}

export function buildCron(builder: CronBuilder): string {
  const minute = integer(builder.minute, 0, 59, '分钟')
  const hour = integer(builder.hour, 0, 23, '小时')
  switch (builder.mode) {
    case 'every-minute': return '* * * * *'
    case 'minute-interval': return `*/${integer(builder.interval, 1, 30, '间隔')} * * * *`
    case 'hourly': return `${minute} * * * *`
    case 'daily': return `${minute} ${hour} * * *`
    case 'weekdays': return `${minute} ${hour} * * 1-5`
    case 'weekly': return `${minute} ${hour} * * ${integer(builder.weekday, 0, 6, '星期')}`
    case 'monthly': return `${minute} ${hour} ${integer(builder.monthday, 1, 31, '日期')} * *`
    case 'custom': throw new Error('自定义模式请输入表达式')
  }
}

export interface CronEvaluation { expression: string; next: Date[]; warning: string | null }
export function evaluateCron(input: string, timeZone: string, now = new Date()): CronEvaluation {
  const expression = input.trim().replace(/\s+/g, ' ')
  if (expression.length > 120) throw new Error('表达式不能超过 120 字符')
  const fields = expression.split(' ')
  if (fields.length !== 5 || fields.some(field => !field || !/^[\d*\/,-]+$/.test(field))) throw new Error('请输入标准 5 字段 Cron，只使用数字、*、/、-、,')
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(now)
  } catch { throw new Error('时区无效') }
  try {
    const interval = CronExpressionParser.parse(expression, { currentDate: now, tz: timeZone })
    const next = interval.take(5).map(date => date.toDate())
    const warning = fields[2] !== '*' && fields[4] !== '*' ? '日和周同时指定时，标准 Cron 在满足其中任一条件时执行。' : null
    return { expression, next, warning }
  } catch (cause) { throw new Error(`表达式无效：${cause instanceof Error ? cause.message : '请检查各字段'}`) }
}

export function formatCronDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(date)
}
