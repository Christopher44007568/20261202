export type NodeKind = 'dataset' | 'transform' | 'output'

export interface FieldDef {
  id: string
  name: string
  type: string
  /** 数据集 / 输出字段：来源字段端口 id 列表（仅一个上游的连线） */
  sources?: string[]
}

/** 转换节点的字段映射：输入端口可汇聚多个来源；输出端口可扇出到多个目标 */
export interface TransformMapping {
  id: string
  name: string
  type: string
  inputFieldIds: string[]
  outputFieldIds: string[]
}

export interface PipelineNode {
  id: string
  kind: NodeKind
  title: string
  x: number
  y: number
  /** dataset / output 节点的字段 */
  fields: FieldDef[]
  /** transform 节点的映射 */
  mappings: TransformMapping[]
}

/** 待修复清单条目：某个字段因节点删除而失去来源 */
export interface FixItem {
  id: string
  ownerNodeId: string
  ownerFieldId: string
  ownerFieldName: string
  missingNodeId: string
  reason: string
  createdAt: number
}

export interface GraphState {
  nodes: PipelineNode[]
  fixes: FixItem[]
  version: number
}

/** 一条端口级连线：from -> to（均为全局端口 id） */
export interface Edge {
  from: string
  to: string
}

/** 反向追溯得到的完整路径，端口 id 序列，从目标字段一路到根来源字段 */
export type FieldPath = string[]

export const NODE_WIDTH = 220
export const HEADER_HEIGHT = 40
export const ROW_HEIGHT = 28
export const PADDING_BOTTOM = 12
