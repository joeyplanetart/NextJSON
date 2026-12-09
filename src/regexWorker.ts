import { runRegex } from './regex'

self.onmessage = (event: MessageEvent<{ pattern: string; flags: string; source: string; replacement: string }>) => {
  try { self.postMessage({ result: runRegex(event.data.pattern, event.data.flags, event.data.source, event.data.replacement) }) }
  catch (cause) { self.postMessage({ error: cause instanceof Error ? cause.message : '表达式执行失败' }) }
}
