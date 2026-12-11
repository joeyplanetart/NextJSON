import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Circle, Mic, Monitor, Pause, Play, RefreshCw, Square, Video, AppWindow } from 'lucide-react'
import { croppedStream } from './recordingArea'
import RecordingReview from './RecordingReview'
import './screenRecorder.css'

type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving'
type SourceList = { permission: string; sources: RecordingSource[] }

function clock(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function errorText(error: unknown) { return error instanceof Error ? error.message : '录屏失败，请重试' }

export default function ScreenRecorderTool({ active, shortcutSignal }: { active: boolean; shortcutSignal: number }) {
  const isMac = window.nextjson?.platform !== 'win32'
  const computer = isMac ? 'Mac' : 'Windows'
  const shortcut = isMac ? '⌘⇧9' : 'Ctrl+Shift+9'
  const [list, setList] = useState<SourceList>({ permission: 'unknown', sources: [] })
  const [selected, setSelected] = useState('')
  const [microphone, setMicrophone] = useState(false)
  const [area, setArea] = useState<{ sourceId: string; rect: RecordingArea } | null>(null)
  const [boundaryWanted, setBoundaryWanted] = useState(false)
  const [selectingArea, setSelectingArea] = useState(false)
  const [shortcutReady, setShortcutReady] = useState(true)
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
  const cropCleanup = useRef<(() => void) | null>(null)
  const starting = useRef(false)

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
  useEffect(() => { void window.nextjson?.recordingShortcutStatus().then(setShortcutReady).catch(() => setShortcutReady(false)) }, [])
  useEffect(() => {
    const bridge = window.nextjson
    if (!bridge) return
    if (area && boundaryWanted && !selectingArea && (active || phase === 'starting' || phase === 'recording' || phase === 'paused')) {
      void bridge.showRecordingOutline(area.sourceId, area.rect).catch(cause => { setBoundaryWanted(false); setError(`无法显示录制范围：${errorText(cause)}`) })
    } else void bridge.hideRecordingOutline().catch(() => {})
  }, [area, boundaryWanted, selectingArea, active, phase])

  useEffect(() => { window.nextjson?.updateRecordingControls(phase, phase === 'idle' ? 0 : Math.floor(elapsed / 1000)) }, [phase, Math.floor(elapsed / 1000)])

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
    cropCleanup.current?.(); cropCleanup.current = null
    for (const stream of streams.current) stream.getTracks().forEach(track => track.stop())
    streams.current = []
    recorder.current = null
  }

  const start = async (requestedSource = selected) => {
    const bridge = window.nextjson
    if (!bridge || phase !== 'idle' || starting.current || selectingArea) return
    starting.current = true
    setPhase('starting'); setError(''); setSaved(null); setElapsed(0); recorderError.current = ''
    if (area) setBoundaryWanted(true)
    let begun = false
    try {
      let sourceId = requestedSource
      if (!sourceId) {
        const choices = await bridge.recordingSources()
        setList(choices)
        sourceId = choices.sources.find(item => item.kind === 'screen')?.id || choices.sources[0]?.id || ''
        setSelected(sourceId)
      }
      if (!sourceId) throw new Error('没有可录制的屏幕或窗口')
      let micStream: MediaStream | null = null
      if (microphone) {
        if (!await bridge.requestMicrophoneAccess()) throw new Error('麦克风权限未开启；可关闭麦克风后继续录制')
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streams.current.push(micStream)
      }
      const details = await bridge.beginRecording(sourceId)
      begun = true
      maxDuration.current = details.maxDurationMs
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      streams.current.push(displayStream)
      let videoStream = displayStream
      if (area?.sourceId === sourceId) {
        const cropped = await croppedStream(displayStream, area.rect)
        videoStream = cropped.stream
        streams.current.push(videoStream)
        cropCleanup.current = cropped.cleanup
      }
      const combined = new MediaStream([...videoStream.getVideoTracks(), ...(micStream?.getAudioTracks() || [])])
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
        setBoundaryWanted(false)
        setPhase('saving')
        try {
          await pending.current
          if (recorderError.current) throw new Error(recorderError.current)
          const result = await bridge.finishRecording()
          setSaved(result)
        } catch (cause) {
          await bridge.abortRecording().catch(() => {})
          setError(`保存录屏失败：${errorText(cause)}`)
        } finally { release(); starting.current = false; setPhase('idle') }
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
    } finally { if (!recorder.current) starting.current = false }
  }

  const chooseArea = async () => {
    const bridge = window.nextjson
    const source = list.sources.find(item => item.id === selected)
    if (!bridge || !source || source.kind !== 'screen' || selectingArea) return
    setSelectingArea(true); setError('')
    try {
      const selection = await bridge.selectRecordingArea(source.id, area?.sourceId === source.id ? area.rect : undefined)
      if (selection) {
        setSelected(selection.sourceId)
        setArea(selection)
        setBoundaryWanted(true)
        if (!list.sources.some(item => item.id === selection.sourceId)) void refresh()
      }
    } catch (cause) { setError(`无法框选区域：${errorText(cause)}`) }
    finally { setSelectingArea(false) }
  }

  const togglePause = () => {
    const current = recorder.current
    if (!current) return
    if (current.state === 'recording') { current.pause(); pausedAt.current = performance.now(); setPhase('paused') }
    else if (current.state === 'paused') { current.resume(); pausedTotal.current += performance.now() - pausedAt.current; pausedAt.current = 0; setPhase('recording') }
  }

  const stop = () => { if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop() }

  useEffect(() => window.nextjson?.onRecordingControlAction(action => {
    if (action === 'hide') setBoundaryWanted(false)
    else if (action === 'start' && phase === 'idle') void start()
    else if (action === 'pause' && phase === 'recording') togglePause()
    else if (action === 'resume' && phase === 'paused') togglePause()
    else if (action === 'stop' && (phase === 'recording' || phase === 'paused')) stop()
  }), [phase, selected, area, microphone, selectingArea])

  useEffect(() => {
    if (!shortcutSignal) return
    if (phase === 'recording' || phase === 'paused') stop()
    else if (phase === 'idle' && !selectingArea) void start()
  }, [shortcutSignal])

  return <main className="record-tool">
    <div className="record-heading"><div><span className="record-eyebrow">QA SCREEN RECORDER</span><h1>屏幕录制</h1><p>录制测试操作和缺陷复现过程，完成后自动保存到 {computer} 的下载文件夹。</p></div><Video size={28} /></div>
    {!window.nextjson ? <div className="record-note">请在 NextJSON 桌面应用中使用录屏工具。</div> : <>
      <section className="record-card">
        <div className="record-card-title"><Monitor size={17} /><strong>选择录制内容</strong><button onClick={() => void refresh()} disabled={loading || phase !== 'idle'}><RefreshCw size={14} />刷新列表</button></div>
        {isMac && list.permission !== 'granted' && <div className="record-permission">需要在 macOS“屏幕录制”权限中允许 NextJSON。授权后可能需要重启 App。<button onClick={() => void window.nextjson?.openScreenPermission()}>打开系统设置</button></div>}
        {list.sources.length ? <div className="record-sources">{list.sources.map(source => <button key={source.id} className={`record-source ${selected === source.id ? 'selected' : ''}`} onClick={() => { setSelected(source.id); setArea(null); setBoundaryWanted(false) }} disabled={phase !== 'idle' || selectingArea}><div className="record-thumb">{source.thumbnail ? <img src={source.thumbnail} alt="" /> : source.kind === 'screen' ? <Monitor size={30} /> : <AppWindow size={30} />}</div><span>{source.kind === 'screen' ? <Monitor size={14} /> : <AppWindow size={14} />}{source.name}</span>{selected === source.id && <Check className="record-source-check" size={16} />}</button>)}</div> : <div className="record-empty">{loading ? '正在获取屏幕与窗口…' : '未找到可录制的屏幕或窗口，请检查屏幕录制权限。'}</div>}
        {list.sources.find(item => item.id === selected)?.kind === 'screen' && <div className="record-area"><div><strong>{area?.sourceId === selected ? '已选择屏幕区域' : '录制整块屏幕'}</strong><small>{area?.sourceId === selected ? `区域位置：${Math.round(area.rect.x * 100)}%, ${Math.round(area.rect.y * 100)}% · 大小：${Math.round(area.rect.width * 100)}% × ${Math.round(area.rect.height * 100)}% · ${boundaryWanted ? '边框显示中' : '边框已隐藏'}` : '可移到任一显示器框选，录制来源会自动切换到该屏幕'}</small></div>{area?.sourceId === selected && <button onClick={() => setBoundaryWanted(value => !value)}>{boundaryWanted ? '隐藏边框' : '显示边框'}</button>}{area?.sourceId === selected && <button onClick={() => { setArea(null); setBoundaryWanted(false) }} disabled={phase !== 'idle'}>恢复整屏</button>}<button onClick={() => void chooseArea()} disabled={phase !== 'idle' || selectingArea}>{selectingArea ? '正在调整…' : area?.sourceId === selected ? '调整区域' : '框选录制区域'}</button></div>}
      </section>
      <section className="record-card record-controls"><div className="record-status"><span className={`record-indicator ${phase}`}><Circle size={12} fill="currentColor" /></span><div><strong>{phase === 'recording' ? '正在录制' : phase === 'paused' ? '已暂停' : phase === 'starting' ? '正在启动' : phase === 'saving' ? '正在保存' : '准备录制'}</strong><small>最长 15 分钟 · 最大 500 MB · WebM</small></div><time>{clock(elapsed)}</time></div><div className="record-actions"><label className="record-microphone"><input type="checkbox" checked={microphone} disabled={phase !== 'idle'} onChange={event => setMicrophone(event.target.checked)} /><Mic size={16} />同时录入麦克风</label>{phase === 'idle' ? <button className="record-primary" onClick={() => void start()} disabled={!selected || selectingArea}><Circle size={14} fill="currentColor" />开始录制</button> : <><button onClick={togglePause} disabled={phase !== 'recording' && phase !== 'paused'}>{phase === 'paused' ? <Play size={16} /> : <Pause size={16} />}{phase === 'paused' ? '继续' : '暂停'}</button><button className="record-stop" onClick={stop} disabled={phase !== 'recording' && phase !== 'paused'}><Square size={15} fill="currentColor" />结束并保存</button></>}</div></section>
      {error && <div className="record-error">{error}</div>}
      {saved && <RecordingReview saved={saved} fallbackSeconds={elapsed / 1000} />}
      <p className="record-footnote">{shortcutReady ? `全局快捷键 ${shortcut}：开始录制；录制中再次按下可结束并保存。` : `全局快捷键 ${shortcut} 已被其他应用占用，请使用界面按钮。`}框选后可拖动边缘或角点调整大小，确认后生效；已有区域可点“调整区域”再次编辑。框选区域旁的悬浮条可开始、暂停、继续或结束录制；范围边框不会阻挡鼠标操作，结束录制后自动隐藏。窗口录制只包含选中的窗口；目前不录制系统声音。录制内容仅在本机处理。</p>
    </>}
  </main>
}
