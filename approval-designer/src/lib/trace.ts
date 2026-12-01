import { matchBranch } from './conditions';
import type { Graph, GraphNode, Sample, TraceResult, TraceStep } from './types';

export const EDGE = {
  branch: (nodeId: string, branchId: string) => `edge:${nodeId}:branch:${branchId}`,
  fallback: (nodeId: string) => `edge:${nodeId}:fallback`,
  roleNext: (nodeId: string) => `edge:${nodeId}:next`
};

const MAX_STEPS = 100;

function findNode(graph: Graph, id: string | null): GraphNode | undefined {
  if (id === null) return undefined;
  return graph.nodes.find((node) => node.id === id);
}

/** 用单条样例数据追踪命中路径 */
export function traceSample(graph: Graph, sample: Sample, sampleIndex: number): TraceResult {
  const base: TraceResult = {
    sampleIndex,
    sampleId: sample.id,
    sampleName: sample.name,
    steps: [],
    pathNodeIds: [],
    pathEdgeIds: [],
    outcomeNodeId: null,
    error: null
  };

  if (!graph.rootId) {
    base.error = '图没有设置入口节点';
    return base;
  }

  const visited = new Set<string>();
  let currentId: string | null = graph.rootId;

  const pushStep = (step: TraceStep) => base.steps.push(step);
  const visitNode = (id: string) => {
    if (!base.pathNodeIds.includes(id)) base.pathNodeIds.push(id);
  };

  while (currentId !== null) {
    if (base.steps.length > MAX_STEPS) {
      base.error = '追踪超过最大步数，图中可能存在环';
      return base;
    }
    const node = findNode(graph, currentId);
    if (!node) {
      base.error = `引用的节点 ${currentId} 不存在（存在悬空连线）`;
      return base;
    }

    if (visited.has(node.id)) {
      base.error = `检测到环路：节点「${node.title}」被重复访问`;
      return base;
    }
    visited.add(node.id);
    visitNode(node.id);

    if (node.type === 'condition') {
      pushStep({ nodeId: node.id, kind: 'enter', detail: `进入条件节点「${node.title}」` });
      const branchId = matchBranch(node, sample.data);
      if (branchId !== null) {
        const branch = node.branches.find((item) => item.id === branchId);
        if (!branch || branch.target === null) {
          base.error = `条件节点「${node.title}」的命中分支未连接目标节点`;
          return base;
        }
        pushStep({
          nodeId: node.id,
          kind: 'branch',
          branchId,
          detail: `命中分支「${branch.label}」`
        });
        base.pathEdgeIds.push(EDGE.branch(node.id, branchId));
        currentId = branch.target;
      } else if (node.fallback !== null) {
        pushStep({
          nodeId: node.id,
          kind: 'fallback',
          branchId: null,
          detail: '所有分支均未命中，走默认路径'
        });
        base.pathEdgeIds.push(EDGE.fallback(node.id));
        currentId = node.fallback;
      } else {
        base.error = `条件节点「${node.title}」未命中任何分支且没有默认路径`;
        return base;
      }
      continue;
    }

    if (node.type === 'role') {
      const approver = node.approver.trim() === '' ? '（未分配审批角色）' : node.approver;
      pushStep({
        nodeId: node.id,
        kind: 'role',
        detail: `交由 ${approver} 审批`
      });
      if (node.next === null) {
        base.error = `角色节点「${node.title}」未连接后续节点`;
        return base;
      }
      base.pathEdgeIds.push(EDGE.roleNext(node.id));
      currentId = node.next;
      continue;
    }

    pushStep({ nodeId: node.id, kind: 'end', detail: `到达结果节点「${node.title}」` });
    base.outcomeNodeId = node.id;
    return base;
  }

  base.error = '路径意外终止';
  return base;
}

export function traceAll(graph: Graph, samples: Sample[]): TraceResult[] {
  return samples.map((sample, index) => traceSample(graph, sample, index));
}
