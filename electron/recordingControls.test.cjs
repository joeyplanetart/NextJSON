const { test, expect } = require('bun:test')
const { controlBounds } = require('./recordingControls.cjs')

test('places the horizontal controls below the right edge on a display with negative coordinates', () => {
  expect(controlBounds({ x: -1920, y: -200, width: 1920, height: 1080 }, { x: .1, y: .1, width: .5, height: .5 }))
    .toEqual({ x: -1054, y: 454, width: 286, height: 52, layout: 'horizontal' })
})

test('places controls below the bottom-right of the pictured selection without crossing its border', () => {
  const display = { x: 0, y: 0, width: 578, height: 278 }
  const area = { x: 45 / 578, y: 34 / 278, width: 476 / 578, height: 175 / 278 }
  const result = controlBounds(display, area)
  expect(result.layout).toBe('horizontal')
  expect(result.x + result.width).toBeLessThanOrEqual(578)
  expect(result.y).toBeGreaterThan(209)
})

test('uses a narrow vertical bar on the right when the lower edge has no room', () => {
  const display = { x: 0, y: 0, width: 578, height: 260 }
  const area = { x: 45 / 578, y: 34 / 260, width: 476 / 578, height: 175 / 260 }
  const result = controlBounds(display, area)
  expect(result.layout).toBe('vertical')
  expect(result.x).toBeGreaterThan(521)
  expect(result.x + result.width).toBeLessThanOrEqual(578)
  expect(result.y + result.height).toBeLessThanOrEqual(260)
})

test('uses another display before placing controls inside a near full-screen selection', () => {
  const result = controlBounds({ x: 0, y: 0, width: 1440, height: 900 }, { x: 0, y: 0, width: 1, height: 1 }, [{ x: -1920, y: 0, width: 1920, height: 1080 }])
  expect(result.x).toBeLessThan(0)
  expect(result.layout).toBe('horizontal')
})

test('keeps the one-display fallback in the lower-right without crossing the border', () => {
  const result = controlBounds({ x: 0, y: 0, width: 1440, height: 900 }, { x: .1, y: .1, width: .9, height: .9 })
  expect(result.layout).toBe('vertical')
  expect(result.x + result.width).toBeLessThan(1440)
  expect(result.y + result.height).toBeLessThan(900)
})
