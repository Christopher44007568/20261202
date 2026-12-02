"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/utils.ts
  function uid(prefix = "id") {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1e3));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total % 3600 / 60);
    const seconds = total % 60;
    return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
  }
  function formatDateTime(timestamp) {
    if (!Number.isFinite(timestamp)) return "\u2014";
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    }).format(new Date(timestamp));
  }
  function escapeHtml(value) {
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }
  function downloadText(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function safeFilename(value) {
    const normalized = value.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-").slice(0, 48);
    return normalized || "repro-session";
  }
  function isValidHttpUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }
  function replayPayload(state, elapsedMs) {
    const events = [...state.events].sort((a, b) => a.atMs - b.atMs);
    const exportedAt = Date.now();
    return JSON.stringify(
      {
        format: "stepwise.offline-repro",
        version: 1,
        exportedAt: new Date(exportedAt).toISOString(),
        session: {
          id: state.sessionId,
          title: state.title.trim() || "\u672A\u547D\u540D\u7F3A\u9677",
          createdAt: new Date(state.createdAt).toISOString(),
          recordedDurationMs: Math.floor(elapsedMs),
          recordedDuration: formatClock(elapsedMs),
          statusAtExport: state.status
        },
        replay: {
          clock: "relative",
          origin: "session-start",
          durationMs: Math.floor(elapsedMs),
          events: events.map((event) => ({
            sequence: event.sequence,
            atMs: event.atMs,
            at: formatClock(event.atMs),
            type: "recorded-step",
            wasPaused: event.wasPaused,
            recordedAt: new Date(event.recordedAt).toISOString(),
            action: event.action,
            expected: event.expected,
            actual: event.actual,
            outcome: event.outcome,
            screenshots: event.screenshots.map((shot) => ({
              id: shot.id,
              name: shot.name,
              kind: shot.kind,
              src: shot.url,
              addedAt: new Date(shot.addedAt).toISOString()
            }))
          }))
        }
      },
      null,
      2
    );
  }

  // src/components/clock.ts
  var RecorderClock = class extends HTMLElement {
    constructor() {
      super(...arguments);
      __publicField(this, "timeElement", null);
      __publicField(this, "statusElement", null);
      __publicField(this, "startedElement", null);
      __publicField(this, "lastStatus", null);
    }
    connectedCallback() {
      if (this.timeElement) return;
      this.innerHTML = `
      <div class="clock-label">
        <span class="live-dot" aria-hidden="true"></span>
        <span class="clock-caption">\u5DF2\u8BB0\u5F55\u65F6\u957F</span>
      </div>
      <div class="clock-time" data-clock-time aria-live="off">00:00:00</div>
      <div class="clock-meta">
        <span data-clock-status>\u8BB0\u5F55\u4E2D</span>
        <span class="clock-divider" aria-hidden="true"></span>
        <span data-clock-started>\u5F00\u59CB\u4E8E \u2014</span>
      </div>
    `;
      this.timeElement = this.querySelector("[data-clock-time]");
      this.statusElement = this.querySelector("[data-clock-status]");
      this.startedElement = this.querySelector("[data-clock-started]");
    }
    update(elapsedMs, status, createdAt) {
      if (!this.timeElement) this.connectedCallback();
      if (this.timeElement) this.timeElement.textContent = formatClock(elapsedMs);
      if (this.statusElement) {
        this.statusElement.textContent = status === "paused" ? "\u8BA1\u65F6\u5DF2\u6682\u505C" : "\u8BA1\u65F6\u4E2D";
      }
      if (this.startedElement) {
        this.startedElement.textContent = `\u4F1A\u8BDD\u5F00\u59CB ${formatDateTime(createdAt).slice(-8)}`;
      }
      if (this.lastStatus !== status) {
        this.dataset.status = status;
        this.lastStatus = status;
      }
    }
  };
  customElements.define("recorder-clock", RecorderClock);

  // src/components/composer.ts
  var StepComposer = class extends HTMLElement {
    constructor() {
      super(...arguments);
      __publicField(this, "draft", null);
      __publicField(this, "status", "recording");
      __publicField(this, "gallery", null);
      __publicField(this, "referenceInput", null);
      __publicField(this, "fileInput", null);
      __publicField(this, "errorElement", null);
      __publicField(this, "saveElement", null);
    }
    connectedCallback() {
      if (this.querySelector("form")) return;
      this.innerHTML = `
      <section class="composer-card" aria-labelledby="composer-title">
        <div class="composer-head">
          <div>
            <div class="section-kicker">Capture / \u8BB0\u5F55</div>
            <h2 id="composer-title">\u5F53\u524D\u6B65\u9AA4</h2>
          </div>
          <div class="autosave" data-save-state="saved">
            <span class="autosave-dot" aria-hidden="true"></span>
            <span data-save-label>\u8349\u7A3F\u5DF2\u81EA\u52A8\u4FDD\u5B58</span>
          </div>
        </div>

        <form class="composer-form" novalidate>
          <div class="field-block field-action">
            <label for="step-action">
              \u64CD\u4F5C\u6B65\u9AA4 <span class="required-mark" aria-hidden="true">*</span>
            </label>
            <textarea
              id="step-action"
              name="action"
              rows="3"
              maxlength="2000"
              placeholder="\u63CF\u8FF0\u4F60\u521A\u624D\u505A\u4E86\u4EC0\u4E48\uFF0C\u4F8B\u5982\uFF1A\u5728\u7ED3\u8D26\u9875\u70B9\u51FB\u300C\u63D0\u4EA4\u8BA2\u5355\u300D"
              autocomplete="off"
            ></textarea>
            <div class="field-hint">
              <span data-action-error class="field-error" role="alert"></span>
              <span class="keyboard-hint">\u2318 / Ctrl + Enter \u63D0\u4EA4</span>
            </div>
          </div>

          <div class="result-inputs">
            <div class="field-block">
              <label for="step-expected">\u9884\u671F\u7ED3\u679C</label>
              <textarea
                id="step-expected"
                name="expected"
                rows="3"
                maxlength="1500"
                placeholder="\u672C\u5E94\u53D1\u751F\u4EC0\u4E48\uFF1F"
                autocomplete="off"
              ></textarea>
            </div>
            <div class="field-block">
              <label for="step-actual">\u5B9E\u9645\u7ED3\u679C</label>
              <textarea
                id="step-actual"
                name="actual"
                rows="3"
                maxlength="1500"
                placeholder="\u5B9E\u9645\u53D1\u751F\u4E86\u4EC0\u4E48\uFF1F"
                autocomplete="off"
              ></textarea>
            </div>
          </div>

          <div class="composer-meta-row">
            <div class="outcome-field">
              <span class="field-label">\u7ED3\u679C\u6807\u8BB0</span>
              <div class="outcome-switch" role="radiogroup" aria-label="\u7ED3\u679C\u6807\u8BB0">
                <button type="button" data-outcome="fail" aria-pressed="true">\u5931\u8D25</button>
                <button type="button" data-outcome="pass" aria-pressed="false">\u901A\u8FC7</button>
                <button type="button" data-outcome="observe" aria-pressed="false">\u89C2\u5BDF</button>
              </div>
            </div>
            <div class="record-now">
              <span>\u8BB0\u5F55\u4E8E</span>
              <b class="mono" data-record-time>00:00:00</b>
              <i data-paused-note hidden>\u6682\u505C\u4E2D</i>
            </div>
          </div>

          <div class="screenshot-field">
            <div class="screenshot-field-head">
              <label for="shot-reference">\u622A\u56FE\u5F15\u7528</label>
              <span>\u6587\u4EF6\u540D\u3001\u94FE\u63A5\u6216\u672C\u5730\u56FE\u7247\uFF1B\u5220\u9664\u5F15\u7528\u4E0D\u4F1A\u5F71\u54CD\u6B65\u9AA4\u6587\u5B57</span>
            </div>
            <div class="shot-input-row">
              <input
                id="shot-reference"
                type="text"
                maxlength="500"
                placeholder="\u4F8B\u5982 checkout-error.png \u6216 https://\u2026"
                autocomplete="off"
              >
              <button type="button" class="button button-quiet" data-add-reference>\u6DFB\u52A0\u5F15\u7528</button>
              <button type="button" class="button button-upload" data-upload>
                <span class="upload-icon" aria-hidden="true"></span>
                \u4E0A\u4F20\u622A\u56FE
              </button>
              <input data-file-input type="file" accept="image/*" multiple hidden>
            </div>
            <screenshot-gallery class="composer-gallery"></screenshot-gallery>
          </div>

          <div class="composer-actions">
            <button type="button" class="button button-text" data-clear-draft>\u6E05\u7A7A\u8349\u7A3F</button>
            <button type="submit" class="button button-primary">
              <span>\u63D0\u4EA4\u6B65\u9AA4</span>
              <span class="button-arrow" aria-hidden="true">\u2197</span>
            </button>
          </div>
        </form>
      </section>
    `;
      this.gallery = this.querySelector("screenshot-gallery");
      this.referenceInput = this.querySelector("#shot-reference");
      this.fileInput = this.querySelector("[data-file-input]");
      this.errorElement = this.querySelector("[data-action-error]");
      this.saveElement = this.querySelector(".autosave");
      this.bindEvents();
    }
    setModel(draft, force = false) {
      this.draft = draft;
      if (!this.querySelector("form")) this.connectedCallback();
      if (force || !this.contains(document.activeElement)) {
        const fields = ["action", "expected", "actual"];
        for (const field of fields) {
          const control = this.querySelector(`[name="${field}"]`);
          if (control) control.value = draft[field];
        }
        this.setOutcome(draft.outcome);
      }
      if (this.gallery) this.gallery.screenshotsData = draft.screenshots;
    }
    setClock(elapsedMs, status) {
      this.status = status;
      const time = this.querySelector("[data-record-time]");
      const note = this.querySelector("[data-paused-note]");
      if (time) time.textContent = formatClock(elapsedMs);
      if (note) note.hidden = status !== "paused";
      this.dataset.status = status;
    }
    setSaveState(state) {
      if (!this.saveElement) return;
      this.saveElement.dataset.saveState = state;
      const label = this.saveElement.querySelector("[data-save-label]");
      if (label) {
        label.textContent = state === "saving" ? "\u6B63\u5728\u4FDD\u5B58\u8349\u7A3F\u2026" : state === "error" ? "\u672C\u5730\u5B58\u50A8\u4E0D\u53EF\u7528" : "\u8349\u7A3F\u5DF2\u81EA\u52A8\u4FDD\u5B58";
      }
    }
    showError(message) {
      if (!this.errorElement) return;
      this.errorElement.textContent = message;
      const action = this.querySelector("#step-action");
      action?.setAttribute("aria-invalid", "true");
      action?.focus();
    }
    clearError() {
      if (!this.errorElement) return;
      this.errorElement.textContent = "";
      this.querySelector("#step-action")?.removeAttribute("aria-invalid");
    }
    focusAction() {
      this.querySelector("#step-action")?.focus();
    }
    bindEvents() {
      this.addEventListener("input", (event) => {
        const target = event.target;
        if (!(target instanceof HTMLTextAreaElement)) return;
        const name = target.name;
        if (name !== "action" && name !== "expected" && name !== "actual") return;
        this.clearError();
        this.dispatchEvent(
          new CustomEvent("draft-change", {
            bubbles: true,
            detail: { field: name, value: target.value }
          })
        );
      });
      this.querySelectorAll("[data-outcome]").forEach((button) => {
        button.addEventListener("click", () => {
          const outcome = button.dataset.outcome;
          if (!outcome) return;
          this.setOutcome(outcome);
          this.dispatchEvent(
            new CustomEvent("draft-change", {
              bubbles: true,
              detail: { field: "outcome", value: outcome }
            })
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
            new CustomEvent("screenshot-files", { bubbles: true, detail: { files } })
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
        const keyboardEvent = event;
        if (keyboardEvent.key === "Enter" && (keyboardEvent.metaKey || keyboardEvent.ctrlKey)) {
          keyboardEvent.preventDefault();
          this.dispatchEvent(new CustomEvent("step-submit", { bubbles: true }));
        }
      });
    }
    emitReference() {
      const value = this.referenceInput?.value.trim() ?? "";
      if (!value) {
        this.referenceInput?.focus();
        this.dispatchEvent(
          new CustomEvent("reference-error", {
            bubbles: true,
            detail: { message: "\u8BF7\u5148\u586B\u5199\u622A\u56FE\u6587\u4EF6\u540D\u6216\u94FE\u63A5" }
          })
        );
        return;
      }
      this.dispatchEvent(
        new CustomEvent("reference-add", { bubbles: true, detail: { value } })
      );
      if (this.referenceInput) this.referenceInput.value = "";
    }
    setOutcome(outcome) {
      this.querySelectorAll("[data-outcome]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.outcome === outcome));
      });
    }
  };
  customElements.define("step-composer", StepComposer);

  // src/components/screenshot-gallery.ts
  var ScreenshotGallery = class extends HTMLElement {
    constructor() {
      super(...arguments);
      __publicField(this, "screenshots", []);
      __publicField(this, "handleClick", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const removeButton = target.closest("[data-remove-screenshot]");
        if (removeButton) {
          const screenshotId = removeButton.dataset.removeScreenshot;
          if (screenshotId) {
            this.dispatchEvent(
              new CustomEvent("screenshot-remove", {
                bubbles: true,
                detail: { screenshotId }
              })
            );
          }
        }
      });
    }
    connectedCallback() {
      this.addEventListener("click", this.handleClick);
    }
    disconnectedCallback() {
      this.removeEventListener("click", this.handleClick);
    }
    set screenshotsData(value) {
      this.screenshots = value;
      this.render();
    }
    get screenshotsData() {
      return this.screenshots;
    }
    render() {
      if (!this.screenshots.length) {
        this.innerHTML = "";
        this.hidden = true;
        return;
      }
      this.hidden = false;
      this.innerHTML = `
      <div class="screenshot-grid">
        ${this.screenshots.map((shot) => this.renderShot(shot)).join("")}
      </div>
    `;
    }
    renderShot(shot) {
      const name = escapeHtml(shot.name);
      const isImage = shot.kind === "upload" && shot.url.startsWith("data:image/");
      const preview = isImage ? `<img src="${escapeHtml(shot.url)}" alt="${name}" loading="lazy">` : `<div class="shot-placeholder" aria-hidden="true"><span class="shot-glyph"></span></div>`;
      const body = shot.url && !isImage ? `<a href="${escapeHtml(shot.url)}" target="_blank" rel="noreferrer noopener" class="shot-preview">${preview}</a>` : `<div class="shot-preview">${preview}</div>`;
      return `
      <figure class="shot-card" data-screenshot-id="${escapeHtml(shot.id)}">
        ${body}
        <figcaption>
          <span class="shot-name" title="${name}">${name}</span>
          <span class="shot-kind">${shot.kind === "upload" ? "\u672C\u5730\u622A\u56FE" : "\u5F15\u7528"}</span>
        </figcaption>
        <button
          type="button"
          class="shot-remove"
          data-remove-screenshot="${escapeHtml(shot.id)}"
          aria-label="\u5220\u9664\u622A\u56FE\u5F15\u7528\uFF1A${name}"
          title="\u4EC5\u5220\u9664\u6B64\u622A\u56FE\u5F15\u7528"
        >\xD7</button>
      </figure>
    `;
    }
  };
  customElements.define("screenshot-gallery", ScreenshotGallery);

  // src/models.ts
  var STORAGE_KEY = "stepwise-repro-recorder:v1";
  var OUTCOME_LABELS = {
    fail: "\u5931\u8D25",
    pass: "\u901A\u8FC7",
    observe: "\u89C2\u5BDF"
  };
  function emptyDraft() {
    return {
      action: "",
      expected: "",
      actual: "",
      outcome: "fail",
      screenshots: []
    };
  }

  // src/components/timeline.ts
  var EventTimeline = class extends HTMLElement {
    constructor() {
      super(...arguments);
      __publicField(this, "events", []);
      __publicField(this, "handleScreenshotRemove", (event) => {
        if (!(event instanceof CustomEvent)) return;
        const eventId = event.target instanceof Element ? event.target.closest(".event-card")?.dataset.eventId : void 0;
        const screenshotId = event.detail?.screenshotId;
        if (!eventId || !screenshotId) return;
        event.stopPropagation();
        this.dispatchEvent(
          new CustomEvent("event-screenshot-remove", {
            bubbles: true,
            detail: { eventId, screenshotId }
          })
        );
      });
    }
    connectedCallback() {
      this.addEventListener("screenshot-remove", this.handleScreenshotRemove);
      if (!this.hasAttribute("rendered")) this.render();
    }
    disconnectedCallback() {
      this.removeEventListener("screenshot-remove", this.handleScreenshotRemove);
    }
    set eventsData(value) {
      this.events = value;
      this.render();
    }
    render() {
      this.setAttribute("rendered", "");
      if (!this.events.length) {
        this.innerHTML = `
        <div class="timeline-empty">
          <div class="empty-orbit" aria-hidden="true">
            <span class="empty-orbit-core">01</span>
          </div>
          <p class="empty-kicker">\u7B49\u5F85\u7B2C\u4E00\u4E2A\u4E8B\u4EF6</p>
          <h3>\u590D\u73B0\u8FC7\u7A0B\u4ECE\u8FD9\u91CC\u5F00\u59CB</h3>
          <p>\u5728\u53F3\u4FA7\u5199\u4E0B\u64CD\u4F5C\u6B65\u9AA4\uFF0C\u63D0\u4EA4\u540E\u4F1A\u6309\u65F6\u95F4\u987A\u5E8F\u5F62\u6210\u53EF\u56DE\u653E\u7684\u4E8B\u4EF6\u5E8F\u5217\u3002</p>
        </div>
      `;
        return;
      }
      this.innerHTML = `
      <ol class="timeline-list" aria-label="\u5DF2\u8BB0\u5F55\u4E8B\u4EF6">
        ${this.events.map((event, index) => {
        const previous = index > 0 ? this.events[index - 1] : void 0;
        return this.renderEvent(event, previous);
      }).join("")}
      </ol>
    `;
      this.querySelectorAll(".event-card").forEach((card) => {
        const event = this.events.find((item) => item.id === card.dataset.eventId);
        const gallery = card.querySelector("screenshot-gallery");
        if (event && gallery) gallery.screenshotsData = event.screenshots;
      });
    }
    renderEvent(event, previous) {
      const gap = previous ? event.atMs - previous.atMs : event.atMs;
      const action = escapeHtml(event.action || "\u672A\u586B\u5199\u64CD\u4F5C\u6B65\u9AA4").replaceAll("\n", "<br>");
      const expected = event.expected.trim() ? escapeHtml(event.expected).replaceAll("\n", "<br>") : `<span class="result-empty">\u672A\u586B\u5199\u9884\u671F\u7ED3\u679C</span>`;
      const actual = event.actual.trim() ? escapeHtml(event.actual).replaceAll("\n", "<br>") : `<span class="result-empty">\u672A\u586B\u5199\u5B9E\u9645\u7ED3\u679C</span>`;
      const pausedBadge = event.wasPaused ? `<span class="paused-badge">\u6682\u505C\u65F6\u8BB0\u5F55</span>` : "";
      return `
      <li>
        <article class="event-card" data-event-id="${escapeHtml(event.id)}">
          <div class="event-rail" aria-hidden="true">
            <span class="event-number">${String(event.sequence).padStart(2, "0")}</span>
          </div>
          <div class="event-body">
            <div class="event-head">
              <div class="event-tags">
                <span class="event-sequence">\u6B65\u9AA4 ${String(event.sequence).padStart(2, "0")}</span>
                <span class="outcome outcome-${event.outcome}">${OUTCOME_LABELS[event.outcome]}</span>
                ${pausedBadge}
              </div>
              <div class="event-timing">
                <time class="mono event-clock" datetime="${event.atMs}">${formatClock(event.atMs)}</time>
                <span class="event-gap">${previous ? `\u8DDD\u4E0A\u4E00\u6B65 +${formatClock(gap)}` : "\u4F1A\u8BDD\u8D77\u70B9"}</span>
              </div>
            </div>
            <h3 class="event-action">${action}</h3>
            <div class="result-grid">
              <div class="result result-expected">
                <span class="result-label"><i aria-hidden="true"></i>\u9884\u671F\u7ED3\u679C</span>
                <p>${expected}</p>
              </div>
              <div class="result result-actual">
                <span class="result-label"><i aria-hidden="true"></i>\u5B9E\u9645\u7ED3\u679C</span>
                <p>${actual}</p>
              </div>
            </div>
            <screenshot-gallery></screenshot-gallery>
            <div class="event-foot">
              <span>\u8BB0\u5F55\u4E8E ${formatDateTime(event.recordedAt)}</span>
              <span class="event-ref-count">${event.screenshots.length ? `${event.screenshots.length} \u4E2A\u622A\u56FE\u5F15\u7528` : "\u65E0\u622A\u56FE\u5F15\u7528"}</span>
            </div>
          </div>
        </article>
      </li>
    `;
    }
  };
  customElements.define("event-timeline", EventTimeline);

  // src/store.ts
  function isRecord(value) {
    return typeof value === "object" && value !== null;
  }
  function asString(value, fallback = "") {
    return typeof value === "string" ? value : fallback;
  }
  function asNumber(value, fallback = 0) {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  }
  function sanitizeScreenshot(value, order) {
    if (!isRecord(value)) return null;
    const name = asString(value.name).trim();
    if (!name) return null;
    return {
      id: asString(value.id) || uid(`shot${order}`),
      name,
      kind: value.kind === "upload" ? "upload" : "reference",
      url: asString(value.url),
      addedAt: asNumber(value.addedAt, Date.now())
    };
  }
  function sanitizeDraft(value) {
    if (!isRecord(value)) return emptyDraft();
    const screenshots = Array.isArray(value.screenshots) ? value.screenshots.map((shot, index) => sanitizeScreenshot(shot, index)).filter((shot) => shot !== null) : [];
    const outcome = value.outcome === "pass" || value.outcome === "observe" ? value.outcome : "fail";
    return {
      action: asString(value.action),
      expected: asString(value.expected),
      actual: asString(value.actual),
      outcome,
      screenshots
    };
  }
  function sanitizeEvent(value, index) {
    if (!isRecord(value)) return null;
    const action = asString(value.action);
    if (!action.trim()) return null;
    const screenshots = Array.isArray(value.screenshots) ? value.screenshots.map((shot, shotIndex) => sanitizeScreenshot(shot, shotIndex)).filter((shot) => shot !== null) : [];
    const outcome = value.outcome === "pass" || value.outcome === "observe" ? value.outcome : "fail";
    return {
      id: asString(value.id) || uid("event"),
      sequence: asNumber(value.sequence, index + 1),
      atMs: Math.max(0, asNumber(value.atMs)),
      recordedAt: asNumber(value.recordedAt, Date.now()),
      wasPaused: value.wasPaused === true,
      action,
      expected: asString(value.expected),
      actual: asString(value.actual),
      outcome,
      screenshots
    };
  }
  function newState() {
    const now = Date.now();
    return {
      version: 1,
      sessionId: uid("session"),
      title: "",
      createdAt: now,
      updatedAt: now,
      status: "recording",
      accumulatedMs: 0,
      runStartedAt: now,
      pausedAt: null,
      events: [],
      draft: emptyDraft()
    };
  }
  function sanitizeState(value) {
    if (!isRecord(value) || value.version !== 1) return null;
    const now = Date.now();
    const status = value.status === "paused" ? "paused" : "recording";
    const accumulatedMs = Math.max(0, asNumber(value.accumulatedMs));
    const runStartedAt = status === "recording" ? asNumber(value.runStartedAt, now) : null;
    const events = Array.isArray(value.events) ? value.events.map((event, index) => sanitizeEvent(event, index)).filter((event) => event !== null).sort((a, b) => a.atMs - b.atMs).map((event, index) => ({ ...event, sequence: index + 1 })) : [];
    return {
      version: 1,
      sessionId: asString(value.sessionId) || uid("session"),
      title: asString(value.title),
      createdAt: asNumber(value.createdAt, now),
      updatedAt: asNumber(value.updatedAt, now),
      status,
      accumulatedMs,
      runStartedAt,
      pausedAt: status === "paused" ? asNumber(value.pausedAt, now) : null,
      events,
      draft: sanitizeDraft(value.draft)
    };
  }
  var RecorderStore = class extends EventTarget {
    constructor() {
      super();
      __publicField(this, "state");
      __publicField(this, "storageEnabled", true);
      __publicField(this, "restored");
      __publicField(this, "restoredDraft");
      const loaded = this.read();
      this.restored = loaded !== null;
      this.state = loaded ?? newState();
      this.restoredDraft = loaded !== null && this.hasDraftContent(this.state.draft);
      this.persist();
    }
    get snapshot() {
      return this.state;
    }
    get storageAvailable() {
      return this.storageEnabled;
    }
    elapsedMs(now = Date.now()) {
      if (this.state.status === "paused" || this.state.runStartedAt === null) {
        return this.state.accumulatedMs;
      }
      return this.state.accumulatedMs + Math.max(0, now - this.state.runStartedAt);
    }
    pause() {
      if (this.state.status === "paused") return;
      const now = Date.now();
      this.state.accumulatedMs = this.elapsedMs(now);
      this.state.runStartedAt = null;
      this.state.pausedAt = now;
      this.state.status = "paused";
      this.commit("status");
    }
    resume() {
      if (this.state.status === "recording") return;
      this.state.runStartedAt = Date.now();
      this.state.pausedAt = null;
      this.state.status = "recording";
      this.commit("status");
    }
    togglePause() {
      if (this.state.status === "recording") this.pause();
      else this.resume();
    }
    updateTitle(title) {
      this.state.title = title;
      this.commit("title");
    }
    updateDraft(patch) {
      this.state.draft = { ...this.state.draft, ...patch };
      this.commit("draft");
    }
    addDraftScreenshot(screenshot) {
      this.state.draft = {
        ...this.state.draft,
        screenshots: [...this.state.draft.screenshots, screenshot]
      };
      this.commit("draft-screenshot");
    }
    removeDraftScreenshot(screenshotId) {
      const removed = this.state.draft.screenshots.find((shot) => shot.id === screenshotId);
      if (!removed) return null;
      this.state.draft = {
        ...this.state.draft,
        screenshots: this.state.draft.screenshots.filter((shot) => shot.id !== screenshotId)
      };
      this.commit("draft-screenshot");
      return removed.name;
    }
    clearDraft() {
      this.state.draft = emptyDraft();
      this.commit("draft-clear");
    }
    submitDraft() {
      const action = this.state.draft.action.trim();
      if (!action) return { ok: false, reason: "empty-action" };
      const event = {
        id: uid("event"),
        sequence: this.state.events.length + 1,
        atMs: Math.floor(this.elapsedMs()),
        recordedAt: Date.now(),
        wasPaused: this.state.status === "paused",
        action: this.state.draft.action,
        expected: this.state.draft.expected,
        actual: this.state.draft.actual,
        outcome: this.state.draft.outcome,
        screenshots: this.state.draft.screenshots.map((shot) => ({ ...shot }))
      };
      this.state.events = [...this.state.events, event];
      this.state.draft = emptyDraft();
      this.commit("event-add");
      return { ok: true, event };
    }
    removeEventScreenshot(eventId, screenshotId) {
      const event = this.state.events.find((item) => item.id === eventId);
      if (!event) return null;
      const removed = event.screenshots.find((shot) => shot.id === screenshotId);
      if (!removed) return null;
      event.screenshots = event.screenshots.filter((shot) => shot.id !== screenshotId);
      this.commit("event-screenshot");
      return removed.name;
    }
    renameSession() {
      this.commit("rename");
    }
    hasDraftContent(draft) {
      return Boolean(
        draft.action || draft.expected || draft.actual || draft.screenshots.length
      );
    }
    read() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return sanitizeState(JSON.parse(raw));
      } catch {
        return null;
      }
    }
    commit(reason) {
      this.persist();
      this.dispatchEvent(new CustomEvent("change", { detail: { reason } }));
    }
    persist() {
      this.state.updatedAt = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        this.storageEnabled = true;
      } catch {
        this.storageEnabled = false;
        this.dispatchEvent(new CustomEvent("persist-error"));
      }
    }
  };

  // src/app.ts
  var ReproRecorder = class extends HTMLElement {
    constructor() {
      super(...arguments);
      __publicField(this, "store", new RecorderStore());
      __publicField(this, "clock", null);
      __publicField(this, "timeline", null);
      __publicField(this, "composer", null);
      __publicField(this, "timerId", null);
      __publicField(this, "titleInput", null);
      __publicField(this, "pauseButton", null);
      __publicField(this, "statusChip", null);
      __publicField(this, "stepCount", null);
      __publicField(this, "shotCount", null);
      __publicField(this, "timelineMeta", null);
      __publicField(this, "persistedErrorShown", false);
      __publicField(this, "handleStoreChange", (event) => {
        const reason = event.detail?.reason;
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
      });
      __publicField(this, "handlePersistError", () => {
        this.composer?.setSaveState("error");
        if (!this.persistedErrorShown) {
          this.persistedErrorShown = true;
          this.showToast("\u6D4F\u89C8\u5668\u672C\u5730\u5B58\u50A8\u7A7A\u95F4\u4E0D\u8DB3\uFF0C\u8BF7\u5BFC\u51FA\u6570\u636E\u6216\u79FB\u9664\u5927\u622A\u56FE", "warning");
        }
      });
      __publicField(this, "handleVisibility", () => {
        if (document.visibilityState === "hidden") this.store.renameSession();
      });
      __publicField(this, "handlePageHide", () => {
        this.store.renameSession();
      });
      __publicField(this, "handleKeydown", (event) => {
        if (event.key === "Escape") this.closeExportPreview();
      });
    }
    connectedCallback() {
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
    disconnectedCallback() {
      this.store.removeEventListener("change", this.handleStoreChange);
      this.store.removeEventListener("persist-error", this.handlePersistError);
      if (this.timerId !== null) window.clearInterval(this.timerId);
    }
    renderShell() {
      const recovered = this.store.restored;
      const recoveredDraft = this.store.restoredDraft;
      this.innerHTML = `
      <a class="skip-link" href="#step-action">\u8DF3\u5230\u8BB0\u5F55\u8868\u5355</a>
      <div class="ambient-grid" aria-hidden="true"></div>
      <div class="app-shell">
        <header class="topbar">
          <div class="brand">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="brand-copy">
              <strong>STEPWISE</strong>
              <small>\u79BB\u7EBF\u7F3A\u9677\u590D\u73B0\u8BB0\u5F55\u5668</small>
            </span>
            <span class="offline-badge"><i aria-hidden="true"></i>OFFLINE</span>
          </div>
          <div class="topbar-actions">
            <button type="button" class="button button-export" data-export>
              <span class="download-icon" aria-hidden="true"></span>
              <span>\u5BFC\u51FA\u4E8B\u4EF6\u5E8F\u5217</span>
            </button>
            <button type="button" class="button button-pause" data-pause title="\u6682\u505C\u8BA1\u65F6">
              <span class="pause-icon" aria-hidden="true"><i></i><i></i></span>
              <span data-pause-label>\u6682\u505C</span>
            </button>
          </div>
        </header>

        <main class="page">
          <section class="hero" aria-labelledby="page-title">
            <div class="hero-copy">
              <div class="hero-eyebrow">
                <span class="status-chip" data-status-chip>
                  <i aria-hidden="true"></i><span data-status-label>\u8BB0\u5F55\u4E2D</span>
                </span>
                <span>\u81EA\u52A8\u4FDD\u5B58\u5DF2\u5F00\u542F</span>
              </div>
              <h1 id="page-title">\u8BA9\u6BCF\u4E00\u6B21\u5931\u8D25<br><em>\u90FD\u6709\u8FF9\u53EF\u5FAA\u3002</em></h1>
              <p>\u6309\u65F6\u95F4\u6355\u6349\u64CD\u4F5C\u3001\u9884\u671F\u4E0E\u5B9E\u9645\u7ED3\u679C\uFF0C\u628A\u96F6\u6563\u63CF\u8FF0\u6574\u7406\u6210\u53EF\u5BFC\u51FA\u3001\u53EF\u56DE\u653E\u7684\u590D\u73B0\u8BC1\u636E\u3002</p>
            </div>
            <recorder-clock></recorder-clock>
          </section>

          ${recovered ? `
            <section class="recovery-banner" role="status">
              <span class="recovery-icon" aria-hidden="true"></span>
              <div>
                <strong>\u5DF2\u6062\u590D\u4E0A\u6B21\u8BB0\u5F55</strong>
                <p>${this.store.snapshot.status === "paused" ? "\u8BA1\u65F6\u4FDD\u6301\u6682\u505C\u3002" : "\u8BA1\u65F6\u4ECE\u4E0A\u6B21\u72B6\u6001\u7EE7\u7EED\u3002"}
                ${recoveredDraft ? "\u672A\u63D0\u4EA4\u7684\u8349\u7A3F\u4E0E\u622A\u56FE\u5F15\u7528\u4E5F\u5DF2\u627E\u56DE\u3002" : "\u5386\u53F2\u6B65\u9AA4\u5DF2\u5B8C\u6574\u8F7D\u5165\u3002"}</p>
              </div>
              <button type="button" class="recovery-dismiss" data-dismiss-recovery aria-label="\u5173\u95ED\u6062\u590D\u63D0\u793A">\xD7</button>
            </section>
          ` : ""}

          <div class="workspace">
            <section class="timeline-column" aria-labelledby="timeline-title">
              <div class="session-card">
                <div class="title-field">
                  <label for="session-title">\u7F3A\u9677\u6807\u9898</label>
                  <input
                    id="session-title"
                    type="text"
                    maxlength="160"
                    autocomplete="off"
                    placeholder="\u7ED9\u8FD9\u6B21\u590D\u73B0\u8D77\u4E2A\u540D\u5B57\uFF0C\u4F8B\u5982\uFF1A\u7ED3\u8D26\u63D0\u4EA4\u540E\u72B6\u6001\u672A\u66F4\u65B0"
                  >
                </div>
                <div class="session-stats" aria-label="\u4F1A\u8BDD\u7EDF\u8BA1">
                  <div><b data-step-count>0</b><span>\u6B65\u9AA4</span></div>
                  <div><b data-shot-count>0</b><span>\u622A\u56FE</span></div>
                  <div><b class="mono" data-session-duration>00:00:00</b><span>\u65F6\u957F</span></div>
                </div>
              </div>

              <div class="timeline-heading">
                <div>
                  <span class="section-kicker">Sequence / \u4E8B\u4EF6\u5E8F\u5217</span>
                  <h2 id="timeline-title">\u4E8B\u4EF6\u65F6\u95F4\u7EBF</h2>
                </div>
                <span class="timeline-count" data-timeline-meta>\u7B49\u5F85\u8BB0\u5F55</span>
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
                  <span class="section-kicker">Replay / \u56DE\u653E</span>
                  <h3 id="export-title">\u53EF\u91CD\u653E\u7684\u4E8B\u4EF6\u5E8F\u5217</h3>
                  <p>\u5BFC\u51FA\u4E3A\u5E26\u76F8\u5BF9\u65F6\u95F4\u6233\u7684 JSON\uFF0C\u622A\u56FE\u5F15\u7528\u548C\u9884\u671F/\u5B9E\u9645\u7ED3\u679C\u4E00\u5E76\u4FDD\u7559\u3002</p>
                  <div class="export-meta">
                    <span>stepwise.offline-repro</span>
                    <span>JSON v1</span>
                  </div>
                </div>
                <div class="export-actions">
                  <button type="button" class="button button-preview" data-export-preview>
                    \u9884\u89C8
                  </button>
                  <button type="button" class="button button-download" data-export-secondary>
                    \u4E0B\u8F7D\u56DE\u653E\u6587\u4EF6
                  </button>
                </div>
              </section>
              <div class="local-note">
                <span class="lock-icon" aria-hidden="true"></span>
                <p><strong>\u4EC5\u5B58\u50A8\u5728\u8FD9\u53F0\u8BBE\u5907</strong><br>\u4E0D\u4F7F\u7528\u7F51\u7EDC\u3001\u4E0D\u4E0A\u4F20\u622A\u56FE\uFF1B\u5237\u65B0\u6216\u5F3A\u5236\u5173\u95ED\u540E\u53EF\u6062\u590D\u3002</p>
              </div>
            </aside>
          </div>
        </main>

        <footer class="app-footer">
          <span>STEPWISE / LOCAL-FIRST REPRO LOG</span>
          <span>\u6240\u6709\u65F6\u95F4\u5747\u4E3A\u76F8\u5BF9\u4F1A\u8BDD\u8D77\u70B9</span>
        </footer>
      </div>
      <div class="toast-stack" aria-live="polite" aria-atomic="true"></div>
      <dialog class="replay-dialog" data-replay-dialog>
        <div class="dialog-head">
          <div>
            <span class="section-kicker">Replay preview</span>
            <h2>\u4E8B\u4EF6\u5E8F\u5217\u9884\u89C8</h2>
          </div>
          <button type="button" class="dialog-close" data-dialog-close aria-label="\u5173\u95ED\u9884\u89C8">\xD7</button>
        </div>
        <div class="dialog-body" data-replay-content></div>
        <div class="dialog-actions">
          <button type="button" class="button button-quiet" data-dialog-close>\u5173\u95ED</button>
          <button type="button" class="button button-primary" data-dialog-download>\u4E0B\u8F7D JSON</button>
        </div>
      </dialog>
    `;
      this.titleInput = this.querySelector("#session-title");
      if (this.titleInput) this.titleInput.value = this.store.snapshot.title;
    }
    collectElements() {
      this.clock = this.querySelector("recorder-clock");
      this.timeline = this.querySelector("event-timeline");
      this.composer = this.querySelector("step-composer");
      this.titleInput = this.querySelector("#session-title");
      this.pauseButton = this.querySelector("[data-pause]");
      this.statusChip = this.querySelector("[data-status-chip]");
      this.stepCount = this.querySelector("[data-step-count]");
      this.shotCount = this.querySelector("[data-shot-count]");
      this.timelineMeta = this.querySelector("[data-timeline-meta]");
    }
    bindEvents() {
      this.querySelectorAll("[data-export], [data-export-secondary]").forEach(
        (button) => button.addEventListener("click", () => this.exportSequence())
      );
      this.querySelector("[data-export-preview]")?.addEventListener("click", () => {
        this.openExportPreview();
      });
      this.querySelector("[data-pause]")?.addEventListener("click", () => {
        this.store.togglePause();
        this.showToast(
          this.store.snapshot.status === "paused" ? "\u8BA1\u65F6\u5DF2\u6682\u505C\uFF0C\u8BB0\u5F55\u5185\u5BB9\u4ECD\u53EF\u7EE7\u7EED\u7F16\u8F91" : "\u8BA1\u65F6\u5DF2\u7EE7\u7EED"
        );
      });
      this.titleInput?.addEventListener("input", () => {
        this.store.updateTitle(this.titleInput?.value ?? "");
        this.composer?.setSaveState("saved");
      });
      this.composer?.addEventListener("draft-change", (event) => {
        const detail = event.detail;
        if (!detail) return;
        this.composer?.setSaveState("saving");
        this.store.updateDraft({ [detail.field]: detail.value });
      });
      this.composer?.addEventListener("step-submit", () => this.submitStep());
      this.composer?.addEventListener("draft-clear", () => {
        this.store.clearDraft();
        this.composer?.setModel(this.store.snapshot.draft, true);
        this.showToast("\u8349\u7A3F\u5DF2\u6E05\u7A7A");
      });
      this.composer?.addEventListener("reference-add", (event) => {
        const value = event.detail?.value.trim();
        if (value) this.addReference(value);
      });
      this.composer?.addEventListener("reference-error", (event) => {
        const message = event.detail?.message;
        if (message) this.showToast(message, "warning");
      });
      this.composer?.addEventListener("screenshot-files", (event) => {
        const files = event.detail?.files ?? [];
        void this.addScreenshotsFromFiles(files);
      });
      this.composer?.addEventListener("screenshot-remove", (event) => {
        const screenshotId = event.detail?.screenshotId;
        if (!screenshotId) return;
        const removed = this.store.removeDraftScreenshot(screenshotId);
        if (removed) {
          this.composer?.setModel(this.store.snapshot.draft);
          this.showToast(`\u5DF2\u79FB\u9664\u622A\u56FE\u5F15\u7528\u300C${removed}\u300D\uFF0C\u6B65\u9AA4\u6587\u5B57\u4FDD\u6301\u4E0D\u53D8`);
        }
      });
      this.timeline?.addEventListener("event-screenshot-remove", (event) => {
        const detail = event.detail;
        if (!detail) return;
        const removed = this.store.removeEventScreenshot(
          detail.eventId,
          detail.screenshotId
        );
        if (removed) {
          this.showToast(`\u5DF2\u79FB\u9664\u622A\u56FE\u5F15\u7528\u300C${removed}\u300D\uFF0C\u6B65\u9AA4\u6587\u5B57\u4FDD\u6301\u4E0D\u53D8`);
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
    submitStep() {
      this.composer?.clearError();
      const result = this.store.submitDraft();
      if (!result.ok) {
        this.composer?.showError("\u8BF7\u586B\u5199\u64CD\u4F5C\u6B65\u9AA4\u540E\u518D\u63D0\u4EA4");
        this.showToast("\u64CD\u4F5C\u6B65\u9AA4\u4E0D\u80FD\u4E3A\u7A7A", "warning");
        return;
      }
      this.composer?.setModel(this.store.snapshot.draft, true);
      this.composer?.setSaveState("saved");
      this.showToast(`\u6B65\u9AA4 ${String(result.event?.sequence ?? 0).padStart(2, "0")} \u5DF2\u52A0\u5165\u65F6\u95F4\u7EBF`);
      this.composer?.focusAction();
    }
    addReference(value) {
      const isUrl = isValidHttpUrl(value);
      const screenshot = {
        id: uid("shot"),
        name: value.length > 120 ? `${value.slice(0, 117)}\u2026` : value,
        kind: "reference",
        url: isUrl ? value : "",
        addedAt: Date.now()
      };
      this.store.addDraftScreenshot(screenshot);
      this.composer?.setModel(this.store.snapshot.draft);
      this.showToast("\u622A\u56FE\u5F15\u7528\u5DF2\u6DFB\u52A0");
    }
    async addScreenshotsFromFiles(files) {
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          this.showToast(`\u300C${file.name}\u300D\u4E0D\u662F\u56FE\u7247\u6587\u4EF6`, "warning");
          continue;
        }
        if (file.size > 12 * 1024 * 1024) {
          this.showToast(`\u300C${file.name}\u300D\u8D85\u8FC7 12 MB\uFF0C\u672A\u6DFB\u52A0`, "warning");
          continue;
        }
        try {
          const dataUrl = await compressImage(file);
          const screenshot = {
            id: uid("shot"),
            name: file.name,
            kind: "upload",
            url: dataUrl,
            addedAt: Date.now()
          };
          this.store.addDraftScreenshot(screenshot);
          this.composer?.setModel(this.store.snapshot.draft);
        } catch {
          this.showToast(`\u65E0\u6CD5\u8BFB\u53D6\u300C${file.name}\u300D`, "warning");
        }
      }
      if (files.length) this.showToast("\u672C\u5730\u622A\u56FE\u5DF2\u6DFB\u52A0\u5E76\u79BB\u7EBF\u4FDD\u5B58");
    }
    openExportPreview() {
      const dialog = this.querySelector("[data-replay-dialog]");
      const content = this.querySelector("[data-replay-content]");
      if (!dialog || !content) return;
      const state = this.store.snapshot;
      const elapsed = this.store.elapsedMs();
      const events = state.events;
      content.innerHTML = `
      <div class="preview-summary">
        <div><span>\u4F1A\u8BDD</span><strong>${escapeText(state.title || "\u672A\u547D\u540D\u7F3A\u9677")}</strong></div>
        <div><span>\u65F6\u957F</span><strong class="mono">${formatClock(elapsed)}</strong></div>
        <div><span>\u4E8B\u4EF6</span><strong>${events.length}</strong></div>
        <div><span>\u5E8F\u5217\u7248\u672C</span><strong>JSON v1</strong></div>
      </div>
      <ol class="preview-sequence">
        ${events.length ? events.map((event) => `
          <li>
            <time class="mono">${formatClock(event.atMs)}</time>
            <span class="preview-outcome outcome-${event.outcome}">${outcomeText(event.outcome)}</span>
            <p>${escapeText(event.action)}</p>
          </li>
        `).join("") : '<li class="preview-empty">\u6682\u65E0\u4E8B\u4EF6\uFF0C\u4ECD\u53EF\u5BFC\u51FA\u7A7A\u5E8F\u5217\u3002</li>'}
      </ol>
      <p class="preview-footnote">\u4E0B\u8F7D\u6587\u4EF6\u5305\u542B\u5B8C\u6574\u7684\u76F8\u5BF9\u65F6\u95F4\u3001\u64CD\u4F5C\u3001\u9884\u671F\u7ED3\u679C\u3001\u5B9E\u9645\u7ED3\u679C\u4E0E\u622A\u56FE\u5F15\u7528\u3002</p>
    `;
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    closeExportPreview() {
      const dialog = this.querySelector("[data-replay-dialog]");
      if (!dialog) return;
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
    exportSequence() {
      const state = this.store.snapshot;
      const elapsed = this.store.elapsedMs();
      const payload = replayPayload(state, elapsed);
      const stamp = (/* @__PURE__ */ new Date()).toISOString().replaceAll("-", "").replaceAll(":", "").slice(0, 15);
      const filename = `${safeFilename(state.title)}-${stamp}.replay.json`;
      downloadText(filename, payload, "application/json");
      this.showToast(`\u5DF2\u5BFC\u51FA ${state.events.length} \u4E2A\u4E8B\u4EF6\uFF0C\u6587\u4EF6\u5305\u542B\u53EF\u91CD\u653E\u65F6\u95F4\u5E8F\u5217`);
    }
    syncAll(forceComposer = false) {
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
    updateStatus(status) {
      const paused = status === "paused";
      if (this.statusChip) {
        this.statusChip.dataset.status = status;
        const label = this.statusChip.querySelector("[data-status-label]");
        if (label) label.textContent = paused ? "\u5DF2\u6682\u505C" : "\u8BB0\u5F55\u4E2D";
      }
      if (this.pauseButton) {
        this.pauseButton.dataset.paused = String(paused);
        this.pauseButton.title = paused ? "\u7EE7\u7EED\u8BA1\u65F6" : "\u6682\u505C\u8BA1\u65F6";
        const label = this.pauseButton.querySelector("[data-pause-label]");
        if (label) label.textContent = paused ? "\u7EE7\u7EED" : "\u6682\u505C";
      }
      this.dataset.status = status;
    }
    updateStats(elapsed) {
      const state = this.store.snapshot;
      const screenshots = state.events.reduce(
        (total, event) => total + event.screenshots.length,
        state.draft.screenshots.length
      );
      if (this.stepCount) this.stepCount.textContent = String(state.events.length);
      if (this.shotCount) this.shotCount.textContent = String(screenshots);
      if (this.timelineMeta) {
        this.timelineMeta.textContent = state.events.length ? `${state.events.length} \u4E2A\u4E8B\u4EF6 \xB7 ${formatClock(elapsed)}` : "\u7B49\u5F85\u8BB0\u5F55";
      }
      const duration = this.querySelector("[data-session-duration]");
      if (duration) duration.textContent = formatClock(elapsed);
    }
    startTimer() {
      if (this.timerId !== null) window.clearInterval(this.timerId);
      this.timerId = window.setInterval(() => {
        const state = this.store.snapshot;
        const elapsed = this.store.elapsedMs();
        this.clock?.update(elapsed, state.status, state.createdAt);
        this.composer?.setClock(elapsed, state.status);
        this.updateStats(elapsed);
      }, 500);
    }
    showToast(message, tone = "success") {
      const stack = this.querySelector(".toast-stack");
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
  };
  function escapeText(value) {
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }
  function outcomeText(outcome) {
    return outcome === "pass" ? "\u901A\u8FC7" : outcome === "observe" ? "\u89C2\u5BDF" : "\u5931\u8D25";
  }
  async function compressImage(file) {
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
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image could not be decoded"));
      image.src = source;
    });
  }
  customElements.define("repro-recorder", ReproRecorder);
})();
//# sourceMappingURL=app.js.map
