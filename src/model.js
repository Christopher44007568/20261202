import { SAMPLE_DATA } from './sample-data.js';
import {
  diagnoseBreak,
  findPaths,
  analyzeEdgeUsage,
  pathKey
} from './engine.js';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function slugify(raw) {
  const slug = String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug;
}

function uniqueId(base, existingIds) {
  if (!existingIds.has(base)) return base;
  let counter = 2;
  while (existingIds.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

function createInitialState(data) {
  const source = data || SAMPLE_DATA;
  return {
    versions: clone(source.versions || []),
    scripts: clone(source.scripts || []),
    mainLine: clone(source.mainLine || (source.versions || []).map((v) => v.id)),
    selected: null,
    highlight: null,
    planner: {
      startId: 'v1',
      targetId: 'v30',
      chosenKey: null,
      saved: [],
      banner: null
    },
    activity: [],
    counters: { version: 0, script: 0, plan: 0, activity: 0 },
    undoStack: []
  };
}

export class MigrationModel {
  constructor(data) {
    this.state = createInitialState(data);
    this.listeners = new Set();
    this.toastListeners = new Set();
    this.selectionListeners = new Set();
    this.deleteListeners = new Set();
    this.log('info', '已载入本地迁移样例，共 ' + this.state.versions.length + ' 个版本、' + this.state.scripts.length + ' 条脚本');
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onToast(fn) {
    this.toastListeners.add(fn);
    return () => this.toastListeners.delete(fn);
  }

  onSelection(fn) {
    this.selectionListeners.add(fn);
    return () => this.selectionListeners.delete(fn);
  }

  onDeleteScript(fn) {
    this.deleteListeners.add(fn);
    return () => this.deleteListeners.delete(fn);
  }

  emitChange() {
    for (const fn of this.listeners) fn(this.state);
  }

  toast(text, tone = 'info', action = null) {
    for (const fn of this.toastListeners) fn({ text, tone, action });
  }

  log(kind, text) {
    this.state.activity.unshift({ id: `a${++this.state.counters.activity}`, at: Date.now(), kind, text });
    this.state.activity = this.state.activity.slice(0, 40);
  }

  getVersion(id) {
    return this.state.versions.find((version) => version.id === id) || null;
  }

  getScript(id) {
    return this.state.scripts.find((script) => script.id === id) || null;
  }

  labelOf(id) {
    return this.getVersion(id)?.label || id;
  }

  // 当前规划的实时推导结果（每次渲染都重新计算，保证删除后立即生效）。
  getPlan() {
    const { startId, targetId } = this.state.planner;
    const diag = diagnoseBreak(this.state.versions, this.state.scripts, this.state.mainLine, startId, targetId);
    let paths = [];
    let truncated = false;
    if (diag.reachable) {
      const found = findPaths(this.currentDirectionalScripts(diag.direction), startId, targetId, { maxPaths: 32 });
      paths = found.paths;
      truncated = found.truncated;
    }
    return { startId, targetId, direction: diag.direction, paths, truncated, diag };
  }

  currentDirectionalScripts(direction) {
    if (direction === 'rollback') {
      const rank = new Map(this.state.versions.map((v, i) => [v.id, Number.isFinite(Number(v.seq)) ? Number(v.seq) : 1000 + i]));
      return this.state.scripts.filter((e) => (rank.get(e.to) ?? 0) < (rank.get(e.from) ?? 0));
    }
    if (direction === 'upgrade') {
      const rank = new Map(this.state.versions.map((v, i) => [v.id, Number.isFinite(Number(v.seq)) ? Number(v.seq) : 1000 + i]));
      return this.state.scripts.filter((e) => (rank.get(e.to) ?? 0) > (rank.get(e.from) ?? 0));
    }
    return this.state.scripts.slice();
  }

  select(selection) {
    this.state.selected = selection;
    for (const fn of this.selectionListeners) fn(selection);
    this.emitChange();
  }

  setPlanner(patch) {
    Object.assign(this.state.planner, patch);
    if (patch.startId !== undefined || patch.targetId !== undefined) {
      this.state.planner.chosenKey = null;
      this.state.planner.banner = null;
      this.state.highlight = null;
    }
    this.emitChange();
  }

  choosePath(path) {
    this.state.planner.chosenKey = path.key;
    this.state.highlight = {
      edgeIds: path.edgeIds.slice(),
      nodeIds: path.nodeIds.slice(),
      title: `${this.labelOf(path.nodeIds[0])} → ${this.labelOf(path.nodeIds[path.nodeIds.length - 1])}`
    };
    this.emitChange();
  }

  highlightGroup({ edgeIds, nodeIds, title }) {
    this.state.highlight = { edgeIds: edgeIds.slice(), nodeIds: nodeIds.slice(), title };
    this.emitChange();
  }

  clearHighlight() {
    this.state.highlight = null;
    this.emitChange();
  }

  addVersion({ label, seq, note }) {
    const trimmed = String(label || '').trim();
    if (!trimmed) return { ok: false, error: '请填写版本号，例如 v4.0.0' };
    if (this.state.versions.some((v) => v.label === trimmed)) {
      return { ok: false, error: `版本标签「${trimmed}」已存在` };
    }
    const versionIds = new Set(this.state.versions.map((version) => version.id));
    const slug = slugify(trimmed);
    const id = uniqueId(slug && !/^\d/.test(slug) ? slug : `v-${slug || ++this.state.counters.version}`, versionIds);
    const numericSeq = Number(seq);
    const maxSeq = Math.max(0, ...this.state.versions.map((v) => Number.isFinite(Number(v.seq)) ? Number(v.seq) : 0));
    const version = {
      id,
      label: trimmed,
      seq: Number.isFinite(numericSeq) && String(seq).trim() !== '' ? numericSeq : maxSeq + 10,
      note: String(note || '').trim()
    };
    this.state.versions.push(version);
    this.state.mainLine.push(id);
    this.log('add-version', `新增版本 ${trimmed}（${id}），已追加到发布主线末端`);
    this.emitChange();
    this.toast(`已新增版本「${trimmed}」，主线末尾出现新的缺失脚本段`);
    return { ok: true, version };
  }

  addScript({ name, from, to, kind, note }) {
    const trimmedName = String(name || '').trim();
    if (!trimmedName) return { ok: false, error: '请填写脚本名称，例如 005_migrate_v4.sql' };
    if (!this.getVersion(from)) return { ok: false, error: '请选择有效的源版本' };
    if (!this.getVersion(to)) return { ok: false, error: '请选择有效的目标版本' };
    if (from === to) return { ok: false, error: '脚本的源版本与目标版本不能相同' };
    if (!['upgrade', 'rollback'].includes(kind)) return { ok: false, error: '请选择脚本类型（升级/回滚）' };
    if (this.state.scripts.some((e) => e.name === trimmedName)) {
      return { ok: false, error: `脚本名称「${trimmedName}」已存在` };
    }
    const scriptIds = new Set(this.state.scripts.map((script) => script.id));
    const scriptSlug = slugify(trimmedName);
    const id = uniqueId(scriptSlug ? `s-${scriptSlug}` : `s-${++this.state.counters.script}`, scriptIds);
    const script = { id, name: trimmedName, from, to, kind, note: String(note || '').trim() };
    this.state.scripts.push(script);
    this.log('add-script', `新增${kind === 'upgrade' ? '升级' : '回滚'}脚本 ${trimmedName}：${this.labelOf(from)} → ${this.labelOf(to)}`);
    this.revalidateSavedPlans();
    this.emitChange();
    this.toast(`脚本「${trimmedName}」已加入状态图`);
    return { ok: true, script };
  }

  // 删除脚本：所有依赖该边的当前路径与已保存计划立即失效。
  deleteScript(edgeId) {
    const index = this.state.scripts.findIndex((e) => e.id === edgeId);
    if (index === -1) return { ok: false, error: '脚本不存在或已被删除' };
    const edge = this.state.scripts[index];

    const beforePlan = this.getPlan();
    const currentAffected = beforePlan.paths.filter((path) => path.edgeIds.includes(edgeId));
    const usage = this.state.versions.length <= 40 ? analyzeEdgeUsage(this.state.versions, this.state.scripts, edgeId) : { pathCount: 0, pairs: [] };

    this.state.scripts.splice(index, 1);
    this.state.undoStack.push({ edge: clone(edge), index });
    if (this.state.undoStack.length > 20) this.state.undoStack.shift();

    const invalidatedSaved = this.revalidateSavedPlans();
    for (const plan of invalidatedSaved) {
      if (plan.status === 'invalid' && plan.missingEdgeIds.includes(edgeId)) {
        plan.missingNames = { ...(plan.missingNames || {}), [edgeId]: edge.name };
      }
    }

    const chosenAffected = this.state.planner.chosenKey
      ? currentAffected.some((path) => path.key === this.state.planner.chosenKey)
      : false;
    if (chosenAffected) {
      this.state.planner.chosenKey = null;
      this.state.highlight = null;
    }
    if (this.state.selected?.kind === 'edge' && this.state.selected.id === edgeId) {
      this.state.selected = null;
    }

    const affectedSavedCount = invalidatedSaved.filter((plan) => plan.status === 'invalid').length;
    const text = `脚本「${edge.name}」已删除：当前规划 ${currentAffected.length} 条路径失效，` +
      `已保存计划 ${affectedSavedCount} 条标记失效；全图共 ${usage.pathCount} 条路径依赖该边，已即时重算。`;
    this.state.planner.banner = {
      id: `banner-${Date.now()}`,
      tone: 'danger',
      title: '依赖该脚本的路径已立即失效',
      text,
      edgeId,
      undoable: true
    };
    this.log('delete-script', `删除脚本 ${edge.name}（${this.labelOf(edge.from)}→${this.labelOf(edge.to)}），影响路径 ${usage.pathCount} 条`);
    this.emitChange();
    for (const fn of this.deleteListeners) fn({ edgeId, edgeName: edge.name, usagePathCount: usage.pathCount });
    this.toast(`脚本「${edge.name}」已删除，相关路径已失效`, 'danger', { label: '撤销删除', action: 'undo-delete' });
    return { ok: true, edge, currentAffectedCount: currentAffected.length, usagePathCount: usage.pathCount, invalidatedSaved };
  }

  undoDeleteScript() {
    const entry = this.state.undoStack.pop();
    if (!entry) {
      this.toast('没有可撤销的删除操作', 'info');
      return { ok: false };
    }
    const index = Math.min(entry.index, this.state.scripts.length);
    this.state.scripts.splice(index, 0, entry.edge);
    this.revalidateSavedPlans();
    this.state.planner.banner = null;
    this.log('undo-script', `撤销删除，恢复脚本 ${entry.edge.name}`);
    this.emitChange();
    this.toast(`已恢复脚本「${entry.edge.name}」，路径重新可用`);
    return { ok: true };
  }

  dismissBanner() {
    this.state.planner.banner = null;
    this.emitChange();
  }

  deleteVersion(versionId) {
    const version = this.getVersion(versionId);
    if (!version) return { ok: false, error: '版本不存在' };
    const removedEdges = this.state.scripts.filter((e) => e.from === versionId || e.to === versionId);
    this.state.versions = this.state.versions.filter((v) => v.id !== versionId);
    this.state.scripts = this.state.scripts.filter((e) => e.from !== versionId && e.to !== versionId);
    this.state.mainLine = this.state.mainLine.filter((id) => id !== versionId);
    for (const edge of removedEdges) this.state.undoStack.push({ edge: clone(edge), index: -1 });
    const plansAfterVersionDelete = this.revalidateSavedPlans();
    const removedNameById = new Map(removedEdges.map((edge) => [edge.id, edge.name]));
    for (const plan of plansAfterVersionDelete) {
      if (plan.status === 'invalid') {
        plan.missingNames = { ...(plan.missingNames || {}) };
        for (const missingId of plan.missingEdgeIds) {
          if (removedNameById.has(missingId)) plan.missingNames[missingId] = removedNameById.get(missingId);
        }
      }
    }
    if (this.state.selected?.kind === 'node' && this.state.selected.id === versionId) this.state.selected = null;
    if (this.state.planner.startId === versionId || this.state.planner.targetId === versionId) {
      const fallback = this.state.versions[0];
      this.state.planner.startId = fallback?.id || '';
      this.state.planner.targetId = this.state.versions[this.state.versions.length - 1]?.id || '';
      this.state.planner.chosenKey = null;
      this.state.highlight = null;
    }
    this.log('delete-version', `删除版本 ${version.label} 及其 ${removedEdges.length} 条关联脚本`);
    this.emitChange();
    this.toast(`版本「${version.label}」及关联脚本已删除，相关路径已重算`, 'danger');
    return { ok: true, removedEdges };
  }

  saveCurrentPlan(name) {
    const plan = this.getPlan();
    const path = plan.paths.find((p) => p.key === this.state.planner.chosenKey) || plan.paths[0];
    if (!path) return { ok: false, error: '当前没有可保存的有效路径' };
    const planName = String(name || '').trim() ||
      `迁移计划 ${this.labelOf(plan.startId)} → ${this.labelOf(plan.targetId)}（${path.length} 步）`;
    const saved = {
      id: `p${Date.now().toString(36)}${++this.state.counters.plan}`,
      name: planName,
      startId: plan.startId,
      targetId: plan.targetId,
      edgeIds: path.edgeIds.slice(),
      nodeIds: path.nodeIds.slice(),
      createdAt: Date.now(),
      status: 'active',
      missingEdgeIds: []
    };
    this.state.planner.saved.unshift(saved);
    this.log('save-plan', `保存计划「${planName}」，含 ${path.length} 条脚本`);
    this.emitChange();
    this.toast(`计划「${planName}」已保存`);
    return { ok: true, plan: saved };
  }

  removeSavedPlan(planId) {
    this.state.planner.saved = this.state.planner.saved.filter((p) => p.id !== planId);
    this.emitChange();
  }

  // 依据脚本是否仍存在且首尾相接，重算已保存计划的有效性。
  revalidateSavedPlans() {
    const result = [];
    for (const plan of this.state.planner.saved) {
      const missingEdgeIds = plan.edgeIds.filter((id) => !this.getScript(id));
      let contiguous = missingEdgeIds.length === 0;
      if (contiguous && plan.edgeIds.length > 0) {
        const first = this.getScript(plan.edgeIds[0]);
        if (first?.from !== plan.startId) contiguous = false;
        for (let i = 1; i < plan.edgeIds.length && contiguous; i += 1) {
          const prev = this.getScript(plan.edgeIds[i - 1]);
          const current = this.getScript(plan.edgeIds[i]);
          if (!prev || !current || prev.to !== current.from) contiguous = false;
        }
        const last = this.getScript(plan.edgeIds[plan.edgeIds.length - 1]);
        if (last?.to !== plan.targetId) contiguous = false;
      }
      const wasInvalid = plan.status === 'invalid';
      plan.missingEdgeIds = missingEdgeIds;
      plan.status = contiguous ? 'active' : 'invalid';
      if (wasInvalid && plan.status === 'active') {
        this.log('plan-restored', `计划「${plan.name}」依赖脚本恢复，重新变为有效`);
      }
      result.push(plan);
    }
    return result;
  }

  restoreSavedPlan(planId) {
    const plan = this.state.planner.saved.find((p) => p.id === planId);
    if (!plan) return { ok: false };
    if (plan.status === 'invalid') {
      this.toast('该计划依赖的脚本已缺失，请重新规划路径', 'danger');
      this.setPlanner({ startId: plan.startId, targetId: plan.targetId });
      return { ok: false, invalid: true };
    }
    this.setPlanner({ startId: plan.startId, targetId: plan.targetId });
    const fresh = this.getPlan();
    const path = fresh.paths.find((p) => pathKey(p.edgeIds) === pathKey(plan.edgeIds));
    if (path) this.choosePath(path);
    return { ok: true };
  }

  resetSample() {
    this.state = createInitialState(SAMPLE_DATA);
    this.log('reset', '已重置为内置电商库迁移样例');
    this.emitChange();
    this.toast('已重置为初始样例数据');
  }

  loadSnapshot(data) {
    const errors = validateSnapshot(data);
    if (errors.length) return { ok: false, error: errors.join('；') };
    this.state = createInitialState({
      versions: data.versions,
      scripts: data.scripts,
      mainLine: data.mainLine
    });
    this.state.planner.startId = data.versions[0].id;
    this.state.planner.targetId = data.versions[data.versions.length - 1].id;
    this.log('import', `导入快照：${data.versions.length} 版本 / ${data.scripts.length} 脚本`);
    this.emitChange();
    this.toast('快照导入成功，全部分析已重算');
    return { ok: true };
  }

  exportSnapshot() {
    return {
      app: 'version-migration-graph',
      version: 1,
      exportedAt: new Date().toISOString(),
      mainLine: clone(this.state.mainLine),
      versions: clone(this.state.versions),
      scripts: clone(this.state.scripts)
    };
  }
}

export function validateSnapshot(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return ['快照不是有效的 JSON 对象'];
  if (!Array.isArray(data.versions) || data.versions.length === 0) errors.push('versions 必须是非空数组');
  if (!Array.isArray(data.scripts)) errors.push('scripts 必须是数组');
  if (errors.length) return errors;
  const ids = new Set();
  for (const version of data.versions) {
    if (!version || typeof version.id !== 'string' || !version.id) errors.push('存在缺少 id 的版本');
    else if (ids.has(version.id)) errors.push(`版本 id 重复：${version.id}`);
    ids.add(version?.id);
    if (!version || typeof version.label !== 'string' || !version.label.trim()) errors.push(`版本 ${version?.id} 缺少 label`);
  }
  const scriptIds = new Set();
  for (const script of data.scripts || []) {
    if (!script || typeof script.id !== 'string' || !script.id) errors.push('存在缺少 id 的脚本');
    if (scriptIds.has(script?.id)) errors.push(`脚本 id 重复：${script?.id}`);
    scriptIds.add(script?.id);
    if (!script || typeof script.name !== 'string' || !script.name.trim()) errors.push(`脚本 ${script?.id} 缺少 name`);
    if (script && !ids.has(script.from)) errors.push(`脚本 ${script.name || script.id} 的源版本 ${script.from} 不存在`);
    if (script && !ids.has(script.to)) errors.push(`脚本 ${script.name || script.id} 的目标版本 ${script.to} 不存在`);
    if (script && !['upgrade', 'rollback'].includes(script.kind)) errors.push(`脚本 ${script.name || script.id} 的 kind 必须是 upgrade/rollback`);
  }
  if (data.mainLine !== undefined && !Array.isArray(data.mainLine)) errors.push('mainLine 必须是数组');
  if (Array.isArray(data.mainLine)) {
    for (const id of data.mainLine) if (!ids.has(id)) errors.push(`mainLine 引用了不存在的版本：${id}`);
  }
  return errors;
}
