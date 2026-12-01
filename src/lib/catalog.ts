import { FACILITIES, ZONES } from './catalog-zones';
import { ZONE_A_ITEMS } from './catalog-items-a';
import { ZONE_B_ITEMS } from './catalog-items-b';
import type { CheckItemDef, FacilityDef, ZoneDef } from './types';

/** 全量检查项目录：两个区域的所有设施与检查项（含依赖补充项） */
export const CHECKLIST_ITEMS: CheckItemDef[] = [
  ...ZONE_A_ITEMS,
  ...ZONE_B_ITEMS,
];

export const ITEM_BY_ID: Map<string, CheckItemDef> = new Map(
  CHECKLIST_ITEMS.map((item) => [item.id, item]),
);

export const ZONE_BY_ID: Map<string, ZoneDef> = new Map(ZONES.map((z) => [z.id, z]));

export const FACILITY_BY_ID: Map<string, FacilityDef> = new Map(
  FACILITIES.map((f) => [f.id, f]),
);

export function itemsOfZone(zoneId: string): CheckItemDef[] {
  return CHECKLIST_ITEMS.filter((item) => item.zoneId === zoneId);
}

export function facilitiesOfZone(zoneId: string): FacilityDef[] {
  return FACILITIES.filter((facility) => facility.zoneId === zoneId);
}

export function itemsOfFacility(facilityId: string): CheckItemDef[] {
  return CHECKLIST_ITEMS.filter((item) => item.facilityId === facilityId);
}

/** 全局唯一聚合键：区域 + 检查项，保证两个标签页汇总不重复 */
export function itemKey(zoneId: string, itemId: string): string {
  return `${zoneId}::${itemId}`;
}

/** 反向依赖图：parentId -> 直接依赖它的子项 id 列表 */
const CHILDREN_MAP: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const item of CHECKLIST_ITEMS) {
    for (const rule of item.dependsOn ?? []) {
      const list = map.get(rule.parentId) ?? [];
      list.push(item.id);
      map.set(rule.parentId, list);
    }
  }
  return map;
})();

/**
 * 返回某检查项的全部下游依赖项 id（传递闭包，含多级补充项）。
 * 异常条件变化时只重开这些项。
 */
export function descendantIds(itemId: string): string[] {
  const result: string[] = [];
  const queue = [...(CHILDREN_MAP.get(itemId) ?? [])];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const current = queue.shift() as string;
    if (seen.has(current)) continue;
    seen.add(current);
    result.push(current);
    queue.push(...(CHILDREN_MAP.get(current) ?? []));
  }
  return result;
}
