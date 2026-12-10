import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Circle, FolderOpen, Mic, Monitor, Pause, Play, RefreshCw, Square, Video, AppWindow } from 'lucide-react'
import './screenRecorder.css'

type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving'
type SourceList = { permission: string; sources: RecordingSource[] }

function clock(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function errorText(error: unknown) { return error instanceof Error ? error.message : '录屏失败，请重试' }

export default function ScreenRecorderTool({ active }: { active: boolean }) {
  const [list, setList] = useState<SourceList>({ permission: 'unknown', sources: [] })
  const [selected, setSelected] = useState('')
  const [microphone, setMicrophone] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [saved, setSaved] = useState<RecordingSaved | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const streams = useRef<MediaStream[]>([])
  const pending = useRef<Promise<void>>(Promise.resolve())
  const startedAt = useRef(0)
  const pausedAt = useRef(0)
  const pausedTotal = useRef(0)
  const maxDuration = useRef(15 * 60_000)
  const recorderError = useRef('')

  const refresh = useCallback(async () => {
    if (!window.nextjson) return
    setLoading(true)
    try {
      const result = await window.nextjson.recordingSources()
      setList(result)
      setSelected(current => result.sources.some(source => source.id === current) ? current : result.sources[0]?.id || '')
    } catch (cause) { setError(`无法获取屏幕列表：${errorText(cause)}`) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (active && phase === 'idle') void refresh() }, [active, refresh])

  useEffect(() => {
    if (phase !== 'recording' && phase !== 'paused') return
    const timer = window.setInterval(() => {
      const now = performance.now()
      setElapsed(Math.max(0, now - startedAt.current - pausedTotal.current - (pausedAt.current ? now - pausedAt.current : 0)))
      if (now - startedAt.current >= maxDuration.current && recorder.current?.state !== 'inactive') recorder.current?.stop()
    }, 250)
    return () => window.clearInterval(timer)
  }, [phase])

  const release = () => {
    for (const stream of streams.current) stream.getTracks().forEach(track => track.stop())
    streams.current = []
    recorder.current = null
  }

  const start = async () => {
    const bridge = window.nextjson
    if (!bridge || !selected || phase !== 'idle') return
    setPhase('starting'); setError(''); setSaved(null); setElapsed(0); recorderError.current = ''
    let begun = false
    try {
      let micStream: MediaStream | null = null
      if (microphone) {
        if (!await bridge.requestMicrophoneAccess()) throw new Error('麦克风权限未开启；可关闭麦克风后继续录制')
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streams.current.push(micStream)
      }
      const details = await bridge.beginRecording(selected)
      begun = true
      maxDuration.current = details.maxDurationMs
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      streams.current.push(displayStream)
      const combined = new MediaStream([...displayStream.getVideoTracks(), ...(micStream?.getAudioTracks() || [])])
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type))
      if (!mimeType) throw new Error('当前系统不支持 WebM 录制')
      const mediaRecorder = new MediaRecorder(combined, { mimeType })
      recorder.current = mediaRecorder
      pending.current = Promise.resolve()
      mediaRecorder.ondataavailable = event => {
        if (!event.data.size) return
        pending.current = pending.current.then(async () => {
          const bytes = new Uint8Array(await event.data.arrayBuffer())
          await bridge.appendRecording(bytes)
        })
        pending.current.catch(cause => {
          recorderError.current = errorText(cause)
          if (mediaRecorder.state !== 'inactive') mediaRecorder.stop()
        })
      }
      mediaRecorder.onerror = () => {
        recorderError.current = '录制视频时发生错误'
        if (mediaRecorder.state !== 'inactive') mediaRecorder.stop()
      }
      mediaRecorder.onstop = async () => {
        setPhase('saving')
        try {
          await pending.current
          if (recorderError.current) throw new Error(recorderError.current)
          const result = await bridge.finishRecording()
          setSaved(result)
        } catch (cause) {
          await bridge.abortRecording().catch(() => {})
          setError(`保存录屏失败：${errorText(cause)}`)
        } finally { release(); setPhase('idle') }
      }
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (mediaRecorder.state !== 'inactive') mediaRecorder.stop()
      }, { once: true })
      mediaRecorder.start(1000)
      startedAt.current = performance.now(); pausedAt.current = 0; pausedTotal.current = 0
      setPhase('recording')
    } catch (cause) {
      release()
      if (begun) await bridge.abortRecording().catch(() => {})
      setError(`无法开始录屏：${errorText(cause)}`)
      setPhase('idle')
    }
  }

  const togglePause = () => {
    const current = recorder.current
    if (!current) return
    if (current.state === 'recording') { current.pause(); pausedAt.current = performance.now(); setPhase('paused') }
    else if (current.state === 'paused') { current.resume(); pausedTotal.current += performance.now() - pausedAt.current; pausedAt.current = 0; setPhase('recording') }
  }

  const stop = () => { if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop() }

  return <main className="record-tool">
    <div className="record-heading"><div><span className="record-eyebrow">QA SCREEN RECORDER</span><h1>屏幕录制</h1><p>录制测试操作和缺陷复现过程，完成后自动保存到 Mac 的下载文件夹。</p></div><Video size={28} /></div>
    {!window.nextjson ? <div className="record-note">请在 NextJSON Mac App 中使用录屏工具。</div> : <>
      <section className="record-card">
        <div className="record-card-title"><Monitor size={17} /><strong>选择录制内容</strong><button onClick={() => void refresh()} disabled={loading || phase !== 'idle'}><RefreshCw size={14} />刷新列表</button></div>
        {list.permission !== 'granted' && <div className="record-permission">需要在 macOS“屏幕录制”权限中允许 NextJSON。授权后可能需要重启 App。<button onClick={() => void window.nextjson?.openScreenPermission()}>打开系统设置</button></div>}
        {list.sources.length ? <div className="record-sources">{list.sources.map(source => <button key={source.id} className={`record-source ${selected === source.id ? 'selected' : ''}`} onClick={() => setSelected(source.id)} disabled={phase !== 'idle'}><div className="record-thumb">{source.thumbnail ? <img src={source.thumbnail} alt="" /> : source.kind === 'screen' ? <Monitor size={30} /> : <AppWindow size={30} />}</div><span>{source.kind === 'screen' ? <Monitor size={14} /> : <AppWindow size={14} />}{source.name}</span>{selected === source.id && <Check className="record-source-check" size={16} />}</button>)}</div> : <div className="record-empty">{loading ? '正在获取屏幕与窗口…' : '未找到可录制的屏幕或窗口，请检查屏幕录制权限。'}</div>}
      </section>
      <section className="record-card record-controls"><div className="record-status"><span className={`record-indicator ${phase}`}><Circle size={12} fill="currentColor" /></span><div><strong>{phase === 'recording' ? '正在录制' : phase === 'paused' ? '已暂停' : phase === 'starting' ? '正在启动' : phase === 'saving' ? '正在保存' : '准备录制'}</strong><small>最长 15 分钟 · 最大 500 MB · WebM</small></div><time>{clock(elapsed)}</time></div><div className="record-actions"><label className="record-microphone"><input type="checkbox" checked={microphone} disabled={phase !== 'idle'} onChange={event => setMicrophone(event.target.checked)} /><Mic size={16} />同时录入麦克风</label>{phase === 'idle' ? <button className="record-primary" onClick={() => void start()} disabled={!selected}><Circle size={14} fill="currentColor" />开始录制</button> : <><button onClick={togglePause} disabled={phase !== 'recording' && phase !== 'paused'}>{phase === 'paused' ? <Play size={16} /> : <Pause size={16} />}{phase === 'paused' ? '继续' : '暂停'}</button><button className="record-stop" onClick={stop} disabled={phase !== 'recording' && phase !== 'paused'}><Square size={15} fill="currentColor" />结束并保存</button></>}</div></section>
      {error && <div className="record-error">{error}</div>}
      {saved && <section className="record-card record-saved"><Check size={19} /><div><strong>录制完成，已保存到下载文件夹</strong><small>{saved.name} · {(saved.bytes / 1024 / 1024).toFixed(1)} MB</small></div><button onClick={() => void window.nextjson?.revealRecording()}><FolderOpen size={16} />在 Finder 中显示</button></section>}
      <p className="record-footnote">录制内容仅在本机处理。窗口录制只包含选中的窗口；目前不录制系统声音。</p>
    </>}
  </main>
}
