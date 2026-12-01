/**
 * 本地状态仓库。
 * - localStorage 为唯一权威数据源，读写均在事件循环中串行执行；
 * - storage 事件保证多个标签页最终看到同一份状态；
 * - BroadcastChannel 用于即时动作提示（冲突 / 锁定 / 远程修改）。
 * 纯函数引擎负责 CAS 规则，仓库只负责持久化与订阅。
 */
import { autoBalance } from '../core/balance';
import { emptyState, buildDemoState } from '../core/demo';
import {
  addInvestigator,
  addSamples,
  addStratum,
  assignSample,
  lockSample,
  markConflictResolved,
  resolvePending,
  sendToPending,
  unassignSample,
  unlockSample,
  type OpResult,
} from '../core/engine';
import { buildPackage, mergePackage, parsePackage, serializePackage } from '../core/handoff';
import { createSessionId } from '../core/ids';
import type {
  AppState,
  HandoffPackage,
  Investigator,
  MergeReport,
  PendingReason,
  Stratum,
} from '../core/types';

const STORAGE_KEY = 'offline-sampling-coordinator:v1';
const CHANNEL_NAME = 'offline-sampling-coordinator';

export interface Toast {
  id: string;
  kind: 'info' | 'success' | 'error' | 'conflict';
  text: string;
}

export interface ActionNotice {
  type: 'action';
  sessionId: string;
  kind: Toast['kind'];
  text: string;
  at: number;
}

type Listener = () => void;

function loadInitial(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const demo = buildDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed.sessionId) parsed.sessionId = createSessionId();
    return parsed;
  } catch (error) {
    console.error('本地状态读取失败，使用空状态', error);
    return emptyState();
  }
}

class CoordinatorStore {
  private state: AppState;
  private listeners = new Set<Listener>();
  private channel: BroadcastChannel | null = null;
  private toasts: Toast[] = [];
  private toastListeners = new Set<Listener>();
  readonly sessionId: string;

  constructor() {
    this.state = loadInitial();
    this.sessionId = this.state.sessionId;
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<ActionNotice>) => {
        const notice = event.data;
        if (notice?.type === 'action' && notice.sessionId !== this.sessionId) {
          this.pushToast(notice.kind, `其他标签页：${notice.text}`);
        }
      };
    }
    window.addEventListener('storage', this.handleStorage);
    window.setInterval(() => this.heartbeat(), 15_000);
  }

  private handleStorage = (event: StorageEvent): void => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      this.state = JSON.parse(event.newValue) as AppState;
      this.emit();
      this.pushToast('info', '检测到其他标签页的修改，数据已同步');
    } catch (error) {
      console.error('同步其他标签页状态失败', error);
    }
  };

  /** 心跳：刷新本会话持有的锁，避免被判定为过期锁 */
  private heartbeat(): void {
    const now = Date.now();
    let changed = false;
    for (const sample of this.state.samples) {
      if (sample.lockedBy === this.sessionId) {
        sample.lockedAt = now;
        changed = true;
      }
    }
    if (changed) this.persist(this.state, false);
  }

  getState(): AppState {
    return this.state;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private persist(next: AppState, notify = true): void {
    this.state = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    this.emit();
    if (notify) this.broadcast('info', '状态已更新');
  }

  private broadcast(kind: Toast['kind'], text: string): void {
    const notice: ActionNotice = {
      type: 'action',
      sessionId: this.sessionId,
      kind,
      text,
      at: Date.now(),
    };
    this.channel?.postMessage(notice);
  }

  /** 执行引擎操作：始终基于 localStorage 中的最新状态，保证跨标签页 CAS */
  private commit<T = undefined>(
    mutate: (fresh: AppState) => OpResult<T>,
    successText?: string,
  ): OpResult<T> {
    const fresh = this.readFresh();
    const result = mutate(fresh);
    if (!result.ok) {
      if (result.error === 'conflict') {
        this.persist(result.state, false);
        this.pushToast('conflict', result.message ?? '检测到分配冲突');
        this.broadcast('conflict', result.message ?? '检测到分配冲突');
      } else {
        this.pushToast('error', result.message ?? '操作失败');
      }
      return result;
    }
    this.persist(result.state);
    if (successText) this.pushToast('success', successText);
    return result;
  }

  private readFresh(): AppState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as AppState;
    } catch (error) {
      console.error('读取最新状态失败，退回内存状态', error);
    }
    return this.state;
  }

  assign(sampleId: string, investigatorId: string, force = false): OpResult {
    return this.commit(
      (fresh) => assignSample(fresh, { sampleId, investigatorId, sessionId: this.sessionId, force }),
      '分配成功',
    );
  }

  unassign(sampleId: string): OpResult {
    return this.commit(
      (fresh) => unassignSample(fresh, sampleId, this.sessionId),
      '已取消分配',
    );
  }

  lock(sampleId: string): OpResult {
    const result = this.commit(
      (fresh) => lockSample(fresh, sampleId, this.sessionId),
      '样本已锁定',
    );
    if (result.ok) this.broadcast('info', '有样本被锁定');
    return result;
  }

  unlock(sampleId: string): OpResult {
    return this.commit(
      (fresh) => unlockSample(fresh, sampleId, this.sessionId),
      '样本已解锁',
    );
  }

  pending(sampleId: string, reason: PendingReason, note: string | null): OpResult {
    return this.commit(
      (fresh) => sendToPending(fresh, sampleId, reason, note, this.sessionId),
      '已移入待决队列',
    );
  }

  resolve(sampleId: string, investigatorId: string | null): OpResult {
    return this.commit(
      (fresh) => resolvePending(fresh, sampleId, investigatorId, this.sessionId),
      investigatorId ? '待决样本已分配' : '待决样本已退回未分配',
    );
  }

  resolveConflict(conflictId: string): void {
    this.persist(markConflictResolved(this.readFresh(), conflictId));
  }

  addInvestigator(name: string): OpResult<Investigator> {
    return this.commit<Investigator>((fresh) => addInvestigator(fresh, name));
  }

  addStratum(name: string, quota: number): OpResult<Stratum> {
    return this.commit<Stratum>((fresh) => addStratum(fresh, name, quota));
  }

  addSamples(inputs: { code: string; stratumId: string }[]): OpResult<{ added: number; skipped: string[] }> {
    return this.commit<{ added: number; skipped: string[] }>(
      (fresh) => addSamples(fresh, inputs),
      '样本导入完成',
    );
  }

  balance(): number {
    const fresh = this.readFresh();
    const { state, changes } = autoBalance(fresh);
    this.persist(state, false);
    this.pushToast('success', `自动均衡完成，调整 ${changes.length} 个样本`);
    return changes.length;
  }

  exportPackage(exportedBy: string): HandoffPackage {
    return buildPackage(this.readFresh(), exportedBy || this.sessionId);
  }

  downloadPackage(exportedBy: string): void {
    const pkg = this.exportPackage(exportedBy);
    const blob = new Blob([serializePackage(pkg)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `handoff-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this.pushToast('success', '交接包已导出');
  }

  importPackageText(text: string): MergeReport {
    const pkg = parsePackage(text);
    const fresh = this.readFresh();
    const { state, report } = mergePackage(fresh, pkg);
    this.persist(state, false);
    this.broadcast('info', '有交接包被合并');
    this.pushToast(
      report.conflicts.length ? 'conflict' : 'success',
      `合并完成：${report.merged} 条合并，${report.conflicts.length} 个冲突入待决`,
    );
    return report;
  }

  resetToDemo(): void {
    const demo = buildDemoState();
    demo.sessionId = this.sessionId;
    this.persist(demo, false);
    this.pushToast('info', '已重置为演示数据');
  }

  clearAll(): void {
    const empty = emptyState();
    empty.sessionId = this.sessionId;
    this.persist(empty, false);
    this.pushToast('info', '本地数据已清空');
  }

  // ---- Toast ----
  getToasts(): Toast[] {
    return this.toasts;
  }

  subscribeToasts(listener: Listener): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  private pushToast(kind: Toast['kind'], text: string): void {
    const toast: Toast = { id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind, text };
    this.toasts = [...this.toasts.slice(-4), toast];
    for (const listener of this.toastListeners) listener();
    window.setTimeout(() => this.dismissToast(toast.id), 5000);
  }

  dismissToast(id: string): void {
    this.toasts = this.toasts.filter((toast) => toast.id !== id);
    for (const listener of this.toastListeners) listener();
  }
}

export const store = new CoordinatorStore();
