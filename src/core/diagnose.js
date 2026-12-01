// 诊断：环、缺失输入、过期替代料、被阻断路径。
import { buildIndex, findCycles, TYPE_META } from './graph.js'
import { STATUS, isExpired, todayISO } from './status.js'

export function diagnose(nodes, edges, statuses, today = todayISO()) {
  const { inn } = buildIndex(nodes, edges)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const cycles = findCycles(nodes, edges).map((scc) => ({
    kind: 'cycle',
    nodes: scc,
    message: `检测到环：${scc.map((id) => byId.get(id)?.label || id).join(' → ')}`
  }))

  const missingInputs = []
  for (const n of nodes) {
    if (TYPE_META[n.type].needsInput && (inn.get(n.id) || []).length === 0) {
      missingInputs.push({
        kind: 'missing-input',
        nodes: [n.id],
        message: `「${n.label}」(${TYPE_META[n.type].label}) 缺失输入`
      })
    }
  }

  const expiredSubs = []
  for (const n of nodes) {
    if (n.type !== 'batch') continue
    for (const s of n.substitutes || []) {
      if (isExpired(s.expiry, today)) {
        expiredSubs.push({
          kind: 'expired-substitute',
          nodes: [n.id],
          message: `「${n.label}」的替代料「${s.name}」已于 ${s.expiry} 过期${s.active ? '（当前启用）' : ''}`
        })
      }
    }
    if (isExpired(n.expiry, today)) {
      expiredSubs.push({
        kind: 'expired-substitute',
        nodes: [n.id],
        message: `批次「${n.label}」有效期 ${n.expiry} 已过`
      })
    }
  }

  const blockedPaths = []
  for (const n of nodes) {
    if (n.type !== 'output') continue
    if (statuses.get(n.id) === STATUS.BLOCKED || statuses.get(n.id) === STATUS.INCOMPLETE) {
      const cause = (inn.get(n.id) || [])
        .map((up) => [up, statuses.get(up)])
        .filter(([, s]) => s && s !== STATUS.OK)
        .map(([up]) => byId.get(up)?.label || up)
      blockedPaths.push({
        kind: 'blocked-path',
        nodes: [n.id],
        message: `产出「${n.label}」路径被阻断${cause.length ? `，上游异常：${cause.join('、')}` : ''}`
      })
    }
  }

  return { cycles, missingInputs, expiredSubs, blockedPaths }
}
