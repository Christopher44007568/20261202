import { createSeedData } from './seed-data.js';

export const STORAGE_KEY = 'transport-capacity-view:v1';

/**
 * 应用持久化状态。场站、限制条件、边、查询选择与关闭状态全部
 * 保存在浏览器 localStorage 中。
 *
 * @typedef {Object} PersistedState
 * @property {Array} stations
 * @property {Array} constraints
 * @property {Array} edges
 * @property {string} sourceId
 * @property {string} targetId
 * @property {string[]} excludedConstraintIds
 * @property {string|null} selectedEdgeId
 * @property {string|null} selectedPathKey
 */

/** @returns {PersistedState} */
export function defaultState() {
  const seed = createSeedData();
  return {
    ...seed,
    sourceId: 's',
    targetId: 't',
    excludedConstraintIds: [],
    selectedEdgeId: null,
    selectedPathKey: null,
  };
}

function hasLocalStorage() {
  try {
    return typeof globalThis.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/**
 * 从浏览器读取状态；数据缺失或损坏时回退到内置示例。
 * @returns {PersistedState}
 */
export function loadState() {
  const fallback = defaultState();
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return normalizeState(parsed, fallback);
  } catch (error) {
    console.warn('无法读取本地保存的网络数据，已恢复示例：', error);
    return fallback;
  }
}

/**
 * @param {Partial<PersistedState>} incoming
 * @param {PersistedState} fallback
 * @returns {PersistedState}
 */
export function normalizeState(incoming, fallback = defaultState()) {
  return {
    stations: Array.isArray(incoming.stations) ? incoming.stations : fallback.stations,
    constraints: Array.isArray(incoming.constraints) ? incoming.constraints : fallback.constraints,
    edges: Array.isArray(incoming.edges) ? incoming.edges : fallback.edges,
    sourceId: typeof incoming.sourceId === 'string' ? incoming.sourceId : fallback.sourceId,
    targetId: typeof incoming.targetId === 'string' ? incoming.targetId : fallback.targetId,
    excludedConstraintIds: Array.isArray(incoming.excludedConstraintIds)
      ? incoming.excludedConstraintIds
      : fallback.excludedConstraintIds,
    selectedEdgeId:
      typeof incoming.selectedEdgeId === 'string' || incoming.selectedEdgeId === null
        ? incoming.selectedEdgeId ?? null
        : null,
    selectedPathKey:
      typeof incoming.selectedPathKey === 'string' || incoming.selectedPathKey === null
        ? incoming.selectedPathKey ?? null
        : null,
  };
}

/**
 * 写入浏览器本地存储。
 * @param {PersistedState} state
 * @returns {boolean} 是否写入成功
 */
export function saveState(state) {
  if (!hasLocalStorage()) return false;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn('本地保存失败：', error);
    return false;
  }
}

/** 清除本地保存并恢复内置示例。 @returns {PersistedState} */
export function resetState() {
  if (hasLocalStorage()) {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  }
  return defaultState();
}
