const { test, expect } = require('bun:test')
const { controlBounds } = require('./recordingControls.cjs')

test('places controls below a region on a display with negative coordinates', () => {
  expect(controlBounds({ x: -1920, y: -200, width: 1920, height: 1080 }, { x: .1, y: .1, width: .5, height: .5 }))
    .toEqual({ x: -1728, y: 458, width: 286, height: 52 })
})

test('moves controls above a region near the bottom edge', () => {
  const result = controlBounds({ x: 0, y: 0, width: 1440, height: 900 }, { x: .2, y: .8, width: .5, height: .2 })
  expect(result.y + result.height).toBeLessThan(720)
})

test('uses side space when the region fills the display vertically', () => {
  const result = controlBounds({ x: 0, y: 0, width: 1440, height: 900 }, { x: .1, y: 0, width: .5, height: 1 })
  expect(result.x).toBeGreaterThan(864)
})
