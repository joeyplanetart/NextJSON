const query = new URLSearchParams(location.search)
const area = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, Number(query.get(key))]))
const boundary = document.getElementById('boundary')
const label = document.getElementById('label')
window.recordingOutline.onState(mode => { label.style.visibility = mode === 'idle' ? 'visible' : 'hidden' })

if (['x', 'y', 'width', 'height'].every(key => Number.isFinite(area[key]))) {
  const x = area.x * innerWidth
  const y = area.y * innerHeight
  const width = area.width * innerWidth
  const height = area.height * innerHeight
  Object.assign(boundary.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
  const labelTop = y >= 34 ? y - 31 : y + height + 7
  if (labelTop + 28 <= innerHeight) {
    label.style.left = `${Math.min(Math.max(5, x), Math.max(5, innerWidth - 100))}px`
    label.style.top = `${labelTop}px`
  } else label.style.display = 'none'
} else {
  boundary.style.display = 'none'
  label.style.display = 'none'
}
