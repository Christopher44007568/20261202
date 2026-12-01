import type { Graph } from './graph/types';

const node = (
  id: string,
  label: string,
  owner: string,
  completionCondition: string,
  layer: number,
  x: number,
  y: number,
) => ({ id, label, owner, completionCondition, layer, x, y });

/** 合法的分层示例图 */
export function sampleGraph(): Graph {
  return {
    nodes: [
      node('req', '需求评审', '王芳', '评审纪要通过并归档', 0, 80, 240),
      node('design', '概要设计', '李强', '设计文档评审通过', 1, 300, 120),
      node('api', '接口定义', '赵敏', 'OpenAPI 文档冻结', 1, 300, 360),
      node('impl', '核心开发', '李强', '单测覆盖率 ≥ 80%', 2, 540, 120),
      node('ui', '界面开发', '陈晨', '页面走查通过', 2, 540, 360),
      node('test', '系统联调', '赵敏', '联调用例全部通过', 3, 780, 240),
    ],
    edges: [
      { id: 'e-req-design', from: 'req', to: 'design' },
      { id: 'e-req-api', from: 'req', to: 'api' },
      { id: 'e-design-impl', from: 'design', to: 'impl' },
      { id: 'e-api-impl', from: 'api', to: 'impl' },
      { id: 'e-api-ui', from: 'api', to: 'ui' },
      { id: 'e-impl-test', from: 'impl', to: 'test' },
      { id: 'e-ui-test', from: 'ui', to: 'test' },
    ],
  };
}

/** 含多个环的演示图（绕过校验直接载入，用于验证环列举能力） */
export function multiCycleGraph(): Graph {
  return {
    nodes: [
      node('A', '模块 A', '王芳', '条件 A', 0, 100, 120),
      node('B', '模块 B', '李强', '条件 B', 1, 320, 60),
      node('C', '模块 C', '赵敏', '条件 C', 1, 320, 220),
      node('D', '模块 D', '陈晨', '条件 D', 2, 560, 120),
      node('E', '模块 E', '王芳', '条件 E', 2, 560, 340),
      node('F', '模块 F', '李强', '条件 F', 3, 800, 220),
    ],
    edges: [
      // 环 1：A→B→D→A
      { id: 'c1', from: 'A', to: 'B' },
      { id: 'c2', from: 'B', to: 'D' },
      { id: 'c3', from: 'D', to: 'A' },
      // 环 2：A→C→E→A（与环 1 共享节点 A）
      { id: 'c4', from: 'A', to: 'C' },
      { id: 'c5', from: 'C', to: 'E' },
      { id: 'c6', from: 'E', to: 'A' },
      // 环 3：D→F→E→D
      { id: 'c7', from: 'D', to: 'F' },
      { id: 'c8', from: 'F', to: 'E' },
      { id: 'c9', from: 'E', to: 'D' },
      // 非环边
      { id: 'c10', from: 'B', to: 'C' },
    ],
  };
}
