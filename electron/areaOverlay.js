const selection = document.getElementById('selection')
const size = document.getElementById('size')
const toolbar = document.getElementById('toolbar')
const { rectangle, moveRectangle, resizeRectangle } = window.areaGeometry
const query = new URLSearchParams(location.search)
const initial = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, Number(query.get(key))]))
const validInitial = query.has('x') && Object.values(initial).every(Number.isFinite)
  && initial.x >= 0 && initial.y >= 0 && initial.width > 0 && initial.height > 0
  && initial.x + initial.width <= 1.001 && initial.y + initial.height <= 1.001
let rect = validInitial ? { x: initial.x * innerWidth, y: initial.y * innerHeight, width: initial.width * innerWidth, height: initial.height * innerHeight } : null
let drag = null
let finished = false

function point(event) {
  return { x: Math.max(0, Math.min(innerWidth, event.clientX)), y: Math.max(0, Math.min(innerHeight, event.clientY)) }
}

function render() {
  if (!rect) { selection.style.display = 'none'; toolbar.style.display = 'none'; return }
  selection.style.display = 'block'
  Object.assign(selection.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  size.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`
  toolbar.style.display = drag ? 'none' : 'flex'
  const toolbarWidth = 174
  const toolbarHeight = 42
  const left = Math.max(8, Math.min(innerWidth - toolbarWidth - 8, rect.x + rect.width - toolbarWidth))
  const below = rect.y + rect.height + 34
  const top = below + toolbarHeight <= innerHeight ? below : Math.max(8, rect.y - toolbarHeight - 9)
  Object.assign(toolbar.style, { left: `${left}px`, top: `${top}px` })
}

function complete(region) {
  if (finished) return
  finished = true
  window.areaPicker.complete(region)
}

function confirm() {
  if (!rect || rect.width < 16 || rect.height < 16) return
  complete({ x: rect.x / innerWidth, y: rect.y / innerHeight, width: rect.width / innerWidth, height: rect.height / innerHeight })
}

document.getElementById('confirm').addEventListener('click', confirm)
document.getElementById('cancel').addEventListener('click', () => complete(null))
toolbar.addEventListener('pointerdown', event => event.stopPropagation())

addEventListener('pointerdown', event => {
  if (event.button !== 0 || finished || toolbar.contains(event.target)) return
  const origin = point(event)
  const handle = event.target.closest('[data-handle]')?.dataset.handle
  if (rect && handle) drag = { mode: 'resize', origin, original: { ...rect }, handle }
  else if (rect && selection.contains(event.target)) drag = { mode: 'move', origin, original: { ...rect } }
  else drag = { mode: 'new', origin, original: rect }
  document.body.setPointerCapture(event.pointerId)
  render()
})

addEventListener('pointermove', event => {
  if (!drag || finished) return
  const current = point(event)
  const viewport = { width: innerWidth, height: innerHeight }
  if (drag.mode === 'new') rect = rectangle(drag.origin, current)
  else if (drag.mode === 'move') rect = moveRectangle(drag.original, current.x - drag.origin.x, current.y - drag.origin.y, viewport)
  else rect = resizeRectangle(drag.original, drag.handle, current, viewport)
  render()
})

addEventListener('pointerup', event => {
  if (!drag || finished) return
  if (drag.mode === 'new' && (!rect || rect.width < 16 || rect.height < 16)) rect = drag.original
  drag = null
  if (document.body.hasPointerCapture(event.pointerId)) document.body.releasePointerCapture(event.pointerId)
  render()
})

addEventListener('pointercancel', () => { if (drag?.mode === 'new') rect = drag.original; drag = null; render() })
addEventListener('keydown', event => {
  if (event.key === 'Escape') complete(null)
  else if (event.key === 'Enter') confirm()
})
render()
