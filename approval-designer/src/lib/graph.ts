import { uid } from './conditions';
import type {
  Branch,
  ConditionNode,
  Graph,
  GraphNode,
  OutcomeKind,
  OutcomeNode,
  RoleNode,
  RoleReference
} from './types';

export function createNode(type: GraphNode['type'], x: number, y: number): GraphNode {
  if (type === 'condition') {
    const node: ConditionNode = {
      id: uid('cond'),
      type,
      title: '条件节点',
      x,
      y,
      fallback: null,
      branches: [
        {
          id: uid('br'),
          label: '分支 1',
          conditions: [{ id: uid('c'), field: 'amount', operator: 'gt', value: 1000 }],
          target: null
        }
      ]
    };
    return node;
  }
  if (type === 'role') {
    const node: RoleNode = {
      id: uid('role'),
      type,
      title: '审批角色',
      x,
      y,
      approver: '',
      next: null
    };
    return node;
  }
  const node: OutcomeNode = {
    id: uid('out'),
    type,
    title: '审批结果',
    x,
    y,
    kind: 'approved',
    note: ''
  };
  return node;
}

export function findNode(graph: Graph, id: string): GraphNode | undefined {
  return graph.nodes.find((node) => node.id === id);
}

/** 找出指向某角色节点的所有引用（分支 / fallback / 角色 next） */
export function findRoleReferences(graph: Graph, roleNodeId: string): RoleReference[] {
  const references: RoleReference[] = [];
  for (const node of graph.nodes) {
    if (node.type === 'condition') {
      for (const branch of node.branches) {
        if (branch.target === roleNodeId) {
          references.push({
            roleNodeId,
            fromNodeId: node.id,
            fromLabel: `「${node.title}」的分支「${branch.label}」`
          });
        }
      }
      if (node.fallback === roleNodeId) {
        references.push({
          roleNodeId,
          fromNodeId: node.id,
          fromLabel: `「${node.title}」的默认路径`
        });
      }
    } else if (node.type === 'role' && node.next === roleNodeId) {
      references.push({
        roleNodeId,
        fromNodeId: node.id,
        fromLabel: `角色「${node.title}」的后续连线`
      });
    }
  }
  return references;
}

/** 角色节点是否仍被任何分支/连线引用 */
export function isRoleReferenced(graph: Graph, roleNodeId: string): boolean {
  return findRoleReferences(graph, roleNodeId).length > 0;
}

/**
 * 删除角色节点。
 * - 仍被引用且未提供 reassignTo 时抛出错误（阻止删除）。
 * - 提供 reassignTo（可为其他节点 id 或 null）时，先把所有引用改指向它，再删除。
 *   reassignTo 为 null 表示清空引用，相关连线变为未连接。
 */
export function deleteRoleNode(
  graph: Graph,
  roleNodeId: string,
  reassignTo?: string | null
): RoleReference[] {
  const references = findRoleReferences(graph, roleNodeId);
  if (references.length > 0 && reassignTo === undefined) {
    throw new Error(`ROLE_REFERENCED:${references.length}`);
  }

  if (references.length > 0) {
    const target = reassignTo === undefined ? null : reassignTo;
    for (const node of graph.nodes) {
      if (node.type === 'condition') {
        for (const branch of node.branches) {
          if (branch.target === roleNodeId) branch.target = target;
        }
        if (node.fallback === roleNodeId) node.fallback = target;
      } else if (node.type === 'role' && node.next === roleNodeId) {
        node.next = target;
      }
    }
  }

  graph.nodes = graph.nodes.filter((node) => node.id !== roleNodeId);
  if (graph.rootId === roleNodeId) {
    graph.rootId = graph.nodes[0]?.id ?? null;
  }
  return references;
}

/** 删除非角色节点，并清理所有指向它的连线 */
export function deleteNode(graph: Graph, nodeId: string): void {
  const node = findNode(graph, nodeId);
  if (!node) return;
  if (node.type === 'role') {
    deleteRoleNode(graph, nodeId, null);
    return;
  }
  for (const other of graph.nodes) {
    if (other.type === 'condition') {
      for (const branch of other.branches) {
        if (branch.target === nodeId) branch.target = null;
      }
      if (other.fallback === nodeId) other.fallback = null;
    } else if (other.type === 'role' && other.next === nodeId) {
      other.next = null;
    }
  }
  graph.nodes = graph.nodes.filter((item) => item.id !== nodeId);
  if (graph.rootId === nodeId) graph.rootId = graph.nodes[0]?.id ?? null;
}

/** 调整条件节点内分支顺序（互斥分支的先后决定谁优先命中） */
export function moveBranch(node: ConditionNode, fromIndex: number, toIndex: number): void {
  if (fromIndex === toIndex) return;
  const [branch] = node.branches.splice(fromIndex, 1);
  node.branches.splice(toIndex, 0, branch);
}

export function addBranch(node: ConditionNode): Branch {
  const branch: Branch = {
    id: uid('br'),
    label: `分支 ${node.branches.length + 1}`,
    conditions: [{ id: uid('c'), field: 'amount', operator: 'gt', value: 0 }],
    target: null
  };
  node.branches.push(branch);
  return branch;
}

export const OUTCOME_LABELS: Record<OutcomeKind, string> = {
  approved: '通过',
  rejected: '驳回',
  escalated: '升级'
};

export function cloneGraph(graph: Graph): Graph {
  return structuredClone(graph);
}
