// 键盘编辑：选择导航、移动、连线、删除、撤销。500 节点下按方向键找最近邻。
import { onMounted, onBeforeUnmount } from 'vue'
import { store, actions } from '../store/graphStore.js'
import { NODE_TYPES } from '../core/graph.js'

function nearestInDirection(fromId, dx, dy) {
  const from = store.nodes.find((n) => n.id === fromId)
  if (!from) return null
  let best = null
  let bestScore = Infinity
  for (const n of store.nodes) {
    if (n.id === fromId) continue
    const vx = n.x - from.x
    const vy = n.y - from.y
    const dot = vx * dx + vy * dy
    if (dot <= 0) continue
    const dist = Math.hypot(vx, vy) || 1
    const cos = dot / dist
    if (cos < 0.5) continue // 只考虑前方 60° 锥形
    const score = dist / cos
    if (score < bestScore) {
      bestScore = score
      best = n
    }
  }
  return best
}

function ensureSelectedVisible(node) {
  store.focusRequest = { x: node.x, y: node.y, t: Date.now() }
}

function selectNode(id) {
  store.selectedId = id
  const node = store.nodes.find((n) => n.id === id)
  if (node) ensureSelectedVisible(node)
}

export function useKeyboard(handlers = {}) {
  function onKeydown(e) {
    const tag = e.target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    const sel = store.selectedId

    if (e.key === 'Tab') {
      e.preventDefault()
      if (!store.nodes.length) return
      const idx = store.nodes.findIndex((n) => n.id === sel)
      const step = e.shiftKey ? -1 : 1
      const next = store.nodes[(idx + step + store.nodes.length) % store.nodes.length]
      selectNode(next.id)
      return
    }

    const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
    if (dirs[e.key]) {
      e.preventDefault()
      const [dx, dy] = dirs[e.key]
      if (!sel) {
        if (store.nodes.length) selectNode(store.nodes[0].id)
        return
      }
      if (e.altKey) {
        // Alt+方向键：微调节点位置（可撤销的结构变更）
        const node = store.nodes.find((n) => n.id === sel)
        if (node) actions.moveNode(sel, node.x + dx * 16, node.y + dy * 16)
      } else {
        const next = nearestInDirection(sel, dx, dy)
        if (next) selectNode(next.id)
      }
      return
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) actions.redo()
      else actions.undo()
      return
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault()
      actions.redo()
      return
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (store.selectedEdgeId) {
        e.preventDefault()
        actions.deleteEdge(store.selectedEdgeId)
        store.selectedEdgeId = null
      } else if (sel) {
        e.preventDefault()
        actions.deleteNode(sel)
      }
      return
    }

    if (e.key.toLowerCase() === 'e' && sel) {
      e.preventDefault()
      if (!store.connectFrom) {
        store.connectFrom = sel
      } else if (store.connectFrom !== sel) {
        actions.addEdge(store.connectFrom, sel)
        store.connectFrom = null
      } else {
        store.connectFrom = null
      }
      return
    }

    if (e.key === 'Escape') {
      store.connectFrom = null
      store.selectedId = null
      return
    }

    // 数字键 1-4：在视口中心添加对应类型节点
    const num = Number(e.key)
    if (num >= 1 && num <= 4 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      const type = NODE_TYPES[num - 1]
      const c = handlers.viewportCenter ? handlers.viewportCenter() : { x: 200, y: 200 }
      actions.addNode(type, Math.round(c.x), Math.round(c.y))
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
