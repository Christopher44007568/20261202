// 内置测试数据：一栋两层建筑
// - R101 可顺利疏散到最近出口 EXIT2
// - R102 占用 60 人，最近路径上 R102->C1 容量仅 12，演示容量不足
// - R202 仅有一条进入房间的单向边，房间成为死胡同，演示不可达
// - 切换 C1<->EXIT2 为单向可观察旧搜索结果立即失效

import { makeGraph } from './model.js';

export function createSampleGraph() {
  const graph = makeGraph();
  graph.nodes = [
    // 一层
    { id: 'R101', type: 'room', label: '101 办公室', x: 120, y: 420, occupants: 8 },
    { id: 'R102', type: 'room', label: '102 会议室', x: 120, y: 560, occupants: 60 },
    { id: 'C1', type: 'corridor', label: '一层走廊', x: 420, y: 480, occupants: 0 },
    { id: 'EXIT1', type: 'exit', label: '东门', x: 760, y: 560, occupants: 0 },
    { id: 'EXIT2', type: 'exit', label: '西门', x: 760, y: 300, occupants: 0 },
    // 二层
    { id: 'R201', type: 'room', label: '201 机房', x: 120, y: 120, occupants: 5 },
    { id: 'R202', type: 'room', label: '202 库房', x: 120, y: 260, occupants: 3 },
    { id: 'C2', type: 'corridor', label: '二层走廊', x: 420, y: 160, occupants: 0 },
    { id: 'ST1', type: 'stair', label: '1号楼梯', x: 420, y: 320, occupants: 0 },
  ];

  graph.edges = [
    { id: 'e1', from: 'R101', to: 'C1', capacity: 30, directed: false },
    { id: 'e2', from: 'R102', to: 'C1', capacity: 12, directed: false },
    { id: 'e3', from: 'C1', to: 'EXIT1', capacity: 80, directed: false },
    { id: 'e4', from: 'C1', to: 'EXIT2', capacity: 40, directed: false },
    { id: 'e5', from: 'R201', to: 'C2', capacity: 20, directed: false },
    {
      id: 'e6',
      from: 'C2',
      to: 'R202',
      capacity: 15,
      directed: true, // 只能从走廊进入库房，库房无法自行疏散
    },
    { id: 'e7', from: 'C2', to: 'ST1', capacity: 40, directed: false },
    { id: 'e8', from: 'ST1', to: 'C1', capacity: 40, directed: false },
  ];

  graph.version = 0;
  return graph;
}
