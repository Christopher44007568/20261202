import { describe, expect, it } from 'vitest'
import { createSampleGraph } from './sample'
import {
  deleteNode,
  deriveEdges,
  enumerateSourcePaths,
  findBrokenRefs,
  pathsCoverage,
  syncFixes,
  findBrokenRefs as refs
} from './lineage'
import { fieldPortId, transformInPortId, transformOutPortId } from './geometry'
import type { GraphState } from './types'

describe('反向血缘枚举', () => {
  it('汇聚场景下枚举全部路径且共享中间节点不被去重', () => {
    const graph = createSampleGraph()
    const target = fieldPortId('out_dw', 'f_gmv')
    const paths = enumerateSourcePaths(target, graph.nodes)

    // 2 条扇出输出路径分别追溯，gmv 经由 3 个上游转换：汇率(2 源) + 城市(2 源) + 订单号(1 源)
    expect(paths).toHaveLength(5)

    const joinIn = transformInPortId('t_join', 'm_join')
    const joinOut = transformOutPortId('t_join', 'm_join')
    for (const path of paths) {
      // 每条路径都必须完整保留汇聚转换的输入与输出端口
      expect(path).toContain(joinIn)
      expect(path).toContain(joinOut)
      expect(path[0]).toBe(target)
    }

    // 跨路径统计：同一中间端口在所有路径中重复出现，而不是只保留一次
    const joinInOccurrences = paths.flat().filter((port) => port === joinIn).length
    expect(joinInOccurrences).toBe(5)

    const coverage = pathsCoverage(paths)
    expect(coverage.ports.has(joinIn)).toBe(true)
    expect(coverage.edges.size).toBeGreaterThan(0)
  })

  it('派生连线覆盖输入汇聚与输出扇出', () => {
    const edges = deriveEdges(createSampleGraph().nodes)
    const joinIn = transformInPortId('t_join', 'm_join')
    const incoming = edges.filter((edge) => edge.to === joinIn)
    expect(incoming).toHaveLength(3)

    const joinOut = transformOutPortId('t_join', 'm_join')
    const outgoing = edges.filter((edge) => edge.from === joinOut)
    expect(outgoing).toHaveLength(2)
  })

  it('环路不会导致枚举死循环', () => {
    const graph = createSampleGraph()
    const cycleNode = graph.nodes.find((node) => node.id === 't_fx')!
    cycleNode.mappings[0].inputFieldIds.push(transformOutPortId('t_fx', 'm_fx'))
    const paths = enumerateSourcePaths(fieldPortId('out_dw', 'f_region'), graph.nodes)
    expect(paths.length).toBeGreaterThan(0)
  })
})

describe('删除转换节点与待修复清单', () => {
  it('删除汇聚转换后受影响输出字段进入待修复清单', () => {
    const graph: GraphState = createSampleGraph()
    const next = deleteNode(graph, 't_join')

    expect(next.nodes.find((node) => node.id === 't_join')).toBeUndefined()
    expect(next.fixes).toHaveLength(2)
    const fieldIds = next.fixes.map((fix) => fix.ownerFieldId).sort()
    expect(fieldIds).toEqual(['f_gmv', 'f_region'])

    // 剩余节点中保留了对已删除节点的悬空引用，等待用户重连
    const broken = findBrokenRefs(next.nodes)
    expect(broken.length).toBeGreaterThan(0)
    const missingNodeIds = new Set(broken.map((ref) => ref.missingNodeId))
    expect(missingNodeIds.has('t_join')).toBe(true)
  })

  it('重新接通链路后待修复条目自动清除', () => {
    const deleted = deleteNode(createSampleGraph(), 't_fx')
    expect(deleted.fixes.length).toBeGreaterThan(0)

    // 把汇率转换原本的两个来源直接接到汇聚转换输入上，链路恢复
    const join = deleted.nodes.find((node) => node.id === 't_join')!
    join.mappings[0].inputFieldIds = [
      fieldPortId('ds_orders', 'f_order_amt'),
      fieldPortId('ds_orders', 'f_currency'),
      transformOutPortId('t_city', 'm_city')
    ]
    // 上游城市转换仍指向汇聚输入，补回订单号转换的扇出以彻底消除悬空引用
    const idNode = deleted.nodes.find((node) => node.id === 't_id')!
    idNode.mappings[0].outputFieldIds = [transformInPortId('t_join', 'm_join')]
    const synced = syncFixes(deleted)
    expect(synced.fixes).toHaveLength(0)
    expect(refs(synced.nodes)).toHaveLength(0)
  })
})
