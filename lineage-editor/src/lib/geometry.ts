import { HEADER_HEIGHT, NODE_WIDTH, PADDING_BOTTOM, ROW_HEIGHT, type PipelineNode } from './types'

/** 数据集 / 输出字段的全局端口 id */
export const fieldPortId = (nodeId: string, fieldId: string): string => `${nodeId}::f::${fieldId}`

/** 转换输入端口 id */
export const transformInPortId = (nodeId: string, mappingId: string): string =>
  `${nodeId}::in::${mappingId}`

/** 转换输出端口 id */
export const transformOutPortId = (nodeId: string, mappingId: string): string =>
  `${nodeId}::out::${mappingId}`

export interface PortRef {
  nodeId: string
  kind: 'field' | 'in' | 'out'
  localId: string
}

export function parsePortId(portId: string): PortRef | null {
  const parts = portId.split('::')
  if (parts.length !== 3) return null
  if (parts[1] !== 'f' && parts[1] !== 'in' && parts[1] !== 'out') return null
  return { nodeId: parts[0], kind: parts[1] === 'f' ? 'field' : parts[1], localId: parts[2] }
}

/** 节点总行数（字段或映射） */
export function rowCount(node: PipelineNode): number {
  return node.kind === 'transform' ? node.mappings.length : node.fields.length
}

export function nodeHeight(node: PipelineNode): number {
  return HEADER_HEIGHT + rowCount(node) * ROW_HEIGHT + PADDING_BOTTOM
}

export function rowY(node: PipelineNode, index: number): number {
  return node.y + HEADER_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2
}

export function rowIndexOf(node: PipelineNode, localId: string): number {
  if (node.kind === 'transform') {
    return node.mappings.findIndex((mapping) => mapping.id === localId)
  }
  return node.fields.findIndex((field) => field.id === localId)
}

export interface Point {
  x: number
  y: number
}

/** 计算任意端口在画布坐标系中的位置 */
export function portPosition(portId: string, nodes: PipelineNode[]): Point | null {
  const ref = parsePortId(portId)
  if (!ref) return null
  const node = nodes.find((item) => item.id === ref.nodeId)
  if (!node) return null
  const index = rowIndexOf(node, ref.localId)
  if (index < 0) return null
  const y = rowY(node, index)
  const rightSide = ref.kind === 'field'
    ? node.kind === 'output'
    : ref.kind === 'out'
  if (rightSide) {
    return { x: node.x + NODE_WIDTH, y }
  }
  return { x: node.x, y }
}

/** 三次贝塞尔连线路径，从端口右侧平滑连到目标端口左侧 */
export function edgePath(from: Point, to: Point): string {
  const dx = Math.max(40, Math.abs(to.x - from.x) * 0.5)
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`
}
