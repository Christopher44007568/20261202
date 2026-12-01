import type { Doc, ReviewItem } from './types';

export interface DriftResult {
  items: ReviewItem[];
  driftedCount: number;
  orphanedCount: number;
}

/**
 * 文档内容变更后重新定位所有引用该文档的锚点。
 * 引文位置移动 -> drifted 标记；引文找不到 -> 进入孤立清单。
 * 已处理决定(decision)与批注始终保留。
 */
export function reanchorItems(items: ReviewItem[], doc: Doc): DriftResult {
  let driftedCount = 0;
  let orphanedCount = 0;
  const next = items.map((item) => {
    if (item.anchor.docId !== doc.id || item.orphaned) return item;
    const idx = doc.content.indexOf(item.anchor.quote);
    if (idx < 0) {
      orphanedCount++;
      return { ...item, orphaned: true, orphanReason: '锚点丢失：引文已不在源文档中' };
    }
    const moved = idx !== item.anchor.start;
    if (moved) driftedCount++;
    return {
      ...item,
      anchor: { ...item.anchor, start: idx, end: idx + item.anchor.quote.length, drifted: moved },
    };
  });
  return { items: next, driftedCount, orphanedCount };
}

/** 源文档删除后，相关审校项全部进入孤立清单，决定与批注保留。 */
export function orphanItemsOfDoc(items: ReviewItem[], docId: string): ReviewItem[] {
  return items.map((item) =>
    item.anchor.docId === docId && !item.orphaned
      ? { ...item, orphaned: true, orphanReason: '源文档已删除' }
      : item,
  );
}
