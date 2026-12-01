import type { EditorState } from './types';

export function createSampleState(): EditorState {
  return {
    groups: [],
    nodes: [
      { id: 'n1', label: 'P-001', name: '底板', x: 80, y: 260, direction: 'bottom', tool: '', groupId: null },
      { id: 'n2', label: 'P-002', name: '立柱', x: 300, y: 140, direction: 'bottom', tool: '扭力扳手', groupId: null },
      { id: 'n3', label: 'P-003', name: '横梁', x: 300, y: 360, direction: 'top', tool: '扭力扳手', groupId: null },
      { id: 'n4', label: 'P-004', name: '左侧盖板', x: 540, y: 100, direction: 'left', tool: '气动螺丝刀', groupId: null },
      { id: 'n5', label: 'P-005', name: '右侧盖板', x: 540, y: 300, direction: 'right', tool: '气动螺丝刀', groupId: null },
      { id: 'n6', label: 'P-006', name: '上盖', x: 760, y: 200, direction: 'top', tool: '橡皮锤', groupId: null },
    ],
    edges: [
      { id: 'e1', from: 'n1', to: 'n2' },
      { id: 'e2', from: 'n1', to: 'n3' },
      { id: 'e3', from: 'n2', to: 'n4' },
      { id: 'e4', from: 'n3', to: 'n5' },
      { id: 'e5', from: 'n4', to: 'n6' },
      { id: 'e6', from: 'n5', to: 'n6' },
    ],
  };
}
