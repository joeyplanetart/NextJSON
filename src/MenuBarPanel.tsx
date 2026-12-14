import { useEffect, useState } from 'react'
import { ArrowUpRight, Images, Smartphone, Video, X } from 'lucide-react'
import ScreenRecorderTool from './ScreenRecorderTool'
import ScrollScreenshotTool from './ScrollScreenshotTool'
import MobileTransferTool from './MobileTransferTool'
import './menuBarPanel.css'

type PanelTool = 'screenrecord' | 'scrollshot' | 'transfer'
const tabs: { id: PanelTool; label: string; Icon: typeof Video }[] = [
  { id: 'screenrecord', label: '录屏', Icon: Video },
  { id: 'scrollshot', label: '长截图', Icon: Images },
  { id: 'transfer', label: '手机互传', Icon: Smartphone },
]

export default function MenuBarPanel() {
  const [activeTool, setActiveTool] = useState<PanelTool>('screenrecord')
  const [recordingShortcut, setRecordingShortcut] = useState(0)
  useEffect(() => {
    const bridge = window.nextjson
    if (!bridge) return
    const unsubscribe = bridge.onTraySelectTool(setActiveTool)
    void bridge.trayInitialTool().then(tool => { if (tool) setActiveTool(tool) })
    return unsubscribe
  }, [])
  useEffect(() => window.nextjson?.onRecordingShortcut(() => {
    setActiveTool('screenrecord')
    setRecordingShortcut(current => current + 1)
  }), [])

  return <div className="menu-panel">
    <header className="menu-panel-header">
      <strong>NextJSON</strong>
      <span>快捷工具</span>
      <button title="在主窗口打开" aria-label="在主窗口打开" onClick={() => window.nextjson?.openMainTool(activeTool)}><ArrowUpRight size={16} /></button>
      <button title="收起面板" aria-label="收起面板" onClick={() => window.nextjson?.hideTrayPanel()}><X size={16} /></button>
    </header>
    <nav className="menu-panel-tabs" aria-label="快捷工具">
      {tabs.map(({ id, label, Icon }) => <button key={id} className={activeTool === id ? 'selected' : ''} onClick={() => setActiveTool(id)}><Icon size={16} />{label}</button>)}
    </nav>
    <div className="menu-panel-content">
      <div className="menu-panel-tool" hidden={activeTool !== 'screenrecord'}><ScreenRecorderTool active={activeTool === 'screenrecord'} shortcutSignal={recordingShortcut} /></div>
      <div className="menu-panel-tool" hidden={activeTool !== 'scrollshot'}><ScrollScreenshotTool active={activeTool === 'scrollshot'} /></div>
      <div className="menu-panel-tool" hidden={activeTool !== 'transfer'}><MobileTransferTool /></div>
    </div>
  </div>
}
