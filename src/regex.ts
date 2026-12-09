export interface RegexMatch {
  index: number
  end: number
  text: string
  line: number
  column: number
  groups: (string | undefined)[]
  namedGroups: Record<string, string | undefined>
}
export interface RegexResult { matches: RegexMatch[]; replacement: string; truncated: boolean }

export function runRegex(pattern: string, flags: string, source: string, replacement: string, maxMatches = 500): RegexResult {
  if (source.length > 200_000) throw new Error('测试文本不能超过 200,000 字符')
  if (!pattern) return { matches: [], replacement: source, truncated: false }
  const expression = new RegExp(pattern, flags)
  const matches: RegexMatch[] = []
  let truncated = false
  let scanned = 0
  let line = 1
  let lastLineStart = 0
  let match: RegExpExecArray | null
  while ((match = expression.exec(source)) !== null) {
    if (matches.length >= maxMatches) { truncated = true; break }
    for (let index = scanned; index < match.index; index++) if (source[index] === '\n') { line++; lastLineStart = index + 1 }
    scanned = match.index
    matches.push({
      index: match.index,
      end: match.index + match[0].length,
      text: match[0],
      line,
      column: match.index - lastLineStart + 1,
      groups: match.slice(1),
      namedGroups: { ...match.groups },
    })
    if (!flags.includes('g')) break
    if (match[0].length === 0) {
      const current = expression.lastIndex
      expression.lastIndex += flags.includes('u') && (source.codePointAt(current) || 0) > 0xffff ? 2 : 1
    }
  }
  expression.lastIndex = 0
  return { matches, replacement: source.replace(expression, replacement), truncated }
}
