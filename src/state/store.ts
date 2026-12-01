import { findToolConflicts } from '../model/conflicts';
import { assertEdgesIntact, wouldCreateCycle } from '../model/graph';
import { groupNodes, ungroup } from '../model/groups';
import { buildSequencePreview } from '../model/sequence';
import { createSampleState } from '../model/sample';
import type {
  DependencyEdge,
  EditorState,
  PartNode,
  SequencePreview,
  ToolConflict,
} from '../model/types';

const STORAGE_KEY = 'assembly-sequence-editor:v1';

let seq = 0;

export function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}-${seq}`;
}

export interface StoreSnapshot {
  state: EditorState;
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  preview: SequencePreview;
  conflicts: ToolConflict[];
  connectingFromId: string | null;
}

type Listener = (snapshot: StoreSnapshot) => void;

export class AssemblyStore {
  state: EditorState = createSampleState();
  selectedNodeIds: string[] = [];
  selectedEdgeId: string | null = null;
  connectingFromId: string | null = null;
  private readonly listeners = new Set<Listener>();

  constructor() {
    this.load();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    assertEdgesIntact(this.state);
    this.save();
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  snapshot(): StoreSnapshot {
    return {
      state: this.state,
      selectedNodeIds: this.selectedNodeIds,
      selectedEdgeId: this.selectedEdgeId,
      preview: buildSequencePreview(this.state),
      conflicts: findToolConflicts(this.state),
      connectingFromId: this.connectingFromId,
    };
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as EditorState;
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges) && Array.isArray(parsed.groups)) {
        assertEdgesIntact(parsed);
        this.state = parsed;
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  private save(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  resetSample(): void {
    this.state = createSampleState();
    this.selectedNodeIds = [];
    this.selectedEdgeId = null;
    this.connectingFromId = null;
    this.emit();
  }

  clearAll(): void {
    this.state = { nodes: [], edges: [], groups: [] };
    this.selectedNodeIds = [];
    this.selectedEdgeId = null;
    this.connectingFromId = null;
    this.emit();
  }

  addNode(partial?: Partial<PartNode>): void {
    const index = this.state.nodes.length + 1;
    const node: PartNode = {
      id: nextId('n-'),
      label: partial?.label ?? `P-${String(index).padStart(3, '0')}`,
      name: partial?.name ?? '',
      x: partial?.x ?? 120 + (index % 5) * 40,
      y: partial?.y ?? 120 + (index % 4) * 40,
      direction: partial?.direction ?? 'top',
      tool: partial?.tool ?? '',
      groupId: partial?.groupId ?? null,
    };
    this.state = { ...this.state, nodes: [...this.state.nodes, node] };
    this.selectedNodeIds = [node.id];
    this.selectedEdgeId = null;
    this.emit();
  }

  updateNode(nodeId: string, patch: Partial<Omit<PartNode, 'id' | 'groupId'>>): void {
    this.state = {
      ...this.state,
      nodes: this.state.nodes.map((node) => (node.id === nodeId ? { ...node, ...patch } : node)),
    };
    this.emit();
  }

  moveNode(nodeId: string, x: number, y: number): void {
    this.state = {
      ...this.state,
      nodes: this.state.nodes.map((node) =>
        node.id === nodeId ? { ...node, x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) } : node,
      ),
    };
    this.emit();
  }

  /** 删除零件时同步删除其全部关联依赖边，保证不存在悬空边 */
  deleteNodes(nodeIds: string[]): void {
    const removing = new Set(nodeIds);
    const remainingNodes = this.state.nodes.filter((node) => !removing.has(node.id));
    const liveGroupIds = new Set(
      remainingNodes.filter((node) => node.groupId).map((node) => node.groupId as string),
    );
    this.state = {
      groups: this.state.groups.filter((group) => liveGroupIds.has(group.id)),
      nodes: remainingNodes,
      edges: this.state.edges.filter((edge) => !removing.has(edge.from) && !removing.has(edge.to)),
    };
    this.selectedNodeIds = this.selectedNodeIds.filter((id) => !removing.has(id));
    this.emit();
  }

  addEdge(from: string, to: string): { ok: boolean; reason?: string } {
    if (from === to) return { ok: false, reason: '不能连接到零件自身' };
    if (wouldCreateCycle(this.state.edges, from, to)) {
      return { ok: false, reason: '该连线会形成循环依赖或已存在' };
    }
    const edge: DependencyEdge = { id: nextId('e-'), from, to };
    this.state = { ...this.state, edges: [...this.state.edges, edge] };
    this.connectingFromId = null;
    this.emit();
    return { ok: true };
  }

  deleteEdge(edgeId: string): void {
    this.state = { ...this.state, edges: this.state.edges.filter((edge) => edge.id !== edgeId) };
    if (this.selectedEdgeId === edgeId) this.selectedEdgeId = null;
    this.emit();
  }

  groupSelected(name: string): { ok: boolean; reason?: string } {
    try {
      const memberIds = [...this.selectedNodeIds];
      this.state = groupNodes(this.state, this.selectedNodeIds, name);
      this.selectedNodeIds = memberIds;
      this.emit();
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : '分组失败' };
    }
  }

  ungroup(groupId: string): void {
    this.state = ungroup(this.state, groupId);
    this.emit();
  }

  setSelection(nodeIds: string[], edgeId: string | null = null): void {
    this.selectedNodeIds = nodeIds;
    this.selectedEdgeId = edgeId;
    this.emit();
  }

  toggleNodeSelection(nodeId: string, additive: boolean): void {
    if (additive) {
      this.selectedNodeIds = this.selectedNodeIds.includes(nodeId)
        ? this.selectedNodeIds.filter((id) => id !== nodeId)
        : [...this.selectedNodeIds, nodeId];
    } else {
      this.selectedNodeIds = [nodeId];
    }
    this.selectedEdgeId = null;
    this.emit();
  }

  startConnecting(nodeId: string): void {
    this.connectingFromId = this.connectingFromId === nodeId ? null : nodeId;
    this.emit();
  }

  cancelConnecting(): void {
    if (this.connectingFromId) {
      this.connectingFromId = null;
      this.emit();
    }
  }

}
