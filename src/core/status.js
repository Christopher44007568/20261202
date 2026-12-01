// 状态推导：节点状态增量重算、关键路径、四类诊断。
import { buildIndex, topoOrder, findCycles, TYPE_META } from './graph.js'

export const STATUS = {
  OK: 'ok',
  EXPIRED: 'expired', // 批次自身或启用的替代料过期
  INCOMPLETE: 'incomplete', // 缺失必需输入
  BLOCKED: 'blocked', // 上游被阻断
  CYCLE: 'cycle'
}

export function todayISO(now = new Date()) {
  return now.toISOString().slice(0, 10)
}

export function isExpired(dateISO, today = todayISO()) {
  return !!dateISO && dateISO < today
}

// 节点本地状态（不考虑上游）。
function localStatus(node, today) {
  if (node.type === 'batch') {
    const subs = node.substitutes || []
    const active = subs.find((s) => s.active)
    if (isExpired(node.expiry, today)) {
      // 批次过期时，存在有效替代料则降级为可用，否则过期。
      const usable = subs.some((s) => !isExpired(s.expiry, today))
      return usable ? STATUS.OK : STATUS.EXPIRED
    }
    if (active && isExpired(active.expiry, today)) return STATUS.EXPIRED
    return STATUS.OK
  }
  return STATUS.OK
}

// 计算单个节点状态（上游状态已知）。
function computeOne(node, inn, statuses, cycleSet, today) {
  if (cycleSet.has(node.id)) return STATUS.CYCLE
  const local = localStatus(node, today)
  if (local !== STATUS.OK) return local
  const meta = TYPE_META[node.type]
  const ups = inn.get(node.id) || []
  if (meta.needsInput && ups.length === 0) return STATUS.INCOMPLETE
  for (const up of ups) {
    const s = statuses.get(up)
    if (s && s !== STATUS.OK) return STATUS.BLOCKED
  }
  return STATUS.OK
}

// 全量计算，返回 Map<id, status>。
export function computeAllStatuses(nodes, edges, today = todayISO()) {
  const { inn } = buildIndex(nodes, edges)
  const cycleSet = new Set(findCycles(nodes, edges).flat())
  const statuses = new Map()
  for (const id of topoOrder(nodes, edges)) {
    const node = nodes.find((n) => n.id === id)
    statuses.set(id, computeOne(node, inn, statuses, cycleSet, today))
  }
  return statuses
}

// 增量重算：仅更新 affected 集合内的节点，其余沿用 prev。
export function recomputeSubset(nodes, edges, affected, prev, today = todayISO()) {
  const { inn } = buildIndex(nodes, edges)
  const cycleSet = new Set(findCycles(nodes, edges).flat())
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const next = new Map(prev)
  for (const id of topoOrder(nodes, edges)) {
    if (!affected.has(id)) continue
    next.set(id, computeOne(byId.get(id), inn, next, cycleSet, today))
  }
  return next
}

// 关键路径：按 duration 加权的最长链（仅统计非阻断节点）。
export function criticalPath(nodes, edges, statuses) {
  if (findCycles(nodes, edges).length) return { path: [], length: 0 }
  const { inn } = buildIndex(nodes, edges)
  const dist = new Map()
  const prevOf = new Map()
  for (const id of topoOrder(nodes, edges)) {
    const node = nodes.find((n) => n.id === id)
    if (statuses.get(id) === STATUS.BLOCKED || statuses.get(id) === STATUS.EXPIRED) {
      dist.set(id, -Infinity)
      continue
    }
    const w = node.duration || 1
    let best = 0
    let bestUp = null
    for (const up of inn.get(id)) {
      const d = dist.get(up)
      if (d !== undefined && d > best) {
        best = d
        bestUp = up
      }
    }
    dist.set(id, best + w)
    if (bestUp) prevOf.set(id, bestUp)
  }
  let end = null
  let max = 0
  for (const [id, d] of dist) {
    if (d > max) {
      max = d
      end = id
    }
  }
  const path = []
  while (end) {
    path.unshift(end)
    end = prevOf.get(end)
  }
  return { path, length: max }
}
