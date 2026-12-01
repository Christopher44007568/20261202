// Application state with local persistence. The storage backend is injectable
// so Node tests can exercise the same logic without a browser.
import { EDGE_KINDS, getNode } from './model.js';
import { createSeedState } from './seed.js';

export const STATE_KEY = 'rcg.state.v1';
export const DATASETS_KEY = 'rcg.datasets.v1';

const RESOURCE_KINDS = new Set(['exclusive', 'share']);

export function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class Store extends EventTarget {
  constructor(storage = globalThis.localStorage) {
    super();
    this.storage = storage;
    this.state = this.loadState();
  }

  loadState() {
    try {
      const raw = this.storage.getItem(STATE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (error) {
      console.warn('无法读取本地状态，回退到示例数据：', error);
    }
    return createSeedState();
  }

  persist() {
    this.storage.setItem(STATE_KEY, JSON.stringify(this.state));
    this.dispatchEvent(new CustomEvent('state-change', { detail: this.state }));
  }

  subscribe(callback) {
    const handler = (event) => callback(event.detail);
    this.addEventListener('state-change', handler);
    return () => this.removeEventListener('state-change', handler);
  }

  getState() {
    return this.state;
  }

  resetToSeed() {
    this.state = createSeedState();
    this.persist();
  }

  importState(jsonText) {
    const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      throw new Error('数据格式无效：缺少 nodes 或 edges 数组');
    }
    this.state = {
      version: 1,
      idCounter: parsed.idCounter || { node: parsed.nodes.length, edge: parsed.edges.length },
      nodes: clone(parsed.nodes),
      edges: clone(parsed.edges),
    };
    this.persist();
  }

  exportState() {
    return JSON.stringify(this.state, null, 2);
  }

  nextNodeId(kind) {
    this.state.idCounter.node += 1;
    return `${kind === 'resource' ? 'R' : 'T'}${this.state.idCounter.node}`;
  }

  addNode(kind, position = {}) {
    const id = this.nextNodeId(kind);
    const node = kind === 'resource'
      ? { id, kind, name: `资源 ${id}`, x: position.x ?? 620, y: position.y ?? 200 }
      : {
          id,
          kind,
          name: `任务 ${id}`,
          release: 0,
          duration: 2,
          priority: (this.state.nodes.length + 1) * 10,
          x: position.x ?? 140,
          y: position.y ?? 200,
        };
    this.state.nodes.push(node);
    this.persist();
    return node;
  }

  updateNode(id, patch) {
    const node = getNode(this.state, id);
    if (!node) return;
    Object.assign(node, patch);
    this.persist();
  }

  moveNode(id, x, y) {
    const node = getNode(this.state, id);
    if (!node) return;
    node.x = x;
    node.y = y;
    this.persist();
  }

  removeNode(id) {
    this.state.edges = this.state.edges.filter(
      (edge) => edge.source !== id && edge.target !== id,
    );
    this.state.nodes = this.state.nodes.filter((node) => node.id !== id);
    this.persist();
  }

  validateEdge(sourceId, targetId, kind) {
    if (!EDGE_KINDS.includes(kind)) throw new Error(`未知约束类型：${kind}`);
    const source = getNode(this.state, sourceId);
    const target = getNode(this.state, targetId);
    if (!source || !target) throw new Error('连线的两个端点必须都存在');
    if (source.id === target.id) throw new Error('不能创建自连线');
    const duplicate = this.state.edges.some((edge) => {
      const samePair = (edge.source === sourceId && edge.target === targetId)
        || (edge.source === targetId && edge.target === sourceId);
      return samePair && edge.kind === kind;
    });
    if (duplicate) throw new Error('相同的约束已经存在');
    if (RESOURCE_KINDS.has(kind)) {
      if (source.kind === target.kind) {
        throw new Error('独占/共享约束只能连接任务与资源');
      }
    } else if (source.kind !== 'task' || target.kind !== 'task') {
      throw new Error('互斥约束只能连接两个任务');
    }
  }

  addEdge(sourceId, targetId, kind) {
    this.validateEdge(sourceId, targetId, kind);
    let normalizedSource = sourceId;
    let normalizedTarget = targetId;
    if (RESOURCE_KINDS.has(kind)) {
      const sourceNode = getNode(this.state, sourceId);
      if (sourceNode.kind === 'resource') {
        normalizedSource = targetId;
        normalizedTarget = sourceId;
      }
    } else {
      [normalizedSource, normalizedTarget] = [sourceId, targetId].sort();
    }
    this.state.idCounter.edge += 1;
    const edge = {
      id: `E${this.state.idCounter.edge}`,
      source: normalizedSource,
      target: normalizedTarget,
      kind,
    };
    this.state.edges.push(edge);
    this.persist();
    return edge;
  }

  updateEdge(id, patch) {
    const edge = this.state.edges.find((item) => item.id === id);
    if (!edge) return;
    if (patch.kind && patch.kind !== edge.kind) {
      this.validateEdge(edge.source, edge.target, patch.kind);
    }
    Object.assign(edge, patch);
    this.persist();
  }

  removeEdge(id) {
    this.state.edges = this.state.edges.filter((edge) => edge.id !== id);
    this.persist();
  }

  // --- Test datasets, also kept in local storage ---
  listTestDatasets() {
    try {
      const raw = this.storage.getItem(DATASETS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  saveTestDataset(name) {
    const datasets = this.listTestDatasets();
    datasets[name] = { savedAt: new Date().toISOString(), state: clone(this.state) };
    this.storage.setItem(DATASETS_KEY, JSON.stringify(datasets));
  }

  loadTestDataset(name) {
    const datasets = this.listTestDatasets();
    if (!datasets[name]) throw new Error(`测试数据 “${name}” 不存在`);
    this.importState(datasets[name].state);
  }

  deleteTestDataset(name) {
    const datasets = this.listTestDatasets();
    delete datasets[name];
    this.storage.setItem(DATASETS_KEY, JSON.stringify(datasets));
  }
}
