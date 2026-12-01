import type { FlowGraph } from './types'

export function createSampleGraph(): FlowGraph {
  return {
    nodes: [
      { id: 'start', kind: 'start', label: '开始', x: 90, y: 250 },
      { id: 'load', kind: 'action', label: '装夹工件', x: 260, y: 250 },
      { id: 'check', kind: 'decision', label: '温度合格？', x: 470, y: 250 },
      { id: 'heat', kind: 'action', label: '加热处理', x: 470, y: 430 },
      { id: 'mill', kind: 'action', label: '铣削加工', x: 700, y: 170 },
      { id: 'qc', kind: 'decision', label: '尺寸合格？', x: 900, y: 170 },
      { id: 'rework', kind: 'action', label: '返修', x: 900, y: 350 },
      { id: 'end', kind: 'end', label: '完工入库', x: 1120, y: 170 }
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'load', condition: '' },
      { id: 'e2', source: 'load', target: 'check', condition: '' },
      { id: 'e3', source: 'check', target: 'heat', condition: 'temp < 180' },
      { id: 'e4', source: 'heat', target: 'check', condition: '' },
      { id: 'e5', source: 'check', target: 'mill', condition: 'temp >= 180' },
      { id: 'e6', source: 'mill', target: 'qc', condition: '' },
      { id: 'e7', source: 'qc', target: 'rework', condition: 'deviation > 0.05' },
      { id: 'e8', source: 'rework', target: 'qc', condition: '' },
      { id: 'e9', source: 'qc', target: 'end', condition: 'deviation <= 0.05' }
    ]
  }
}

export function createDiagnosticDemoGraph(): FlowGraph {
  return {
    nodes: [
      { id: 'start', kind: 'start', label: '开始', x: 80, y: 150 },
      { id: 'action-a', kind: 'action', label: '配料', x: 270, y: 150 },
      { id: 'decision-a', kind: 'decision', label: '压力判定', x: 500, y: 150 },
      { id: 'action-b', kind: 'action', label: '高压工序', x: 730, y: 80 },
      { id: 'action-c', kind: 'action', label: '低压工序', x: 730, y: 220 },
      { id: 'dead-end', kind: 'action', label: '无出口工序', x: 500, y: 360 },
      { id: 'isolated', kind: 'action', label: '孤立工序', x: 930, y: 360 },
      { id: 'end', kind: 'end', label: '结束', x: 960, y: 150 }
    ],
    edges: [
      { id: 'd1', source: 'start', target: 'action-a', condition: '' },
      { id: 'd2', source: 'action-a', target: 'decision-a', condition: '' },
      { id: 'd3', source: 'decision-a', target: 'action-b', condition: 'pressure >= 10' },
      { id: 'd4', source: 'decision-a', target: 'action-c', condition: 'pressure > 5' },
      { id: 'd5', source: 'action-b', target: 'end', condition: '' },
      { id: 'd6', source: 'action-c', target: 'end', condition: '' },
      { id: 'd7', source: 'action-a', target: 'dead-end', condition: '' }
    ]
  }
}

export const SAMPLE_VARIABLES = {
  temp: 20,
  deviation: 0.1,
  pressure: 12
}
