const status = document.getElementById('status')
const time = document.getElementById('time')
const primary = document.getElementById('primary')
const stop = document.getElementById('stop')
const hide = document.getElementById('hide')
const bar = document.getElementById('bar')
let vertical = new URLSearchParams(location.search).get('layout') === 'vertical'
bar.classList.toggle('vertical', vertical)
let mode = 'idle'
let lastState = { mode: 'idle', seconds: 0 }

function render(state) {
  lastState = state
  mode = state.mode
  const seconds = Math.max(0, Number(state.seconds) || 0)
  time.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  status.className = `status ${mode}`
  const label = { idle: '开始录制', starting: '正在启动…', recording: '暂停', paused: '继续', saving: '正在保存…' }[mode] || '开始录制'
  primary.textContent = vertical ? { idle: '开始', starting: '启动', recording: '暂停', paused: '继续', saving: '保存' }[mode] || '开始' : label
  primary.title = label
  primary.setAttribute('aria-label', label)
  primary.disabled = mode === 'starting' || mode === 'saving'
  primary.className = mode === 'recording' ? '' : 'primary'
  stop.hidden = mode !== 'recording' && mode !== 'paused'
  stop.title = '结束并保存'
  stop.setAttribute('aria-label', '结束并保存')
}

primary.addEventListener('click', () => {
  const action = { idle: 'start', recording: 'pause', paused: 'resume' }[mode]
  if (action) window.recordingControls.action(action)
})
stop.addEventListener('click', () => window.recordingControls.action('stop'))
hide.addEventListener('click', () => window.recordingControls.action('hide'))
window.recordingControls.onState(render)
window.recordingControls.onLayout(layout => {
  vertical = layout === 'vertical'
  bar.classList.toggle('vertical', vertical)
  render(lastState)
})
