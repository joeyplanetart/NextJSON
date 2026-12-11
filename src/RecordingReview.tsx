import { useEffect, useRef, useState } from 'react'
import { Check, FolderOpen, Pause, Play, Scissors, Video } from 'lucide-react'

function time(seconds: number) {
  const tenths = Math.round(Math.max(0, seconds) * 10)
  return `${String(Math.floor(tenths / 600)).padStart(2, '0')}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}

export default function RecordingReview({ saved, fallbackSeconds }: { saved: RecordingSaved; fallbackSeconds: number }) {
  const fileManager = window.nextjson?.platform === 'win32' ? '文件资源管理器' : 'Finder'
  const video = useRef<HTMLVideoElement>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [duration, setDuration] = useState(0)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [position, setPosition] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [exported, setExported] = useState<RecordingSaved | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setPreviewUrl(''); setDuration(0); setStart(0); setEnd(0); setExported(null); setError('')
    window.nextjson?.recordingPreview().then(url => { if (!cancelled) setPreviewUrl(url) }).catch(cause => {
      if (!cancelled) setError(`无法加载预览：${cause instanceof Error ? cause.message : `请在${fileManager}中查看原文件`}`)
    })
    return () => { cancelled = true }
  }, [saved.path])

  useEffect(() => window.nextjson?.onRecordingExportProgress(setProgress), [])

  const loadDuration = () => {
    const measured = video.current?.duration
    const seconds = measured && Number.isFinite(measured) && measured > 0 ? measured : fallbackSeconds
    if (seconds > 0 && Math.abs(seconds - duration) > .05) {
      if (!end || Math.abs(end - duration) < .05) setEnd(seconds)
      setDuration(seconds)
    }
  }

  const exportVideo = async () => {
    const bridge = window.nextjson
    if (!bridge || !duration || end - start < .1) return
    setExporting(true); setProgress(0); setError(''); setExported(null)
    try {
      const result = await bridge.exportRecordingMp4({ start, end, duration })
      if (result) { setExported(result); setProgress(100) }
    } catch (cause) { setError(cause instanceof Error && cause.name === 'AbortError' ? '已取消 MP4 导出' : `导出 MP4 失败：${cause instanceof Error ? cause.message : '请重试'}`) }
    finally { setExporting(false) }
  }

  const previewSelection = () => {
    if (!video.current) return
    video.current.currentTime = start
    void video.current.play().catch(() => setError(`无法播放预览，请在${fileManager}中查看原文件`))
  }

  return <section className="record-card record-review">
    <div className="record-card-title"><Video size={17} /><strong>录制完成 · 预览与裁剪</strong><button onClick={() => void window.nextjson?.revealRecording()}><FolderOpen size={16} />查看 WebM</button></div>
    <div className="record-review-body">
      <div className="record-review-media">{previewUrl ? <video ref={video} src={previewUrl} controls playsInline preload="metadata" onLoadedMetadata={loadDuration} onDurationChange={loadDuration} onError={() => setError(`视频预览失败，请在${fileManager}中查看原文件`)} onTimeUpdate={() => { const current = video.current?.currentTime || 0; setPosition(current); if (end && current >= end && video.current && !video.current.paused) video.current.pause() }} /> : <span>{error || '正在载入录屏预览…'}</span>}</div>
      <div className="record-review-file"><Check size={16} /><span>{saved.name} · {(saved.bytes / 1024 / 1024).toFixed(1)} MB</span></div>
      <div className="record-trim-heading"><Scissors size={16} /><strong>裁掉首尾</strong><small>拖动滑块，或播放到目标位置后点击“设为当前位置”</small></div>
      <div className="record-trim-row"><label htmlFor="record-trim-start">开始</label><input id="record-trim-start" type="range" min="0" max={Math.max(0, end - .1)} step="0.1" value={start} disabled={!duration || exporting} onChange={event => setStart(Number(event.target.value))} /><time>{time(start)}</time><button disabled={!duration || exporting} onClick={() => setStart(Math.min(Math.max(0, position), end - .1))}>设为当前位置</button></div>
      <div className="record-trim-row"><label htmlFor="record-trim-end">结束</label><input id="record-trim-end" type="range" min={Math.min(duration, start + .1)} max={Math.max(duration, start + .1)} step="0.1" value={end} disabled={!duration || exporting} onChange={event => setEnd(Number(event.target.value))} /><time>{time(end)}</time><button disabled={!duration || exporting} onClick={() => setEnd(Math.min(duration, Math.max(start + .1, position)))}>设为当前位置</button></div>
      <div className="record-review-actions"><button onClick={previewSelection} disabled={!duration}><Play size={15} />预览选中片段</button><span>保留 {time(end - start)} / {time(duration)}</span>{exporting ? <><strong>正在导出 {progress}%</strong><button onClick={() => void window.nextjson?.cancelRecordingExport()}><Pause size={14} />取消</button></> : <button className="record-primary" onClick={() => void exportVideo()} disabled={!duration || end - start < .1}><Video size={15} />导出 MP4</button>}</div>
      {exported && <div className="record-exported"><Check size={17} /><span>已导出 {exported.name} · {(exported.bytes / 1024 / 1024).toFixed(1)} MB</span><button onClick={() => void window.nextjson?.revealRecordingExport()}><FolderOpen size={15} />在 {fileManager} 中显示</button></div>}
      {error && <div className="record-error">{error}</div>}
    </div>
  </section>
}
