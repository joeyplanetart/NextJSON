const { test, expect } = require('bun:test')
const { controlBounds, crossesSelectionBorder, insideControlBounds } = require('./recordingControls.cjs')

test('places the vertical controls to the right with their top aligned to the selection', () => {
  const display = { x: -1920, y: -200, width: 1920, height: 1080 }
  const area = { x: .1, y: .1, width: .5, height: .5 }
  expect(controlBounds(display, area)).toEqual({ x: -760, y: -92, width: 34, height: 156, layout: 'vertical' })
})

test('keeps the toolbar on the right even when there is room below the selection', () => {
  const display = { x: 0, y: 0, width: 578, height: 278 }
  const area = { x: 45 / 578, y: 34 / 278, width: 476 / 578, height: 175 / 278 }
  const result = controlBounds(display, area)
  expect(result).toEqual({ x: 529, y: 34, width: 34, height: 156, layout: 'vertical' })
  expect(crossesSelectionBorder(display, area, result)).toBe(false)
})

test('uses the narrow gap to the right in the pictured near full-screen case', () => {
  const display = { x: 0, y: 0, width: 1128, height: 791 }
  const workArea = { x: 0, y: 25, width: 1128, height: 729 }
  const area = { x: 29 / 1128, y: 48 / 791, width: 1053 / 1128, height: 687 / 791 }
  expect(controlBounds(display, area, workArea)).toEqual({ x: 1090, y: 48, width: 34, height: 156, layout: 'vertical' })
})

test('keeps the vertical toolbar inside the right edge if the usable screen has no outside gap', () => {
  const display = { x: 0, y: 0, width: 1128, height: 791 }
  const workArea = { x: 0, y: 25, width: 1110, height: 729 }
  const area = { x: 29 / 1128, y: 48 / 791, width: 1053 / 1128, height: 687 / 791 }
  const result = controlBounds(display, area, workArea)
  expect(result).toEqual({ x: 1036, y: 60, width: 34, height: 156, layout: 'vertical' })
  expect(crossesSelectionBorder(display, area, result)).toBe(false)
})

test('detects a native window shifted onto the border and uses the clear fallback', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const area = { x: .1, y: .1, width: .7, height: .7 }
  const target = controlBounds(display, area)
  expect(target.y).toBe(90)
  expect(crossesSelectionBorder(display, area, { ...target, x: 1148 })).toBe(true)
  expect(crossesSelectionBorder(display, area, insideControlBounds(display, area))).toBe(false)
})

test('uses the displayed outline coordinates when macOS moves the outline window', () => {
  const display = { x: 0, y: 0, width: 1440, height: 900 }
  const actualOutline = { x: 0, y: 30, width: 1440, height: 870 }
  const area = { x: .1, y: .1, width: .7, height: .7 }
  expect(controlBounds(actualOutline, area).y).toBe(117)
  expect(controlBounds(display, area).y).toBe(90)
})
