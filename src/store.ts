import {
  COLLECTION_ID,
  type AppState,
  type AuditEvent,
  type Decision,
  type Draft,
  type FreezeRequest,
  type Identity,
  type NewRequestInput,
  type RecordItem,
  type RecordStatus,
} from "./types";

const STORAGE_KEY = "offline-freeze-desk:v1";
const CHANNEL_NAME = "offline-freeze-desk:sync";
const MAX_AUDIT_EVENTS = 80;

function requestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function eventId(kind: string): string {
  return `evt_${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function seedState(): AppState {
  const now = Date.now();
  const seedRequest: FreezeRequest = {
    id: "req_seed_archive",
    collectionId: COLLECTION_ID,
    requesterId: "seed_zhouyu",
    requesterName: "周屿",
    requesterTab: "seed-archive-tab",
    reason: "归档导出前需要锁定客户字段，避免导出过程中版本漂移。",
    durationMinutes: 3,
    requestedAt: now - 8 * 60_000,
    status: "pending",
  };

  return {
    version: 1,
    collectionName: "客户档案 · 北美续约批次",
    records: [
      {
        id: "rec_aster",
        code: "CRM-2401",
        title: "Aster Labs 续约摘要",
        summary: "年度续约条款、关键联系人和下一阶段动作。",
        owner: "林夏",
        status: "needs-review",
        content:
          "Aster Labs 已确认进入 2027 年续约流程。\n\n关键联系人：Maya Chen（运营副总裁）\n合同层级：Enterprise / 48 seats\n续约窗口：12 月 18 日前完成法务确认。\n\n待处理：补充安全审查问卷的回执编号。",
        updatedAt: now - 42 * 60_000,
        revision: 7,
      },
      {
        id: "rec_northwind",
        code: "CRM-2402",
        title: "Northwind 合同变更",
        summary: "付款周期调整申请，等待财务复核。",
        owner: "周屿",
        status: "stable",
        content:
          "Northwind 申请将季度预付调整为月度结算，合同金额不变。\n\n财务意见：可接受，但需增加 15 日账期提醒。\n生效日期：2027 年 1 月 1 日。",
        updatedAt: now - 2.4 * 3_600_000,
        revision: 12,
      },
      {
        id: "rec_terra",
        code: "CRM-2403",
        title: "Terra Retail 信用评估",
        summary: "新一轮授信额度评估及风险备注。",
        owner: "陈默",
        status: "needs-review",
        content:
          "Terra Retail 当前授信额度为 120 万，近两个季度回款稳定。\n\n建议维持额度，增加一次季度经营数据复核。\n风险备注：海外门店扩张导致现金流波动。",
        updatedAt: now - 5.1 * 3_600_000,
        revision: 4,
      },
      {
        id: "rec_harborline",
        code: "CRM-2404",
        title: "Harborline 产品反馈",
        summary: "来自客户成功团队的季度产品反馈汇总。",
        owner: "苏禾",
        status: "stable",
        content:
          "本季度共收集 18 条产品反馈，其中 6 条与批量导出相关。\n\n优先级最高的需求：字段模板复用、导出任务历史、冻结状态提示。\n后续动作：12 月产品评审会同步。",
        updatedAt: now - 26 * 3_600_000,
        revision: 9,
      },
      {
        id: "rec_mori",
        code: "CRM-2405",
        title: "Mori Studio 续约风险",
        summary: "使用率下降，需在续约前完成一次业务复盘。",
        owner: "陆川",
        status: "archived",
        content:
          "Mori Studio 近 60 天活跃席位下降 22%，主要集中于设计团队。\n\n建议：本周内安排业务复盘，确认团队重组对续约的影响。\n当前状态：已归档，等待续约负责人确认。",
        updatedAt: now - 3 * 86_400_000,
        revision: 3,
      },
    ],
    requests: [seedRequest],
    drafts: [],
    audit: [
      {
        id: "evt_seed_requested",
        kind: "requested",
        requestId: seedRequest.id,
        actorId: seedRequest.requesterId,
        actorName: seedRequest.requesterName,
        actorTab: seedRequest.requesterTab,
        at: seedRequest.requestedAt,
        detail: `申请冻结「客户档案 · 北美续约批次」${seedRequest.durationMinutes} 分钟`,
        note: seedRequest.reason,
      },
    ],
  };
}

function readStoredState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!Array.isArray(parsed.records) || !Array.isArray(parsed.requests)) {
      return null;
    }
    return {
      version: 1,
      collectionName: parsed.collectionName ?? "客户档案 · 北美续约批次",
      records: parsed.records,
      requests: parsed.requests,
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      audit: Array.isArray(parsed.audit) ? parsed.audit : [],
    };
  } catch {
    return null;
  }
}

function readLatest(fallback: AppState): AppState {
  return readStoredState() ?? fallback;
}

function activeLockFrom(
  state: AppState,
  now = Date.now(),
): FreezeRequest | undefined {
  return state.requests
    .filter(
      (request) =>
        request.collectionId === COLLECTION_ID &&
        request.status === "approved" &&
        (request.lockUntil ?? 0) > now,
    )
    .sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0))[0];
}

export interface SaveResult {
  ok: boolean;
  message: string;
}

export interface RequestResult extends SaveResult {
  requestId?: string;
}

export class FreezeStore {
  private state: AppState;
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;
  private sourceId = Math.random().toString(36).slice(2);

  constructor() {
    const stored = readStoredState();
    this.state = stored ?? seedState();
    if (!stored) this.write(this.state);
    this.reconcileExpired();
    this.bindEvents();
  }

  getSnapshot(): AppState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getActiveLock(now = Date.now()): FreezeRequest | undefined {
    return activeLockFrom(this.state, now);
  }

  getPendingDrafts(): Draft[] {
    return this.state.drafts
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getDraft(recordId: string, identity: Identity): Draft | undefined {
    return this.state.drafts.find(
      (draft) =>
        draft.recordId === recordId && draft.ownerTab === identity.tab,
    );
  }

  private bindEvents(): void {
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readStoredState();
      if (!next) return;
      this.state = next;
      this.reconcileExpired();
      this.emit();
    });

    if ("BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener("message", (event) => {
        const message = event.data as { source?: string } | null;
        if (!message || message.source === this.sourceId) return;
        const next = readStoredState();
        if (!next) return;
        this.state = next;
        this.reconcileExpired();
        this.emit();
      });
    }
  }

  private write(state: AppState): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  private commit(mutator: (draft: AppState) => void): void {
    const next = clone(readLatest(this.state));
    mutator(next);
    next.audit = next.audit.slice(0, MAX_AUDIT_EVENTS);
    this.state = next;
    this.write(next);
    this.channel?.postMessage({ source: this.sourceId, at: Date.now() });
    this.emit();
  }

  private pushAudit(state: AppState, event: AuditEvent): void {
    state.audit.unshift(event);
  }

  reconcileExpired(now = Date.now()): boolean {
    const expired = this.state.requests.filter(
      (request) =>
        request.status === "approved" &&
        (request.lockUntil ?? Number.POSITIVE_INFINITY) <= now,
    );
    if (expired.length === 0) return false;

    this.commit((state) => {
      for (const request of state.requests) {
        if (
          request.status !== "approved" ||
          (request.lockUntil ?? Number.POSITIVE_INFINITY) > now
        ) {
          continue;
        }
        request.status = "expired";
        const eventKey = `evt_expired_${request.id}`;
        if (state.audit.some((event) => event.id === eventKey)) continue;
        this.pushAudit(state, {
          id: eventKey,
          kind: "expired",
          requestId: request.id,
          actorId: "system",
          actorName: "本地时钟",
          actorTab: "system",
          at: request.lockUntil ?? now,
          detail: `冻结自动到期，编辑权限已恢复；未提交草稿仍保留在本机`,
        });
      }
    });
    return true;
  }

  requestFreeze(input: NewRequestInput, identity: Identity): RequestResult {
    const reason = input.reason.trim();
    if (reason.length < 4) {
      return { ok: false, message: "请填写至少 4 个字的冻结原因。" };
    }
    if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 1) {
      return { ok: false, message: "冻结时长至少为 1 分钟。" };
    }
    if (this.getActiveLock()) {
      return { ok: false, message: "当前集合已经处于冻结状态，无需重复申请。" };
    }

    const id = requestId();
    const now = Date.now();
    this.commit((state) => {
      const request: FreezeRequest = {
        id,
        collectionId: COLLECTION_ID,
        requesterId: identity.id,
        requesterName: identity.name,
        requesterTab: identity.tab,
        reason,
        durationMinutes: Math.min(input.durationMinutes, 120),
        requestedAt: now,
        status: "pending",
      };
      state.requests.unshift(request);
      this.pushAudit(state, {
        id: eventId("requested"),
        kind: "requested",
        requestId: id,
        actorId: identity.id,
        actorName: identity.name,
        actorTab: identity.tab,
        at: now,
        detail: `申请冻结「${state.collectionName}」${request.durationMinutes} 分钟`,
        note: reason,
      });
    });
    return {
      ok: true,
      message: "冻结申请已广播到其他标签页。",
      requestId: id,
    };
  }

  decideRequest(
    id: string,
    decision: Decision,
    identity: Identity,
    note: string,
  ): SaveResult {
    const target = this.state.requests.find((request) => request.id === id);
    if (!target || target.status !== "pending") {
      return { ok: false, message: "该申请已被处理，请刷新队列。" };
    }
    if (decision === "approved" && this.getActiveLock()) {
      return { ok: false, message: "已有生效中的冻结，无法批准新的申请。" };
    }

    const now = Date.now();
    this.commit((state) => {
      const request = state.requests.find((item) => item.id === id);
      if (!request || request.status !== "pending") return;
      const decisionNote = note.trim();
      request.status = decision;
      request.decidedAt = now;
      request.decidedBy = identity.id;
      request.decidedByName = identity.name;
      request.decisionNote = decisionNote || undefined;
      if (decision === "approved") {
        request.lockUntil = now + request.durationMinutes * 60_000;
      }

      const pendingDrafts = state.drafts.length;
      this.pushAudit(state, {
        id: eventId(decision),
        kind: decision,
        requestId: request.id,
        actorId: identity.id,
        actorName: identity.name,
        actorTab: identity.tab,
        at: now,
        detail:
          decision === "approved"
            ? `批准冻结「${state.collectionName}」，锁定至 ${new Date(
                request.lockUntil ?? now,
              ).toLocaleTimeString("zh-CN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })}；批准前检查到 ${pendingDrafts} 份待处理草稿`
            : `拒绝「${request.requesterName}」的冻结申请`,
        note: decisionNote || undefined,
      });
    });
    return {
      ok: true,
      message:
        decision === "approved"
          ? "冻结已生效，其他标签页已切换为只读。"
          : "申请已拒绝，处理结果已写入本机审计。",
    };
  }

  saveRecord(
    recordId: string,
    payload: { title: string; content: string; status: RecordStatus },
    identity: Identity,
  ): SaveResult {
    const lock = this.getActiveLock();
    if (lock) {
      return {
        ok: false,
        message: `集合已由 ${lock.requesterName} 申请冻结，当前为只读。`,
      };
    }
    const title = payload.title.trim();
    if (!title) return { ok: false, message: "记录标题不能为空。" };

    this.commit((state) => {
      const record = state.records.find((item) => item.id === recordId);
      if (!record) return;
      record.title = title;
      record.content = payload.content;
      record.status = payload.status;
      record.updatedAt = Date.now();
      record.revision += 1;
      state.drafts = state.drafts.filter(
        (draft) =>
          !(draft.recordId === recordId && draft.ownerTab === identity.tab),
      );
      this.pushAudit(state, {
        id: eventId("saved"),
        kind: "draft-saved",
        actorId: identity.id,
        actorName: identity.name,
        actorTab: identity.tab,
        at: record.updatedAt,
        detail: `保存记录「${record.title}」修订 r${record.revision}`,
      });
    });
    return { ok: true, message: "记录已保存到本地数据集合。" };
  }

  upsertDraft(
    recordId: string,
    payload: { title: string; content: string; status: RecordStatus },
    identity: Identity,
  ): boolean {
    if (this.getActiveLock()) return false;
    const record = this.state.records.find((item) => item.id === recordId);
    if (!record) return false;
    const isDirty =
      record.title !== payload.title ||
      record.content !== payload.content ||
      record.status !== payload.status;

    this.commit((state) => {
      state.drafts = state.drafts.filter(
        (draft) =>
          !(draft.recordId === recordId && draft.ownerTab === identity.tab),
      );
      if (!isDirty) return;
      state.drafts.push({
        id: `draft_${identity.tab}_${recordId}`,
        recordId,
        recordTitle: record.title,
        ownerId: identity.id,
        ownerName: identity.name,
        ownerTab: identity.tab,
        title: payload.title,
        content: payload.content,
        status: payload.status,
        updatedAt: Date.now(),
      });
    });
    return true;
  }

  discardDraft(recordId: string, identity: Identity): void {
    this.commit((state) => {
      state.drafts = state.drafts.filter(
        (draft) =>
          !(draft.recordId === recordId && draft.ownerTab === identity.tab),
      );
    });
  }
}

export function getRecord(
  state: AppState,
  recordId: string,
): RecordItem | undefined {
  return state.records.find((record) => record.id === recordId);
}
