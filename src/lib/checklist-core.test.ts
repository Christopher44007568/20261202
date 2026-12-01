import { describe, expect, it } from 'vitest';
import { CHECKLIST_ITEMS, ITEM_BY_ID, itemKey } from './catalog';
import { ZONES } from './catalog-zones';
import {
  applyVerdictChange,
  buildAggregate,
  checkAggregationIntegrity,
  createEmptyResponse,
  isItemActive,
  validateAllZones,
  validateItem,
  type ResponseMap,
} from './checklist-core';
import type { CheckItemDef, ItemResponse } from './types';

function abnormalResponse(item: CheckItemDef): ItemResponse {
  const response = createEmptyResponse(1);
  response.verdict = 'abnormal';
  response.anomalyType = item.anomalyOptions[0] ?? '其他';
  response.reviewer = '测试复查人';
  response.rectStatus = 'open';
  response.photos = Array.from({ length: item.requiredPhotos }, (_, index) => ({
    id: `photo-${item.id}-${index}`,
    ref: `REF-${item.code}-${index + 1}`,
    name: `evidence-${index + 1}.jpg`,
    source: 'upload' as const,
    addedAt: 1,
  }));
  for (const question of item.followUps) {
    if (question.required) response.answers[question.id] = question.options?.[0]?.value ?? '答案';
  }
  return response;
}

describe('检查项目录口径', () => {
  it('两个区域共 18 个检查项，id 与编号全局唯一', () => {
    expect(CHECKLIST_ITEMS).toHaveLength(18);
    expect(new Set(CHECKLIST_ITEMS.map((item) => item.id)).size).toBe(18);
    expect(new Set(CHECKLIST_ITEMS.map((item) => item.code)).size).toBe(18);
    for (const zone of ZONES) {
      const items = CHECKLIST_ITEMS.filter((item) => item.zoneId === zone.id);
      expect(items.length).toBe(zone.id === 'zone-a' ? 10 : 8);
    }
  });

  it('依赖指向同区域内存在的父项，且共 7 个依赖补充项', () => {
    const dependent = CHECKLIST_ITEMS.filter((item) => item.dependsOn?.length);
    expect(dependent).toHaveLength(7);
    for (const item of dependent) {
      for (const rule of item.dependsOn ?? []) {
        const parent = ITEM_BY_ID.get(rule.parentId);
        expect(parent).toBeDefined();
        expect(parent?.zoneId).toBe(item.zoneId);
      }
    }
  });
});

describe('依赖动态展开与选择性重开', () => {
  it('父项未异常时依赖项隐藏，父项异常后展开', () => {
    const responses: ResponseMap = {};
    expect(isItemActive('a-stage-floor-check', responses)).toBe(false);
    const result = applyVerdictChange(responses, 'zone-a', 'a-stage-floor', 'abnormal', 1000);
    expect(result.reopenedIds).toEqual(['a-stage-floor-check']);
    expect(isItemActive('a-stage-floor-check', result.responses)).toBe(true);
    expect(isItemActive('a-stage-floor', result.responses)).toBe(true);
  });

  it('异常条件变化只重置下游依赖项，不影响无关检查项草稿', () => {
    let responses: ResponseMap = {};
    responses = applyVerdictChange(responses, 'zone-a', 'a-stage-floor', 'abnormal', 1000).responses;

    const child = ITEM_BY_ID.get('a-stage-floor-check') as CheckItemDef;
    const seat = ITEM_BY_ID.get('a-seat') as CheckItemDef;
    responses[itemKey('zone-a', 'a-stage-floor-check')] = abnormalResponse(child);
    responses[itemKey('zone-a', 'a-seat')] = { ...abnormalResponse(seat), reviewer: '王建国' };

    const changed = applyVerdictChange(responses, 'zone-a', 'a-stage-floor', 'normal', 2000);
    responses = changed.responses;

    expect(changed.reopenedIds).toEqual(['a-stage-floor-check']);
    const reopenedChild = responses[itemKey('zone-a', 'a-stage-floor-check')];
    expect(reopenedChild.verdict).toBe('unset');
    expect(reopenedChild.reviewer).toBe('');
    expect(reopenedChild.photos).toEqual([]);
    expect(reopenedChild.answers).toEqual({});
    expect(isItemActive('a-stage-floor-check', responses)).toBe(false);

    const unrelatedSeat = responses[itemKey('zone-a', 'a-seat')];
    expect(unrelatedSeat.verdict).toBe('abnormal');
    expect(unrelatedSeat.reviewer).toBe('王建国');
    expect(unrelatedSeat.photos.length).toBeGreaterThan(0);

    expect(responses[itemKey('zone-a', 'a-stage-floor')].verdict).toBe('normal');

    const unrelatedChange = applyVerdictChange(responses, 'zone-a', 'a-seat', 'normal', 3000);
    expect(unrelatedChange.reopenedIds).toEqual([]);
  });

  it('父项再次变为异常时依赖项以全新待检查状态展开', () => {
    let responses: ResponseMap = {};
    responses = applyVerdictChange(responses, 'zone-b', 'b-storage', 'abnormal', 1).responses;
    const hazard = ITEM_BY_ID.get('b-storage-hazard') as CheckItemDef;
    responses[itemKey('zone-b', 'b-storage-hazard')] = abnormalResponse(hazard);

    const again = applyVerdictChange(responses, 'zone-b', 'b-storage', 'normal', 2);
    expect(again.responses[itemKey('zone-b', 'b-storage-hazard')].verdict).toBe('unset');

    const reopen = applyVerdictChange(again.responses, 'zone-b', 'b-storage', 'abnormal', 3);
    expect(reopen.reopenedIds).toEqual(['b-storage-hazard']);
    expect(isItemActive('b-storage-hazard', reopen.responses)).toBe(true);
  });
});

describe('提交校验', () => {
  it('异常项缺少必需照片或复查人时产生阻断问题', () => {
    const item = ITEM_BY_ID.get('a-stage-floor') as CheckItemDef;
    const emptyAbnormal: ItemResponse = { ...createEmptyResponse(), verdict: 'abnormal' };
    const issues = validateItem('zone-a', item.id, emptyAbnormal, true);
    expect(issues.some((issue) => issue.kind === 'photo')).toBe(true);
    expect(issues.some((issue) => issue.kind === 'reviewer')).toBe(true);

    const ready = abnormalResponse(item);
    expect(validateItem('zone-a', item.id, ready, true)).toEqual([]);
  });

  it('未展开的依赖项不参与校验', () => {
    const response = { ...createEmptyResponse(), verdict: 'unset' as const };
    expect(validateItem('zone-a', 'a-power-rccb', response, false)).toEqual([]);
  });

  it('全部根项判定正常时，隐藏依赖项不产生遗漏型阻断', () => {
    const responses: ResponseMap = {};
    for (const item of CHECKLIST_ITEMS) {
      if (!item.dependsOn || item.dependsOn.length === 0) {
        responses[itemKey(item.zoneId, item.id)] = { ...createEmptyResponse(), verdict: 'normal' };
      }
    }
    expect(validateAllZones(responses)).toEqual([]);
  });

  it('所有展开项均按要求填写照片、复查人与必填补充问题后可提交', () => {
    const responses: ResponseMap = {};
    for (const item of CHECKLIST_ITEMS) {
      const needsAbnormal = Boolean(item.dependsOn?.length);
      if (needsAbnormal) {
        const parentId = item.dependsOn?.[0].parentId as string;
        const parent = ITEM_BY_ID.get(parentId) as CheckItemDef;
        responses[itemKey(parent.zoneId, parent.id)] = abnormalResponse(parent);
      }
      if (!item.dependsOn || item.dependsOn.length > 0) {
        responses[itemKey(item.zoneId, item.id)] = abnormalResponse(item);
      }
    }
    const issues = validateAllZones(responses);
    expect(issues.map((issue) => issue.message).join('\n')).toBe('');
    expect(issues).toEqual([]);
  });
});

describe('两区域汇总口径', () => {
  it('汇总每个目录项恰好一行，完整性校验通过', () => {
    const rows = buildAggregate({});
    expect(rows).toHaveLength(CHECKLIST_ITEMS.length);
    const report = checkAggregationIntegrity(rows);
    expect(report.complete).toBe(true);
    expect(report.duplicateKeys).toEqual([]);
    expect(report.missingKeys).toEqual([]);
    expect(report.uniqueKeyCount).toBe(18);

    const zoneA = rows.filter((row) => row.zone.id === 'zone-a');
    const zoneB = rows.filter((row) => row.zone.id === 'zone-b');
    expect(zoneA).toHaveLength(10);
    expect(zoneB).toHaveLength(8);
    expect(new Set(rows.map((row) => row.key)).size).toBe(18);
  });

  it('两个标签页分别填写后合并仍按稳定键去重且不遗漏', () => {
    const responses: ResponseMap = {};
    responses[itemKey('zone-a', 'a-exit')] = abnormalResponse(ITEM_BY_ID.get('a-exit') as CheckItemDef);
    responses[itemKey('zone-b', 'b-fire')] = abnormalResponse(ITEM_BY_ID.get('b-fire') as CheckItemDef);
    const rows = buildAggregate(responses);
    const report = checkAggregationIntegrity(rows);
    expect(report.complete).toBe(true);
    const exitRow = rows.find((row) => row.item.id === 'a-exit');
    const fireRow = rows.find((row) => row.item.id === 'b-fire');
    expect(exitRow?.response.reviewer).toBe('测试复查人');
    expect(fireRow?.response.photos).toHaveLength(2);
  });
});
