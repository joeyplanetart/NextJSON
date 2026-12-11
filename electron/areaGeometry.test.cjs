const { test, expect } = require('bun:test')
const { rectangle, moveRectangle, resizeRectangle } = require('./areaGeometry.js')
const viewport = { width: 1000, height: 700 }

test('draws a rectangle in either pointer direction', () => {
  expect(rectangle({ x: 350, y: 300 }, { x: 100, y: 80 })).toEqual({ x: 100, y: 80, width: 250, height: 220 })
})

test('moves an existing selection without leaving the display', () => {
  expect(moveRectangle({ x: 100, y: 80, width: 250, height: 220 }, 900, -200, viewport))
    .toEqual({ x: 750, y: 0, width: 250, height: 220 })
})

test('resizes corners and edges while keeping at least 16 pixels', () => {
  const rect = { x: 100, y: 80, width: 250, height: 220 }
  expect(resizeRectangle(rect, 'se', { x: 420, y: 360 }, viewport)).toEqual({ x: 100, y: 80, width: 320, height: 280 })
  expect(resizeRectangle(rect, 'w', { x: 500, y: 150 }, viewport)).toEqual({ x: 334, y: 80, width: 16, height: 220 })
  expect(resizeRectangle(rect, 'nw', { x: -20, y: -30 }, viewport)).toEqual({ x: 0, y: 0, width: 350, height: 300 })
})
