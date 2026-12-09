import { useEffect, useMemo, useState } from 'react'
import { CircleAlert, Play, Square } from 'lucide-react'
import type { ReplayRequest } from './httpTools'
import { summarizeRepeat, type RepeatProgress, type RepeatReport } from './repeatRequest'
import './repeatRequest.css'

export default function RepeatRequestTool({ request, resolveRequest, onEdit }: { request: ReplayRequest; resolveRequest: () => ReplayRequest; onEdit: () => void }) {
  const [count, setCount] = useState(10)
  const [concurrency, setConcurrency] = useState(1)
  const [running, setRunning] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [progress, setProgress] = useState<RepeatProgress | null>(null)
  const [report, setReport] = useState<RepeatReport | null>(null)
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const summary = useMemo(() => report ? summarizeRepeat(report) : null, [report])
  const valid = request.url.trim() && Number.isInteger(count) && count >= 1 && count <= 100 && Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 5

  useEffect(() => window.nextjson?.onRepeatProgress(setProgress), [])

  const start = async () => {
    if (!window.nextjson) { setError('请在 NextJSON Mac 应用中运行重复测试'); return }
    setError('')
    let resolved: ReplayRequest
    try { resolved = resolveRequest() }
    catch (cause) { setError(cause instanceof Error ? cause.message : '请求参数无效'); return }
    setReport(null); setProgress({ completed: 0, total: count, succeeded: 0, failed: 0 }); setTarget(`${resolved.method} ${resolved.url}`); setRunning(true); setCancelling(false)
    try { setReport(await window.nextjson.repeatRequests({ request: resolved, count, concurrency })) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '重复测试失败') }
    finally { setRunning(false); setCancelling(false) }
  }
  const cancel = async () => {
    if (!window.nextjson || cancelling) return
    setCancelling(true)
    try { await window.nextjson.cancelRepeatRequests() }
    catch { setError('取消失败，请等待当前请求超时') }
  }

  return <div className="repeat-tool">
    <div className="repeat-heading"><div><span className="eyebrow">BOUNDED REPEAT</span><h2>受限重复请求</h2><p>按设定次数和并发重放当前接口，统计 HTTP 成功率与耗时。HTTP 2xx 计为成功。</p></div></div>
    <div className="repeat-grid"><section className="http-panel repeat-settings"><div className="http-panel-heading"><strong>测试设置</strong><button className="http-ghost" onClick={onEdit}>编辑请求</button></div><div className="repeat-settings-body"><div className="repeat-target"><strong>当前请求</strong><code>{request.url ? `${request.method} ${request.url}` : '请先在接口重放页填写请求'}</code></div><div className="repeat-inputs"><label>请求次数 <input aria-label="请求次数" type="number" min="1" max="100" step="1" value={count} disabled={running} onChange={event => setCount(Number(event.target.value))} /><small>1–100 次</small></label><label>并发数 <input aria-label="并发数" type="number" min="1" max="5" step="1" value={concurrency} disabled={running} onChange={event => setConcurrency(Number(event.target.value))} /><small>1–5 路，默认 1</small></label></div><p className="repeat-note">每次都是实际网络请求。POST、PUT、PATCH、DELETE 可能重复修改数据，建议对测试环境使用。</p><div className="repeat-actions"><button className="http-primary" disabled={!valid || running} onClick={() => void start()}><Play size={14} />开始重复测试</button>{running && <button className="http-secondary" disabled={cancelling} onClick={() => void cancel()}><Square size={13} />{cancelling ? '取消中…' : '取消测试'}</button>}</div>{progress && <div className="repeat-progress"><div><span>{running ? '进行中' : report?.cancelled ? '已取消' : '已完成'}</span><span>{progress.completed} / {progress.total}</span></div><progress value={progress.completed} max={progress.total} /></div>}{error && <div className="http-message error" role="alert"><CircleAlert size={14} />{error}</div>}</div></section>
    <section className="http-panel repeat-results"><div className="http-panel-heading"><strong>测试结果</strong>{report && <span className="repeat-elapsed">总耗时 {Math.round(report.elapsedMs)} ms</span>}</div>{report && summary ? <div className="repeat-results-body"><p className="repeat-result-target" title={target}>{target}</p>{report.cancelled && <p className="repeat-cancelled">测试已取消，以下统计仅包含已完成的 {report.completed} 次请求。</p>}<div className="repeat-stats"><div><span>完成</span><strong>{report.completed}/{report.total}</strong></div><div><span>成功</span><strong className="success">{report.succeeded}</strong></div><div><span>失败率</span><strong className={report.failed ? 'failure' : 'success'}>{(summary.failureRate * 100).toFixed(1)}%</strong></div></div><h3>耗时分布</h3><div className="repeat-latency"><span>最短 <strong>{summary.min === null ? '—' : `${Math.round(summary.min)} ms`}</strong></span><span>P50 <strong>{summary.p50 === null ? '—' : `${Math.round(summary.p50)} ms`}</strong></span><span>P95 <strong>{summary.p95 === null ? '—' : `${Math.round(summary.p95)} ms`}</strong></span><span>最长 <strong>{summary.max === null ? '—' : `${Math.round(summary.max)} ms`}</strong></span></div><div className="repeat-bars">{summary.buckets.map(bucket => <div className="repeat-bar-row" key={bucket.label}><span>{bucket.label}</span><div><i style={{ width: `${summary.buckets.length && report.completed ? Math.max(bucket.count ? 3 : 0, bucket.count / Math.max(...summary.buckets.map(item => item.count), 1) * 100) : 0}%` }} /></div><b>{bucket.count}</b></div>)}</div><h3>每次请求</h3><div className="repeat-attempts"><div className="repeat-attempt-head"><span>#</span><span>结果</span><span>耗时</span><span>说明</span></div>{report.attempts.map(attempt => <div className="repeat-attempt-row" key={attempt.index}><span>{attempt.index}</span><span className={attempt.ok ? 'success' : 'failure'}>{attempt.status || '错误'}</span><span>{Math.round(attempt.durationMs)} ms</span><span title={attempt.error}>{attempt.error || (attempt.ok ? '成功' : `HTTP ${attempt.status}`)}</span></div>)}</div></div> : <div className="repeat-empty">运行后显示成功率、P50/P95 和每次请求结果</div>}</section></div>
  </div>
}
