import "./components/clock";
import "./components/composer";
import "./components/screenshot-gallery";
import "./components/timeline";
import type { RecorderClock } from "./components/clock";
import type { StepComposer } from "./components/composer";
import type { EventTimeline } from "./components/timeline";
import type { Outcome, ScreenshotRef } from "./models";
import { RecorderStore } from "./store";
import {
  downloadText,
  formatClock,
  isValidHttpUrl,
  replayPayload,
  safeFilename,
  uid,
} from "./utils";

class ReproRecorder extends HTMLElement {
  private store = new RecorderStore();
  private clock: RecorderClock | null = null;
  private timeline: EventTimeline | null = null;
  private composer: StepComposer | null = null;
  private timerId: number | null = null;
  private titleInput: HTMLInputElement | null = null;
  private pauseButton: HTMLButtonElement | null = null;
  private statusChip: HTMLElement | null = null;
  private stepCount: HTMLElement | null = null;
  private shotCount: HTMLElement | null = null;
  private timelineMeta: HTMLElement | null = null;
  private persistedErrorShown = false;

  connectedCallback(): void {
    if (this.dataset.ready === "true") return;
    this.dataset.ready = "true";
    this.renderShell();
    this.collectElements();
    this.bindEvents();
    this.store.addEventListener("change", this.handleStoreChange);
    this.store.addEventListener("persist-error", this.handlePersistError);
    this.syncAll(true);
    this.startTimer();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener("change", this.handleStoreChange);
    this.store.removeEventListener("persist-error", this.handlePersistError);
    if (this.timerId !== null) window.clearInterval(this.timerId);
  }

  private renderShell(): void {
    const recovered = this.store.restored;
    const recoveredDraft = this.store.restoredDraft;
    this.innerHTML = `
      <a class="skip-link" href="#step-action">跳到记录表单</a>
      <div class="ambient-grid" aria-hidden="true"></div>
      <div class="app-shell">
        <header class="topbar">
          <div class="brand">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="brand-copy">
              <strong>STEPWISE</strong>
              <small>离线缺陷复现记录器</small>
            </span>
            <span class="offline-badge"><i aria-hidden="true"></i>OFFLINE</span>
          </div>
          <div class="topbar-actions">
            <button type="button" class="button button-export" data-export>
              <span class="download-icon" aria-hidden="true"></span>
              <span>导出事件序列</span>
            </button>
            <button type="button" class="button button-pause" data-pause title="暂停计时">
              <span class="pause-icon" aria-hidden="true"><i></i><i></i></span>
              <span data-pause-label>暂停</span>
            </button>
          </div>
        </header>

        <main class="page">
          <section class="hero" aria-labelledby="page-title">
            <div class="hero-copy">
              <div class="hero-eyebrow">
                <span class="status-chip" data-status-chip>
                  <i aria-hidden="true"></i><span data-status-label>记录中</span>
                </span>
                <span>自动保存已开启</span>
              </div>
              <h1 id="page-title">让每一次失败<br><em>都有迹可循。</em></h1>
              <p>按时间捕捉操作、预期与实际结果，把零散描述整理成可导出、可回放的复现证据。</p>
            </div>
            <recorder-clock></recorder-clock>
          </section>

          ${recovered ? `
            <section class="recovery-banner" role="status">
              <span class="recovery-icon" aria-hidden="true"></span>
              <div>
                <strong>已恢复上次记录</strong>
                <p>${this.store.snapshot.status === "paused" ? "计时保持暂停。" : "计时从上次状态继续。"}
                ${recoveredDraft ? "未提交的草稿与截图引用也已找回。" : "历史步骤已完整载入。"}</p>
              </div>
              <button type="button" class="recovery-dismiss" data-dismiss-recovery aria-label="关闭恢复提示">×</button>
            </section>
          ` : ""}

          <div class="workspace">
            <section class="timeline-column" aria-labelledby="timeline-title">
              <div class="session-card">
                <div class="title-field">
                  <label for="session-title">缺陷标题</label>
                  <input
                    id="session-title"
                    type="text"
                    maxlength="160"
                    autocomplete="off"
                    placeholder="给这次复现起个名字，例如：结账提交后状态未更新"
                  >
                </div>
                <div class="session-stats" aria-label="会话统计">
                  <div><b data-step-count>0</b><span>步骤</span></div>
                  <div><b data-shot-count>0</b><span>截图</span></div>
                  <div><b class="mono" data-session-duration>00:00:00</b><span>时长</span></div>
                </div>
              </div>

              <div class="timeline-heading">
                <div>
                  <span class="section-kicker">Sequence / 事件序列</span>
                  <h2 id="timeline-title">事件时间线</h2>
                </div>
                <span class="timeline-count" data-timeline-meta>等待记录</span>
              </div>
              <event-timeline></event-timeline>
            </section>

            <aside class="composer-column">
              <step-composer></step-composer>
              <section class="export-card" aria-labelledby="export-title">
                <div class="export-visual" aria-hidden="true">
                  <span class="replay-line line-1"></span>
                  <span class="replay-line line-2"></span>
                  <span class="replay-line line-3"></span>
                  <span class="replay-play"></span>
                </div>
                <div>
                  <span class="section-kicker">Replay / 回放</span>
                  <h3 id="export-title">可重放的事件序列</h3>
                  <p>导出为带相对时间戳的 JSON，截图引用和预期/实际结果一并保留。</p>
                  <div class="export-meta">
                    <span>stepwise.offline-repro</span>
                    <span>JSON v1</span>
                  </div>
                </div>
                <div class="export-actions">
                  <button type="button" class="button button-preview" data-export-preview>
                    预览
                  </button>
                  <button type="button" class="button button-download" data-export-secondary>
                    下载回放文件
                  </button>
                </div>
              </section>
              <div class="local-note">
                <span class="lock-icon" aria-hidden="true"></span>
                <p><strong>仅存储在这台设备</strong><br>不使用网络、不上传截图；刷新或强制关闭后可恢复。</p>
              </div>
            </aside>
          </div>
        </main>

        <footer class="app-footer">
          <span>STEPWISE / LOCAL-FIRST REPRO LOG</span>
          <span>所有时间均为相对会话起点</span>
        </footer>
      </div>
      <div class="toast-stack" aria-live="polite" aria-atomic="true"></div>
      <dialog class="replay-dialog" data-replay-dialog>
        <div class="dialog-head">
          <div>
            <span class="section-kicker">Replay preview</span>
            <h2>事件序列预览</h2>
          </div>
          <button type="button" class="dialog-close" data-dialog-close aria-label="关闭预览">×</button>
        </div>
        <div class="dialog-body" data-replay-content></div>
        <div class="dialog-actions">
          <button type="button" class="button button-quiet" data-dialog-close>关闭</button>
          <button type="button" class="button button-primary" data-dialog-download>下载 JSON</button>
        </div>
      </dialog>
    `;

    this.titleInput = this.querySelector("#session-title");
    if (this.titleInput) this.titleInput.value = this.store.snapshot.title;
  }

  private collectElements(): void {
    this.clock = this.querySelector<RecorderClock>("recorder-clock");
    this.timeline = this.querySelector<EventTimeline>("event-timeline");
    this.composer = this.querySelector<StepComposer>("step-composer");
    this.titleInput = this.querySelector("#session-title");
    this.pauseButton = this.querySelector("[data-pause]");
    this.statusChip = this.querySelector("[data-status-chip]");
    this.stepCount = this.querySelector("[data-step-count]");
    this.shotCount = this.querySelector("[data-shot-count]");
    this.timelineMeta = this.querySelector("[data-timeline-meta]");
  }

  private bindEvents(): void {
    this.querySelectorAll<HTMLElement>("[data-export], [data-export-secondary]").forEach(
      (button) => button.addEventListener("click", () => this.exportSequence()),
    );
    this.querySelector("[data-export-preview]")?.addEventListener("click", () => {
      this.openExportPreview();
    });
    this.querySelector("[data-pause]")?.addEventListener("click", () => {
      this.store.togglePause();
      this.showToast(
        this.store.snapshot.status === "paused"
          ? "计时已暂停，记录内容仍可继续编辑"
          : "计时已继续",
      );
    });

    this.titleInput?.addEventListener("input", () => {
      this.store.updateTitle(this.titleInput?.value ?? "");
      this.composer?.setSaveState("saved");
    });

    this.composer?.addEventListener("draft-change", (event) => {
      const detail = (event as CustomEvent<{ field: string; value: string }>).detail;
      if (!detail) return;
      this.composer?.setSaveState("saving");
      this.store.updateDraft({ [detail.field]: detail.value });
    });

    this.composer?.addEventListener("step-submit", () => this.submitStep());
    this.composer?.addEventListener("draft-clear", () => {
      this.store.clearDraft();
      this.composer?.setModel(this.store.snapshot.draft, true);
      this.showToast("草稿已清空");
    });
    this.composer?.addEventListener("reference-add", (event) => {
      const value = (event as CustomEvent<{ value: string }>).detail?.value.trim();
      if (value) this.addReference(value);
    });
    this.composer?.addEventListener("reference-error", (event) => {
      const message = (event as CustomEvent<{ message: string }>).detail?.message;
      if (message) this.showToast(message, "warning");
    });
    this.composer?.addEventListener("screenshot-files", (event) => {
      const files = (event as CustomEvent<{ files: File[] }>).detail?.files ?? [];
      void this.addScreenshotsFromFiles(files);
    });
    this.composer?.addEventListener("screenshot-remove", (event) => {
      const screenshotId = (event as CustomEvent<{ screenshotId: string }>).detail
        ?.screenshotId;
      if (!screenshotId) return;
      const removed = this.store.removeDraftScreenshot(screenshotId);
      if (removed) {
        this.composer?.setModel(this.store.snapshot.draft);
        this.showToast(`已移除截图引用「${removed}」，步骤文字保持不变`);
      }
    });

    this.timeline?.addEventListener("event-screenshot-remove", (event) => {
      const detail = (event as CustomEvent<{ eventId: string; screenshotId: string }>)
        .detail;
      if (!detail) return;
      const removed = this.store.removeEventScreenshot(
        detail.eventId,
        detail.screenshotId,
      );
      if (removed) {
        this.showToast(`已移除截图引用「${removed}」，步骤文字保持不变`);
      }
    });

    this.querySelector("[data-dismiss-recovery]")?.addEventListener("click", () => {
      this.querySelector(".recovery-banner")?.remove();
    });

    this.querySelector("[data-replay-dialog]")?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) {
        this.closeExportPreview();
      }
    });

    this.querySelectorAll("[data-dialog-close]").forEach((button) => {
      button.addEventListener("click", () => this.closeExportPreview());
    });
    this.querySelector("[data-dialog-download]")?.addEventListener("click", () => {
      this.exportSequence();
      this.closeExportPreview();
    });

    document.addEventListener("visibilitychange", this.handleVisibility);
    window.addEventListener("pagehide", this.handlePageHide);
    window.addEventListener("keydown", this.handleKeydown);
  }

  private submitStep(): void {
    this.composer?.clearError();
    const result = this.store.submitDraft();
    if (!result.ok) {
      this.composer?.showError("请填写操作步骤后再提交");
      this.showToast("操作步骤不能为空", "warning");
      return;
    }
    this.composer?.setModel(this.store.snapshot.draft, true);
    this.composer?.setSaveState("saved");
    this.showToast(`步骤 ${String(result.event?.sequence ?? 0).padStart(2, "0")} 已加入时间线`);
    this.composer?.focusAction();
  }

  private addReference(value: string): void {
    const isUrl = isValidHttpUrl(value);
    const screenshot: ScreenshotRef = {
      id: uid("shot"),
      name: value.length > 120 ? `${value.slice(0, 117)}…` : value,
      kind: "reference",
      url: isUrl ? value : "",
      addedAt: Date.now(),
    };
    this.store.addDraftScreenshot(screenshot);
    this.composer?.setModel(this.store.snapshot.draft);
    this.showToast("截图引用已添加");
  }

  private async addScreenshotsFromFiles(files: File[]): Promise<void> {
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        this.showToast(`「${file.name}」不是图片文件`, "warning");
        continue;
      }
      if (file.size > 12 * 1024 * 1024) {
        this.showToast(`「${file.name}」超过 12 MB，未添加`, "warning");
        continue;
      }
      try {
        const dataUrl = await compressImage(file);
        const screenshot: ScreenshotRef = {
          id: uid("shot"),
          name: file.name,
          kind: "upload",
          url: dataUrl,
          addedAt: Date.now(),
        };
        this.store.addDraftScreenshot(screenshot);
        this.composer?.setModel(this.store.snapshot.draft);
      } catch {
        this.showToast(`无法读取「${file.name}」`, "warning");
      }
    }
    if (files.length) this.showToast("本地截图已添加并离线保存");
  }

  private openExportPreview(): void {
    const dialog = this.querySelector<HTMLDialogElement>("[data-replay-dialog]");
    const content = this.querySelector<HTMLElement>("[data-replay-content]");
    if (!dialog || !content) return;
    const state = this.store.snapshot;
    const elapsed = this.store.elapsedMs();
    const events = state.events;
    content.innerHTML = `
      <div class="preview-summary">
        <div><span>会话</span><strong>${escapeText(state.title || "未命名缺陷")}</strong></div>
        <div><span>时长</span><strong class="mono">${formatClock(elapsed)}</strong></div>
        <div><span>事件</span><strong>${events.length}</strong></div>
        <div><span>序列版本</span><strong>JSON v1</strong></div>
      </div>
      <ol class="preview-sequence">
        ${events.length ? events.map((event) => `
          <li>
            <time class="mono">${formatClock(event.atMs)}</time>
            <span class="preview-outcome outcome-${event.outcome}">${outcomeText(event.outcome)}</span>
            <p>${escapeText(event.action)}</p>
          </li>
        `).join("") : "<li class=\"preview-empty\">暂无事件，仍可导出空序列。</li>"}
      </ol>
      <p class="preview-footnote">下载文件包含完整的相对时间、操作、预期结果、实际结果与截图引用。</p>
    `;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  private closeExportPreview(): void {
    const dialog = this.querySelector<HTMLDialogElement>("[data-replay-dialog]");
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  private exportSequence(): void {
    const state = this.store.snapshot;
    const elapsed = this.store.elapsedMs();
    const payload = replayPayload(state, elapsed);
    const stamp = new Date()
      .toISOString()
      .replaceAll("-", "")
      .replaceAll(":", "")
      .slice(0, 15);
    const filename = `${safeFilename(state.title)}-${stamp}.replay.json`;
    downloadText(filename, payload, "application/json");
    this.showToast(`已导出 ${state.events.length} 个事件，文件包含可重放时间序列`);
  }

  private syncAll(forceComposer = false): void {
    const state = this.store.snapshot;
    const elapsed = this.store.elapsedMs();
    this.clock?.update(elapsed, state.status, state.createdAt);
    this.composer?.setClock(elapsed, state.status);
    if (state.draft) this.composer?.setModel(state.draft, forceComposer);
    this.timeline && (this.timeline.eventsData = state.events);
    if (this.titleInput && document.activeElement !== this.titleInput) {
      this.titleInput.value = state.title;
    }
    this.updateStatus(state.status);
    this.updateStats(elapsed);
  }

  private updateStatus(status: "recording" | "paused"): void {
    const paused = status === "paused";
    if (this.statusChip) {
      this.statusChip.dataset.status = status;
      const label = this.statusChip.querySelector("[data-status-label]");
      if (label) label.textContent = paused ? "已暂停" : "记录中";
    }
    if (this.pauseButton) {
      this.pauseButton.dataset.paused = String(paused);
      this.pauseButton.title = paused ? "继续计时" : "暂停计时";
      const label = this.pauseButton.querySelector("[data-pause-label]");
      if (label) label.textContent = paused ? "继续" : "暂停";
    }
    this.dataset.status = status;
  }

  private updateStats(elapsed: number): void {
    const state = this.store.snapshot;
    const screenshots = state.events.reduce(
      (total, event) => total + event.screenshots.length,
      state.draft.screenshots.length,
    );
    if (this.stepCount) this.stepCount.textContent = String(state.events.length);
    if (this.shotCount) this.shotCount.textContent = String(screenshots);
    if (this.timelineMeta) {
      this.timelineMeta.textContent = state.events.length
        ? `${state.events.length} 个事件 · ${formatClock(elapsed)}`
        : "等待记录";
    }
    const duration = this.querySelector<HTMLElement>("[data-session-duration]");
    if (duration) duration.textContent = formatClock(elapsed);
  }

  private handleStoreChange = (event: Event): void => {
    const reason = (event as CustomEvent<{ reason: string }>).detail?.reason;
    if (reason === "draft") {
      this.composer?.setSaveState("saved");
      this.updateStats(this.store.elapsedMs());
      return;
    }
    if (reason === "draft-screenshot" || reason === "draft-clear") {
      this.composer?.setModel(this.store.snapshot.draft, reason === "draft-clear");
      this.updateStats(this.store.elapsedMs());
      return;
    }
    if (reason === "title") {
      this.composer?.setSaveState("saved");
      return;
    }
    this.syncAll(reason === "event-add" || reason === "status");
  };

  private handlePersistError = (): void => {
    this.composer?.setSaveState("error");
    if (!this.persistedErrorShown) {
      this.persistedErrorShown = true;
      this.showToast("浏览器本地存储空间不足，请导出数据或移除大截图", "warning");
    }
  };

  private startTimer(): void {
    if (this.timerId !== null) window.clearInterval(this.timerId);
    this.timerId = window.setInterval(() => {
      const state = this.store.snapshot;
      const elapsed = this.store.elapsedMs();
      this.clock?.update(elapsed, state.status, state.createdAt);
      this.composer?.setClock(elapsed, state.status);
      this.updateStats(elapsed);
    }, 500);
  }

  private handleVisibility = (): void => {
    if (document.visibilityState === "hidden") this.store.renameSession();
  };

  private handlePageHide = (): void => {
    this.store.renameSession();
  };

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") this.closeExportPreview();
  };

  private showToast(message: string, tone: "success" | "warning" = "success"): void {
    const stack = this.querySelector<HTMLElement>(".toast-stack");
    if (!stack) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.dataset.tone = tone;
    toast.innerHTML = `<span class="toast-icon" aria-hidden="true"></span><span></span>`;
    const label = toast.querySelector("span:last-child");
    if (label) label.textContent = message;
    stack.append(toast);
    window.setTimeout(() => toast.classList.add("toast-out"), 2600);
    window.setTimeout(() => toast.remove(), 3100);
  }
}

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function outcomeText(outcome: Outcome): string {
  return outcome === "pass" ? "通过" : outcome === "observe" ? "观察" : "失败";
}

async function compressImage(file: File): Promise<string> {
  const original = await readFileAsDataUrl(file);
  if (file.size <= 280 * 1024) return original;
  const image = await loadImage(original);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return original;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let quality = 0.82;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length > 380 * 1024 && quality > 0.45) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }
  return dataUrl;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image could not be decoded"));
    image.src = source;
  });
}

customElements.define("repro-recorder", ReproRecorder);
