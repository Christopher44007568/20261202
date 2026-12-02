import { icons } from "../icons";
import type {
  AppState,
  Decision,
  Draft,
  FreezeRequest,
  Identity,
} from "../types";
import {
  durationLabel,
  escapeHtml,
  formatDateTime,
  initials,
  relativeTime,
} from "../utils";
import { dialogStyles } from "./dialog-styles";

export interface DialogData {
  state: AppState;
  identity: Identity;
}

export class FreezeDialog extends HTMLElement {
  private data: DialogData | null = null;
  private decision: Decision = "approved";
  private request: FreezeRequest | null = null;
  private drafts: Draft[] = [];
  private duration = 3;
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  set model(value: DialogData) {
    this.data = value;
  }

  openRequest(): void {
    if (!this.data) return;
    this.duration = 3;
    this.renderRequest();
    this.show();
  }

  openDecision(requestId: string, decision: Decision): void {
    if (!this.data) return;
    const request = this.data.state.requests.find(
      (item) => item.id === requestId,
    );
    if (!request || request.status !== "pending") return;
    this.decision = decision;
    this.request = request;
    this.drafts = this.data.state.drafts.slice();
    this.renderDecision();
    this.show();
  }

  close(): void {
    const dialog = this.root.querySelector<HTMLDialogElement>("dialog");
    if (dialog?.open) dialog.close();
  }

  private show(): void {
    requestAnimationFrame(() => {
      const dialog = this.root.querySelector<HTMLDialogElement>("dialog");
      if (dialog && !dialog.open) dialog.showModal();
    });
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(
      new CustomEvent(name, { bubbles: true, composed: true, detail }),
    );
  }

  private bindShell(): void {
    this.root
      .querySelector<HTMLButtonElement>(".close")
      ?.addEventListener("click", () => this.close());
    this.root
      .querySelector<HTMLButtonElement>("[data-cancel]")
      ?.addEventListener("click", () => this.close());
    this.root
      .querySelector<HTMLDialogElement>("dialog")
      ?.addEventListener("close", () => {});
  }

  private renderRequest(): void {
    if (!this.data) return;
    this.root.innerHTML = `
      <style>${dialogStyles}</style>
      <dialog aria-labelledby="request-title">
        <form class="modal-body" method="dialog" novalidate>
          <header class="modal-head">
            <span class="modal-icon">${icons.snowflake}</span>
            <div class="modal-heading">
              <div class="kicker">NEW FREEZE REQUEST</div>
              <h2 id="request-title">申请冻结记录集合</h2>
            </div>
            <button type="button" class="close" aria-label="关闭">${icons.x}</button>
          </header>
          <div class="scroll">
            <div class="persona-strip">
              ${icons.users}
              <span>将以 <strong>${escapeHtml(this.data.identity.name)}</strong> · TAB ${escapeHtml(this.data.identity.tab)} 发出申请，其他标签页会实时收到。</span>
            </div>
            <label class="field">
              <span class="field-label">
                <span>冻结原因</span>
                <small data-count>0 / 160</small>
              </span>
              <textarea
                name="reason"
                maxlength="160"
                placeholder="例如：归档导出前锁定客户字段，避免导出期间版本漂移。"
              ></textarea>
            </label>
            <div class="field">
              <span class="field-label"><span>期望冻结时长</span><small>到期后自动恢复编辑</small></span>
              <div class="duration-grid">
                ${[1, 3, 5, 10, 15]
                  .map(
                    (minutes) => `
                      <button type="button" class="duration ${minutes === this.duration ? "is-active" : ""}" data-duration="${minutes}">
                        ${minutes} 分钟
                      </button>
                    `,
                  )
                  .join("")}
              </div>
            </div>
            <div class="warning">
              ${icons.alert}
              <span>申请需要由协调人批准后才会生效。所有审批和到期记录仅保存在当前浏览器。</span>
            </div>
            <div class="warning" data-error hidden></div>
          </div>
          <footer class="actions">
            <button type="button" data-cancel>取消</button>
            <button type="submit" class="primary">${icons.snowflake}<span>发送冻结申请</span></button>
          </footer>
        </form>
      </dialog>
    `;
    this.bindShell();

    const textarea = this.root.querySelector<HTMLTextAreaElement>("textarea");
    const count = this.root.querySelector<HTMLElement>("[data-count]");
    textarea?.addEventListener("input", () => {
      if (count) count.textContent = `${textarea.value.length} / 160`;
    });
    this.root
      .querySelectorAll<HTMLButtonElement>("[data-duration]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          this.duration = Number(button.dataset.duration);
          this.root
            .querySelectorAll("[data-duration]")
            .forEach((item) => item.classList.remove("is-active"));
          button.classList.add("is-active");
        });
      });
    this.root
      .querySelector<HTMLFormElement>("form")
      ?.addEventListener("submit", (event) => {
        event.preventDefault();
        const value = textarea?.value.trim() ?? "";
        if (value.length < 4) {
          this.showError("请填写至少 4 个字的冻结原因。");
          textarea?.focus();
          return;
        }
        this.emit("request-submit", {
          reason: value,
          durationMinutes: this.duration,
        });
      });
  }

  private renderDecision(): void {
    if (!this.data || !this.request) return;
    const request = this.request;
    const approve = this.decision === "approved";
    const lockUntil = Date.now() + request.durationMinutes * 60_000;
    const draftMarkup = this.drafts.length
      ? `
        <div class="check-block">
          <div class="check-head">
            ${icons.edit}
            <strong>批准前检查 · 待处理修改</strong>
            <span>${this.drafts.length} 份</span>
          </div>
          <div class="drafts">
            ${this.drafts
              .slice(0, 5)
              .map(
                (draft) => `
                  <div class="draft">
                    <span class="draft-avatar">${escapeHtml(initials(draft.ownerName))}</span>
                    <div class="draft-main">
                      <strong>${escapeHtml(draft.recordTitle)} · ${escapeHtml(draft.ownerName)}</strong>
                      <p>标题「${escapeHtml(draft.title)}」/ 正文 ${draft.content.length} 字 · ${relativeTime(draft.updatedAt)} · TAB ${escapeHtml(draft.ownerTab)}</p>
                    </div>
                  </div>
                `,
              )
              .join("")}
            ${this.drafts.length > 5 ? `<div class="draft-main" style="padding:3px 5px;color:#8b8d83;font-size:8px">另有 ${this.drafts.length - 5} 份草稿未展开</div>` : ""}
          </div>
          <label class="confirm-check">
            <input type="checkbox" data-ack />
            <span>我已检查以上修改。批准后编辑会转为只读，但草稿不会丢失，解锁后可继续保存。</span>
          </label>
        </div>
      `
      : `
        <div class="check-block">
          <div class="check-head">${icons.check}<strong>批准前检查</strong><span>已完成</span></div>
          <div class="clean">${icons.check}<span>未发现待处理修改，可以安全进入冻结。</span></div>
        </div>
      `;

    this.root.innerHTML = `
      <style>${dialogStyles}</style>
      <dialog aria-labelledby="decision-title">
        <form class="modal-body" method="dialog" novalidate>
          <header class="modal-head">
            <span class="modal-icon" style="${approve ? "" : "background:#f0dfd5;color:#874b34"}">
              ${approve ? icons.lock : icons.x}
            </span>
            <div class="modal-heading">
              <div class="kicker">${approve ? "APPROVE FREEZE" : "REJECT REQUEST"}</div>
              <h2 id="decision-title">${approve ? "检查并批准冻结" : "拒绝冻结申请"}</h2>
            </div>
            <button type="button" class="close" aria-label="关闭">${icons.x}</button>
          </header>
          <div class="scroll">
            <div class="persona-strip">
              ${icons.users}
              <span>申请人 <strong>${escapeHtml(request.requesterName)}</strong> · TAB ${escapeHtml(request.requesterTab)} · ${relativeTime(request.requestedAt)}提交</span>
            </div>
            <div class="clean" style="align-items:flex-start">
              ${icons.snowflake}
              <span>“${escapeHtml(request.reason)}”<br />申请时长 ${durationLabel(request.durationMinutes)}</span>
            </div>
            ${approve ? draftMarkup : ""}
            ${
              approve
                ? `<div class="warning">${icons.clock}<span>批准后立即锁定至 <strong>${formatDateTime(lockUntil)}</strong>。其他标签页将同步切换为只读。</span></div>`
                : ""
            }
            <label class="field">
              <span class="field-label">
                <span>${approve ? "决策备注（选填）" : "拒绝理由（必填）"}</span>
                <small>会写入本机审计</small>
              </span>
              <textarea name="note" maxlength="180" placeholder="${approve ? "例如：已确认导出任务完成，可以锁定。" : "说明拒绝原因，便于申请人调整后再次提交。"}"></textarea>
            </label>
            <div class="warning" data-error hidden></div>
          </div>
          <footer class="actions">
            <button type="button" data-cancel>取消</button>
            <button type="submit" class="${approve ? "primary" : "danger"}" ${approve && this.drafts.length ? "disabled" : ""}>
              ${approve ? icons.check : icons.x}
              <span>${approve ? "确认批准并冻结" : "确认拒绝"}</span>
            </button>
          </footer>
        </form>
      </dialog>
    `;
    this.bindShell();

    const ack = this.root.querySelector<HTMLInputElement>("[data-ack]");
    const submit = this.root.querySelector<HTMLButtonElement>(
      "button[type='submit']",
    );
    ack?.addEventListener("change", () => {
      if (submit) submit.disabled = !ack.checked;
    });
    const note = this.root.querySelector<HTMLTextAreaElement>(
      "textarea[name='note']",
    );
    this.root
      .querySelector<HTMLFormElement>("form")
      ?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (approve && this.drafts.length && !ack?.checked) {
          this.showError("请先检查待处理修改并勾选确认。");
          return;
        }
        if (!approve && (note?.value.trim().length ?? 0) < 2) {
          this.showError("请填写至少 2 个字的拒绝理由。");
          note?.focus();
          return;
        }
        this.emit("decision-confirm", {
          requestId: request.id,
          decision: this.decision,
          note: note?.value.trim() ?? "",
        });
      });
  }

  private showError(message: string): void {
    const error = this.root.querySelector<HTMLElement>("[data-error]");
    if (!error) return;
    error.hidden = false;
    error.textContent = message;
  }
}

customElements.define("freeze-dialog", FreezeDialog);
