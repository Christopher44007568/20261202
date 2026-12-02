import type { SessionStatus } from "../models";
import { formatClock, formatDateTime } from "../utils";

export class RecorderClock extends HTMLElement {
  private timeElement: HTMLElement | null = null;
  private statusElement: HTMLElement | null = null;
  private startedElement: HTMLElement | null = null;
  private lastStatus: SessionStatus | null = null;

  connectedCallback(): void {
    if (this.timeElement) return;
    this.innerHTML = `
      <div class="clock-label">
        <span class="live-dot" aria-hidden="true"></span>
        <span class="clock-caption">已记录时长</span>
      </div>
      <div class="clock-time" data-clock-time aria-live="off">00:00:00</div>
      <div class="clock-meta">
        <span data-clock-status>记录中</span>
        <span class="clock-divider" aria-hidden="true"></span>
        <span data-clock-started>开始于 —</span>
      </div>
    `;
    this.timeElement = this.querySelector("[data-clock-time]");
    this.statusElement = this.querySelector("[data-clock-status]");
    this.startedElement = this.querySelector("[data-clock-started]");
  }

  update(elapsedMs: number, status: SessionStatus, createdAt: number): void {
    if (!this.timeElement) this.connectedCallback();
    if (this.timeElement) this.timeElement.textContent = formatClock(elapsedMs);
    if (this.statusElement) {
      this.statusElement.textContent = status === "paused" ? "计时已暂停" : "计时中";
    }
    if (this.startedElement) {
      this.startedElement.textContent = `会话开始 ${formatDateTime(createdAt).slice(-8)}`;
    }
    if (this.lastStatus !== status) {
      this.dataset.status = status;
      this.lastStatus = status;
    }
  }
}

customElements.define("recorder-clock", RecorderClock);
