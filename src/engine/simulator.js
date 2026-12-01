import { layerOf, findMissingBack } from './analysis.js'
import { outgoing } from './model.js'

export function createSimState(graph) {
  return {
    currentId: graph.entryNodeId,
    openLayers: new Set(),
    openers: new Map(),
    steps: [
      {
        index: 0,
        action: 'Start',
        fromId: null,
        toId: graph.entryNodeId,
        ok: true,
        warning: null,
        currentId: graph.entryNodeId,
        openLayers: []
      }
    ]
  }
}

export function isVisible(node, openLayers) {
  const layer = layerOf(node)
  if (layer === null) return openLayers.size === 0
  return openLayers.has(layer)
}

function snapshot(state, record) {
  record.currentId = state.currentId
  record.openLayers = [...state.openLayers]
  state.steps.push(record)
  return record
}

function moveAlong(graph, state, action, edgeType) {
  const candidates = outgoing(graph.edges, state.currentId, edgeType).filter((edge) => {
    const target = graph.nodes.find((node) => node.id === edge.target)
    return target && isVisible(target, state.openLayers)
  })
  const edge = candidates[0] || null
  if (!edge) {
    return snapshot(state, {
      index: state.steps.length,
      action,
      fromId: state.currentId,
      toId: null,
      edgeId: null,
      ok: false,
      warning: `没有可用的 ${action} 出口，焦点停留在原处`
    })
  }

  const fromId = state.currentId
  state.currentId = edge.target
  return snapshot(state, {
    index: state.steps.length,
    action,
    fromId,
    toId: edge.target,
    edgeId: edge.id,
    ok: true,
    warning: null
  })
}

export function simulateAction(graph, state, action) {
  if (!state.currentId && action !== 'Reset') {
    return snapshot(state, {
      index: state.steps.length,
      action,
      fromId: null,
      toId: null,
      edgeId: null,
      ok: false,
      warning: '未设置入口节点'
    })
  }

  if (action === 'Tab' || action === 'Shift+Tab') {
    return moveAlong(graph, state, action, action === 'Tab' ? 'tab' : 'shift')
  }

  if (action === 'Enter') {
    const edge = outgoing(graph.edges, state.currentId, 'enter')[0] || null
    if (!edge) {
      return snapshot(state, {
        index: state.steps.length,
        action,
        fromId: state.currentId,
        toId: null,
        edgeId: null,
        ok: false,
        warning: '当前控件没有可进入的弹窗或抽屉'
      })
    }
    const target = graph.nodes.find((node) => node.id === edge.target)
    const layer = layerOf(target)
    const fromId = state.currentId
    if (layer !== null) {
      state.openLayers.add(layer)
      state.openers.set(layer, fromId)
    }
    state.currentId = edge.target
    return snapshot(state, {
      index: state.steps.length,
      action,
      fromId,
      toId: edge.target,
      edgeId: edge.id,
      ok: true,
      warning: null
    })
  }

  if (action === 'Back') {
    const edge = outgoing(graph.edges, state.currentId, 'back')[0] || null
    if (!edge) {
      return snapshot(state, {
        index: state.steps.length,
        action,
        fromId: state.currentId,
        toId: null,
        edgeId: null,
        ok: false,
        warning: '缺少返回边，无法沿定义路径返回'
      })
    }
    return closeWithEdge(graph, state, edge, action)
  }

  if (action === 'Esc') {
    const current = graph.nodes.find((node) => node.id === state.currentId)
    const layer = current ? layerOf(current) : null
    if (layer === null) {
      return snapshot(state, {
        index: state.steps.length,
        action,
        fromId: state.currentId,
        toId: null,
        edgeId: null,
        ok: false,
        warning: '当前焦点不在弹窗或抽屉中'
      })
    }
    const edge = outgoing(graph.edges, state.currentId, 'back')[0] || null
    if (edge) return closeWithEdge(graph, state, edge, action)

    const openerId = state.openers.get(layer) || graph.entryNodeId
    const fromId = state.currentId
    state.openLayers.delete(layer)
    state.openers.delete(layer)
    state.currentId = openerId
    return snapshot(state, {
      index: state.steps.length,
      action,
      fromId,
      toId: openerId,
      edgeId: null,
      ok: true,
      warning: '弹窗已关闭，但没有返回边：返回点缺失，焦点被强制回退'
    })
  }

  if (action === 'Reset') {
    state.currentId = graph.entryNodeId
    state.openLayers = new Set()
    state.openers = new Map()
    return snapshot(state, {
      index: state.steps.length,
      action,
      fromId: null,
      toId: graph.entryNodeId,
      edgeId: null,
      ok: true,
      warning: null
    })
  }

  return null
}

function closeWithEdge(graph, state, edge, action) {
  const current = graph.nodes.find((node) => node.id === state.currentId)
  const layer = current ? layerOf(current) : null
  const fromId = state.currentId
  if (layer !== null) {
    state.openLayers.delete(layer)
    state.openers.delete(layer)
  }
  state.currentId = edge.target
  return snapshot(state, {
    index: state.steps.length,
    action,
    fromId,
    toId: edge.target,
    edgeId: edge.id,
    ok: true,
    warning: null
  })
}

export function layerMissingBack(graph, layer) {
  return findMissingBack(graph).some((issue) => issue.layer === layer)
}
