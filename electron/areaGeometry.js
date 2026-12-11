(function (root) {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

  function rectangle(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }
  }

  function moveRectangle(rect, dx, dy, viewport) {
    return { ...rect, x: clamp(rect.x + dx, 0, viewport.width - rect.width), y: clamp(rect.y + dy, 0, viewport.height - rect.height) }
  }

  function resizeRectangle(rect, handle, point, viewport, minimum = 16) {
    let left = rect.x
    let top = rect.y
    let right = rect.x + rect.width
    let bottom = rect.y + rect.height
    if (handle.includes('w')) left = clamp(point.x, 0, right - minimum)
    if (handle.includes('e')) right = clamp(point.x, left + minimum, viewport.width)
    if (handle.includes('n')) top = clamp(point.y, 0, bottom - minimum)
    if (handle.includes('s')) bottom = clamp(point.y, top + minimum, viewport.height)
    return { x: left, y: top, width: right - left, height: bottom - top }
  }

  const api = { rectangle, moveRectangle, resizeRectangle }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.areaGeometry = api
})(globalThis)
