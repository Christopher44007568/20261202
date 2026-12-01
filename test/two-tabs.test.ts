import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SyncCoordinator } from '../src/sync.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const val = (v: string) => ({ kind: 'value', value: v }) as const;

describe('多标签页并行采集（BroadcastChannel）', () => {
  it('不同字段自动合并，同字段冲突保留双方值', async () => {
    const tabA = new SyncCoordinator();
    const tabB = new SyncCoordinator();
    await tabA.init();
    await tabB.init();
    await sleep(50);

    const s = tabA.createSession('批次T');
    const rec = tabA.addRecord(s.id);
    await sleep(50);
    expect(tabB.drafts.has(rec.id)).toBe(true);

    tabA.setField(rec.id, 'location', val('上海'));
    tabB.setField(rec.id, 'container', val('冻存管'));
    await sleep(50);
    for (const tab of [tabA, tabB]) {
      const row = tab.drafts.get(rec.id)!;
      expect(row.fields.location?.value).toEqual(val('上海'));
      expect(row.fields.container?.value).toEqual(val('冻存管'));
      expect(row.conflicts).toEqual([]);
    }

    tabA.setField(rec.id, 'objectId', val('OBJ-A'));
    tabB.setField(rec.id, 'objectId', val('OBJ-B'));
    await sleep(50);
    for (const tab of [tabA, tabB]) {
      const row = tab.drafts.get(rec.id)!;
      const conflict = row.conflicts.find((c) => c.field === 'objectId');
      expect(conflict).toBeDefined();
      const values = [conflict!.local.value, conflict!.remote.value];
      expect(values).toContainEqual(val('OBJ-A'));
      expect(values).toContainEqual(val('OBJ-B'));
    }

    const conflictA = tabA.drafts.get(rec.id)!.conflicts.find((c) => c.field === 'objectId')!;
    tabA.resolve(rec.id, conflictA, val('OBJ-A'));
    await sleep(50);
    expect(tabB.drafts.get(rec.id)!.conflicts).toEqual([]);
    expect(tabB.drafts.get(rec.id)!.fields.objectId?.value).toEqual(val('OBJ-A'));

    tabA.setField(rec.id, 'collectedAt', val('2026-12-02T08:00'));
    tabA.setField(rec.id, 'processedAt', val('2026-12-02T09:00'));
    await sleep(50);
    const rowB = tabB.drafts.get(rec.id)!;
    expect(rowB.fields.durationMin?.value).toEqual({ kind: 'value', value: 60 });
  });
});
