import { expect, test } from 'bun:test'
import { runRegex } from './regex'

test('finds all matches, positions, captures and replacement preview', () => {
  const result = runRegex('(?<key>\\w+)=(\\d+)', 'g', 'a=1\nb=22', '$<key>:$2')
  expect(result.matches.map(item => [item.text, item.line, item.column])).toEqual([['a=1', 1, 1], ['b=22', 2, 1]])
  expect(result.matches[1].groups).toEqual(['b', '22'])
  expect(result.matches[1].namedGroups).toEqual({ key: 'b' })
  expect(result.replacement).toBe('a:1\nb:22')
})

test('handles global zero-width patterns without looping forever', () => {
  const result = runRegex('(?=a)', 'g', 'aaa', '')
  expect(result.matches.map(item => item.index)).toEqual([0, 1, 2])
})

test('reports invalid expressions and limits long result lists', () => {
  expect(() => runRegex('(', 'g', 'x', '')).toThrow()
  expect(runRegex('.', 'g', 'abc', '', 2).truncated).toBe(true)
})
