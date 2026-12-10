const { test, expect } = require('bun:test')
const { matchDisplaySources } = require('./recordingDisplays.cjs')

test('matches screen sources to primary and external displays regardless of order', () => {
  const displays = [{ id: 42, bounds: { x: 0 } }, { id: 77, bounds: { x: 1920 } }]
  const sources = [{ id: 'screen:0:0', display_id: '77' }, { id: 'screen:1:0', display_id: '42' }]
  expect(matchDisplaySources(displays, sources).map(item => [item.display.id, item.source.id])).toEqual([[42, 'screen:1:0'], [77, 'screen:0:0']])
})

test('uses a unique unmatched pair without guessing among multiple screens', () => {
  const displays = [{ id: 42 }, { id: 77 }]
  expect(matchDisplaySources(displays, [{ id: 'screen:0:0', display_id: '42' }, { id: 'screen:1:0', display_id: '' }]).map(item => item.source.id)).toEqual(['screen:0:0', 'screen:1:0'])
  expect(matchDisplaySources(displays, [{ id: 'screen:0:0', display_id: '' }, { id: 'screen:1:0', display_id: '' }])).toEqual([])
})
