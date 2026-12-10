const status = document.getElementById('status')
const time = document.getElementById('time')
const primary = document.getElementById('primary')
const stop = document.getElementById('stop')
const hide = document.getElementById('hide')
let mode = 'idle'

function render(state) {
  mode = state.mode
  const seconds = Math.max(0, Number(state.seconds) || 0)
  time.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  status.className = `status ${mode}`
  primary.textContent = { idle: '开始录制', starting: '正在启动…', recording: '暂停', paused: '继续', saving: '正在保存…' }[mode] || '开始录制'
  primary.disabled = mode === 'starting' || mode === 'saving'
  primary.className = mode === 'recording' ? '' : 'primary'
  stop.hidden = mode !== 'recording' && mode !== 'paused'
}

primary.addEventListener('click', () => {
  const action = { idle: 'start', recording: 'pause', paused: 'resume' }[mode]
  if (action) window.recordingControls.action(action)
})
stop.addEventListener('click', () => window.recordingControls.action('stop'))
hide.addEventListener('click', () => window.recordingControls.action('hide'))
window.recordingControls.onState(render)
