// 浏览器内持久化：材料版本、节点/连线与结论状态全部保存在 localStorage。

export const STORAGE_KEY = 'evidence-provenance-editor:document:v1';

export function saveDocument(doc, storage = window.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(doc));
    return true;
  } catch (error) {
    console.error('保存证据文档失败', error);
    return false;
  }
}

export function loadDocument(storage = window.localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const doc = JSON.parse(raw);
    if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) return null;
    doc.basis = doc.basis || {};
    return doc;
  } catch (error) {
    console.error('读取证据文档失败', error);
    return null;
  }
}

export function clearDocument(storage = window.localStorage) {
  storage.removeItem(STORAGE_KEY);
}
