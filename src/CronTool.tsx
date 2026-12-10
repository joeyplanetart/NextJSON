import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, Check, Copy, RotateCcw } from 'lucide-react'
import { buildCron, cronCases, defaultBuilder, evaluateCron, formatCronDate, type CronBuilder, type CronMode } from './cron'
import './cron.css'

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
const zones = [...new Set([localZone, 'Asia/Shanghai', 'UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Tokyo'])]
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const intervals = [1, 2, 3, 5, 10, 15, 20, 30]
const modes: { value: CronMode; label: string }[] = [
  { value: 'every-minute', label: '每分钟' },
  { value: 'minute-interval', label: '每隔几分钟' },
  { value: 'hourly', label: '每小时' },
  { value: 'daily', label: '每天' },
  { value: 'weekdays', label: '工作日' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'custom', label: '自定义表达式' },
]
const fieldLabels = [ ['分', '0–59'], ['时', '0–23'], ['日', '1–31'], ['月', '1–12'], ['周', '0–7，周日为 0 或 7'] ]

function scheduleDescription(builder: CronBuilder): string {
  const time = `${String(builder.hour).padStart(2, '0')}:${String(builder.minute).padStart(2, '0')}`
  switch (builder.mode) {
    case 'every-minute': return '每分钟执行一次'
    case 'minute-interval': return `每 ${builder.interval} 分钟执行一次（从每小时 00 分起算）`
    case 'hourly': return `每小时第 ${builder.minute} 分钟执行`
    case 'daily': return `每天 ${time} 执行`
    case 'weekdays': return `周一至周五 ${time} 执行`
    case 'weekly': return `每${weekdays[builder.weekday]} ${time} 执行`
    case 'monthly': return `每月 ${builder.monthday} 日 ${time} 执行；没有该日期的月份会跳过`
    case 'custom': return '自定义 5 字段表达式'
  }
}

export default function CronTool() {
  const [builder, setBuilder] = useState<CronBuilder>(defaultBuilder)
  const [customExpression, setCustomExpression] = useState('0 9 * * *')
  const [timeZone, setTimeZone] = useState(localZone)
  const [now, setNow] = useState(Date.now)
  const [toast, setToast] = useState('')
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer) }, [])
  const expression = useMemo(() => {
    try { return builder.mode === 'custom' ? customExpression : buildCron(builder) }
    catch { return '' }
  }, [builder, customExpression])
  const evaluated = useMemo(() => {
    try { return { value: evaluateCron(expression, timeZone, new Date(now)), error: '' } }
    catch (cause) { return { value: null, error: cause instanceof Error ? cause.message : '表达式无效' } }
  }, [expression, timeZone, now])
  const update = (values: Partial<CronBuilder>) => setBuilder(current => ({ ...current, ...values }))
  const copy = async (value: string) => {
    try {
      if (window.nextjson) window.nextjson.copy(value)
      else await navigator.clipboard.writeText(value)
      setToast('Cron 表达式已复制')
    } catch { setToast('复制失败') }
    window.setTimeout(() => setToast(''), 2500)
  }
  const useCase = (value: string) => { setCustomExpression(value); update({ mode: 'custom' }) }
  const timeControls = builder.mode !== 'every-minute' && builder.mode !== 'minute-interval' && builder.mode !== 'custom'
  const hourControl = builder.mode !== 'hourly' && timeControls

  return <main className="cron-tool"><div className="cron-heading"><div><span className="eyebrow">SCHEDULE TOOLS</span><h1>Cron 表达式生成器</h1><p>组合常见任务计划、校验表达式，并预览指定时区的下 5 次执行时间。</p></div><CalendarClock size={27} /></div>
    <div className="cron-layout"><section className="cron-card"><div className="cron-card-title"><CalendarClock size={17} /><strong>快速生成</strong><button onClick={() => { setBuilder(defaultBuilder); setCustomExpression('0 9 * * *') }}><RotateCcw size={14} />重置</button></div><div className="cron-builder"><label>执行频率<select aria-label="执行频率" value={builder.mode} onChange={event => { const mode = event.target.value as CronMode; if (mode === 'custom') setCustomExpression(expression); update({ mode }) }}>{modes.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label>{builder.mode === 'minute-interval' && <label>分钟间隔<select aria-label="分钟间隔" value={builder.interval} onChange={event => update({ interval: Number(event.target.value) })}>{intervals.map(interval => <option key={interval} value={interval}>每 {interval} 分钟</option>)}</select></label>}{timeControls && <div className="cron-time-fields">{hourControl && <label>小时<input aria-label="执行小时" type="number" min="0" max="23" value={builder.hour} onChange={event => update({ hour: Math.max(0, Math.min(23, Number(event.target.value) || 0)) })} /></label>}<label>分钟<input aria-label="执行分钟" type="number" min="0" max="59" value={builder.minute} onChange={event => update({ minute: Math.max(0, Math.min(59, Number(event.target.value) || 0)) })} /></label></div>}{builder.mode === 'weekly' && <label>星期<select aria-label="执行星期" value={builder.weekday} onChange={event => update({ weekday: Number(event.target.value) })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}{builder.mode === 'monthly' && <label>每月日期<input aria-label="每月日期" type="number" min="1" max="31" value={builder.monthday} onChange={event => update({ monthday: Math.max(1, Math.min(31, Number(event.target.value) || 1)) })} /></label>}<p className="cron-description">{scheduleDescription(builder)}</p></div></section>
      <section className="cron-card cron-result"><div className="cron-card-title"><strong>生成结果</strong><span>标准 5 字段 · Linux crontab</span></div><div className="cron-result-content"><div className="cron-expression-row"><input aria-label="Cron 表达式" spellCheck={false} value={expression} onChange={event => { setCustomExpression(event.target.value); update({ mode: 'custom' }) }} /><button disabled={Boolean(evaluated.error)} onClick={() => void copy(evaluated.value?.expression || expression)}><Copy size={16} />复制</button></div><div className="cron-field-guide">{fieldLabels.map(([label, range], index) => <div key={label}><strong>{expression.trim().split(/\s+/)[index] || '—'}</strong><span>{label}</span><small>{range}</small></div>)}</div>{evaluated.error ? <div className="cron-error" role="alert">{evaluated.error}</div> : evaluated.value?.warning && <div className="cron-warning">{evaluated.value.warning}</div>}</div></section></div>
    <section className="cron-card cron-preview"><div className="cron-card-title"><strong>下 5 次执行时间</strong><label>预览时区 <select aria-label="Cron 预览时区" value={timeZone} onChange={event => setTimeZone(event.target.value)}>{zones.map(zone => <option key={zone} value={zone}>{zone}</option>)}</select></label></div>{evaluated.value ? <ol>{evaluated.value.next.map((date, index) => <li key={date.toISOString()}><span>{String(index + 1).padStart(2, '0')}</span><strong>{formatCronDate(date, timeZone)}</strong></li>)}</ol> : <div className="cron-preview-empty">修正表达式后显示执行时间</div>}</section>
    <section className="cron-card cron-cases"><div className="cron-card-title"><strong>常见 Cron 案例</strong><span>点击案例填入表达式</span></div><div className="cron-case-grid">{cronCases.map(item => <button key={item.expression} className={expression === item.expression ? 'active' : ''} onClick={() => useCase(item.expression)}><strong>{item.title}</strong><code>{item.expression}</code><span>{item.detail}</span></button>)}</div></section>
    <p className="cron-note">仅支持标准 5 字段 Cron，不支持 Quartz 的秒、?、L、# 等语法。预览按所选时区计算；实际执行取决于调度器使用的时区。日与周同时指定时采用标准 Cron 的“或”规则。</p>
    {toast && <div className="toast"><Check size={15} />{toast}</div>}
  </main>
}
