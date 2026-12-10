const selection = document.getElementById('selection')
const size = document.getElementById('size')
let start = null
let finished = false

function complete(region) {
  if (finished) return
  finished = true
  window.areaPicker.complete(region)
}

function point(event) {
  return { x: Math.max(0, Math.min(innerWidth, event.clientX)), y: Math.max(0, Math.min(innerHeight, event.clientY)) }
}

function rectangle(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }
}

addEventListener('pointerdown', event => {
  if (event.button !== 0 || finished) return
  start = point(event)
  selection.style.display = 'block'
  document.body.setPointerCapture(event.pointerId)
})

addEventListener('pointermove', event => {
  if (!start || finished) return
  const rect = rectangle(start, point(event))
  Object.assign(selection.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  size.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`
})

addEventListener('pointerup', event => {
  if (!start || finished) return
  const rect = rectangle(start, point(event))
  start = null
  if (rect.width < 16 || rect.height < 16) { selection.style.display = 'none'; return }
  complete({ x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight })
})

addEventListener('keydown', event => { if (event.key === 'Escape') complete(null) })
