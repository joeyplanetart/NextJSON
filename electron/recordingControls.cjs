const WIDTH = 286
const HEIGHT = 52
const GAP = 10
const MARGIN = 8

function controlBounds(display, area) {
  const { x, y, width, height } = display
  const region = {
    left: x + area.x * width,
    top: y + area.y * height,
    right: x + (area.x + area.width) * width,
    bottom: y + (area.y + area.height) * height,
  }
  const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)))
  const horizontal = clamp(region.left, x + MARGIN, x + width - WIDTH - MARGIN)
  const vertical = clamp(region.top, y + MARGIN, y + height - HEIGHT - MARGIN)
  if (region.bottom + GAP + HEIGHT + MARGIN <= y + height) return { x: horizontal, y: Math.round(region.bottom + GAP), width: WIDTH, height: HEIGHT }
  if (region.top - GAP - HEIGHT - MARGIN >= y) return { x: horizontal, y: Math.round(region.top - GAP - HEIGHT), width: WIDTH, height: HEIGHT }
  if (region.right + GAP + WIDTH + MARGIN <= x + width) return { x: Math.round(region.right + GAP), y: vertical, width: WIDTH, height: HEIGHT }
  if (region.left - GAP - WIDTH - MARGIN >= x) return { x: Math.round(region.left - GAP - WIDTH), y: vertical, width: WIDTH, height: HEIGHT }
  return { x: horizontal, y: clamp(region.bottom - HEIGHT - MARGIN, y + MARGIN, y + height - HEIGHT - MARGIN), width: WIDTH, height: HEIGHT }
}

module.exports = { controlBounds }
