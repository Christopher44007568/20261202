import { icons } from "../icons";
import type {
  AppState,
  Draft,
  FreezeRequest,
  Identity,
  RecordStatus,
} from "../types";
import { escapeHtml, formatDateTime, formatRemaining, relativeTime } from "../utils";
import { editorStyles } from "./editor-styles";

export interface EditorData {
  state: AppState;
  identity: Identity;
  selectedId: string;
  activeLock?: FreezeRequest;
}

interface EditorForm {
  title: string;
  content: string;
  status: RecordStatus;
}

export class FreezeEditor extends HTMLElement {
  private data: EditorData | null = null;
  private root: ShadowRoot;
  private form: EditorForm = { title: "", content: "", status: "stable" };
  private currentRecordId = "";
  private currentLockId = "";
  private currentRevision = -1;
  private now = Date.now();

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
  }

  set model(value: EditorData) {
    const previousRecordId = this.currentRecordId;
    const previousLockId = this.currentLockId;
    const previousRevision = this.currentRevision;
    this.data = value;
    const record = value.state.records.find(
      (item) => item.id === value.selectedId,
    );
    if (!record) {
      this.renderEmpty();
      return;
    }

    const ownDraft = this.findOwnDraft(record.id);
    const recordChanged = previousRecordId !== record.id;
    const lockChanged = previousLockId !== (value.activeLock?.id ?? "");
    const revisionChanged = previousRevision !== record.revision;
    this.currentRecordId = record.id;
    this.currentLockId = value.activeLock?.id ?? "";
    this.currentRevision = record.revision;

    if (recordChanged || revisionChanged || !this.root.querySelector(".form")) {
      this.form = ownDraft
        ? {
            title: ownDraft.title,
            content: ownDraft.content,
            status: ownDraft.status,
          }
        : {
            title: record.title,
            content: record.content,
            status: record.status,
          };
    }
    if (recordChanged || lockChanged || revisionChanged || !this.root.querySelector(".form")) {
      this.render();
    } else {
      this.updateDraftState();
    }
  }

  set currentTime(value: number) {
    this.now = value;
    this.updateCountdown();
  }

  private findOwnDraft(recordId: string): Draft | undefined {
    if (!this.data) return undefined;
    return this.data.state.drafts.find(
      (draft) =>
        draft.recordId === recordId &&
        draft.ownerTab === this.data?.identity.tab,
    );
  }

  private isDirty(): boolean {
    if (!this.data) return false;
    const record = this.data.state.records.find(
      (item) => item.id === this.currentRecordId,
    );
    if (!record) return false;
    return (
      record.title !== this.form.title ||
      record.content !== this.form.content ||
      record.status !== this.form.status
    );
  }

  private emit(name: string, detail?: unknown): void {
    this.dispatchEvent(
      new CustomEvent(name, { bubbles: true, composed: true, detail }),
    );
  }

  private updateDraftState(): void {
    const state = this.root.querySelector(".draft-state");
    if (!state) return;
    const dirty = this.isDirty();
    state.classList.toggle("is-dirty", dirty);
    state.textContent = dirty ? "草稿已自动留存在本机" : "没有待保存修改";
  }

  private updateCountdown(): void {
    const time = this.root.querySelector<HTMLTimeElement>(".lock-countdown");
    if (!time || !this.data?.activeLock?.lockUntil) return;
    time.textContent = formatRemaining(this.data.activeLock.lockUntil, this.now);
    time.dateTime = new Date(this.data.activeLock.lockUntil).toISOString();
  }

  private renderEmpty(): void {
    this.root.innerHTML = `
      <style>${editorStyles}</style>
      <section class="panel">
        <div class="empty">
          <div>${icons.file}<p>从左侧选择一条记录开始查看。</p></div>
        </div>
      </section>
    `;
  }

  private render(): void {
    if (!this.data) return;
    const record = this.data.state.records.find(
      (item) => item.id === this.currentRecordId,
    );
    if (!record) {
      this.renderEmpty();
      return;
    }
    const lock = this.data.activeLock;
    const ownDraft = this.findOwnDraft(record.id);
    const dirty = this.isDirty();
    const draftHint = ownDraft
      ? `草稿更新于 ${relativeTime(ownDraft.updatedAt)}`
      : "没有待保存修改";
    const readonly = Boolean(lock);

    this.root.innerHTML = `
      <style>${editorStyles}</style>
      <section class="panel" aria-label="记录编辑区">
        <header class="panel-head">
          <div>
            <div class="eyebrow">${icons.edit} Record / 当前记录</div>
            <span class="code">${escapeHtml(record.code)} · REV ${record.revision}</span>
          </div>
          <div class="head-meta">
            <strong>${escapeHtml(record.owner)}</strong>
            <span>更新于 ${formatDateTime(record.updatedAt)}</span>
          </div>
        </header>
        ${
          lock
            ? `
              <div class="lock-banner" role="status">
                <div class="lock-title">
                  ${icons.lock}
                  <span>${escapeHtml(lock.requesterName)} 申请冻结 · 当前只读</span>
                  <time class="lock-countdown">${formatRemaining(lock.lockUntil ?? 0, this.now)}</time>
                </div>
                <div class="lock-copy">
                  原因：${escapeHtml(lock.reason)} 你已有文字不会丢失，冻结到期后将继续保留在草稿中。
                </div>
              </div>
            `
            : ""
        }
        <form class="form" novalidate>
          <label class="field">
            <span class="field-label">记录标题 <small>${escapeHtml(record.code)}</small></span>
            <input
              data-field="title"
              value="${escapeHtml(this.form.title)}"
              ${readonly ? "readonly" : ""}
              aria-readonly="${readonly}"
            />
          </label>
          <label class="field">
            <span class="field-label">状态 <small>${readonly ? "冻结期间不可变更" : "选择记录当前阶段"}</small></span>
            <select data-field="status" ${readonly ? "disabled" : ""}>
              <option value="stable" ${this.form.status === "stable" ? "selected" : ""}>稳定</option>
              <option value="needs-review" ${this.form.status === "needs-review" ? "selected" : ""}>待复核</option>
              <option value="archived" ${this.form.status === "archived" ? "selected" : ""}>已归档</option>
            </select>
          </label>
          <label class="field">
            <span class="field-label">记录正文 <small>${this.form.content.length} 字</small></span>
            <textarea
              data-field="content"
              spellcheck="false"
              ${readonly ? "readonly" : ""}
              aria-readonly="${readonly}"
            >${escapeHtml(this.form.content)}</textarea>
          </label>
          <div class="message ${readonly ? "is-visible" : ""}" role="status">
            ${readonly ? `${icons.alert}<span>冻结期间输入被拦截。草稿仍自动留存在本机，解锁后可继续编辑。</span>` : ""}
          </div>
          <div class="form-foot">
            <span class="draft-state ${dirty ? "is-dirty" : ""}">
              ${dirty ? "草稿已自动留存在本机" : "没有待保存修改"}
            </span>
            <div class="actions">
              <button type="button" class="discard" ${readonly || !dirty ? "disabled" : ""}>
                ${icons.trash}<span>放弃草稿</span>
              </button>
              <button type="submit" class="primary" ${readonly ? "disabled" : ""}>
                ${icons.save}<span>保存记录</span>
              </button>
            </div>
          </div>
          ${ownDraft && !readonly ? `<div class="message is-visible" style="color:#8a6b3d">${icons.history}<span>${draftHint}，尚未写入集合。</span></div>` : ""}
        </form>
      </section>
    `;

    const form = this.root.querySelector<HTMLFormElement>(".form");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.handleSave();
    });
    form?.addEventListener("input", (event) => {
      this.handleInput(event);
    });
    form?.addEventListener("change", (event) => {
      this.handleInput(event);
    });
    if (readonly) {
      form?.addEventListener("beforeinput", (event) => {
        event.preventDefault();
        this.emitBlocked();
      });
      form?.addEventListener("pointerdown", (event) => {
        const target = event.target as HTMLElement;
        if (target.matches("input, textarea, select")) this.emitBlocked();
      });
    }
    this.root
      .querySelector<HTMLButtonElement>(".discard")
      ?.addEventListener("click", () => {
        if (this.data?.activeLock) {
          this.emitBlocked();
          return;
        }
        const record = this.data?.state.records.find(
          (item) => item.id === this.currentRecordId,
        );
        if (!record) return;
        this.form = {
          title: record.title,
          content: record.content,
          status: record.status,
        };
        this.emit("discard-draft", { recordId: record.id });
        this.render();
      });
    this.updateCountdown();
  }

  private lastBlockedAt = 0;

  private emitBlocked(): void {
    if (Date.now() - this.lastBlockedAt < 900) return;
    this.lastBlockedAt = Date.now();
    const name = this.data?.activeLock?.requesterName ?? "其他操作人";
    this.emit("freeze-blocked", { name });
  }

  private handleInput(event: Event): void {
    if (this.data?.activeLock) {
      event.preventDefault();
      this.emitBlocked();
      return;
    }
    const target = event.target as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement;
    const field = target.dataset.field as keyof EditorForm | undefined;
    if (!field) return;
    this.form = { ...this.form, [field]: target.value };
    this.updateDraftState();
    this.emit("draft-change", {
      recordId: this.currentRecordId,
      title: this.form.title,
      content: this.form.content,
      status: this.form.status,
    });
  }

  private handleSave(): void {
    if (this.data?.activeLock) {
      this.emitBlocked();
      return;
    }
    this.emit("save-record", {
      recordId: this.currentRecordId,
      title: this.form.title,
      content: this.form.content,
      status: this.form.status,
    });
  }
}

customElements.define("freeze-editor", FreezeEditor);
