const { test, expect } = require('bun:test')
const { controlBounds, crossesSelectionBorder, insideControlBounds } = require('./recordingControls.cjs')

test('places the horizontal controls below the right edge on a display with negative coordinates', () => {
  expect(controlBounds({ x: -1920, y: -200, width: 1920, height: 1080 }, { x: .1, y: .1, width: .5, height: .5 }))
    .toEqual({ x: -1054, y: 456, width: 286, height: 52, layout: 'horizontal' })
})

test('uses a right-side vertical bar when the bottom gap is too close to the window edge', () => {
  const display = { x: 0, y: 0, width: 578, height: 278 }
  const area = { x: 45 / 578, y: 34 / 278, width: 476 / 578, height: 175 / 278 }
  const result = controlBounds(display, area)
  expect(result.layout).toBe('vertical')
  expect(result.x).toBeGreaterThan(521)
  expect(result.x + result.width).toBeLessThanOrEqual(578)
  expect(result.y + result.height).toBeLessThanOrEqual(278)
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

test('uses the macOS work area and the narrow right gap in a near full-screen selection', () => {
  const display = { x: 0, y: 0, width: 1128, height: 791 }
  const workArea = { x: 0, y: 25, width: 1128, height: 729 }
  const area = { x: 29 / 1128, y: 48 / 791, width: 1053 / 1128, height: 687 / 791 }
  const result = controlBounds(display, area, [], workArea)
  expect(result).toEqual({ x: 1090, y: 579, width: 34, height: 156, layout: 'vertical' })
  expect(result.x).toBeGreaterThan(1082)
  expect(result.x + result.width).toBeLessThanOrEqual(workArea.x + workArea.width)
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

test('detects a native window shifted onto the border and chooses a clear vertical position', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const area = { x: .1, y: .1, width: .7, height: .7 }
  const intended = controlBounds(display, area)
  expect(intended.layout).toBe('horizontal')
  const actual = { ...intended, y: 685 }
  expect(crossesSelectionBorder(display, area, actual)).toBe(true)
  const corrected = controlBounds(display, area, [], display, true)
  expect(corrected.layout).toBe('vertical')
  expect(crossesSelectionBorder(display, area, corrected)).toBe(false)
})

test('the inside fallback stays clear of both the bottom and right border', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const area = { x: .1, y: .1, width: .9, height: .9 }
  expect(crossesSelectionBorder(display, area, insideControlBounds(display, area))).toBe(false)
})

test('checks the displayed outline bounds, which can differ from the display bounds', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const actualOutline = { x: 0, y: 30, width: 1440, height: 870 }
  const area = { x: .1, y: .1, width: .7, height: .7 }
  const controls = controlBounds(display, area)
  expect(crossesSelectionBorder(display, area, controls)).toBe(false)
  expect(crossesSelectionBorder(actualOutline, area, controls)).toBe(true)
  expect(crossesSelectionBorder(actualOutline, area, controlBounds(actualOutline, area, [], display, true))).toBe(false)
})
