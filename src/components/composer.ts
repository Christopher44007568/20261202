import type { Outcome, SessionStatus, StepDraft } from "../models";
import { formatClock } from "../utils";
import type { ScreenshotGallery } from "./screenshot-gallery";

type DraftField = "action" | "expected" | "actual";

export class StepComposer extends HTMLElement {
  private draft: StepDraft | null = null;
  private status: SessionStatus = "recording";
  private gallery: ScreenshotGallery | null = null;
  private referenceInput: HTMLInputElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private errorElement: HTMLElement | null = null;
  private saveElement: HTMLElement | null = null;

  connectedCallback(): void {
    if (this.querySelector("form")) return;
    this.innerHTML = `
      <section class="composer-card" aria-labelledby="composer-title">
        <div class="composer-head">
          <div>
            <div class="section-kicker">Capture / 记录</div>
            <h2 id="composer-title">当前步骤</h2>
          </div>
          <div class="autosave" data-save-state="saved">
            <span class="autosave-dot" aria-hidden="true"></span>
            <span data-save-label>草稿已自动保存</span>
          </div>
        </div>

        <form class="composer-form" novalidate>
          <div class="field-block field-action">
            <label for="step-action">
              操作步骤 <span class="required-mark" aria-hidden="true">*</span>
            </label>
            <textarea
              id="step-action"
              name="action"
              rows="3"
              maxlength="2000"
              placeholder="描述你刚才做了什么，例如：在结账页点击「提交订单」"
              autocomplete="off"
            ></textarea>
            <div class="field-hint">
              <span data-action-error class="field-error" role="alert"></span>
              <span class="keyboard-hint">⌘ / Ctrl + Enter 提交</span>
            </div>
          </div>

          <div class="result-inputs">
            <div class="field-block">
              <label for="step-expected">预期结果</label>
              <textarea
                id="step-expected"
                name="expected"
                rows="3"
                maxlength="1500"
                placeholder="本应发生什么？"
                autocomplete="off"
              ></textarea>
            </div>
            <div class="field-block">
              <label for="step-actual">实际结果</label>
              <textarea
                id="step-actual"
                name="actual"
                rows="3"
                maxlength="1500"
                placeholder="实际发生了什么？"
                autocomplete="off"
              ></textarea>
            </div>
          </div>

          <div class="composer-meta-row">
            <div class="outcome-field">
              <span class="field-label">结果标记</span>
              <div class="outcome-switch" role="radiogroup" aria-label="结果标记">
                <button type="button" data-outcome="fail" aria-pressed="true">失败</button>
                <button type="button" data-outcome="pass" aria-pressed="false">通过</button>
                <button type="button" data-outcome="observe" aria-pressed="false">观察</button>
              </div>
            </div>
            <div class="record-now">
              <span>记录于</span>
              <b class="mono" data-record-time>00:00:00</b>
              <i data-paused-note hidden>暂停中</i>
            </div>
          </div>

          <div class="screenshot-field">
            <div class="screenshot-field-head">
              <label for="shot-reference">截图引用</label>
              <span>文件名、链接或本地图片；删除引用不会影响步骤文字</span>
            </div>
            <div class="shot-input-row">
              <input
                id="shot-reference"
                type="text"
                maxlength="500"
                placeholder="例如 checkout-error.png 或 https://…"
                autocomplete="off"
              >
              <button type="button" class="button button-quiet" data-add-reference>添加引用</button>
              <button type="button" class="button button-upload" data-upload>
                <span class="upload-icon" aria-hidden="true"></span>
                上传截图
              </button>
              <input data-file-input type="file" accept="image/*" multiple hidden>
            </div>
            <screenshot-gallery class="composer-gallery"></screenshot-gallery>
          </div>

          <div class="composer-actions">
            <button type="button" class="button button-text" data-clear-draft>清空草稿</button>
            <button type="submit" class="button button-primary">
              <span>提交步骤</span>
              <span class="button-arrow" aria-hidden="true">↗</span>
            </button>
          </div>
        </form>
      </section>
    `;
    this.gallery = this.querySelector<ScreenshotGallery>("screenshot-gallery");
    this.referenceInput = this.querySelector<HTMLInputElement>("#shot-reference");
    this.fileInput = this.querySelector<HTMLInputElement>("[data-file-input]");
    this.errorElement = this.querySelector<HTMLElement>("[data-action-error]");
    this.saveElement = this.querySelector<HTMLElement>(".autosave");
    this.bindEvents();
  }

  setModel(draft: StepDraft, force = false): void {
    this.draft = draft;
    if (!this.querySelector("form")) this.connectedCallback();
    if (force || !this.contains(document.activeElement)) {
      const fields: DraftField[] = ["action", "expected", "actual"];
      for (const field of fields) {
        const control = this.querySelector<HTMLTextAreaElement>(`[name="${field}"]`);
        if (control) control.value = draft[field];
      }
      this.setOutcome(draft.outcome);
    }
    if (this.gallery) this.gallery.screenshotsData = draft.screenshots;
  }

  setClock(elapsedMs: number, status: SessionStatus): void {
    this.status = status;
    const time = this.querySelector<HTMLElement>("[data-record-time]");
    const note = this.querySelector<HTMLElement>("[data-paused-note]");
    if (time) time.textContent = formatClock(elapsedMs);
    if (note) note.hidden = status !== "paused";
    this.dataset.status = status;
  }

  setSaveState(state: "saved" | "saving" | "error"): void {
    if (!this.saveElement) return;
    this.saveElement.dataset.saveState = state;
    const label = this.saveElement.querySelector("[data-save-label]");
    if (label) {
      label.textContent =
        state === "saving"
          ? "正在保存草稿…"
          : state === "error"
            ? "本地存储不可用"
            : "草稿已自动保存";
    }
  }

  showError(message: string): void {
    if (!this.errorElement) return;
    this.errorElement.textContent = message;
    const action = this.querySelector<HTMLTextAreaElement>("#step-action");
    action?.setAttribute("aria-invalid", "true");
    action?.focus();
  }

  clearError(): void {
    if (!this.errorElement) return;
    this.errorElement.textContent = "";
    this.querySelector("#step-action")?.removeAttribute("aria-invalid");
  }

  focusAction(): void {
    this.querySelector<HTMLTextAreaElement>("#step-action")?.focus();
  }

  private bindEvents(): void {
    this.addEventListener("input", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLTextAreaElement)) return;
      const name = target.name;
      if (name !== "action" && name !== "expected" && name !== "actual") return;
      this.clearError();
      this.dispatchEvent(
        new CustomEvent("draft-change", {
          bubbles: true,
          detail: { field: name as DraftField, value: target.value },
        }),
      );
    });

    this.querySelectorAll<HTMLButtonElement>("[data-outcome]").forEach((button) => {
      button.addEventListener("click", () => {
        const outcome = button.dataset.outcome as Outcome | undefined;
        if (!outcome) return;
        this.setOutcome(outcome);
        this.dispatchEvent(
          new CustomEvent("draft-change", {
            bubbles: true,
            detail: { field: "outcome", value: outcome },
          }),
        );
      });
    });

    this.querySelector("[data-add-reference]")?.addEventListener("click", () => {
      this.emitReference();
    });

    this.referenceInput?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      this.emitReference();
    });

    this.querySelector("[data-upload]")?.addEventListener("click", () => {
      this.fileInput?.click();
    });

    this.fileInput?.addEventListener("change", () => {
      const files = Array.from(this.fileInput?.files ?? []);
      if (files.length) {
        this.dispatchEvent(
          new CustomEvent("screenshot-files", { bubbles: true, detail: { files } }),
        );
      }
      if (this.fileInput) this.fileInput.value = "";
    });

    this.querySelector("[data-clear-draft]")?.addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("draft-clear", { bubbles: true }));
    });

    this.querySelector("form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.dispatchEvent(new CustomEvent("step-submit", { bubbles: true }));
    });

    this.querySelector("form")?.addEventListener("keydown", (event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (
        keyboardEvent.key === "Enter" &&
        (keyboardEvent.metaKey || keyboardEvent.ctrlKey)
      ) {
        keyboardEvent.preventDefault();
        this.dispatchEvent(new CustomEvent("step-submit", { bubbles: true }));
      }
    });
  }

  private emitReference(): void {
    const value = this.referenceInput?.value.trim() ?? "";
    if (!value) {
      this.referenceInput?.focus();
      this.dispatchEvent(
        new CustomEvent("reference-error", {
          bubbles: true,
          detail: { message: "请先填写截图文件名或链接" },
        }),
      );
      return;
    }
    this.dispatchEvent(
      new CustomEvent("reference-add", { bubbles: true, detail: { value } }),
    );
    if (this.referenceInput) this.referenceInput.value = "";
  }

  private setOutcome(outcome: Outcome): void {
    this.querySelectorAll<HTMLButtonElement>("[data-outcome]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.outcome === outcome));
    });
  }
}

customElements.define("step-composer", StepComposer);
