/** 按 data-focus-key 查找并聚焦字段；返回是否找到 */
export function focusByKey(key: string): boolean {
  const element = document.querySelector<HTMLElement>(`[data-focus-key="${key}"]`);
  if (element) {
    element.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/** 构造统一的字段焦点键：区域 | 检查项 | 字段 */
export function fieldFocusKey(zoneId: string, itemId: string, field: string): string {
  return `${zoneId}|${itemId}|${field}`;
}
