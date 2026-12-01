// 本地持久化：仅使用 localStorage 与浏览器文件 API，不发起任何网络请求。
import { parseTree, serializeTree } from './faultTree.js';

const STORAGE_KEY = 'fault-tree-editor:v1';

export function saveToLocal(tree) {
  const payload = serializeTree(tree, { savedAt: new Date().toISOString() });
  localStorage.setItem(STORAGE_KEY, payload);
}

export function loadFromLocal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  // 持久化数据损坏时显式报错，由界面提示用户而不是静默回退
  return parseTree(raw);
}

export function clearLocal() {
  localStorage.removeItem(STORAGE_KEY);
}

export function exportToFile(tree) {
  const blob = new Blob([serializeTree(tree)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  anchor.href = url;
  anchor.download = `fault-tree-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function importFromFile(file) {
  return file.text().then((text) => parseTree(text));
}
