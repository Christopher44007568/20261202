import { OUTCOME_LABELS, type ReproEvent } from "../models";
import { escapeHtml, formatClock, formatDateTime } from "../utils";
import type { ScreenshotGallery } from "./screenshot-gallery";

export class EventTimeline extends HTMLElement {
  private events: ReproEvent[] = [];

  connectedCallback(): void {
    this.addEventListener("screenshot-remove", this.handleScreenshotRemove);
    if (!this.hasAttribute("rendered")) this.render();
  }

  disconnectedCallback(): void {
    this.removeEventListener("screenshot-remove", this.handleScreenshotRemove);
  }

  set eventsData(value: ReproEvent[]) {
    this.events = value;
    this.render();
  }

  private handleScreenshotRemove = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const eventId = event.target instanceof Element
      ? event.target.closest<HTMLElement>(".event-card")?.dataset.eventId
      : undefined;
    const screenshotId = event.detail?.screenshotId as string | undefined;
    if (!eventId || !screenshotId) return;
    event.stopPropagation();
    this.dispatchEvent(
      new CustomEvent("event-screenshot-remove", {
        bubbles: true,
        detail: { eventId, screenshotId },
      }),
    );
  };

  private render(): void {
    this.setAttribute("rendered", "");

    if (!this.events.length) {
      this.innerHTML = `
        <div class="timeline-empty">
          <div class="empty-orbit" aria-hidden="true">
            <span class="empty-orbit-core">01</span>
          </div>
          <p class="empty-kicker">等待第一个事件</p>
          <h3>复现过程从这里开始</h3>
          <p>在右侧写下操作步骤，提交后会按时间顺序形成可回放的事件序列。</p>
        </div>
      `;
      return;
    }

    this.innerHTML = `
      <ol class="timeline-list" aria-label="已记录事件">
        ${this.events.map((event, index) => {
          const previous = index > 0 ? this.events[index - 1] : undefined;
          return this.renderEvent(event, previous);
        }).join("")}
      </ol>
    `;

    this.querySelectorAll<HTMLElement>(".event-card").forEach((card) => {
      const event = this.events.find((item) => item.id === card.dataset.eventId);
      const gallery = card.querySelector<ScreenshotGallery>("screenshot-gallery");
      if (event && gallery) gallery.screenshotsData = event.screenshots;
    });
  }

  private renderEvent(event: ReproEvent, previous?: ReproEvent): string {
    const gap = previous ? event.atMs - previous.atMs : event.atMs;
    const action = escapeHtml(event.action || "未填写操作步骤").replaceAll("\n", "<br>");
    const expected = event.expected.trim()
      ? escapeHtml(event.expected).replaceAll("\n", "<br>")
      : `<span class="result-empty">未填写预期结果</span>`;
    const actual = event.actual.trim()
      ? escapeHtml(event.actual).replaceAll("\n", "<br>")
      : `<span class="result-empty">未填写实际结果</span>`;
    const pausedBadge = event.wasPaused
      ? `<span class="paused-badge">暂停时记录</span>`
      : "";

    return `
      <li>
        <article class="event-card" data-event-id="${escapeHtml(event.id)}">
          <div class="event-rail" aria-hidden="true">
            <span class="event-number">${String(event.sequence).padStart(2, "0")}</span>
          </div>
          <div class="event-body">
            <div class="event-head">
              <div class="event-tags">
                <span class="event-sequence">步骤 ${String(event.sequence).padStart(2, "0")}</span>
                <span class="outcome outcome-${event.outcome}">${OUTCOME_LABELS[event.outcome]}</span>
                ${pausedBadge}
              </div>
              <div class="event-timing">
                <time class="mono event-clock" datetime="${event.atMs}">${formatClock(event.atMs)}</time>
                <span class="event-gap">${previous ? `距上一步 +${formatClock(gap)}` : "会话起点"}</span>
              </div>
            </div>
            <h3 class="event-action">${action}</h3>
            <div class="result-grid">
              <div class="result result-expected">
                <span class="result-label"><i aria-hidden="true"></i>预期结果</span>
                <p>${expected}</p>
              </div>
              <div class="result result-actual">
                <span class="result-label"><i aria-hidden="true"></i>实际结果</span>
                <p>${actual}</p>
              </div>
            </div>
            <screenshot-gallery></screenshot-gallery>
            <div class="event-foot">
              <span>记录于 ${formatDateTime(event.recordedAt)}</span>
              <span class="event-ref-count">${event.screenshots.length ? `${event.screenshots.length} 个截图引用` : "无截图引用"}</span>
            </div>
          </div>
        </article>
      </li>
    `;
  }
}

customElements.define("event-timeline", EventTimeline);
