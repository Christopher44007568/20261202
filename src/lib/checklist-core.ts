import {
  CHECKLIST_ITEMS,
  FACILITY_BY_ID,
  ITEM_BY_ID,
  ZONE_BY_ID,
  descendantIds,
  itemKey,
} from './catalog';
import type {
  AggregateRow,
  Issue,
  ItemResponse,
  RectStatus,
  Verdict,
} from './types';

/** 全部响应以 `区域id::检查项id` 为键存储 */
export type ResponseMap = Record<string, ItemResponse>;

export function createEmptyResponse(now: number = Date.now()): ItemResponse {
  return {
    verdict: 'unset',
    anomalyType: '',
    anomalyNote: '',
    answers: {},
    photos: [],
    reviewer: '',
    rectStatus: 'none',
    rectNote: '',
    updatedAt: now,
  };
}

export function getResponse(responses: ResponseMap, zoneId: string, itemId: string): ItemResponse {
  return responses[itemKey(zoneId, itemId)] ?? createEmptyResponse();
}

/**
 * 依赖激活判定：检查项的每条依赖规则都满足（父项判定为指定结论）时才展开。
 * 依赖只引用同一区域内的目录项。
 */
export function isItemActive(itemId: string, responses: ResponseMap): boolean {
  const item = ITEM_BY_ID.get(itemId);
  if (!item || !item.dependsOn || item.dependsOn.length === 0) return true;
  return item.dependsOn.every((rule) => {
    const parent = responses[itemKey(item.zoneId, rule.parentId)];
    return parent?.verdict === rule.when;
  });
}

export function activeItemIds(zoneId: string, responses: ResponseMap): string[] {
  return CHECKLIST_ITEMS.filter((item) => item.zoneId === zoneId && isItemActive(item.id, responses)).map(
    (item) => item.id,
  );
}

export interface VerdictChangeResult {
  responses: ResponseMap;
  /** 本次被联动重开的下游依赖项 id（仅这些项被重置） */
  reopenedIds: string[];
}

/**
 * 异常条件（正常 / 异常判定）变化时的纯函数归约：
 * - 仅更新当前检查项自身；
 * - 仅重置其传递下游依赖项（重开为未检查），其余检查项草稿原样保留。
 */
export function applyVerdictChange(
  responses: ResponseMap,
  zoneId: string,
  itemId: string,
  verdict: Verdict,
  now: number = Date.now(),
): VerdictChangeResult {
  const item = ITEM_BY_ID.get(itemId);
  if (!item || item.zoneId !== zoneId) return { responses, reopenedIds: [] };

  const next: ResponseMap = { ...responses };
  const selfKey = itemKey(zoneId, itemId);
  const current = next[selfKey] ?? createEmptyResponse(now);
  const nextRect: RectStatus =
    verdict === 'abnormal' && current.rectStatus === 'none' ? 'open' : current.rectStatus;
  next[selfKey] = { ...current, verdict, rectStatus: nextRect, updatedAt: now };

  const reopenedIds = descendantIds(itemId).filter((id) => {
    const dep = ITEM_BY_ID.get(id);
    return dep?.zoneId === zoneId;
  });
  for (const depId of reopenedIds) {
    next[itemKey(zoneId, depId)] = createEmptyResponse(now);
  }
  return { responses: next, reopenedIds };
}

/** 校验单个当前展开的检查项，返回阻止提交的问题列表 */
export function validateItem(
  zoneId: string,
  itemId: string,
  response: ItemResponse,
  active: boolean,
): Issue[] {
  const item = ITEM_BY_ID.get(itemId);
  if (!item || !active) return [];
  const issues: Issue[] = [];

  if (response.verdict === 'unset') {
    issues.push({
      zoneId,
      itemId,
      kind: 'verdict',
      message: `「${item.title}」尚未判定正常 / 异常`,
      field: 'verdict',
    });
    return issues;
  }

  if (response.verdict === 'abnormal') {
    const missingPhotos = Math.max(0, item.requiredPhotos - response.photos.length);
    if (missingPhotos > 0) {
      issues.push({
        zoneId,
        itemId,
        kind: 'photo',
        message: `「${item.title}」缺少必需照片：需 ${item.requiredPhotos} 张引用，现有 ${response.photos.length} 张，还差 ${missingPhotos} 张`,
        field: 'photos',
      });
    }
    if (!response.reviewer.trim()) {
      issues.push({
        zoneId,
        itemId,
        kind: 'reviewer',
        message: `「${item.title}」为异常项，必须指定复查人`,
        field: 'reviewer',
      });
    }
    for (const question of item.followUps) {
      if (!question.required) continue;
      const value = (response.answers[question.id] ?? '').trim();
      if (!value) {
        issues.push({
          zoneId,
          itemId,
          kind: 'question',
          message: `「${item.title}」的补充问题「${question.label}」尚未填写`,
          field: `question:${question.id}`,
        });
      }
    }
  }
  return issues;
}

export function validateZone(zoneId: string, responses: ResponseMap): Issue[] {
  const issues: Issue[] = [];
  for (const item of CHECKLIST_ITEMS) {
    if (item.zoneId !== zoneId) continue;
    const active = isItemActive(item.id, responses);
    issues.push(...validateItem(zoneId, item.id, getResponse(responses, zoneId, item.id), active));
  }
  return issues;
}

export function validateAllZones(responses: ResponseMap): Issue[] {
  return ['zone-a', 'zone-b'].flatMap((zoneId) => validateZone(zoneId, responses));
}

/** 汇总：目录中每个检查项恰好生成一行（含未触发的依赖项） */
export function buildAggregate(responses: ResponseMap): AggregateRow[] {
  return CHECKLIST_ITEMS.map((item) => {
    const active = isItemActive(item.id, responses);
    const response = getResponse(responses, item.zoneId, item.id);
    return {
      key: itemKey(item.zoneId, item.id),
      item,
      zone: ZONE_BY_ID.get(item.zoneId) as AggregateRow['zone'],
      facility: FACILITY_BY_ID.get(item.facilityId) as AggregateRow['facility'],
      response,
      active,
      issues: validateItem(item.zoneId, item.id, response, active),
    };
  });
}

export interface IntegrityReport {
  catalogCount: number;
  rowCount: number;
  uniqueKeyCount: number;
  duplicateKeys: string[];
  missingKeys: string[];
  complete: boolean;
}

/** 汇总口径校验：两个区域的标签页合并后不得重复或遗漏检查项 */
export function checkAggregationIntegrity(rows: AggregateRow[]): IntegrityReport {
  const catalogKeys = CHECKLIST_ITEMS.map((item) => itemKey(item.zoneId, item.id));
  const rowKeys = rows.map((row) => row.key);
  const counts = new Map<string, number>();
  for (const key of rowKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const duplicateKeys = [...counts.entries()].filter(([, n]) => n > 1).map(([key]) => key);
  const rowSet = new Set(rowKeys);
  const missingKeys = catalogKeys.filter((key) => !rowSet.has(key));
  const uniqueKeyCount = new Set(rowKeys).size;
  return {
    catalogCount: catalogKeys.length,
    rowCount: rowKeys.length,
    uniqueKeyCount,
    duplicateKeys,
    missingKeys,
    complete: duplicateKeys.length === 0 && missingKeys.length === 0 && rowKeys.length === catalogKeys.length,
  };
}

export interface ZoneStats {
  total: number;
  active: number;
  judged: number;
  normal: number;
  abnormal: number;
  pendingVerdict: number;
  missingPhotos: number;
  missingReviewer: number;
  rectOpen: number;
  rectifying: number;
  rectified: number;
  closed: number;
  completionRatio: number;
}

export function zoneStats(zoneId: string, responses: ResponseMap): ZoneStats {
  const items = CHECKLIST_ITEMS.filter((item) => item.zoneId === zoneId);
  const stats: ZoneStats = {
    total: items.length,
    active: 0,
    judged: 0,
    normal: 0,
    abnormal: 0,
    pendingVerdict: 0,
    missingPhotos: 0,
    missingReviewer: 0,
    rectOpen: 0,
    rectifying: 0,
    rectified: 0,
    closed: 0,
    completionRatio: 0,
  };
  for (const item of items) {
    const active = isItemActive(item.id, responses);
    if (!active) continue;
    stats.active += 1;
    const response = getResponse(responses, zoneId, item.id);
    if (response.verdict === 'unset') {
      stats.pendingVerdict += 1;
      continue;
    }
    stats.judged += 1;
    if (response.verdict === 'normal') stats.normal += 1;
    if (response.verdict === 'abnormal') {
      stats.abnormal += 1;
      if (response.photos.length < item.requiredPhotos) stats.missingPhotos += 1;
      if (!response.reviewer.trim()) stats.missingReviewer += 1;
      if (response.rectStatus === 'open') stats.rectOpen += 1;
      if (response.rectStatus === 'rectifying') stats.rectifying += 1;
      if (response.rectStatus === 'rectified') stats.rectified += 1;
      if (response.rectStatus === 'closed') stats.closed += 1;
    }
  }
  stats.completionRatio = stats.active === 0 ? 1 : stats.judged / stats.active;
  return stats;
}

export const RECT_STATUS_META: Record<RectStatus, { label: string; tone: string }> = {
  none: { label: '未设置', tone: 'muted' },
  open: { label: '待整改', tone: 'danger' },
  rectifying: { label: '整改中', tone: 'warning' },
  rectified: { label: '已整改待复查', tone: 'info' },
  closed: { label: '复查闭环', tone: 'success' },
};

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
