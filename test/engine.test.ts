import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyDatabase } from '../src/core/store.ts';
import type { Database, Investigation, Line, Region } from '../src/core/types.ts';
import {
  collectConflicts,
  diagnoseInvestigation,
  summarizeByRegion,
  totalConflictCount,
} from '../src/core/engine.ts';

function seedRegion(id: string, name = id): Region {
  return { id, name, note: '', createdAt: 1 };
}

function seedLine(id: string, regionId: string, deleted = false): Line {
  return { id, name: id, regionId, voltage: '10kV', deleted, createdAt: 1 };
}

function seedInvestigation(
  id: string,
  lineId: string,
  snapshot: { id: string; name: string },
): Investigation {
  return {
    id,
    code: id,
    lineId,
    regionSnapshot: snapshot,
    outageStart: '',
    outageEnd: '',
    cause: '',
    households: 12,
    action: '',
    recorder: '',
    createdAt: 1,
  };
}

function baseDb(): Database {
  const db = createEmptyDatabase();
  db.regions.push(seedRegion('rA', '东村'), seedRegion('rB', '西村'));
  db.lines.push(seedLine('l1', 'rA'), seedLine('l2', 'rA'), seedLine('l9', 'rB', true));
  db.investigations.push(
    seedInvestigation('i1', 'l1', { id: 'rA', name: '东村' }),
    seedInvestigation('i2', 'l9', { id: 'rB', name: '西村' }),
  );
  db.facilities.push(
    { id: 'f1', name: '排灌站', lineId: 'l1', facilityType: '泵站', affectedCount: 3, note: '', createdAt: 1 },
    { id: 'f2', name: '村小', lineId: 'l9', facilityType: '学校', affectedCount: 1, note: '', createdAt: 1 },
  );
  return db;
}

describe('summarizeByRegion', () => {
  it('按区域汇总线路、设施、调查与受影响户数，且不计入已删除线路', () => {
    const summaries = summarizeByRegion(baseDb());
    const east = summaries.find((item) => item.regionId === 'rA')!;
    assert.equal(east.lineCount, 2, '东村有 l1、l2 两条在用线路');
    assert.equal(east.deletedLineCount, 0);
    const west = summaries.find((item) => item.regionId === 'rB')!;
    assert.equal(west.lineCount, 0);
    assert.equal(west.deletedLineCount, 1, 'l9 已软删除，单独计数');
    assert.equal(east.facilityCount, 1);
    assert.equal(east.affectedFacilityUnits, 3);
    assert.equal(east.investigationCount, 1);
    assert.equal(east.affectedHouseholds, 12);
  });

  it('已删除线路的设施与调查归入“未归属”分组而不是被丢弃', () => {
    const summaries = summarizeByRegion(baseDb());
    const orphan = summaries.find((item) => item.regionId === '')!;
    assert.ok(orphan, '必须存在未归属分组');
    assert.equal(orphan.facilityCount, 1);
    assert.equal(orphan.investigationCount, 1);
    assert.equal(orphan.affectedHouseholds, 12);
  });
});

describe('区域归属变更', () => {
  it('修改线路区域归属后即时产生 region-changed 冲突', () => {
    const db = baseDb();
    assert.equal(totalConflictCount(db), 1, '初始只有 l9 软删除带来的冲突');

    const line = db.lines.find((item) => item.id === 'l1')!;
    line.regionId = 'rB';

    const conflicts = collectConflicts(db);
    const changed = conflicts.find((item) => item.kind === 'region-changed');
    assert.ok(changed, '归属变更必须立刻反映到冲突摘要');
    assert.equal(changed.investigationId, 'i1');
    assert.equal(changed.regionId, 'rB', '冲突摘要按当前归属区域分组');
    assert.match(changed.detail, /东村/);
    assert.match(changed.detail, /西村/);
  });

  it('归属改回原区域后冲突立即消失', () => {
    const db = baseDb();
    const line = db.lines.find((item) => item.id === 'l1')!;
    line.regionId = 'rB';
    assert.ok(collectConflicts(db).some((item) => item.kind === 'region-changed'));
    line.regionId = 'rA';
    assert.equal(
      collectConflicts(db).filter((item) => item.kind === 'region-changed').length,
      0,
    );
  });

  it('冲突摘要按区域聚合到对应分组', () => {
    const db = baseDb();
    db.lines.find((item) => item.id === 'l1')!.regionId = 'rB';
    const west = summarizeByRegion(db).find((item) => item.regionId === 'rB')!;
    assert.ok(
      west.conflicts.some((item) => item.kind === 'region-changed'),
      '西村分组必须包含新迁入的归属变更冲突',
    );
    assert.ok(west.conflicts.some((item) => item.kind === 'line-deleted'));
    assert.equal(west.conflictCount, 2);
  });
});

describe('删除线路', () => {
  it('软删除线路产生 line-deleted 冲突，调查记录保留', () => {
    const db = baseDb();
    const line = db.lines.find((item) => item.id === 'l1')!;
    line.deleted = true;
    const conflicts = diagnoseInvestigation(db, db.investigations[0]);
    assert.ok(conflicts.some((item) => item.kind === 'line-deleted'));
    assert.equal(db.investigations.length, 2, '调查记录一条都不能少');
  });

  it('线路被物理移除后调查仍保留并报 line-deleted', () => {
    const db = baseDb();
    db.lines = db.lines.filter((item) => item.id !== 'l1');
    const conflicts = diagnoseInvestigation(db, db.investigations[0]);
    assert.equal(conflicts[0].kind, 'line-deleted');
    assert.equal(db.investigations.length, 2);
  });
});

describe('删除区域', () => {
  it('快照区域被删除后产生 region-deleted 冲突', () => {
    const db = baseDb();
    db.regions = db.regions.filter((region) => region.id !== 'rA');
    db.lines.forEach((line) => {
      if (line.regionId === 'rA') line.regionId = '';
    });
    const conflicts = diagnoseInvestigation(db, db.investigations[0]);
    assert.ok(conflicts.some((item) => item.kind === 'region-deleted'));
    assert.equal(conflicts[0].regionId, null);
  });
});
