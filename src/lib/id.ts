let counter = 0;

/** 生成短且稳定可读的唯一 id */
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}

/** 结构化深拷贝（状态均为可 JSON 序列化数据） */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
