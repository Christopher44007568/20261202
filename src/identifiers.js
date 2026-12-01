/**
 * 生成浏览器内唯一 id。优先使用原生 randomUUID，回退到时间戳随机串。
 * @param {string} prefix
 * @returns {string}
 */
export function uniqueId(prefix) {
  const suffix =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${suffix}`;
}
