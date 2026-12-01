import type { FlowNode, NodeKind } from '../model/types'

export interface Point {
  x: number
  y: number
}

export const NODE_WIDTH = 156
export const NODE_HEIGHT = 72
export const DECISION_WIDTH = 168
export const DECISION_HEIGHT = 92

export function nodeDimensions(kind: NodeKind): { width: number; height: number } {
  if (kind === 'decision') {
    return { width: DECISION_WIDTH, height: DECISION_HEIGHT }
  }
  if (kind === 'start' || kind === 'end') {
    return { width: 88, height: 88 }
  }
  return { width: NODE_WIDTH, height: NODE_HEIGHT }
}

export function nodeCenter(node: FlowNode): Point {
  return { x: node.x, y: node.y }
}

function boundaryPoint(node: FlowNode, target: Point): Point {
  const center = nodeCenter(node)
  const dx = target.x - center.x
  const dy = target.y - center.y
  if (dx === 0 && dy === 0) {
    return center
  }
  if (node.kind === 'start' || node.kind === 'end') {
    const radius = 44
    const length = Math.hypot(dx, dy)
    return {
      x: center.x + (dx / length) * radius,
      y: center.y + (dy / length) * radius
    }
  }
  if (node.kind === 'decision') {
    const halfWidth = DECISION_WIDTH / 2
    const halfHeight = DECISION_HEIGHT / 2
    const scale = 1 / (Math.abs(dx) / halfWidth + Math.abs(dy) / halfHeight)
    return { x: center.x + dx * scale, y: center.y + dy * scale }
  }
  const halfWidth = NODE_WIDTH / 2
  const halfHeight = NODE_HEIGHT / 2
  const scale = Math.min(halfWidth / Math.abs(dx), halfHeight / Math.abs(dy))
  return { x: center.x + dx * scale, y: center.y + dy * scale }
}

export interface EdgeGeometry {
  path: string
  labelPosition: Point
  endPoint: Point
}

export function edgeGeometry(
  source: FlowNode,
  target: FlowNode,
  parallelIndex: number
): EdgeGeometry {
  if (source.id === target.id) {
    return selfLoopGeometry(source)
  }
  const sourceCenter = nodeCenter(source)
  const targetCenter = nodeCenter(target)
  const start = boundaryPoint(source, targetCenter)
  const end = boundaryPoint(target, sourceCenter)
  const offset = parallelIndex * 22
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.max(1, Math.hypot(dx, dy))
  const perpendicular = { x: -dy / length, y: dx / length }
  const startOffset = {
    x: start.x + perpendicular.x * offset,
    y: start.y + perpendicular.y * offset
  }
  const endOffset = {
    x: end.x + perpendicular.x * offset,
    y: end.y + perpendicular.y * offset
  }
  const controlOne = {
    x: startOffset.x + dx * 0.35 + perpendicular.x * offset,
    y: startOffset.y + dy * 0.35 + perpendicular.y * offset
  }
  const controlTwo = {
    x: startOffset.x + dx * 0.65 + perpendicular.x * offset,
    y: startOffset.y + dy * 0.65 + perpendicular.y * offset
  }
  const path = `M ${startOffset.x} ${startOffset.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${endOffset.x} ${endOffset.y}`
  const labelPosition = {
    x: (startOffset.x + endOffset.x) / 2 + perpendicular.x * 18,
    y: (startOffset.y + endOffset.y) / 2 + perpendicular.y * 18
  }
  return { path, labelPosition, endPoint: endOffset }
}

function selfLoopGeometry(node: FlowNode): EdgeGeometry {
  const { width, height } = nodeDimensions(node.kind)
  const start: Point = { x: node.x + width * 0.18, y: node.y - height / 2 }
  const end: Point = { x: node.x - width * 0.18, y: node.y - height / 2 }
  const top = node.y - height / 2 - 70
  const path = `M ${start.x} ${start.y} C ${start.x + 28} ${top}, ${end.x - 28} ${top}, ${end.x} ${end.y}`
  return {
    path,
    labelPosition: { x: node.x, y: top - 8 },
    endPoint: end
  }
}

export function parallelIndexMap(edges: { id: string; source: string; target: string }[]): Map<string, number> {
  const pairCounts = new Map<string, number>()
  const result = new Map<string, number>()
  for (const edge of edges) {
    const pairKey = [edge.source, edge.target].sort().join('->')
    const count = pairCounts.get(pairKey) ?? 0
    pairCounts.set(pairKey, count + 1)
    result.set(edge.id, count)
  }
  return result
}
