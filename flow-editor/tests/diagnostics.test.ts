import { describe, expect, it } from 'vitest'
import { analyzeGraph } from '../src/model/diagnostics'
import { createDiagnosticDemoGraph } from '../src/model/samples'
import type { FlowGraph } from '../src/model/types'

describe('graph diagnostics', () => {
  it('detects unreachable, missing terminal and overlap problems', () => {
    const diagnostics = analyzeGraph(createDiagnosticDemoGraph())
    const codes = diagnostics.map((item) => item.code)
    expect(codes).toContain('unreachable')
    expect(codes).toContain('missing-terminal')
    expect(codes).toContain('condition-overlap')
  })

  it('updates immediately after an edge is removed', () => {
    const graph: FlowGraph = {
      nodes: [
        { id: 's', kind: 'start', label: '开始', x: 0, y: 0 },
        { id: 'd', kind: 'decision', label: '判定', x: 100, y: 0 },
        { id: 'a', kind: 'action', label: 'A', x: 200, y: 0 },
        { id: 'b', kind: 'action', label: 'B', x: 200, y: 100 },
        { id: 'e', kind: 'end', label: '结束', x: 300, y: 0 }
      ],
      edges: [
        { id: 'e1', source: 's', target: 'd', condition: '' },
        { id: 'e2', source: 'd', target: 'a', condition: 'x > 5' },
        { id: 'e3', source: 'd', target: 'b', condition: 'x > 10' },
        { id: 'e4', source: 'a', target: 'e', condition: '' },
        { id: 'e5', source: 'b', target: 'e', condition: '' }
      ]
    }
    expect(analyzeGraph(graph).some((item) => item.code === 'condition-overlap')).toBe(true)
    graph.edges = graph.edges.filter((edge) => edge.id !== 'e3')
    expect(analyzeGraph(graph).some((item) => item.code === 'condition-overlap')).toBe(false)
  })

  it('does not flag mutually exclusive branches', () => {
    const graph: FlowGraph = {
      nodes: [
        { id: 's', kind: 'start', label: '开始', x: 0, y: 0 },
        { id: 'd', kind: 'decision', label: '判定', x: 100, y: 0 },
        { id: 'a', kind: 'action', label: 'A', x: 200, y: 0 },
        { id: 'b', kind: 'action', label: 'B', x: 200, y: 100 },
        { id: 'e', kind: 'end', label: '结束', x: 300, y: 0 }
      ],
      edges: [
        { id: 'e1', source: 's', target: 'd', condition: '' },
        { id: 'e2', source: 'd', target: 'a', condition: 'x >= 10' },
        { id: 'e3', source: 'd', target: 'b', condition: 'x < 10' },
        { id: 'e4', source: 'a', target: 'e', condition: '' },
        { id: 'e5', source: 'b', target: 'e', condition: '' }
      ]
    }
    expect(analyzeGraph(graph).filter((item) => item.code === 'condition-overlap')).toHaveLength(0)
  })

  it('flags invalid condition syntax', () => {
    const graph = createDiagnosticDemoGraph()
    graph.edges[0].condition = 'pressure >>'
    const codes = analyzeGraph(graph).map((item) => item.code)
    expect(codes).toContain('condition-syntax')
  })

  it('flags missing start or terminal states', () => {
    const graph: FlowGraph = {
      nodes: [{ id: 'a', kind: 'action', label: '孤立操作', x: 0, y: 0 }],
      edges: []
    }
    const codes = analyzeGraph(graph).map((item) => item.code)
    expect(codes).toContain('structure')
    expect(codes).not.toContain('unreachable')
  })
})
