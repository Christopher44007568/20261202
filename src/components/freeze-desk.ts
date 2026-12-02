import { deskStyles } from "./desk-styles";
import "./freeze-record-list";
import "./freeze-editor";
import "./freeze-request-queue";
import "./freeze-audit-log";
import "./freeze-dialog";
import {
  FreezeAuditLog,
  type AuditData,
} from "./freeze-audit-log";
import { FreezeDialog, type DialogData } from "./freeze-dialog";
import { FreezeEditor, type EditorData } from "./freeze-editor";
import {
  FreezeRecordList,
  type RecordListData,
} from "./freeze-record-list";
import {
  FreezeRequestQueue,
  type QueueData,
} from "./freeze-request-queue";
import { icons } from "../icons";
import {
  IDENTITY_NAMES,
  loadIdentity,
  renameIdentity,
} from "../identity";
import { FreezeStore } from "../store";
import type { Decision, Identity } from "../types";
import {
  escapeHtml,
  formatDateTime,
  formatRemaining,
  initials,
} from "../utils";

interface RecordSelectDetail {
  recordId: string;
}

interface DraftChangeDetail {
  recordId: string;
  title: string;
  content: string;
  status: "stable" | "needs-review" | "archived";
}

interface SaveRecordDetail extends DraftChangeDetail {}

interface InspectDetail {
  requestId: string;
  decision: Decision;
}

interface RequestSubmitDetail {
  reason: string;
  durationMinutes: number;
}

interface DecisionConfirmDetail {
  requestId: string;
  decision: Decision;
  note: string;
}

export class FreezeDesk extends HTMLElement {
  private root: ShadowRoot;
  private store: FreezeStore;
  private identity: Identity;
  private selectedId = "";
  private now = Date.now();
  private unsubscribe: (() => void) | null = null;
  private timer: number | null = null;
  private toastTimer: number | null = null;
  private recordList!: FreezeRecordList;
  private editor!: FreezeEditor;
  private queue!: FreezeRequestQueue;
  private audit!: FreezeAuditLog;
  private dialog!: FreezeDialog;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.store = new FreezeStore();
    this.identity = loadIdentity();
    this.selectedId = this.store.getSnapshot().records[0]?.id ?? "";
  }

  connectedCallback(): void {
    this.renderShell();
    this.unsubscribe = this.store.subscribe(() => this.syncModel());
    this.timer = window.setInterval(() => this.tick(), 1000);
    this.syncModel();
  }

  disconnectedCallback(): void {
    this.unsubscribe?.();
    if (this.timer !== null) window.clearInterval(this.timer);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <style>${deskStyles}</style>
      <div class="shell">
        <header class="topbar">
          <div class="topbar-inner">
            <div class="brand">
              <span class="brand-mark">${icons.snowflake}</span>
              <div class="brand-copy">
                <strong>冻结协调台</strong>
                <span>OFFLINE FREEZE DESK / LOCAL ONLY</span>
              </div>
            </div>
            <div class="top-actions">
              <span class="local-pill">本地离线协同</span>
              <button class="tab-button" data-open-tab title="打开第二个标签页，使用独立身份协同">
                ${icons.users}<span>协作标签页</span>
              </button>
              <div class="identity">
                <span class="avatar" data-avatar>${escapeHtml(initials(this.identity.name))}</span>
                <span class="identity-copy">
                  <select data-identity aria-label="当前操作人">
                    ${IDENTITY_NAMES.map(
                      (name) =>
                        `<option value="${name}" ${name === this.identity.name ? "selected" : ""}>${name}</option>`,
                    ).join("")}
                  </select>
                  <span>TAB ${escapeHtml(this.identity.tab)} · 本机</span>
                </span>
              </div>
            </div>
          </div>
        </header>
        <main>
          <section class="hero">
            <div>
              <div class="eyebrow">Collection control / 0054</div>
              <h1>让变更在最后一刻<br /><em>停下来。</em></h1>
              <p class="hero-copy">
                为记录集合发起冻结申请，在批准前检查所有<strong>待处理修改</strong>。
                冻结期间编辑自动转为只读并保留草稿；锁到期后恢复编辑，所有决策仍可追溯。
              </p>
            </div>
            <aside class="state-card" aria-label="集合实时状态">
              <div class="state-top">
                <span class="state-label">COLLECTION STATE</span>
                <time class="live-clock" data-clock></time>
              </div>
              <div class="state-main">
                <div>
                  <div class="state-title" data-state-title><span class="dot"></span>可编辑</div>
                  <div class="state-sub" data-state-sub>当前没有生效中的冻结</div>
                </div>
                <div class="lock-timer" data-lock-timer hidden></div>
              </div>
              <div class="state-metrics">
                <div class="metric"><span>待审申请</span><strong data-stat-pending>0</strong></div>
                <div class="metric"><span>待处理草稿</span><strong data-stat-drafts>0</strong></div>
                <div class="metric"><span>审计事件</span><strong data-stat-audit>0</strong></div>
              </div>
            </aside>
          </section>
          <section class="workspace" aria-label="冻结协调工作区">
            <freeze-record-list></freeze-record-list>
            <freeze-editor></freeze-editor>
            <freeze-request-queue></freeze-request-queue>
          </section>
          <div class="audit-wrap">
            <freeze-audit-log></freeze-audit-log>
          </div>
          <footer class="foot">
            <span>所有数据、草稿与审批记录均保存在本浏览器；不读取任何服务端资源。</span>
            <code>SYNC · BROADCASTCHANNEL + STORAGE EVENT</code>
          </footer>
        </main>
      </div>
      <div class="toast" role="status" aria-live="polite">
        ${icons.check}<span data-toast-text></span>
      </div>
      <freeze-dialog></freeze-dialog>
    `;

    this.recordList =
      this.root.querySelector<FreezeRecordList>("freeze-record-list")!;
    this.editor = this.root.querySelector<FreezeEditor>("freeze-editor")!;
    this.queue =
      this.root.querySelector<FreezeRequestQueue>("freeze-request-queue")!;
    this.audit = this.root.querySelector<FreezeAuditLog>("freeze-audit-log")!;
    this.dialog = this.root.querySelector<FreezeDialog>("freeze-dialog")!;
    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.addEventListener("record-select", (event) => {
      const detail = (event as CustomEvent<RecordSelectDetail>).detail;
      if (!detail?.recordId) return;
      this.selectedId = detail.recordId;
      this.syncModel();
    });

    this.root.addEventListener("draft-change", (event) => {
      const detail = (event as CustomEvent<DraftChangeDetail>).detail;
      if (!detail) return;
      const stored = this.store.upsertDraft(
        detail.recordId,
        {
          title: detail.title,
          content: detail.content,
          status: detail.status,
        },
        this.identity,
      );
      if (!stored) {
        this.showToast(
          "冻结已生效，输入已拦截；当前草稿仍保留在本机。",
          "warn",
        );
      }
    });

    this.root.addEventListener("save-record", (event) => {
      const detail = (event as CustomEvent<SaveRecordDetail>).detail;
      if (!detail) return;
      const result = this.store.saveRecord(
        detail.recordId,
        {
          title: detail.title,
          content: detail.content,
          status: detail.status,
        },
        this.identity,
      );
      this.showToast(result.message, result.ok ? "ok" : "warn");
    });

    this.root.addEventListener("discard-draft", (event) => {
      const detail = (event as CustomEvent<{ recordId: string }>).detail;
      if (!detail) return;
      this.store.discardDraft(detail.recordId, this.identity);
      this.showToast("草稿已放弃，记录恢复为最近保存版本。");
    });

    this.root.addEventListener("freeze-blocked", (event) => {
      const detail = (event as CustomEvent<{ name: string }>).detail;
      this.showToast(
        `${detail?.name ?? "其他操作人"} 已申请冻结，当前编辑为只读；草稿已保留。`,
        "warn",
      );
    });

    this.root.addEventListener("open-request", () => {
      this.dialog.openRequest();
    });

    this.root.addEventListener("inspect-request", (event) => {
      const detail = (event as CustomEvent<InspectDetail>).detail;
      if (!detail?.requestId) return;
      this.dialog.openDecision(detail.requestId, detail.decision);
    });

    this.root.addEventListener("request-submit", (event) => {
      const detail = (event as CustomEvent<RequestSubmitDetail>).detail;
      if (!detail) return;
      const result = this.store.requestFreeze(detail, this.identity);
      this.showToast(result.message, result.ok ? "ok" : "error");
      if (result.ok) this.dialog.close();
    });

    this.root.addEventListener("decision-confirm", (event) => {
      const detail = (event as CustomEvent<DecisionConfirmDetail>).detail;
      if (!detail) return;
      const result = this.store.decideRequest(
        detail.requestId,
        detail.decision,
        this.identity,
        detail.note,
      );
      this.showToast(result.message, result.ok ? "ok" : "error");
      this.dialog.close();
    });

    this.root
      .querySelector<HTMLSelectElement>("[data-identity]")
      ?.addEventListener("change", (event) => {
        const select = event.target as HTMLSelectElement;
        this.identity = renameIdentity(this.identity, select.value);
        const avatar = this.root.querySelector<HTMLElement>("[data-avatar]");
        if (avatar) avatar.textContent = initials(this.identity.name);
        this.syncModel();
      });

    this.root
      .querySelector<HTMLButtonElement>("[data-open-tab]")
      ?.addEventListener("click", () => {
        window.open(window.location.href, "_blank", "noopener,noreferrer");
        this.showToast("已打开新的协作标签页，两个标签页会实时同步。");
      });
  }

  private tick(): void {
    this.now = Date.now();
    const justExpired = this.store
      .getSnapshot()
      .requests.some(
        (request) =>
          request.status === "approved" &&
          (request.lockUntil ?? Number.POSITIVE_INFINITY) <= this.now,
      );
    if (justExpired) {
      this.showToast("冻结已到期，编辑权限已恢复，草稿仍然保留。");
    }
    this.store.reconcileExpired(this.now);
    this.updateLive();
    this.editor.currentTime = this.now;
    this.queue.currentTime = this.now;
  }

  private syncModel(): void {
    const state = this.store.getSnapshot();
    const activeLock = this.store.getActiveLock();
    const now = Date.now();

    const recordData: RecordListData = {
      state,
      identity: this.identity,
      selectedId: this.selectedId,
      activeLock,
    };
    const editorData: EditorData = {
      state,
      identity: this.identity,
      selectedId: this.selectedId,
      activeLock,
    };
    const queueData: QueueData = {
      state,
      identity: this.identity,
      activeLock,
      now,
    };
    const auditData: AuditData = { state };
    const dialogData: DialogData = { state, identity: this.identity };

    this.recordList.model = recordData;
    this.editor.model = editorData;
    this.queue.model = queueData;
    this.audit.model = auditData;
    this.dialog.model = dialogData;
    this.updateLive();
  }

  private updateLive(): void {
    const state = this.store.getSnapshot();
    const lock = this.store.getActiveLock(this.now);
    const clock = this.root.querySelector<HTMLElement>("[data-clock]");
    const title = this.root.querySelector<HTMLElement>("[data-state-title]");
    const sub = this.root.querySelector<HTMLElement>("[data-state-sub]");
    const timer = this.root.querySelector<HTMLElement>("[data-lock-timer]");
    const pending = this.root.querySelector<HTMLElement>("[data-stat-pending]");
    const drafts = this.root.querySelector<HTMLElement>("[data-stat-drafts]");
    const audit = this.root.querySelector<HTMLElement>("[data-stat-audit]");

    if (clock) {
      clock.textContent = new Intl.DateTimeFormat("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(this.now);
    }
    if (title) {
      title.classList.toggle("is-locked", Boolean(lock));
      title.innerHTML = `<span class="dot"></span>${lock ? "只读冻结" : "可编辑"}`;
    }
    if (sub) {
      sub.innerHTML = lock
        ? `由 <strong>${escapeHtml(lock.requesterName)}</strong> 申请 · 至 ${formatDateTime(lock.lockUntil ?? this.now)}`
        : "当前没有生效中的冻结";
    }
    if (timer) {
      timer.hidden = !lock;
      timer.textContent = lock?.lockUntil
        ? formatRemaining(lock.lockUntil, this.now)
        : "";
    }
    if (pending) {
      pending.textContent = String(
        state.requests.filter((request) => request.status === "pending").length,
      );
    }
    if (drafts) drafts.textContent = String(state.drafts.length);
    if (audit) audit.textContent = String(state.audit.length);
  }

  private showToast(
    message: string,
    tone: "ok" | "warn" | "error" = "ok",
  ): void {
    const toast = this.root.querySelector<HTMLElement>(".toast");
    const text = this.root.querySelector<HTMLElement>("[data-toast-text]");
    if (!toast || !text) return;
    text.textContent = message;
    toast.classList.remove("warn", "error", "is-visible");
    if (tone !== "ok") toast.classList.add(tone);
    toast.classList.add("is-visible");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 3600);
  }
}

customElements.define("freeze-desk", FreezeDesk);
