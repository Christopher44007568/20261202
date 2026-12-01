import { findOverlaps, uid } from './conditions';
import { createDefaultGraph } from './defaultGraph';
import {
  addBranch as addBranchToNode,
  createNode,
  deleteNode as removeNode,
  deleteRoleNode,
  findNode,
  findRoleReferences,
  moveBranch
} from './graph';
import { DEFAULT_SAMPLES, emptySampleData } from './samples';
import {
  loadGraph,
  loadSamples,
  saveGraph,
  saveSamples
} from './storage';
import { traceAll } from './trace';
import type {
  Graph,
  GraphNode,
  OverlapWarning,
  RoleReference,
  Sample,
  TraceResult
} from './types';

class DesignerStore {
  graph = $state<Graph>(loadGraph() ?? createDefaultGraph());
  samples = $state<Sample[]>(loadSamples() ?? structuredClone(DEFAULT_SAMPLES));
  selectedNodeId = $state<string | null>(null);
  selectedSampleIndex = $state<number>(0);
  /** 待处理的角色删除（用户必须先选择阻止或重新分配） */
  pendingRoleDelete = $state<{ roleNodeId: string; references: RoleReference[] } | null>(null);

  get selectedNode(): GraphNode | undefined {
    return this.selectedNodeId ? findNode(this.graph, this.selectedNodeId) : undefined;
  }

  get traces(): TraceResult[] {
    return traceAll(this.graph, this.samples);
  }

  get overlaps(): OverlapWarning[] {
    return findOverlaps(this.graph, this.samples);
  }

  get selectedTrace(): TraceResult | undefined {
    return this.traces[this.selectedSampleIndex];
  }

  selectNode(id: string | null): void {
    this.selectedNodeId = id;
  }

  addNode(type: GraphNode['type'], x: number, y: number): void {
    const node = createNode(type, x, y);
    this.graph.nodes.push(node);
    if (this.graph.rootId === null) this.graph.rootId = node.id;
    this.selectedNodeId = node.id;
  }

  updateNodePosition(id: string, x: number, y: number): void {
    const node = findNode(this.graph, id);
    if (node) {
      node.x = x;
      node.y = y;
    }
  }

  reorderBranch(nodeId: string, fromIndex: number, toIndex: number): void {
    const node = findNode(this.graph, nodeId);
    if (node?.type === 'condition') moveBranch(node, fromIndex, toIndex);
  }

  addBranch(nodeId: string): void {
    const node = findNode(this.graph, nodeId);
    if (node?.type === 'condition') addBranchToNode(node);
  }

  setRoot(nodeId: string): void {
    this.graph.rootId = nodeId;
  }

  /** 请求删除角色节点；若仍被引用则进入重新分配流程 */
  requestDeleteNode(nodeId: string): void {
    const node = findNode(this.graph, nodeId);
    if (!node) return;
    if (node.type === 'role') {
      const references = findRoleReferences(this.graph, nodeId);
      if (references.length > 0) {
        this.pendingRoleDelete = { roleNodeId: nodeId, references };
        return;
      }
    }
    removeNode(this.graph, nodeId);
    if (this.selectedNodeId === nodeId) this.selectedNodeId = null;
  }

  /** 重新分配后删除；target 为 null 表示清空所有引用 */
  confirmDeleteRole(reassignTo: string | null): void {
    if (!this.pendingRoleDelete) return;
    const { roleNodeId } = this.pendingRoleDelete;
    deleteRoleNode(this.graph, roleNodeId, reassignTo);
    this.pendingRoleDelete = null;
    if (this.selectedNodeId === roleNodeId) this.selectedNodeId = null;
  }

  cancelDeleteRole(): void {
    this.pendingRoleDelete = null;
  }

  addSample(): void {
    this.samples.push({
      id: uid('s'),
      name: `样例 ${this.samples.length + 1}`,
      data: emptySampleData()
    });
    this.selectedSampleIndex = this.samples.length - 1;
  }

  removeSample(index: number): void {
    this.samples.splice(index, 1);
    if (this.selectedSampleIndex >= this.samples.length) {
      this.selectedSampleIndex = Math.max(0, this.samples.length - 1);
    }
  }

  resetAll(): void {
    this.graph = createDefaultGraph();
    this.samples = structuredClone(DEFAULT_SAMPLES);
    this.selectedNodeId = null;
    this.selectedSampleIndex = 0;
  }

  importGraph(graph: Graph): void {
    this.graph = graph;
    this.selectedNodeId = null;
  }
}

export const store = new DesignerStore();
