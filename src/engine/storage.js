const SNAPSHOT_KEY = 'focus-nav-graph.snapshots.v1'
const DRAFT_KEY = 'focus-nav-graph.draft.v1'

function safeParse(text, fallback) {
  try {
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

export function listSnapshots() {
  const raw = localStorage.getItem(SNAPSHOT_KEY)
  const snapshots = safeParse(raw, [])
  return Array.isArray(snapshots) ? snapshots : []
}

export function saveSnapshot(graph, note = '') {
  const snapshots = listSnapshots()
  const snapshot = {
    id: `snap_${Date.now().toString(36)}`,
    note: note || graph.name,
    savedAt: new Date().toISOString(),
    graph: JSON.parse(JSON.stringify(graph))
  }
  snapshots.unshift(snapshot)
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots.slice(0, 30)))
  return snapshot
}

export function loadSnapshot(snapshotId) {
  const found = listSnapshots().find((item) => item.id === snapshotId)
  return found ? structuredClone(found) : null
}

export function deleteSnapshot(snapshotId) {
  const snapshots = listSnapshots().filter((item) => item.id !== snapshotId)
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots))
}

export function saveDraft(graph) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(graph))
}

export function loadDraft() {
  return safeParse(localStorage.getItem(DRAFT_KEY), null)
}

export function clearDraft() {
  localStorage.removeItem(DRAFT_KEY)
}

export function exportGraph(graph) {
  return JSON.stringify(
    {
      kind: 'focus-nav-graph',
      version: 1,
      exportedAt: new Date().toISOString(),
      graph
    },
    null,
    2
  )
}

export function parseGraphJson(text) {
  const payload = JSON.parse(text)
  if (payload && payload.kind === 'focus-nav-graph' && payload.graph) return payload.graph
  if (payload && Array.isArray(payload.nodes) && Array.isArray(payload.edges)) return payload
  throw new Error('文件格式无法识别：缺少 nodes / edges 数据')
}

export function downloadJson(graph, filename) {
  const blob = new Blob([exportGraph(graph)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename || `${graph.name || 'focus-graph'}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}
