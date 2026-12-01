import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { SyncCoordinator } from '../src/sync.js';
import { commitBatch, loadAll, openDb, type DraftRow } from '../src/store.js';
import type { Session } from '../src/model.js';
import { stampLocal } from '../src/merge.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeRow(id: string, sessionId: string): DraftRow {
  return {
    record: { id, sessionId, createdAt: Date.now() },
    fields: { objectId: stampLocal(undefined, { kind: 'value', value: id }, 't') },
    conflicts: [],
    dirty: true,
  };
}

const session: Session = { id: 's1', title: '批次1', createdAt: 1, status: 'draft' };

beforeEach(async () => {
  const db = await openDb();
  for (const store of ['sessions', 'drafts', 'committed']) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
    });
  }
  db.close();
});

describe('整批原子提交', () => {
  it('成功时全部写入并清除草稿', async () => {
    const db = await openDb();
    await commitBatch(db, session, [makeRow('r1', 's1'), makeRow('r2', 's1')]);
    expect((await loadAll(db, 'committed')).length).toBe(2);
    expect((await loadAll(db, 'drafts')).length).toBe(0);
    db.close();
  });

  it('任一条写入失败则整批回滚，不留半条记录', async () => {
    const db = await openDb();
    const bad = makeRow('r2', 's1');
    (bad.record as { id: unknown }).id = undefined; // 触发 IDB key 错误
    await expect(commitBatch(db, session, [makeRow('r1', 's1'), bad])).rejects.toThrow();
    expect((await loadAll(db, 'committed')).length).toBe(0);
    expect((await loadAll(db, 'sessions')).length).toBe(0);
    db.close();
  });

  it('校验失败（未解决冲突）时整批不提交', async () => {
    const coord = new SyncCoordinator();
    await coord.init();
    const s = coord.createSession('批次X');
    const rec = coord.addRecord(s.id);
    coord.setField(rec.id, 'objectId', { kind: 'value', value: 'OBJ-1' });
    coord.setField(rec.id, 'visitStep', { kind: 'value', value: '基线' });
    // 注入一个未解决冲突
    const row = coord.drafts.get(rec.id)!;
    row.conflicts.push({
      field: 'location',
      local: stampLocal(undefined, { kind: 'value', value: '上海' }, 'a'),
      remote: stampLocal(undefined, { kind: 'value', value: '北京' }, 'b'),
    });
    await expect(coord.commitSession(s.id)).rejects.toThrow(/冲突/);
    expect(coord.drafts.has(rec.id)).toBe(true); // 草稿保留，可修复后重试
  });
});

describe('崩溃恢复', () => {
  it('重新初始化后草稿仍在', async () => {
    const a = new SyncCoordinator();
    await a.init();
    const s = a.createSession('批次R');
    const rec = a.addRecord(s.id);
    a.setField(rec.id, 'objectId', { kind: 'value', value: 'OBJ-9' });
    await sleep(250); // 等待防抖落盘
    const b = new SyncCoordinator();
    await b.init();
    const restored = b.drafts.get(rec.id);
    expect(restored?.fields.objectId?.value).toEqual({ kind: 'value', value: 'OBJ-9' });
  });
});
