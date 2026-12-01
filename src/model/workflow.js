export const NODE_TYPES = {
  start: { label: '开始', short: '开始', color: '#2f6f5e', width: 166, height: 64 },
  manual: { label: '人工步骤', short: '人工', color: '#2b5d84', width: 196, height: 84 },
  split: { label: '并行分支', short: '分支', color: '#b36a20', width: 172, height: 98 },
  merge: { label: '汇合节点', short: '汇合', color: '#75539b', width: 164, height: 86 },
  cancel: { label: '取消出口', short: '取消', color: '#b33d35', width: 180, height: 78 },
  end: { label: '正常结束', short: '结束', color: '#2f6f5e', width: 166, height: 68 },
}

export const TERMINAL_TYPES = new Set(['end', 'cancel'])
export const EXIT_TYPES = new Set(['end', 'cancel'])

let idCounter = 0

export function createId(prefix = 'id') {
  idCounter += 1
  const random = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}-${idCounter}`
}

export function createNode(type, overrides = {}) {
  const meta = NODE_TYPES[type] ?? NODE_TYPES.manual
  return {
    id: createId(type),
    type,
    title: meta.label,
    note: '',
    x: 300,
    y: 240,
    collapsed: false,
    ...overrides,
  }
}

export function createEdge(from, to, overrides = {}) {
  return {
    id: createId('edge'),
    from,
    to,
    branchName: '',
    condition: '',
    ...overrides,
  }
}

export function createInitialWorkflow() {
  return {
    nodes: [
      createNode('start', { id: 'start', title: '收到新需求', note: '需求方提交完整背景', x: 40, y: 280 }),
      createNode('manual', { id: 'intake', title: '需求澄清', note: '产品经理确认目标与范围', x: 256, y: 280 }),
      createNode('split', { id: 'split', title: '并行推进', note: '设计与技术方案同步展开', x: 482, y: 270 }),
      createNode('manual', { id: 'design', title: '视觉设计', note: '输出可评审的高保真稿', x: 684, y: 110 }),
      createNode('manual', { id: 'tech', title: '技术验证', note: '验证接口与核心链路', x: 684, y: 440 }),
      createNode('merge', { id: 'merge', title: '方案汇合', note: '两路结果在此对齐', x: 910, y: 280 }),
      createNode('manual', { id: 'review', title: '联合评审', note: '确认设计和技术均已就绪', x: 1104, y: 280 }),
      createNode('manual', { id: 'deliver', title: '发布交付', note: '上线并同步交付说明', x: 1330, y: 280 }),
      createNode('end', { id: 'done', title: '流程完成', note: '', x: 1556, y: 280 }),
      createNode('cancel', { id: 'cancel', title: '取消出口', note: '需求撤销或评审未通过', x: 1330, y: 490 }),
    ],
    edges: [
      createEdge('start', 'intake', { id: 'e-start', branchName: '', condition: '' }),
      createEdge('intake', 'split', { id: 'e-intake', branchName: '', condition: '' }),
      createEdge('split', 'design', {
        id: 'e-design',
        branchName: '设计线',
        condition: '视觉稿完成并通过内部走查',
      }),
      createEdge('split', 'tech', {
        id: 'e-tech',
        branchName: '技术线',
        condition: '接口验证通过且无阻断问题',
      }),
      createEdge('design', 'merge', { id: 'e-design-merge', branchName: '', condition: '' }),
      createEdge('tech', 'merge', { id: 'e-tech-merge', branchName: '', condition: '' }),
      createEdge('merge', 'review', { id: 'e-review', branchName: '', condition: '' }),
      createEdge('review', 'deliver', { id: 'e-deliver', branchName: '', condition: '' }),
      createEdge('deliver', 'done', { id: 'e-done', branchName: '', condition: '' }),
      createEdge('deliver', 'cancel', {
        id: 'e-cancel',
        branchName: '取消出口',
        condition: '收到明确的取消或终止指令',
      }),
    ],
  }
}

function buildIndex(nodes, edges) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const outgoing = new Map(nodes.map((node) => [node.id, []]))
  const incoming = new Map(nodes.map((node) => [node.id, []]))

  edges.forEach((edge) => {
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) return
    outgoing.get(edge.from).push(edge)
    incoming.get(edge.to).push(edge)
  })

  return { nodeMap, outgoing, incoming }
}

export function isTerminal(node) {
  return Boolean(node && TERMINAL_TYPES.has(node.type))
}

export function canReachType(startNodeId, targetTypes, index) {
  const targets = targetTypes instanceof Set ? targetTypes : new Set(targetTypes)
  const visited = new Set()
  const stack = [startNodeId]

  while (stack.length) {
    const nodeId = stack.pop()
    if (visited.has(nodeId)) continue
    visited.add(nodeId)
    const node = index.nodeMap.get(nodeId)
    if (!node) continue
    if (targets.has(node.type)) return true
    for (const edge of index.outgoing.get(nodeId) ?? []) stack.push(edge.to)
  }

  return false
}

export function reachableMergeIds(startNodeId, index) {
  const merges = new Set()
  const visited = new Set()
  const stack = [startNodeId]

  while (stack.length) {
    const nodeId = stack.pop()
    if (visited.has(nodeId)) continue
    visited.add(nodeId)
    const node = index.nodeMap.get(nodeId)
    if (!node) continue
    if (node.type === 'merge') {
      merges.add(nodeId)
      continue
    }
    for (const edge of index.outgoing.get(nodeId) ?? []) stack.push(edge.to)
  }

  return merges
}

function branchLabel(edge) {
  return edge.branchName?.trim() || '未命名分支'
}

export function evaluateWorkflow(workflow) {
  const { nodes, edges } = workflow
  const index = buildIndex(nodes, edges)
  const diagnostics = []
  const splitNodes = nodes.filter((node) => node.type === 'split')
  const splitBranchEdges = splitNodes.flatMap((node) =>
    (index.outgoing.get(node.id) ?? []).map((edge) => ({ node, edge })),
  )

  const nameGroups = new Map()
  splitBranchEdges.forEach(({ edge }) => {
    const name = edge.branchName?.trim().toLocaleLowerCase()
    if (!name) return
    if (!nameGroups.has(name)) nameGroups.set(name, [])
    nameGroups.get(name).push(edge)
  })

  nameGroups.forEach((duplicateEdges) => {
    if (duplicateEdges.length < 2) return
    const names = duplicateEdges.map((edge) => `「${branchLabel(edge)}」`).join('、')
    diagnostics.push({
      id: `duplicate-${duplicateEdges[0].id}`,
      code: 'duplicate-branch-name',
      category: '重复分支名',
      severity: 'error',
      title: `分支名称重复：${branchLabel(duplicateEdges[0])}`,
      detail: `${names} 使用了相同名称。请为每条分支设置唯一名称。`,
      edgeIds: duplicateEdges.map((edge) => edge.id),
      nodeIds: [...new Set(duplicateEdges.map((edge) => edge.from))],
    })
  })

  splitBranchEdges.forEach(({ edge }) => {
    if (!edge.branchName?.trim()) {
      diagnostics.push({
        id: `name-${edge.id}`,
        code: 'missing-branch-name',
        category: '分支信息',
        severity: 'warning',
        title: '分支缺少名称',
        detail: '每条分支都应有可识别的唯一名称。',
        edgeIds: [edge.id],
        nodeIds: [edge.from],
      })
    }
    if (!edge.condition?.trim()) {
      diagnostics.push({
        id: `condition-${edge.id}`,
        code: 'missing-branch-condition',
        category: '分支信息',
        severity: 'warning',
        title: `「${branchLabel(edge)}」缺少完成条件`,
        detail: '补充可判断、可验收的完成条件，执行者才能确定何时离开该分支。',
        edgeIds: [edge.id],
        nodeIds: [edge.from],
      })
    }
  })

  splitNodes.forEach((split) => {
    const branchEdges = index.outgoing.get(split.id) ?? []
    if (!branchEdges.length) {
      diagnostics.push({
        id: `no-branches-${split.id}`,
        code: 'missing-branch-exit',
        category: '没有出口的分支',
        severity: 'error',
        title: `「${split.title}」没有分支出口`,
        detail: '并行节点至少需要一条可执行分支。从节点右侧端口拖线以建立出口。',
        nodeIds: [split.id],
        edgeIds: [],
      })
      return
    }

    const routes = branchEdges.map((edge) => {
      const merges = reachableMergeIds(edge.to, index)
      const canCancel = canReachType(edge.to, new Set(['cancel']), index)
      return { edge, merges, canCancel, needsMerge: merges.size > 0 || !canCancel }
    })
    const expectedToMerge = routes.filter((route) => route.needsMerge)

    if (expectedToMerge.length >= 2) {
      const commonMerges = [...expectedToMerge[0].merges].filter((mergeId) =>
        expectedToMerge.every((route) => route.merges.has(mergeId)),
      )
      if (!commonMerges.length) {
        const names = expectedToMerge.map((route) => `「${branchLabel(route.edge)}」`).join('、')
        diagnostics.push({
          id: `missing-merge-${split.id}`,
          code: 'missing-merge',
          category: '遗漏汇合',
          severity: 'error',
          title: `「${split.title}」的分支未汇合`,
          detail: `${names} 没有共同汇合节点。汇合节点需同时接收所有需要继续的分支。`,
          nodeIds: [split.id, ...expectedToMerge.flatMap((route) => [...route.merges])],
          edgeIds: expectedToMerge.map((route) => route.edge.id),
        })
      }
    }

    branchEdges.forEach((edge) => {
      if (canReachType(edge.to, EXIT_TYPES, index)) return
      diagnostics.push({
        id: `no-exit-${edge.id}`,
        code: 'missing-branch-exit',
        category: '没有出口的分支',
        severity: 'error',
        title: `「${branchLabel(edge)}」没有出口`,
        detail: '该分支无法到达正常结束或取消出口。请补全后续步骤或增加终止节点。',
        edgeIds: [edge.id],
        nodeIds: [split.id, edge.to],
      })
    })
  })

  const errorCount = diagnostics.filter((item) => item.severity === 'error').length
  const warningCount = diagnostics.filter((item) => item.severity === 'warning').length

  return {
    diagnostics,
    errorCount,
    warningCount,
    passedCount: 3 - Math.min(3, new Set(
      diagnostics
        .filter((item) => item.severity === 'error')
        .map((item) => item.code),
    ).size),
    splitCount: splitNodes.length,
    branchCount: splitBranchEdges.length,
  }
}

export function hasIssueOn(diagnostics, entityId) {
  return diagnostics.some(
    (item) => item.nodeIds?.includes(entityId) || item.edgeIds?.includes(entityId),
  )
}
