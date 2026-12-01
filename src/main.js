const { createApp, reactive, ref, computed, watch, shallowRef } = Vue;

import {
  ALL_TYPES,
  TYPE_LABELS,
  addChild,
  changeNodeType,
  computeMinimalCutSets,
  createDefaultTree,
  findRootToBasicPaths,
  isGate,
  layoutTree,
  removeSubtree,
  renameNode,
  validateTree,
} from './faultTree.js';
import {
  exportToFile,
  importFromFile,
  loadFromLocal,
  saveToLocal,
} from './persistence.js';
import TreeCanvas from './components/treeCanvas.js';

createApp({
  components: { TreeCanvas },
  setup() {
    let bootToast = '';
    const initial = (() => {
      try {
        return loadFromLocal() || createDefaultTree();
      } catch (err) {
        bootToast = `本地存档损坏，已加载示例树：${err.message}`;
        return createDefaultTree();
      }
    })();

    // tree 每次结构变更都整体替换，确保派生计算与高亮完全重算
    const tree = shallowRef(initial);
    const selectedId = ref(initial.rootId);
    const activeCutSetIndex = ref(null);
    const activePathIndex = ref(null);
    const newChildType = ref('and');
    const saveState = ref('已保存');
    const toastMsg = ref('');
    const toastError = ref(false);
    let toastTimer = null;

    function toast(message, isError = false) {
      toastMsg.value = message;
      toastError.value = isError;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastMsg.value = '';
      }, 3200);
    }

    if (bootToast) {
      toast(bootToast, true);
    }

    // ---------- 派生数据：tree 引用变化即整体重算 ----------
    const layout = computed(() => layoutTree(tree.value));
    const problems = computed(() => validateTree(tree.value));
    const cutSets = computed(() => computeMinimalCutSets(tree.value));
    const rootPaths = computed(() => findRootToBasicPaths(tree.value));

    const selectedNode = computed(() => tree.value.nodes[selectedId.value] || null);
    const problemIds = computed(() => new Set(problems.value.map((p) => p.nodeId).filter(Boolean)));

    // 当前高亮的割集节点；门类型或任何结构变化后 cutSets 自动重算，高亮同步刷新
    const highlightIds = computed(() => {
      if (activeCutSetIndex.value === null) return [];
      return cutSets.value[activeCutSetIndex.value] || [];
    });

    const pathIds = computed(() => {
      if (activePathIndex.value === null) return [];
      const path = rootPaths.value.paths[activePathIndex.value];
      return path || [];
    });

    // ---------- 变更操作 ----------
    function commit(nextTree, message) {
      tree.value = nextTree;
      // 结构变化后旧的高亮索引可能越界，重置高亮，强制用户基于新割集选择
      activeCutSetIndex.value = null;
      activePathIndex.value = null;
      if (message) toast(message);
    }

    function selectNode(id) {
      selectedId.value = id;
    }

    function applyType(event) {
      const newType = event.target.value;
      if (!selectedNode.value || selectedNode.value.type === newType) return;
      commit(
        changeNodeType(tree.value, selectedId.value, newType),
        `节点类型已改为「${TYPE_LABELS[newType]}」，割集与高亮已重算`,
      );
    }

    function applyRename(event) {
      if (!selectedNode.value) return;
      const label = event.target.value.trim();
      if (!label || label === selectedNode.value.label) return;
      tree.value = renameNode(tree.value, selectedId.value, label);
    }

    function appendChild() {
      if (!selectedNode.value) return;
      if (selectedNode.value.type === 'basic') {
        toast('基础事件下不能添加子节点', true);
        return;
      }
      const result = addChild(tree.value, selectedId.value, newChildType.value);
      commit(result.tree, `已添加${TYPE_LABELS[newChildType.value]}`);
      selectedId.value = result.nodeId;
    }

    function deleteSelected() {
      if (!selectedNode.value || selectedId.value === tree.value.rootId) {
        toast('根节点不能删除', true);
        return;
      }
      const removedId = selectedId.value;
      commit(removeSubtree(tree.value, removedId), '节点及其子树已删除');
      selectedId.value = tree.value.rootId;
    }

    function resetTree() {
      if (!window.confirm('确认恢复为示例故障树？当前本地存档会被覆盖。')) return;
      const fresh = createDefaultTree();
      tree.value = fresh;
      selectedId.value = fresh.rootId;
      activeCutSetIndex.value = null;
      activePathIndex.value = null;
      toast('已恢复示例树');
    }

    // ---------- 割集 / 路径交互 ----------
    function toggleCutSet(index) {
      activePathIndex.value = null;
      activeCutSetIndex.value = activeCutSetIndex.value === index ? null : index;
    }

    function togglePath(index) {
      activeCutSetIndex.value = null;
      activePathIndex.value = activePathIndex.value === index ? null : index;
    }

    function labelOf(id) {
      return tree.value.nodes[id]?.label || id;
    }

    function cutSetText(cutSet) {
      return cutSet.map(labelOf).join(' ∩ ');
    }

    function pathText(path) {
      return path.map(labelOf).join(' → ');
    }

    // ---------- 导入 / 导出 ----------
    function handleExport() {
      exportToFile(tree.value);
      toast('已导出 JSON 文件');
    }

    const fileInput = ref(null);
    function triggerImport() {
      fileInput.value?.click();
    }

    function handleFile(event) {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      importFromFile(file)
        .then((imported) => {
          tree.value = imported;
          selectedId.value = imported.rootId;
          activeCutSetIndex.value = null;
          activePathIndex.value = null;
          toast('导入成功，树形关系与导出时一致');
        })
        .catch((err) => toast(`导入失败：${err.message}`, true));
    }

    // ---------- 自动本地保存（防抖） ----------
    let saveTimer = null;
    watch(tree, (value) => {
      saveState.value = '待保存…';
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          saveToLocal(value);
          saveState.value = `已保存 ${new Date().toLocaleTimeString()}`;
        } catch (err) {
          saveState.value = '保存失败';
          toast(`本地保存失败：${err.message}`, true);
        }
      }, 400);
    }, { deep: false });

    return {
      ALL_TYPES,
      TYPE_LABELS,
      tree,
      layout,
      problems,
      cutSets,
      rootPaths,
      selectedId,
      selectedNode,
      newChildType,
      highlightIds,
      pathIds,
      problemIds,
      activeCutSetIndex,
      activePathIndex,
      saveState,
      toastMsg,
      toastError,
      fileInput,
      isGate: (type) => isGate(type),
      selectNode,
      applyType,
      applyRename,
      appendChild,
      deleteSelected,
      resetTree,
      toggleCutSet,
      togglePath,
      cutSetText,
      pathText,
      labelOf,
      handleExport,
      triggerImport,
      handleFile,
    };
  },
  template: `
    <div class="app">
      <header class="toolbar">
        <h1>故障树编辑器</h1>
        <button class="primary" @click="handleExport">导出 JSON</button>
        <button @click="triggerImport">导入 JSON</button>
        <input
          ref="fileInput" type="file" accept="application/json,.json"
          style="display:none" @change="handleFile"
        />
        <button @click="resetTree">示例树</button>
        <span class="save-state">本地存储：{{ saveState }}</span>
      </header>

      <div class="workspace">
        <div class="canvas-wrap">
          <tree-canvas
            :layout="layout"
            :tree="tree"
            :selected-id="selectedId"
            :highlight-ids="highlightIds"
            :path-ids="pathIds"
            :problem-ids="[...problemIds]"
            @select="selectNode"
          ></tree-canvas>
        </div>

        <aside class="sidebar">
          <section class="card">
            <h2>节点属性</h2>
            <div v-if="selectedNode" class="field">
              <label>名称</label>
              <input
                type="text"
                :value="selectedNode.label"
                @change="applyRename"
              />
            </div>
            <div v-if="selectedNode" class="field">
              <label>类型（修改后割集自动重算）</label>
              <select :value="selectedNode.type" @change="applyType">
                <option v-for="t in ALL_TYPES" :key="t" :value="t">
                  {{ TYPE_LABELS[t] }}
                </option>
              </select>
            </div>
            <div v-if="selectedNode" class="field">
              <label>添加子节点</label>
              <div class="add-row">
                <select v-model="newChildType">
                  <option v-for="t in ALL_TYPES" :key="t" :value="t">
                    {{ TYPE_LABELS[t] }}
                  </option>
                </select>
                <button @click="appendChild">添加</button>
              </div>
            </div>
            <button
              v-if="selectedNode"
              class="danger"
              style="width:100%"
              :disabled="selectedId === tree.rootId"
              @click="deleteSelected"
            >删除节点及子树</button>
            <p v-else class="empty-hint">请在画布中选择一个节点</p>
          </section>

          <section class="card">
            <h2>结构检查（{{ problems.length }}）</h2>
            <p v-if="problems.length === 0" class="empty-hint">未发现空门或未展开事件</p>
            <div
              v-for="(p, i) in problems"
              :key="i"
              class="problem"
              :class="p.level"
              @click="p.nodeId && selectNode(p.nodeId)"
            >
              <span class="badge" :class="p.level">
                {{ p.level === 'error' ? '错误' : '警告' }}
              </span>
              <span>{{ p.message }}</span>
            </div>
          </section>

          <section class="card">
            <h2>最小割集（{{ cutSets.length }}）· 点击高亮</h2>
            <p v-if="cutSets.length === 0" class="empty-hint">
              树不完整（存在空门），无法形成割集
            </p>
            <div
              v-for="(cs, i) in cutSets"
              :key="i"
              class="mcs-item"
              :class="{ active: activeCutSetIndex === i }"
              @click="toggleCutSet(i)"
            >
              <span class="mcs-index">#{{ i + 1 }}</span>{{ cutSetText(cs) }}
            </div>
          </section>

          <section class="card">
            <h2>根 → 基础事件路径（{{ rootPaths.paths.length }}）</h2>
            <p v-if="rootPaths.paths.length === 0" class="empty-hint">
              没有可达的基础事件
            </p>
            <div
              v-for="(path, i) in rootPaths.paths"
              :key="i"
              class="path-item"
              :class="{ active: activePathIndex === i }"
              @click="togglePath(i)"
            >
              <span class="mcs-index">#{{ i + 1 }}</span>{{ pathText(path) }}
            </div>
            <p v-if="rootPaths.deadEnds.length" class="empty-hint">
              另有 {{ rootPaths.deadEnds.length }} 条路径在空门/未展开事件处中断
            </p>
          </section>

          <section class="card">
            <h2>图例</h2>
            <div class="legend">
              <span><i style="background:var(--and)"></i>与门</span>
              <span><i style="background:var(--or)"></i>或门</span>
              <span><i style="background:var(--basic)"></i>基础事件</span>
              <span><i style="background:var(--intermediate)"></i>中间事件</span>
            </div>
          </section>
        </aside>
      </div>

      <div v-if="toastMsg" class="toast" :class="{ error: toastError }">
        {{ toastMsg }}
      </div>
    </div>
  `,
}).mount('#app');
