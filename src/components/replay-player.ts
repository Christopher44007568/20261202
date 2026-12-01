import type { TimelineEntry } from '../types';
import {
  formatClock,
  formatDateLabel,
  formatDuration,
  safeDurationMs,
} from '../lib/time';
import { icon } from './icons';
import { escapeHtml } from './ui';

const BASE_REPLAY_WALL_MS = 24_000;

export class ReplayPlayerElement extends HTMLElement {
  private dialog: HTMLDialogElement | null = null;
  private entries: TimelineEntry[] = [];
  private positionMs = 0;
  private speed = 1;
  private playing = false;
  private rafId = 0;
  private lastFrame = 0;
  private startMs = 0;
  private endMs = 0;
  private spanMs = 0;

  connectedCallback(): void {
    this.innerHTML = `
      <dialog class="replay-dialog" aria-labelledby="replay-title">
        <div class="replay-shell">
          <header class="replay-head">
            <div class="replay-heading">
              <span class="replay-live-dot"></span>
              <div>
                <span class="eyebrow">DAY REPLAY</span>
                <h2 id="replay-title">当日记录重放</h2>
              </div>
              <span class="replay-date" data-role="date"></span>
            </div>
            <button type="button" class="icon-button icon-button--light" data-action="close" aria-label="退出回放">
              ${icon('close', 20)}
            </button>
          </header>

          <div class="replay-stage">
            <div class="replay-stage-top">
              <span class="replay-counter" data-role="counter">事件 00 / 00</span>
              <div class="speed-control" aria-label="回放速度">
                <button type="button" data-action="speed" data-speed="1" class="is-active">1×</button>
                <button type="button" data-action="speed" data-speed="2">2×</button>
                <button type="button" data-action="speed" data-speed="4">4×</button>
              </div>
            </div>

            <div class="replay-time-row">
              <div class="replay-wall-clock" data-role="wall-clock">--:--:--</div>
              <div class="replay-elapsed">
                <span>已重放</span>
                <strong data-role="elapsed">00:00:00</strong>
                <span class="replay-total">/ <span data-role="total">00:00:00</span></span>
              </div>
            </div>

            <div class="replay-scrubber">
              <div class="replay-track">
                <div class="replay-track-fill" data-role="fill"></div>
                <div class="replay-markers" data-role="markers"></div>
              </div>
              <input type="range" min="0" max="1000" value="0" step="1" data-role="range" aria-label="回放进度" />
            </div>

            <article class="replay-card" data-role="event-card"></article>
          </div>

          <div class="replay-events" data-role="events" aria-label="当日事件顺序"></div>

          <footer class="replay-controls">
            <div class="replay-controls-note">
              ${icon('replay', 16)}
              <span>按当日时间顺序播放，拖动进度可跳转</span>
            </div>
            <div class="transport">
              <button type="button" class="transport__side" data-action="prev" aria-label="上一事件">
                ${icon('skipBack', 18)}
              </button>
              <button type="button" class="transport__play" data-action="toggle" aria-label="播放">
                <span data-role="play-icon">${icon('play', 20)}</span>
              </button>
              <button type="button" class="transport__side" data-action="next" aria-label="下一事件">
                ${icon('skipForward', 18)}
              </button>
            </div>
            <div class="replay-controls-tail">
              <span class="replay-saved">${icon('database', 15)} 本机记录</span>
            </div>
          </footer>
        </div>
      </dialog>
    `;

    this.dialog = this.querySelector('dialog');
    this.addEventListener('click', (event) => this.handleClick(event));
    this.querySelector<HTMLInputElement>('[data-role="range"]')?.addEventListener(
      'input',
      (event) => {
        const input = event.target as HTMLInputElement;
        this.positionMs = (Number(input.value) / 1000) * this.spanMs;
        this.updateView();
      },
    );
    this.dialog?.addEventListener('close', () => {
      this.pause();
      this.dispatchEvent(new CustomEvent('replay-closed'));
    });
    this.dialog?.addEventListener('keydown', (event) => {
      if (event.key === ' ') {
        event.preventDefault();
        this.togglePlayback();
      }
      if (event.key === 'ArrowLeft') this.step(-1);
      if (event.key === 'ArrowRight') this.step(1);
    });
  }

  open(entries: TimelineEntry[], date: string): void {
    this.entries = [...entries];
    const first = this.entries[0];
    const last = this.entries[this.entries.length - 1];
    this.startMs = first ? new Date(first.event.occurredAt).getTime() : 0;
    this.endMs = last ? new Date(last.event.occurredAt).getTime() : 0;
    this.spanMs = safeDurationMs(this.endMs, this.startMs);
    this.positionMs = 0;
    this.speed = 1;
    this.playing = false;

    const dateLabel = this.querySelector<HTMLElement>('[data-role="date"]');
    if (dateLabel) dateLabel.textContent = formatDateLabel(date);
    this.updateSpeedButtons();
    this.renderMarkers();
    this.renderEventStrip();
    this.updateView();
    this.dialog?.showModal();
  }

  private handleClick(event: Event): void {
    const target = (event.target as Element).closest<HTMLElement>('[data-action]');
    const action = target?.dataset.action;
    if (action === 'close') this.dialog?.close();
    if (action === 'toggle') this.togglePlayback();
    if (action === 'prev') this.step(-1);
    if (action === 'next') this.step(1);
    if (action === 'speed' && target) {
      this.speed = Number(target.dataset.speed) || 1;
      this.updateSpeedButtons();
    }
    if (action === 'seek' && target) {
      const index = Number(target.dataset.index);
      const entry = this.entries[index];
      if (entry) this.seekTo(new Date(entry.event.occurredAt).getTime());
    }
  }

  private togglePlayback(): void {
    if (this.playing) {
      this.pause();
      return;
    }
    if (this.spanMs <= 0) return;
    if (this.positionMs >= this.spanMs) this.positionMs = 0;
    this.playing = true;
    this.lastFrame = performance.now();
    const playIcon = this.querySelector<HTMLElement>('[data-role="play-icon"]');
    if (playIcon) playIcon.innerHTML = icon('pause', 20);
    const button = this.querySelector<HTMLElement>('[data-action="toggle"]');
    button?.setAttribute('aria-label', '暂停');
    this.rafId = requestAnimationFrame((time) => this.tick(time));
  }

  private pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.rafId);
    const playIcon = this.querySelector<HTMLElement>('[data-role="play-icon"]');
    if (playIcon) playIcon.innerHTML = icon('play', 20);
    const button = this.querySelector<HTMLElement>('[data-action="toggle"]');
    button?.setAttribute('aria-label', '播放');
  }

  private tick(time: number): void {
    if (!this.playing) return;
    const delta = Math.min(250, time - this.lastFrame);
    this.lastFrame = time;
    const rate = this.spanMs / BASE_REPLAY_WALL_MS;
    this.positionMs = Math.min(
      this.spanMs,
      Math.max(0, this.positionMs + delta * rate * this.speed),
    );
    this.updateView();
    if (this.positionMs >= this.spanMs) {
      this.pause();
      return;
    }
    this.rafId = requestAnimationFrame((next) => this.tick(next));
  }

  private step(direction: -1 | 1): void {
    const index = this.currentIndex();
    const target = this.entries[Math.min(
      this.entries.length - 1,
      Math.max(0, index + direction),
    )];
    if (target) this.seekTo(new Date(target.event.occurredAt).getTime());
  }

  private seekTo(timestamp: number): void {
    this.positionMs = safeDurationMs(timestamp, this.startMs);
    this.updateView();
  }

  private currentIndex(): number {
    let index = 0;
    for (let i = 0; i < this.entries.length; i += 1) {
      const entry = this.entries[i];
      if (!entry) continue;
      const entryMs = safeDurationMs(
        new Date(entry.event.occurredAt).getTime(),
        this.startMs,
      );
      if (entryMs <= this.positionMs + 1) index = i;
    }
    return index;
  }

  private updateView(): void {
    const entry = this.entries[this.currentIndex()];
    const progress = this.spanMs <= 0 ? 0 : this.positionMs / this.spanMs;
    const currentMs = this.startMs + this.positionMs;

    const wallClock = this.querySelector<HTMLElement>('[data-role="wall-clock"]');
    if (wallClock) wallClock.textContent = formatClock(new Date(currentMs).toISOString());
    const elapsed = this.querySelector<HTMLElement>('[data-role="elapsed"]');
    if (elapsed) elapsed.textContent = formatDuration(this.positionMs);
    const total = this.querySelector<HTMLElement>('[data-role="total"]');
    if (total) total.textContent = formatDuration(this.spanMs);
    const counter = this.querySelector<HTMLElement>('[data-role="counter"]');
    if (counter) {
      counter.textContent = entry
        ? `事件 ${String(entry.number).padStart(2, '0')} / ${String(this.entries.length).padStart(2, '0')}`
        : '暂无事件';
    }
    const fill = this.querySelector<HTMLElement>('[data-role="fill"]');
    if (fill) fill.style.width = `${Math.min(100, Math.max(0, progress * 100))}%`;
    const range = this.querySelector<HTMLInputElement>('[data-role="range"]');
    if (range) range.value = String(Math.round(Math.min(1, Math.max(0, progress)) * 1000));
    if (range) range.disabled = this.entries.length === 0;
    this.renderCurrentCard(entry);
    this.updateMarkerState(progress);
    this.updateEventStrip(entry);
  }

  private renderCurrentCard(entry: TimelineEntry | undefined): void {
    const card = this.querySelector<HTMLElement>('[data-role="event-card"]');
    if (!card) return;
    if (!entry) {
      card.innerHTML = `<div class="replay-empty">当日暂无观察事件，退出后可先记录一条。</div>`;
      return;
    }
    card.innerHTML = `
      <div class="replay-card-index">${String(entry.number).padStart(2, '0')}</div>
      <div class="replay-card-main">
        <div class="replay-card-meta">
          <span class="role-chip role-chip--light">${escapeHtml(entry.event.role)}</span>
          <span>${escapeHtml(entry.event.category)}</span>
          <span class="meta-dot"></span>
          <span>${entry.timeLabel}</span>
          <span class="replay-offset">+${formatDuration(entry.elapsedMs)}</span>
        </div>
        <h3>${escapeHtml(entry.event.title)}</h3>
        <p class="replay-detail">${escapeHtml(entry.event.detail || '未填写现场描述。')}</p>
        <div class="replay-conclusion">
          <span class="replay-conclusion-label">${icon('note', 15)} 后续结论</span>
          <p>${escapeHtml(entry.event.conclusion)}</p>
          <span class="status-pill status-pill--${this.statusClass(entry.event.followUpStatus)}">${entry.event.followUpStatus}</span>
        </div>
      </div>
    `;
  }

  private renderMarkers(): void {
    const markers = this.querySelector<HTMLElement>('[data-role="markers"]');
    if (!markers) return;
    markers.innerHTML = this.entries
      .map((entry) => {
        const offset = safeDurationMs(
          new Date(entry.event.occurredAt).getTime(),
          this.startMs,
        );
        const left = this.spanMs === 0 ? 0 : (offset / this.spanMs) * 100;
        return `<span class="replay-marker" style="left:${left}%" data-marker="${entry.number}"></span>`;
      })
      .join('');
  }

  private renderEventStrip(): void {
    const strip = this.querySelector<HTMLElement>('[data-role="events"]');
    if (!strip) return;
    if (this.entries.length === 0) {
      strip.innerHTML = '';
      return;
    }
    strip.innerHTML = this.entries
      .map(
        (entry) => `
          <button type="button" class="replay-event" data-action="seek" data-index="${entry.number - 1}" data-number="${entry.number}">
            <span class="replay-event__number">${String(entry.number).padStart(2, '0')}</span>
            <span class="replay-event__body">
              <strong>${escapeHtml(entry.event.title)}</strong>
              <span>${entry.timeLabel} · ${escapeHtml(entry.event.role)}</span>
            </span>
          </button>
        `,
      )
      .join('');
  }

  private updateEventStrip(active: TimelineEntry | undefined): void {
    this.querySelectorAll<HTMLElement>('[data-action="seek"]').forEach((button) => {
      const isActive = button.dataset.number === String(active?.number ?? -1);
      button.classList.toggle('is-active', isActive);
      if (isActive) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    const activeButton = this.querySelector<HTMLElement>('[data-action="seek"].is-active');
    activeButton?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private updateMarkerState(progress: number): void {
    this.querySelectorAll<HTMLElement>('[data-marker]').forEach((marker) => {
      const left = Number.parseFloat(marker.style.left || '0');
      marker.classList.toggle('is-passed', left <= progress * 100 + 0.1);
    });
  }

  private updateSpeedButtons(): void {
    this.querySelectorAll<HTMLElement>('[data-action="speed"]').forEach((button) => {
      button.classList.toggle('is-active', Number(button.dataset.speed) === this.speed);
    });
  }

  private statusClass(status: string): string {
    if (status === '已闭环') return 'closed';
    if (status === '需复盘') return 'review';
    return 'pending';
  }
}

customElements.define('replay-player', ReplayPlayerElement);
