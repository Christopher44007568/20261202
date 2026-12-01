import type { GraphState } from './types'

const STORAGE_KEY = 'lineage-editor:graph:v1'

export function loadGraph(): GraphState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GraphState
    if (!Array.isArray(parsed.nodes)) return null
    return { nodes: parsed.nodes, fixes: Array.isArray(parsed.fixes) ? parsed.fixes : [], version: parsed.version ?? 1 }
  } catch (error) {
    console.warn('读取本地血缘数据失败', error)
    return null
  }
}

export function saveGraph(state: GraphState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    console.warn('写入本地血缘数据失败', error)
  }
}

export function clearGraph(): void {
  localStorage.removeItem(STORAGE_KEY)
}

export function exportJson(state: GraphState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `lineage-graph-${new Date().toISOString().slice(0, 10)}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

export function importJson(file: File): Promise<GraphState> {
  return file.text().then((text) => {
    const parsed = JSON.parse(text) as GraphState
    if (!Array.isArray(parsed.nodes)) throw new Error('文件缺少 nodes 数组')
    return {
      nodes: parsed.nodes,
      fixes: Array.isArray(parsed.fixes) ? parsed.fixes : [],
      version: typeof parsed.version === 'number' ? parsed.version : 1
    }
  })
}
