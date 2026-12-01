import { describe, expect, it } from 'vitest'
import { runFlow } from '../src/model/runner'
import { createSampleGraph } from '../src/model/samples'

describe('flow runner', () => {
  it('highlights the branch whose condition is true', () => {
    const result = runFlow(createSampleGraph(), 'start', {
      temp: 200,
      deviation: 0.01,
      pressure: 12
    })
    expect(result.status).toBe('terminated')
    expect(result.visitedEdgeIds).toContain('e5')
    expect(result.visitedEdgeIds).toContain('e9')
    expect(result.visitedEdgeIds).not.toContain('e7')
  })

  it('highlights a rework branch and stops when its condition remains true', () => {
    const result = runFlow(createSampleGraph(), 'start', {
      temp: 200,
      deviation: 0.1,
      pressure: 12
    })
    expect(result.status).toBe('cycle')
    expect(result.visitedEdgeIds).toContain('e7')
    expect(result.visitedEdgeIds).toContain('e8')
  })

  it('stops an infinite loop when repeated conditions never change', () => {
    const result = runFlow(createSampleGraph(), 'start', {
      temp: 20,
      deviation: 0.1,
      pressure: 12
    })
    expect(result.status).toBe('cycle')
    expect(result.visitedEdgeIds).toContain('e3')
    expect(result.visitedEdgeIds).toContain('e4')
  })

  it('uses another branch when variables change', () => {
    const result = runFlow(createSampleGraph(), 'start', {
      temp: 200,
      deviation: 0.01,
      pressure: 12
    })
    expect(result.visitedEdgeIds).toContain('e5')
    expect(result.visitedEdgeIds).toContain('e9')
    expect(result.visitedEdgeIds).not.toContain('e3')
    expect(result.status).toBe('terminated')
  })

  it('can start from any state', () => {
    const result = runFlow(createSampleGraph(), 'qc', {
      temp: 200,
      deviation: 0.01,
      pressure: 12
    })
    expect(result.visitedNodeIds[0]).toBe('qc')
    expect(result.visitedEdgeIds).toEqual(['e9'])
  })

  it('reports a dead end when there is no outgoing edge', () => {
    const graph = createSampleGraph()
    graph.edges = graph.edges.filter((edge) => edge.id !== 'e7' && edge.id !== 'e9')
    const result = runFlow(graph, 'qc', { temp: 200, deviation: 0.01, pressure: 12 })
    expect(result.status).toBe('dead-end')
  })

  it('reports syntax errors in selected transition conditions', () => {
    const graph = createSampleGraph()
    graph.edges[2].condition = 'temp >'
    const result = runFlow(graph, 'check', { temp: 20, deviation: 0.1, pressure: 12 })
    expect(result.status).toBe('syntax-error')
  })

  it('uses an unconditional else branch when no condition matches', () => {
    const graph = createSampleGraph()
    graph.edges = graph.edges.filter((edge) => edge.id !== 'e3' && edge.id !== 'e4' && edge.id !== 'e5')
    graph.edges.push({ id: 'else-edge', source: 'check', target: 'mill', condition: '' })
    const result = runFlow(graph, 'check', { temp: 20, deviation: 0.1, pressure: 12 })
    const elseStep = result.steps.find((step) => step.message.toLowerCase().includes('else'))
    expect(elseStep?.edgeId).toBe('else-edge')
    expect(result.visitedEdgeIds).toContain('else-edge')
  })
})
