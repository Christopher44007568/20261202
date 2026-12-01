import { recomputeAffected } from './derived.js';
import {
  mergeField,
  resolveConflict,
  stampLocal,
  type FieldConflict,
  type FieldState,
} from './merge.js';
import {
  DERIVED_FIELDS,
  EMPTY,
  type FieldMap,
  type FieldName,
  type FieldValue,
  type SampleRecord,
  type Session,
} from './model.js';
import {
  commitBatch,
  deleteRow,
  loadAll,
  openDb,
  putRow,
  type DraftRow,
} from './store.js';

type SyncMessage =
  | { type: 'hello'; tabId: string }
  | { type: 'state'; tabId: string; sessions: Session[]; drafts: DraftRow[] }
  | { type: 'session'; tabId: string; session: Session }
  | { type: 'record'; tabId: string; record: SampleRecord }
  | { type: 'delete'; tabId: string; recordId: string }
  | { type: 'field'; tabId: string; recordId: string; field: FieldName; state: FieldState }
  | { type: 'resolve'; tabId: string; recordId: string; field: FieldName; state: FieldState };

const CHANNEL = 'offline-sample-log-v1';

export class SyncCoordinator {
  readonly tabId = crypto.randomUUID();
  sessions = new Map<string, Session>();
  drafts = new Map<string, DraftRow>();
  onChange: () => void = () => {};

  private db!: IDBDatabase;
  private channel?: BroadcastChannel;
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

  async init(): Promise<void> {
    this.db = await openDb();
    for (const s of (await loadAll(this.db, 'sessions')) as Session[]) this.sessions.set(s.id, s);
    for (const d of (await loadAll(this.db, 'drafts')) as DraftRow[]) this.drafts.set(d.record.id, d);
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL);
      this.channel.onmessage = (e) => this.receive(e.data as SyncMessage);
      this.channel.postMessage({ type: 'hello', tabId: this.tabId } satisfies SyncMessage);
    }
  }

  private emit(): void {
    this.onChange();
  }

  private post(msg: SyncMessage): void {
    this.channel?.postMessage(msg);
  }

  private persist(row: DraftRow): void {
    const id = row.record.id;
    clearTimeout(this.saveTimers.get(id));
    this.saveTimers.set(
      id,
      setTimeout(() => {
        void putRow(this.db, 'drafts', structuredClone(row));
      }, 150),
    );
  }

  // ---------- 本地操作 ----------

  createSession(title: string): Session {
    const session: Session = { id: crypto.randomUUID(), title, createdAt: Date.now(), status: 'draft' };
    this.sessions.set(session.id, session);
    void putRow(this.db, 'sessions', session);
    this.post({ type: 'session', tabId: this.tabId, session });
    this.emit();
    return session;
  }

  addRecord(sessionId: string): SampleRecord {
    const record: SampleRecord = { id: crypto.randomUUID(), sessionId, createdAt: Date.now() };
    const row: DraftRow = { record, fields: {}, conflicts: [], dirty: true };
    this.drafts.set(record.id, row);
    this.persist(row);
    this.post({ type: 'record', tabId: this.tabId, record });
    this.emit();
    return record;
  }

  deleteRecord(recordId: string): void {
    this.drafts.delete(recordId);
    void deleteRow(this.db, 'drafts', recordId);
    this.post({ type: 'delete', tabId: this.tabId, recordId });
    this.emit();
  }

  /** 本地字段编辑：只重算依赖该字段的派生字段 */
  setField(recordId: string, field: FieldName, value: FieldValue): void {
    const row = this.drafts.get(recordId);
    if (!row || DERIVED_FIELDS.includes(field)) return;
    row.fields[field] = stampLocal(row.fields[field], value, this.tabId);
    row.conflicts = row.conflicts.filter((c) => c.field !== field);
    this.recompute(row, [field]);
    row.dirty = true;
    this.persist(row);
    this.post({ type: 'field', tabId: this.tabId, recordId, field, state: row.fields[field]! });
    this.emit();
  }

  resolve(recordId: string, conflict: FieldConflict, chosen: FieldValue): void {
    const row = this.drafts.get(recordId);
    if (!row) return;
    const field = conflict.field as FieldName;
    const state = resolveConflict(conflict, chosen, this.tabId);
    row.fields[field] = state;
    row.conflicts = row.conflicts.filter((c) => c.field !== field);
    this.recompute(row, [field]);
    row.dirty = true;
    this.persist(row);
    this.post({ type: 'resolve', tabId: this.tabId, recordId, field, state });
    this.emit();
  }

  private recompute(row: DraftRow, changed: FieldName[]): void {
    const values: FieldMap = {};
    for (const [k, v] of Object.entries(row.fields)) values[k as FieldName] = v.value;
    const affected = recomputeAffected(values, changed);
    for (const name of affected) {
      row.fields[name] = stampLocal(row.fields[name], values[name] ?? EMPTY, this.tabId);
    }
  }

  // ---------- 校验 + 原子提交 ----------

  validate(sessionId: string): string[] {
    const errors: string[] = [];
    for (const row of this.rowsOf(sessionId)) {
      const label = row.record.id.slice(0, 8);
      if (row.conflicts.length > 0) errors.push(`记录 ${label} 存在未解决冲突`);
      for (const req of ['objectId', 'visitStep'] as FieldName[]) {
        const v = row.fields[req]?.value ?? EMPTY;
        if (v.kind === 'empty') errors.push(`记录 ${label} 缺少必填项 ${req}`);
        if (v.kind === 'exception') errors.push(`记录 ${label} 的 ${req} 为异常值`);
      }
    }
    return errors;
  }

  /** 整批提交：任一记录校验失败则整批不提交；写入本身也是单事务 */
  async commitSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('批次不存在');
    const errors = this.validate(sessionId);
    if (errors.length > 0) throw new Error(`校验失败，整批未提交：\n${errors.join('\n')}`);
    const rows = this.rowsOf(sessionId);
    await commitBatch(this.db, session, rows.map((r) => structuredClone(r)));
    session.status = 'committed';
    for (const row of rows) {
      row.dirty = false;
      this.drafts.delete(row.record.id);
    }
    this.post({ type: 'session', tabId: this.tabId, session });
    this.emit();
  }

  rowsOf(sessionId: string): DraftRow[] {
    return [...this.drafts.values()]
      .filter((r) => r.record.sessionId === sessionId)
      .sort((a, b) => a.record.createdAt - b.record.createdAt);
  }

  // ---------- 远端消息 ----------

  private receive(msg: SyncMessage): void {
    if (msg.tabId === this.tabId) return;
    switch (msg.type) {
      case 'hello':
        this.post({
          type: 'state',
          tabId: this.tabId,
          sessions: [...this.sessions.values()],
          drafts: [...this.drafts.values()],
        });
        return;
      case 'state':
        for (const s of msg.sessions) this.mergeSession(s);
        for (const d of msg.drafts) this.mergeRow(d);
        break;
      case 'session':
        this.mergeSession(msg.session);
        break;
      case 'record':
        if (!this.drafts.has(msg.record.id)) {
          const row: DraftRow = { record: msg.record, fields: {}, conflicts: [], dirty: true };
          this.drafts.set(msg.record.id, row);
          this.persist(row);
        }
        break;
      case 'delete':
        this.drafts.delete(msg.recordId);
        void deleteRow(this.db, 'drafts', msg.recordId);
        break;
      case 'field':
      case 'resolve': {
        const row = this.drafts.get(msg.recordId);
        if (!row) return;
        this.applyRemoteField(row, msg.field, msg.state);
        break;
      }
    }
    this.emit();
  }

  private mergeSession(s: Session): void {
    const cur = this.sessions.get(s.id);
    if (!cur || (cur.status !== 'committed' && s.status === 'committed')) {
      this.sessions.set(s.id, s);
      void putRow(this.db, 'sessions', s);
    }
  }

  private mergeRow(remote: DraftRow): void {
    if (!this.drafts.has(remote.record.id)) {
      this.drafts.set(remote.record.id, remote);
      return;
    }
    const row = this.drafts.get(remote.record.id)!;
    for (const [field, state] of Object.entries(remote.fields)) {
      if (DERIVED_FIELDS.includes(field as FieldName)) continue;
      this.applyRemoteField(row, field as FieldName, state);
    }
  }

  private applyRemoteField(row: DraftRow, field: FieldName, remote: FieldState): void {
    if (DERIVED_FIELDS.includes(field)) return;
    const result = mergeField(field, row.fields[field], remote);
    if (result.kind === 'take-remote' || result.kind === 'merged') {
      row.fields[field] = result.state;
      row.conflicts = row.conflicts.filter((c) => c.field !== field);
      this.recompute(row, [field]);
      row.dirty = true;
      this.persist(row);
    } else if (result.kind === 'conflict') {
      const existing = row.conflicts.find((c) => c.field === field);
      if (!existing) row.conflicts.push(result.conflict);
      else existing.remote = result.conflict.remote;
      this.persist(row);
    }
  }
}
