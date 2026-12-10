function matchDisplaySources(displays, sources) {
  const screens = sources.filter(source => source.id?.startsWith('screen:'))
  const matches = new Map()
  const used = new Set()

  for (const display of displays) {
    const source = screens.find(item => item.display_id && item.display_id === String(display.id))
    if (source) { matches.set(display.id, source); used.add(source.id) }
  }

  const remainingDisplays = displays.filter(display => !matches.has(display.id))
  const remainingSources = screens.filter(source => !used.has(source.id))
  if (remainingDisplays.length === 1 && remainingSources.length === 1) matches.set(remainingDisplays[0].id, remainingSources[0])

  return displays.filter(display => matches.has(display.id)).map(display => ({ display, source: matches.get(display.id) }))
}

module.exports = { matchDisplaySources }
