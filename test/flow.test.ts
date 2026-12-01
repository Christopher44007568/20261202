import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Store } from '../src/core/store.ts';
import { collectConflicts, summarizeByRegion } from '../src/core/engine.ts';

const memory = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
};

afterEach(() => memory.clear());

describe('端到端业务流', () => {
  it('离线录入→改归属即时冲突→删线路保护→复制基础信息→区域汇总', () => {
    const store = new Store();
    let notifyCount = 0;
    store.subscribe(() => (notifyCount += 1));

    // 1. 离线录入区域、线路、设施、调查
    const east = store.addRegion({ name: '河东村', note: '平原' });
    const west = store.addRegion({ name: '西坡村', note: '山地' });
    const line = store.addLine({ name: '10kV 河东一线', regionId: east.id, voltage: '10kV' });
    store.addFacility({
      name: '河东排灌站',
      lineId: line.id,
      facilityType: '泵站',
      affectedCount: 3,
      note: '',
    });
    const first = store.addInvestigation({
      code: 'HD-001',
      lineId: line.id,
      outageStart: '2026-11-20T08:00',
      outageEnd: '2026-11-20T11:00',
      cause: '雷击断线',
      households: 86,
      action: '抢修恢复',
      recorder: '张工',
    });
    assert.equal(collectConflicts(store.state).length, 0, '初始无冲突');

    // 2. 修改线路区域归属，冲突摘要即时更新
    store.updateLine(line.id, { regionId: west.id });
    let conflicts = collectConflicts(store.state);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].kind, 'region-changed');
    assert.equal(conflicts[0].regionId, west.id, '冲突跟随当前归属分组');
    const westSummary = summarizeByRegion(store.state).find((r) => r.regionId === west.id)!;
    assert.equal(westSummary.conflictCount, 1);

    // 3. 删除有调查挂账的线路：软删除且不丢数据，并叠加 line-deleted 冲突
    const result = store.deleteLine(line.id);
    assert.equal(result.softDeleted, true);
    assert.equal(store.state.investigations.length, 1, '调查记录必须保留');
    assert.equal(store.state.facilities.length, 1, '设施必须保留');
    conflicts = collectConflicts(store.state);
    assert.ok(conflicts.some((c) => c.kind === 'line-deleted'));
    assert.ok(
      !conflicts.some((c) => c.kind === 'region-changed'),
      '软删除后归属变更冲突让位于 line-deleted，避免同一记录重复挂账',
    );
    assert.match(conflicts.find((c) => c.kind === 'line-deleted')!.detail, /调查记录仍保留/);

    // 4. 从旧调查复制未变基础信息，再建第二条调查
    const draft = store.copyBaseline(first.id)!;
    assert.equal(draft.code, '');
    assert.equal(draft.households, 0);
    draft.code = 'HD-002';
    draft.households = 40;
    store.addInvestigation(draft);
    assert.equal(store.state.investigations.length, 2);

    // 5. 汇总仍把软删除线路的数据计入“未归属”，无数据丢失
    const summaries = summarizeByRegion(store.state);
    const orphan = summaries.find((r) => r.regionId === '')!;
    assert.equal(orphan.investigationCount, 2);
    assert.equal(orphan.facilityCount, 1);
    assert.equal(orphan.affectedHouseholds, 126);

    // 6. 每次写操作都广播，界面可即时刷新
    assert.ok(notifyCount >= 7);
    // 持久化数据完整
    const reloaded = new Store();
    assert.equal(reloaded.state.regions.length, 2);
    assert.equal(reloaded.state.lines[0].deleted, true);
    assert.equal(reloaded.state.investigations.length, 2);
  });
});
