// 生成分层演示图：批次 → 预处理 → 检测 → 产出，默认约 500 节点。
import { makeEdgeId } from './graph.js'

function mulberry32(a) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateSeedGraph(count = 500, seed = 20261202) {
  const rand = mulberry32(seed)
  const nodes = []
  const edges = []
  const ratio = [
    ['batch', 0.3],
    ['preprocess', 0.3],
    ['detect', 0.25],
    ['output', 0.15]
  ]
  const layers = { batch: [], preprocess: [], detect: [], output: [] }
  let i = 0
  for (const [type, r] of ratio) {
    const n = type === 'output' ? count - i : Math.round(count * r)
    for (let k = 0; k < n; k++) {
      const id = `n${i}`
      const node = {
        id,
        type,
        label: `${{ batch: '批次', preprocess: '预处理', detect: '检测', output: '产出' }[type]}-${k}`,
        x: 0,
        y: 0,
        duration: 1 + Math.floor(rand() * 5)
      }
      if (type === 'batch') {
        node.substitutes = []
        if (rand() < 0.35) {
          node.substitutes.push({
            name: `替代料-${k}`,
            expiry: rand() < 0.25 ? '2026-01-01' : '2027-06-30',
            active: rand() < 0.5
          })
        }
        if (rand() < 0.2) node.expiry = rand() < 0.4 ? '2026-02-01' : '2027-12-31'
      }
      if (type === 'detect') {
        node.records = [
          { id: `${id}-r0`, name: '初始检测记录', result: rand() < 0.8 ? '合格' : '待复检', at: '2026-11-20' }
        ]
      }
      nodes.push(node)
      layers[type].push(id)
      i++
    }
  }
  const link = (fromLayer, toLayer, prob) => {
    for (const to of layers[toLayer]) {
      const nIn = 1 + Math.floor(rand() * 2)
      for (let k = 0; k < nIn; k++) {
        const from = layers[fromLayer][Math.floor(rand() * layers[fromLayer].length)]
        if (rand() < prob && !edges.some((e) => e.from === from && e.to === to)) {
          edges.push({ id: makeEdgeId(from, to), from, to })
        }
      }
    }
  }
  link('batch', 'preprocess', 0.9)
  link('preprocess', 'detect', 0.9)
  link('detect', 'output', 0.95)
  layoutLayers(nodes, layers)
  return { nodes, edges }
}

export function layoutLayers(nodes, layers) {
  const order = ['batch', 'preprocess', 'detect', 'output']
  const ROW_H = 64
  const COL_W = 190
  const LAYER_GAP = 110
  const ROWS_PER_COL = 55
  let baseX = 80
  for (const type of order) {
    const ids = layers[type]
    const cols = Math.max(1, Math.ceil(ids.length / ROWS_PER_COL))
    ids.forEach((id, idx) => {
      const node = nodes.find((n) => n.id === id)
      const col = Math.floor(idx / ROWS_PER_COL)
      const row = idx % ROWS_PER_COL
      node.x = baseX + col * COL_W
      node.y = 60 + row * ROW_H
    })
    baseX += cols * COL_W + LAYER_GAP
  }
}
