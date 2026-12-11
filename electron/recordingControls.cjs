const WIDTH = 34
const HEIGHT = 156
const GAP = 8
const MARGIN = 4

function selectionBounds(display, area) {
  return {
    left: display.x + area.x * display.width,
    top: display.y + area.y * display.height,
    right: display.x + (area.x + area.width) * display.width,
    bottom: display.y + (area.y + area.height) * display.height,
  }
}

function crossesSelectionBorder(display, area, windowBounds) {
  const region = selectionBounds(display, area)
  const left = windowBounds.x
  const top = windowBounds.y
  const right = left + windowBounds.width
  const bottom = top + windowBounds.height
  const padding = 4
  const acrossX = left < region.right + padding && right > region.left - padding
  const acrossY = top < region.bottom + padding && bottom > region.top - padding
  return (acrossX && ((top <= region.top + padding && bottom >= region.top - padding) || (top <= region.bottom + padding && bottom >= region.bottom - padding)))
    || (acrossY && ((left <= region.left + padding && right >= region.left - padding) || (left <= region.right + padding && right >= region.right - padding)))
}

function insideControlBounds(display, area, workArea = display) {
  const region = selectionBounds(display, area)
  const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)))
  return {
    x: clamp(region.right - WIDTH - 12, workArea.x + MARGIN, workArea.x + workArea.width - WIDTH - MARGIN),
    y: clamp(region.top + 12, workArea.y + MARGIN, workArea.y + workArea.height - HEIGHT - MARGIN),
    width: WIDTH, height: HEIGHT, layout: 'vertical',
  }
}

function controlBounds(display, area, workArea = display) {
  const region = selectionBounds(display, area)
  const outside = { x: Math.round(region.right + GAP), y: Math.round(region.top), width: WIDTH, height: HEIGHT, layout: 'vertical' }
  if (outside.x >= workArea.x + MARGIN && outside.x + WIDTH <= workArea.x + workArea.width - MARGIN
    && outside.y >= workArea.y + MARGIN && outside.y + HEIGHT <= workArea.y + workArea.height - MARGIN) return outside
  // An edge-to-edge selection leaves no room for a toolbar outside the border.
  return insideControlBounds(display, area, workArea)
}

module.exports = { controlBounds, crossesSelectionBorder, insideControlBounds }
