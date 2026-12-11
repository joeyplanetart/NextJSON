const HORIZONTAL_WIDTH = 286
const HORIZONTAL_HEIGHT = 52
const VERTICAL_WIDTH = 34
const VERTICAL_HEIGHT = 156
const GAP = 4
const MARGIN = 4
// Leave room for the shadow and macOS window positioning near the screen edge.
const BOTTOM_CLEARANCE = 24

function controlBounds(display, area, otherDisplays = [], workArea = display) {
  const { x, y, width, height } = display
  const safe = workArea
  const region = {
    left: x + area.x * width,
    top: y + area.y * height,
    right: x + (area.x + area.width) * width,
    bottom: y + (area.y + area.height) * height,
  }
  const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)))
  const horizontalX = clamp(region.right - HORIZONTAL_WIDTH, safe.x + MARGIN, safe.x + safe.width - HORIZONTAL_WIDTH - MARGIN)
  if (safe.width >= HORIZONTAL_WIDTH + MARGIN * 2 && region.bottom + GAP + HORIZONTAL_HEIGHT + MARGIN + BOTTOM_CLEARANCE <= safe.y + safe.height) {
    return { x: horizontalX, y: Math.round(region.bottom + GAP), width: HORIZONTAL_WIDTH, height: HORIZONTAL_HEIGHT, layout: 'horizontal' }
  }
  if (safe.height >= VERTICAL_HEIGHT + MARGIN * 2 && region.right + GAP + VERTICAL_WIDTH + MARGIN <= safe.x + safe.width) {
    return { x: Math.round(region.right + GAP), y: clamp(region.bottom - VERTICAL_HEIGHT, safe.y + MARGIN, safe.y + safe.height - VERTICAL_HEIGHT - MARGIN), width: VERTICAL_WIDTH, height: VERTICAL_HEIGHT, layout: 'vertical' }
  }
  // A second display is preferable to covering the selected video area.
  const alternate = otherDisplays.filter(item => item.width >= HORIZONTAL_WIDTH + MARGIN * 2 && item.height >= HORIZONTAL_HEIGHT + MARGIN * 2)
    .sort((a, b) => Math.abs(a.x - region.right) - Math.abs(b.x - region.right))[0]
  if (alternate) {
    return { x: alternate.x + alternate.width - HORIZONTAL_WIDTH - MARGIN, y: alternate.y + alternate.height - HORIZONTAL_HEIGHT - MARGIN, width: HORIZONTAL_WIDTH, height: HORIZONTAL_HEIGHT, layout: 'horizontal' }
  }
  // A nearly full-screen selection leaves no outside space on one display.
  // Keep the controls at the lower-right, clear of the dashed border itself.
  return {
    x: clamp(region.right - VERTICAL_WIDTH - 12, safe.x + MARGIN, safe.x + safe.width - VERTICAL_WIDTH - MARGIN),
    y: clamp(region.bottom - VERTICAL_HEIGHT - 12, safe.y + MARGIN, safe.y + safe.height - VERTICAL_HEIGHT - MARGIN),
    width: VERTICAL_WIDTH, height: VERTICAL_HEIGHT, layout: 'vertical',
  }
}

module.exports = { controlBounds }
