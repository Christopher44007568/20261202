import {
  branchIncomingRefs,
  createBranch,
  createCondition,
  createField,
  createLeaf
} from './model.js';
import { buildSampleModel, sampleInput } from './sample.js';
import { canDeleteField, validateModel } from './validation.js';
import { tracePath } from './tracer.js';
import { computeLayout } from './layout.js';

const STORAGE_KEY = 'decision-path-studio:v1';

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.model || !parsed.model.nodes) return null;
    return parsed;
  } catch {
    return null;
  }
}

export class StudioState {
  model = $state(buildSampleModel());
  sampleInput = $state({ ...sampleInput });
  selectedId = $state(this.model.rootId);
  toasts = $state([]);
  filter = $state('all');
  savedAt = $state(null);

  constructor() {
    const persisted = loadPersisted();
    if (persisted) {
      this.model = persisted.model;
      this.sampleInput = persisted.sampleInput ?? { ...sampleInput };
      this.selectedId = this.model.rootId;
    }
    $effect.root(() => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ model: this.model, sampleInput: this.sampleInput })
      );
      this.savedAt = new Date();
    });
  }

  validation = $derived(validateModel(this.model));
  trace = $derived(tracePath(this.model, this.sampleInput));
  layout = $derived(computeLayout(this.model));
  selectedNode = $derived(this.model.nodes[this.selectedId] ?? null);

  toast(message, tone = 'success') {
    const id = `${Date.now()}-${Math.random()}`;
    this.toasts = [...this.toasts, { id, message, tone }];
    setTimeout(() => {
      this.toasts = this.toasts.filter((item) => item.id !== id);
    }, 2600);
  }

  select(id) {
    this.selectedId = id;
  }

  addField() {
    const field = createField(`新字段 ${this.model.fields.length + 1}`, ['取值一', '取值二']);
    this.model.fields.push(field);
    this.selectedId = field.id;
    this.toast('字段已添加，可在字段卡片中编辑取值。');
  }

  renameField(id, name) {
    const field = this.model.fields.find((item) => item.id === id);
    if (field) field.name = name;
  }

  setFieldValues(id, values) {
    const field = this.model.fields.find((item) => item.id === id);
    if (field) field.values = values;
  }

  deleteField(id) {
    const decision = canDeleteField(this.model, id);
    if (!decision.ok) {
      this.toast(decision.reason, 'error');
      return false;
    }
    this.model.fields = this.model.fields.filter((field) => field.id !== id);
    if (this.selectedId === id) this.selectedId = this.model.rootId;
    this.toast('字段已删除。');
    return true;
  }

  addCondition() {
    const firstField = this.model.fields[0];
    const node = createCondition(`条件节点 ${Object.keys(this.model.nodes).length + 1}`, firstField?.id ?? null, [
      createBranch('新分支', firstField?.values.slice(0, 1) ?? [], null)
    ], null);
    this.model.nodes[node.id] = node;
    if (!this.model.rootId) this.model.rootId = node.id;
    this.selectedId = node.id;
    this.toast('条件节点已创建，可在右侧设置判断字段与分支。');
  }

  addLeaf() {
    const node = createLeaf(
      `叶子结果 ${Object.keys(this.model.nodes).length + 1}`,
      '请填写该路径终点的动作说明。',
      []
    );
    this.model.nodes[node.id] = node;
    if (!this.model.rootId) this.model.rootId = node.id;
    this.selectedId = node.id;
    this.toast('叶子结果已创建，可将它挂到任意分支流向上。');
  }

  updateNode(id, patch) {
    const node = this.model.nodes[id];
    if (!node) return;
    Object.assign(node, patch);
  }

  updateLeaf(id, patch) {
    this.updateNode(id, patch);
  }

  addBranch(nodeId) {
    const node = this.model.nodes[nodeId];
    if (node?.type !== 'condition') return;
    node.branches.push(createBranch(`新分支 ${node.branches.length + 1}`, [], null));
    this.toast('分支已追加到最低优先级。');
  }

  updateBranch(nodeId, branchIdRef, patch) {
    const node = this.model.nodes[nodeId];
    const branch = node?.branches.find((item) => item.id === branchIdRef);
    if (branch) Object.assign(branch, patch);
  }

  moveBranch(nodeId, branchIdRef, direction) {
    const node = this.model.nodes[nodeId];
    if (!node) return;
    const index = node.branches.findIndex((item) => item.id === branchIdRef);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= node.branches.length) return;
    const [item] = node.branches.splice(index, 1);
    node.branches.splice(target, 0, item);
    this.toast('优先级顺序已更新，样例路径已重新计算。');
  }

  removeBranch(nodeId, branchIdRef) {
    const node = this.model.nodes[nodeId];
    if (!node) return;
    node.branches = node.branches.filter((item) => item.id !== branchIdRef);
  }

  setDefaultChild(nodeId, childId) {
    const node = this.model.nodes[nodeId];
    if (node) node.defaultChildId = childId || null;
  }

  deleteNode(id) {
    if (id === this.model.rootId) {
      this.toast('根节点不能直接删除，请先让其他节点成为根。', 'error');
      return;
    }
    const refs = branchIncomingRefs(this.model, id);
    refs.forEach((ref) => {
      if (ref.kind === 'default') ref.node.defaultChildId = null;
      else ref.branch.childId = null;
    });
    const collect = [id];
    const seen = new Set();
    while (collect.length) {
      const current = collect.pop();
      if (seen.has(current)) continue;
      seen.add(current);
      const node = this.model.nodes[current];
      if (node?.type === 'condition') {
        node.branches.forEach((branch) => branch.childId && collect.push(branch.childId));
        if (node.defaultChildId) collect.push(node.defaultChildId);
      }
    }
    seen.forEach((nodeId) => delete this.model.nodes[nodeId]);
    if (seen.has(this.selectedId)) this.selectedId = this.model.rootId;
    this.toast(`已删除节点及其 ${seen.size - 1} 个独占下游节点。`);
  }

  setSampleValue(fieldIdRef, value) {
    this.sampleInput = { ...this.sampleInput, [fieldIdRef]: value };
  }

  cycleSample() {
    const presets = [
      { f1: '金卡', f2: '华北', f3: 'App', f4: 'iOS' },
      { f1: '银卡', f2: '华东', f3: '小程序', f4: 'Android' },
      { f1: '普通', f2: '海外', f3: '线下', f4: 'iOS' },
      { f1: '黑钻', f2: '华南', f3: 'App', f4: 'Android' }
    ];
    const index = presets.findIndex(
      (preset) => JSON.stringify(preset) === JSON.stringify(this.sampleInput)
    );
    this.sampleInput = { ...presets[(index + 1) % presets.length] };
    this.toast('已切换样例输入，路径追踪即时刷新。');
  }

  exportJson() {
    const payload = JSON.stringify(
      { model: this.model, sampleInput: this.sampleInput, exportedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'decision-path.json';
    anchor.click();
    URL.revokeObjectURL(url);
    this.toast('JSON 已在本地导出，数据未离开浏览器。');
  }

  resetAll() {
    this.model = buildSampleModel();
    this.sampleInput = { ...sampleInput };
    this.selectedId = this.model.rootId;
    localStorage.removeItem(STORAGE_KEY);
    this.toast('已重置为会员权益路由示例。');
  }
}

export const studio = new StudioState();
