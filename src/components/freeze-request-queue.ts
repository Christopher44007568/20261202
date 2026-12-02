import { icons } from "../icons";
import type {
  AppState,
  FreezeRequest,
  Identity,
  RequestStatus,
} from "../types";
import {
  compactId,
  escapeHtml,
  formatDateTime,
  formatRemaining,
  initials,
  relativeTime,
} from "../utils";
import { queueStyles } from "./queue-styles";

export interface QueueData {
  state: AppState;
  identity: Identity;
  activeLock?: FreezeRequest;
  now: number;
}

const STATUS_META: Record<
  Exclude<RequestStatus, "pending">,
  { label: string; icon: string }
> = {
  approved: { label: "已批准", icon: icons.check },
  rejected: { label: "已拒绝", icon: icons.x },
  expired: { label: "已到期", icon: icons.clock },
};

export class FreezeRequestQueue extends HTMLElement {
  private data: QueueData | null = null;
  private tab: "queue" | "history" = "queue";
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  set model(value: QueueData) {
    this.data = value;
    this.render();
  }

  set currentTime(value: number) {
    if (!this.data) return;
    this.data = { ...this.data, now: value };
    const countdown = this.root.querySelector<HTMLTimeElement>(".queue-countdown");
    if (countdown && this.data.activeLock?.lockUntil) {
      countdown.textContent = formatRemaining(
        this.data.activeLock.lockUntil,
        value,
      );
    }
  }

  private pending(): FreezeRequest[] {
    if (!this.data) return [];
    return this.data.state.requests
      .filter((request) => request.status === "pending")
      .slice()
      .sort((a, b) => b.requestedAt - a.requestedAt);
  }

  private history(): FreezeRequest[] {
    if (!this.data) return [];
    return this.data.state.requests
      .filter((request) => request.status !== "pending")
      .slice()
      .sort(
        (a, b) =>
          (b.decidedAt ?? b.requestedAt) - (a.decidedAt ?? a.requestedAt),
      );
  }

  private render(): void {
    if (!this.data) return;
    const { identity, activeLock, now, state } = this.data;
    const pending = this.pending();
    const history = this.history();
    const draftCount = state.drafts.length;

    const pendingCards = pending
      .map((request) => this.renderPendingCard(request, identity, Boolean(activeLock), draftCount))
      .join("");
    const historyCards = history
      .map((request) => this.renderHistoryCard(request))
      .join("");
    const showQueue = this.tab === "queue";

    this.root.innerHTML = `
      <style>${queueStyles}</style>
      <section class="panel" aria-label="冻结申请队列">
        <header class="panel-head">
          <div>
            <div class="eyebrow">${icons.shield} Coordination / 协调</div>
            <h2>冻结申请</h2>
          </div>
          <button class="new-button" ${activeLock ? "disabled" : ""} title="${activeLock ? "已有生效中的冻结" : "申请冻结记录集合"}">
            ${icons.snowflake}<span>申请冻结</span>
          </button>
        </header>
        <div class="tabs" role="tablist">
          <button class="tab ${showQueue ? "is-active" : ""}" data-tab="queue" role="tab" aria-selected="${showQueue}">
            待处理 <b>${pending.length}</b>
          </button>
          <button class="tab ${!showQueue ? "is-active" : ""}" data-tab="history" role="tab" aria-selected="${!showQueue}">
            决策记录 <b>${history.length}</b>
          </button>
        </div>
        ${
          activeLock
            ? `
              <div class="active-lock">
                <div class="active-label">${icons.lock} ACTIVE FREEZE · 生效中</div>
                <strong>${escapeHtml(activeLock.requesterName)} 的申请已获批准</strong>
                <p>${escapeHtml(activeLock.reason)}</p>
                <div class="active-countdown">
                  <span>自动解锁倒计时</span>
                  <time class="queue-countdown">${formatRemaining(activeLock.lockUntil ?? 0, now)}</time>
                </div>
              </div>
            `
            : ""
        }
        <div class="cards" role="tabpanel">
          ${
            showQueue
              ? pendingCards ||
                `<div class="empty">
                  <div>
                    <div class="empty-icon">${icons.check}</div>
                    <strong>队列已清空</strong>
                    <p>新的冻结申请会在所有已打开的标签页中实时出现。</p>
                  </div>
                </div>`
              : historyCards ||
                `<div class="empty">
                  <div>
                    <div class="empty-icon">${icons.history}</div>
                    <strong>暂无决策记录</strong>
                    <p>批准、拒绝和到期事件都会保存在本机并同步到其他标签页。</p>
                  </div>
                </div>`
          }
        </div>
      </section>
    `;

    this.root
      .querySelectorAll<HTMLButtonElement>("[data-tab]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          this.tab = button.dataset.tab === "history" ? "history" : "queue";
          this.render();
        });
      });
    this.root
      .querySelector<HTMLButtonElement>(".new-button")
      ?.addEventListener("click", () => {
        this.emit("open-request");
      });
    this.root
      .querySelectorAll<HTMLButtonElement>("[data-action]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          this.emit("inspect-request", {
            requestId: button.dataset.id,
            decision: button.dataset.action,
          });
        });
      });
  }

  private renderPendingCard(
    request: FreezeRequest,
    identity: Identity,
    lockActive: boolean,
    draftCount: number,
  ): string {
    const own = request.requesterTab === identity.tab;
    return `
      <article class="request-card ${own ? "is-own" : ""}">
        <div class="card-top">
          <span class="avatar">${escapeHtml(initials(request.requesterName))}</span>
          <span class="who">
            <strong>${escapeHtml(request.requesterName)}</strong>
            <span>${relativeTime(request.requestedAt)} · TAB ${escapeHtml(request.requesterTab)}</span>
          </span>
          <span class="origin ${own ? "" : "remote"}">${own ? "本标签页" : "其他标签页"}</span>
        </div>
        <p class="reason">“${escapeHtml(request.reason)}”</p>
        <div class="meta-row">
          <span class="meta">${icons.clock}${request.durationMinutes} 分钟</span>
          <span class="meta">#${compactId(request.id)}</span>
          <span class="meta draft">${icons.edit}${draftCount} 份待处理修改</span>
        </div>
        <div class="card-actions">
          <button class="inspect" data-action="approved" data-id="${escapeHtml(request.id)}" ${lockActive ? "disabled" : ""}>
            ${icons.check}<span>检查并批准</span>
          </button>
          <button class="reject" data-action="rejected" data-id="${escapeHtml(request.id)}">
            ${icons.x}<span>拒绝</span>
          </button>
        </div>
      </article>
    `;
  }

  private renderHistoryCard(request: FreezeRequest): string {
    const meta = STATUS_META[request.status as Exclude<RequestStatus, "pending">];
    const actor =
      request.status === "expired"
        ? "本地时钟自动解锁"
        : request.decidedByName
          ? `${request.decidedByName} 处理`
          : "等待决策";
    const at = request.decidedAt ?? request.lockUntil ?? request.requestedAt;
    return `
      <article class="history-card">
        <div class="history-top">
          <span class="verdict ${request.status}">${meta.icon}${meta.label}</span>
          <span class="history-time">${formatDateTime(at)}</span>
        </div>
        <h3>${escapeHtml(request.requesterName)} 申请冻结 ${request.durationMinutes} 分钟</h3>
        <p>“${escapeHtml(request.reason)}”</p>
        ${request.decisionNote ? `<p class="history-note">决策备注：${escapeHtml(request.decisionNote)}</p>` : ""}
        <div class="history-meta">
          ${escapeHtml(actor)} · #${compactId(request.id)}
          ${request.lockUntil ? ` · 锁定至 ${formatDateTime(request.lockUntil)}` : ""}
        </div>
      </article>
    `;
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(
      new CustomEvent(name, { bubbles: true, composed: true, detail }),
    );
  }
}

customElements.define("freeze-request-queue", FreezeRequestQueue);
