import { paths, query } from 'jsonpathly'
import { parseErrorLocation, type JsonValue } from './json'

export interface ExtractedNode { path: string; value: JsonValue }
export interface ExtractionResult { matches: ExtractedNode[]; values: JsonValue[]; total: number; truncated: boolean }
export const MAX_JSON_SOURCE = 2_000_000
export const MAX_JSONPATH_LENGTH = 500
export const MAX_DISPLAY_MATCHES = 200

export function extractJsonPath(source: string, expression: string): ExtractionResult {
  if (!source.trim()) throw new Error('请输入 JSON 数据')
  if (source.length > MAX_JSON_SOURCE) throw new Error('JSON 内容不能超过 200 万字符')
  if (!expression.trim()) throw new Error('请输入 JSONPath 表达式')
  if (expression.length > MAX_JSONPATH_LENGTH) throw new Error('JSONPath 表达式不能超过 500 字符')
  if (!expression.startsWith('$')) throw new Error('JSONPath 表达式必须以 $ 开头')

  let data: JsonValue
  try { data = JSON.parse(source) as JsonValue }
  catch (error) {
    const location = parseErrorLocation(error, source)
    throw new Error(`JSON 解析错误（第 ${location.line} 行，第 ${location.column} 列）：${location.message}`)
  }

  try {
    const options = { maxSteps: 150_000 }
    const values = query(data, expression, { ...options, returnArray: true }) as JsonValue[]
    const selectedPaths = paths(data, expression, options)
    if (selectedPaths.length !== values.length) throw new Error('匹配路径与结果数量不一致')
    return {
      matches: selectedPaths.slice(0, MAX_DISPLAY_MATCHES).map((path, index) => ({ path, value: values[index] })),
      values,
      total: values.length,
      truncated: values.length > MAX_DISPLAY_MATCHES,
    }
  } catch (error) {
    throw new Error(`JSONPath 查询错误：${error instanceof Error ? error.message : String(error)}`)
  }
}
