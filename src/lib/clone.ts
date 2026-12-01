/**
 * 深拷贝纯数据对象。不使用 structuredClone，
 * 因为调用方可能传入 Vue 的 reactive 代理（不可被结构化克隆）。
 */
export function deepClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => deepClone(item)) as T
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    result[key] = deepClone(item)
  }
  return result as T
}
