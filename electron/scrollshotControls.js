const primary = document.getElementById('primary')
const capture = document.getElementById('capture')
const finish = document.getElementById('finish')
const close = document.getElementById('close')

function render(state) {
  const { capturing, count, busy } = state
  primary.disabled = capturing || busy
  capture.disabled = !capturing || busy
  finish.disabled = !capturing || !count || busy
  close.disabled = busy
  capture.textContent = count ? `截取第 ${count + 1} 段` : '截取首段'
  finish.textContent = '开始拼接'
  finish.title = count ? `拼接已截取的 ${count} 段` : '截取至少一段后可拼接'
}

primary.addEventListener('click', () => window.scrollshotControls.action('start'))
capture.addEventListener('click', () => window.scrollshotControls.action('capture'))
finish.addEventListener('click', () => window.scrollshotControls.action('finish'))
close.addEventListener('click', () => window.scrollshotControls.action('close'))
window.scrollshotControls.onState(render)
render({ capturing: false, count: 0, busy: false })
