// 应用状态本地持久化（localStorage）

import { makeGraph, validateGraph } from './model.js';
import { createSampleGraph } from './sample-data.js';

export const STORAGE_KEY = 'evacuation-editor:state:v1';

function normalizeState(raw) {
  const graph = makeGraph();
  graph.nodes = Array.isArray(raw?.graph?.nodes) ? raw.graph.nodes : [];
  graph.edges = Array.isArray(raw?.graph?.edges) ? raw.graph.edges : [];
  graph.version = Number(raw?.graph?.version) || 0;
  return {
    graph,
    selectedNodeId: raw?.selectedNodeId || null,
    selectedEdgeId: raw?.selectedEdgeId || null,
    planner: {
      sourceId: raw?.planner?.sourceId || null,
      result: raw?.planner?.result || null,
      resultVersion: Number(raw?.planner?.resultVersion) || 0,
    },
  };
}

// 读取本地状态；无存档或存档损坏时回退到内置测试数据
export function loadState() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return normalizeState({ graph: createSampleGraph() });
    const parsed = JSON.parse(text);
    const state = normalizeState(parsed);
    const errors = validateGraph(state.graph);
    if (errors.length) {
      console.warn('本地存档校验失败，回退到示例数据：', errors);
      return normalizeState({ graph: createSampleGraph() });
    }
    return state;
  } catch (error) {
    console.warn('读取本地存档失败：', error);
    return normalizeState({ graph: createSampleGraph() });
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn('保存本地存档失败：', error);
    return false;
  }
}

export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('清除本地存档失败：', error);
  }
}

export function exportStateJSON(state) {
  return JSON.stringify(state, null, 2);
}
export function importStateJSON(text) {
  const parsed = JSON.parse(text);
  const state = normalizeState(parsed);
  const errors = validateGraph(state.graph);
  if (errors.length) {
    throw new Error(`导入数据不合法：${errors.join('；')}`);
  }
  // 导入视为新的图版本，旧规划结果作废
  state.planner.result = null;
  state.planner.resultVersion = 0;
  state.graph.version += 1;
  return state;
}
