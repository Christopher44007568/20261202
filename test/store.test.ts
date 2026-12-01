import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Store } from '../src/core/store.ts';

// localStorage 在 Node 中不存在，用内存版模拟浏览器持久层。
const memory = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
  clear: () => memory.clear(),
};

afterEach(() => memory.clear());

function setup() {
  const store = new Store();
  const region = store.addRegion({ name: '东村', note: '' });
  const line = store.addLine({ name: '10kV 东一线', regionId: region.id, voltage: '10kV' });
  const facility = store.addFacility({
    name: '东村口排灌站',
    lineId: line.id,
    facilityType: '泵站',
    affectedCount: 2,
    note: '',
  });
  const investigation = store.addInvestigation({
    code: 'DC-001',
    lineId: line.id,
    outageStart: '2026-11-20T08:00',
    outageEnd: '2026-11-20T11:30',
    cause: '雷击断线',
    households: 86,
    action: '更换绝缘子后恢复供电',
    recorder: '张工',
  });
  return { store, region, line, facility, investigation };
}

describe('Store 持久化', () => {
  it('每次写操作都写入 localStorage 并可重新加载', () => {
    const { store, region } = setup();
    assert.ok(memory.has('rural-outage-workspace:db:v1'));
    const reloaded = new Store();
    assert.equal(reloaded.state.regions.length, 1);
    assert.equal(reloaded.state.regions[0].id, region.id);
    assert.equal(store.state.investigations.length, 1);
  });

  it('订阅者在数据变更时收到通知', () => {
    const { store } = setup();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    store.addRegion({ name: '西村', note: '' });
    assert.equal(calls, 1);
  });
});

describe('删除线路保护', () => {
  it('存在调查记录时软删除，保留调查与设施并标记 deleted', () => {
    const { store, line, investigation } = setup();
    const result = store.deleteLine(line.id);
    assert.deepEqual(result, {
      softDeleted: true,
      keptInvestigations: 1,
      keptFacilities: 1,
    });
    const stored = store.state.lines.find((item) => item.id === line.id)!;
    assert.equal(stored.deleted, true);
    assert.equal(store.state.investigations.find((item) => item.id === investigation.id) !== undefined, true);
    assert.equal(store.state.facilities.length, 1);
  });

  it('无调查记录时物理删除线路', () => {
    const store = new Store();
    const region = store.addRegion({ name: '北村', note: '' });
    const line = store.addLine({ name: '备用线', regionId: region.id, voltage: '0.4kV' });
    const result = store.deleteLine(line.id);
    assert.equal(result.softDeleted, false);
    assert.equal(store.state.lines.some((item) => item.id === line.id), false);
  });
});

describe('删除区域保护', () => {
  it('删除区域后线路转为无主，调查记录保留', () => {
    const { store, region, line, investigation } = setup();
    const result = store.deleteRegion(region.id);
    assert.equal(result.movedLines, 1);
    assert.equal(result.keptInvestigations, 1);
    assert.equal(store.state.regions.length, 0);
    assert.equal(store.state.lines.find((item) => item.id === line.id)!.regionId, '');
    assert.equal(store.state.investigations[0].id, investigation.id);
  });
});

describe('从旧调查复制基础信息', () => {
  it('复制静态字段，清空编号与户数以待重新确认', () => {
    const { store, investigation } = setup();
    const draft = store.copyBaseline(investigation.id);
    assert.ok(draft);
    assert.equal(draft.lineId, investigation.lineId);
    assert.equal(draft.cause, '雷击断线');
    assert.equal(draft.action, '更换绝缘子后恢复供电');
    assert.equal(draft.recorder, '张工');
    assert.equal(draft.outageStart, investigation.outageStart);
    assert.equal(draft.code, '', '新调查编号不得沿用旧编号');
    assert.equal(draft.households, 0, '户数必须重新核实');
  });

  it('来源不存在时返回 null', () => {
    const store = new Store();
    assert.equal(store.copyBaseline('missing'), null);
  });

  it('复制草稿可直接用于创建新调查，且生成独立快照', () => {
    const { store, investigation, region } = setup();
    const draft = store.copyBaseline(investigation.id)!;
    draft.code = 'DC-002';
    draft.households = 50;
    const second = store.addInvestigation(draft);
    assert.notEqual(second.id, investigation.id);
    assert.equal(second.regionSnapshot.id, region.id);
    assert.equal(store.state.investigations.length, 2);
  });
});
