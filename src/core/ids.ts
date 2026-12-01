let counter = 0;

/** 生成带前缀的本地唯一 id，时间戳 + 递增计数 + 随机后缀 */
export function createId(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${counter}_${rand}`;
}

/** 生成本会话 id，用于跨标签页识别与样本锁定 */
export function createSessionId(): string {
  return `session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
