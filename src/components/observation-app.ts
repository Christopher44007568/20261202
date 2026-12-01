import type { DayView, EventDraft, EventRole, TimelineEntry } from '../types';
import { ROLES } from '../types';
import { buildDayView, nextSequenceTime } from '../lib/events';
import {
  addDays,
  formatCompactDuration,
  formatDateLabel,
  formatDuration,
  formatShortClock,
  formatWeekday,
  localDate,
} from '../lib/time';
import { ObservationStore } from '../lib/store';
import type { EditorOpenOptions } from './event-editor';
import './event-editor';
import type { EventEditorElement } from './event-editor';
import './confirm-dialog';
import type { ConfirmDialogElement } from './confirm-dialog';
import './replay-player';
import type { ReplayPlayerElement } from './replay-player';
import { icon, logoMark } from './icons';
import { escapeHtml, showToast } from './ui';

type RoleFilter = EventRole | '全部';

interface EditorSaveEventDetail {
  mode: 'create' | 'edit';
  eventId?: string;
  draft: EventDraft;
}

export class ObservationAppElement extends HTMLElement {
  private store = new ObservationStore();
  private selectedDate = localDate(new Date(this.store.safeNow()));
  private roleFilter: RoleFilter = '全部';
  private editor: EventEditorElement | null = null;
  private confirmDialog: ConfirmDialogElement | null = null;
  private replay: ReplayPlayerElement | null = null;
  private pendingDeleteId: string | null = null;
  private clockTimer = 0;

  connectedCallback(): void {
    this.editor = document.createElement('event-editor') as EventEditorElement;
    this.confirmDialog = document.createElement('confirm-dialog') as ConfirmDialogElement;
    this.replay = document.createElement('replay-player') as ReplayPlayerElement;
    document.body.append(this.editor, this.confirmDialog, this.replay);

    this.addEventListener('click', this.handleClick);
    this.addEventListener('change', this.handleChange);
    this.store.addEventListener('change', this.handleStoreChange);
    window.addEventListener('online', this.handleNetworkChange);
    window.addEventListener('offline', this.handleNetworkChange);
    this.editor.addEventListener('event-save', this.handleEditorSave as EventListener);
    this.confirmDialog.addEventListener('confirm-accept', this.handleConfirmAccept);

    this.render();
    this.clockTimer = window.setInterval(() => this.updateLiveClock(), 1000);
  }

  disconnectedCallback(): void {
    window.clearInterval(this.clockTimer);
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('change', this.handleChange);
    this.store.removeEventListener('change', this.handleStoreChange);
    window.removeEventListener('online', this.handleNetworkChange);
    window.removeEventListener('offline', this.handleNetworkChange);
    this.editor?.remove();
    this.confirmDialog?.remove();
    this.replay?.remove();
  }

  private get dayView(): DayView {
    return buildDayView(this.store.eventsForDate(this.selectedDate), this.selectedDate);
  }

  private render(): void {
    const day = this.dayView;
    this.innerHTML = `
      <div class="app-shell">
        ${this.renderTopbar()}
        <main class="workspace">
          ${this.renderSidebar(day)}
          ${this.renderMain(day)}
          ${this.renderInsight(day)}
        </main>
      </div>
    `;
    this.updateLiveClock();
  }

  private renderTopbar(): string {
    const online = navigator.onLine;
    return `
      <header class="topbar">
        <div class="brand">
          ${logoMark()}
          <div class="brand-copy">
            <strong>地脉</strong>
            <span>灾害演练观察台</span>
          </div>
        </div>
        <span class="topbar-divider"></span>
        <div class="exercise-context">
          <span class="exercise-context__label">当前演练</span>
          <span class="exercise-context__name">城市综合体地震应急疏散</span>
          <span class="exercise-context__place">${icon('mapPin', 14)} 东澜中心 A/B 栋</span>
        </div>
        <div class="topbar-right">
          <span class="topbar-clock">${icon('clock', 15)} <span data-live-clock>--:--:--</span></span>
          <span class="network-pill ${online ? '' : 'is-offline'}">
            <span class="network-pill__dot"></span>
            ${online ? '离线可用' : '当前离线 · 编辑正常'}
          </span>
          <span class="operator">
            <span class="operator__avatar">林</span>
            <span class="operator__copy"><strong>林知远</strong><small>首席观察员</small></span>
          </span>
        </div>
      </header>
    `;
  }

  private renderSidebar(day: DayView): string {
    const isToday = this.selectedDate === localDate(new Date(this.store.safeNow()));
    const dateParts = this.selectedDate.split('-');
    return `
      <aside class="sidebar">
        <section class="date-panel">
          <span class="eyebrow">观察日 · DRILL DAY</span>
          <div class="date-nav">
            <button class="date-nav__arrow" data-action="prev-day" aria-label="前一天">${icon('chevronLeft', 17)}</button>
            <div class="date-display">
              <span class="date-display__year">${dateParts[0]} / ${dateParts[1]}</span>
              <strong>${dateParts[2]}</strong>
              <span class="date-display__weekday">${formatWeekday(this.selectedDate)}</span>
            </div>
            <button class="date-nav__arrow" data-action="next-day" aria-label="后一天">${icon('chevronRight', 17)}</button>
          </div>
          <div class="date-tools">
            <label class="date-picker-label">
              ${icon('calendar', 15)}
              <span>选择日期</span>
              <input type="date" value="${this.selectedDate}" data-role="date-picker" aria-label="选择观察日期" />
            </label>
            ${isToday ? '<span class="today-tag">今日</span>' : '<button class="text-button" data-action="today">回到今日</button>'}
          </div>
        </section>

        <section class="exercise-card">
          <div class="exercise-card__head">
            <span class="live-tag"><span></span> 记录中</span>
            <span class="exercise-code">DRILL / 034</span>
          </div>
          <h2>城市综合体<br />地震应急疏散</h2>
          <p class="exercise-card__venue">${icon('mapPin', 14)} 东澜中心 · A/B 栋</p>
          <div class="exercise-times">
            <div><span>首条记录</span><strong>${day.startAt ? formatShortClock(day.startAt) : '--:--'}</strong></div>
            <span class="exercise-times__line"></span>
            <div><span>末条记录</span><strong>${day.endAt ? formatShortClock(day.endAt) : '--:--'}</strong></div>
          </div>
          <div class="exercise-card__foot">
            <span>${icon('users', 15)} ${day.entries.length} 条观察</span>
            <span>${icon('clock', 15)} ${formatCompactDuration(day.totalDurationMs)}</span>
          </div>
        </section>

        <section class="sidebar-section">
          <div class="sidebar-section__head">
            <span>角色覆盖</span>
            <span>${day.roleSummaries.length} / ${ROLES.length}</span>
          </div>
          <div class="role-overview">
            ${day.roleSummaries
              .slice(0, 4)
              .map(
                (summary) => `
                  <div class="role-overview__row">
                    <span class="role-avatar role-avatar--${this.roleTone(summary.role)}">${summary.role.slice(0, 1)}</span>
                    <span class="role-overview__name">${summary.role}</span>
                    <span class="role-overview__count">${summary.count}</span>
                  </div>
                `,
              )
              .join('') || '<p class="sidebar-empty">暂无角色记录</p>'}
          </div>
        </section>

        <div class="sidebar-footer">
          <div class="local-badge">${icon('database', 16)}<span><strong>本机存储</strong><small>编辑实时保存，无需网络</small></span></div>
          <button type="button" class="reset-link" data-action="reset-demo">恢复示例数据</button>
        </div>
      </aside>
    `;
  }

  private renderMain(day: DayView): string {
    const closedRate =
      day.entries.length === 0
        ? 0
        : Math.round((day.closedCount / day.entries.length) * 100);
    const visibleEntries =
      this.roleFilter === '全部'
        ? day.entries
        : day.entries.filter((entry) => entry.event.role === this.roleFilter);
    const totalDuration = formatDuration(day.totalDurationMs);
    return `
      <section class="main-column">
        <div class="page-heading">
          <div>
            <span class="eyebrow">OBSERVATION LOG</span>
            <h1>观察记录 <span class="heading-count">${String(day.entries.length).padStart(2, '0')}</span></h1>
            <p>${formatDateLabel(this.selectedDate)} · 按现场时间标记记录与复盘</p>
          </div>
          <div class="page-actions">
            <button class="button button--outline" data-action="replay-day" ${day.entries.length === 0 ? 'disabled' : ''}>
              ${icon('replay', 17)} 重放今日
            </button>
            <button class="button button--primary" data-action="add-event">
              ${icon('plus', 18)} 记录事件
            </button>
          </div>
        </div>

        ${this.store.clockWasAdjusted ? `
          <div class="clock-alert" role="status">
            ${icon('alert', 17)}
            <span><strong>检测到系统时间回拨</strong> 时长已按单调时钟校正，不会出现负值。</span>
          </div>
        ` : ''}

        <div class="metric-grid">
          ${this.metricCard('file', '事件总数', String(day.entries.length).padStart(2, '0'), '条', '按观察时间排序', 'orange')}
          ${this.metricCard('clock', '回放总时长', totalDuration, '', '首条至末条记录', 'green')}
          ${this.metricCard('checkCircle', '已闭环', String(day.closedCount).padStart(2, '0'), '条', `闭环率 ${closedRate}%`, 'blue')}
          ${this.metricCard('alert', '待跟进', String(day.pendingCount + day.reviewCount).padStart(2, '0'), '条', `${day.reviewCount} 条需要复盘`, 'amber')}
        </div>

        <div class="list-toolbar">
          <div class="filter-chips" role="group" aria-label="按角色筛选">
            <button class="filter-chip ${this.roleFilter === '全部' ? 'is-active' : ''}" data-action="filter-role" data-role="全部">
              全部 <span>${day.entries.length}</span>
            </button>
            ${day.roleSummaries
              .map(
                (summary) => `
                  <button class="filter-chip ${this.roleFilter === summary.role ? 'is-active' : ''}" data-action="filter-role" data-role="${summary.role}">
                    ${summary.role} <span>${summary.count}</span>
                  </button>
                `,
              )
              .join('')}
          </div>
          <span class="sort-note">${icon('arrowDown', 14)} 时间正序</span>
        </div>

        <div class="timeline-head">
          <span>时间标记</span>
          <span>现场观察与后续结论</span>
        </div>

        ${visibleEntries.length > 0
          ? `<div class="timeline">${visibleEntries.map((entry) => this.renderTimelineEntry(entry)).join('')}</div>`
          : this.renderEmptyState(day.entries.length > 0)}

        ${visibleEntries.length > 0
          ? `<div class="timeline-end"><span></span>当日记录已到达末尾<span></span></div>`
          : ''}
      </section>
    `;
  }

  private metricCard(
    iconName: string,
    label: string,
    value: string,
    unit: string,
    note: string,
    tone: string,
  ): string {
    return `
      <article class="metric-card metric-card--${tone}">
        <div class="metric-card__top">
          <span class="metric-card__icon">${icon(iconName, 18)}</span>
          <span class="metric-card__label">${label}</span>
        </div>
        <div class="metric-card__value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
        <span class="metric-card__note">${note}</span>
      </article>
    `;
  }

  private renderTimelineEntry(entry: TimelineEntry): string {
    const event = entry.event;
    return `
      <article class="timeline-item" data-event-row="${escapeHtml(event.id)}">
        <div class="timeline-axis">
          <span class="timeline-number">${String(entry.number).padStart(2, '0')}</span>
          <span class="timeline-stem"></span>
        </div>
        <div class="timeline-time">
          <strong>${entry.timeLabel}</strong>
          <span>+${formatDuration(entry.elapsedMs)}</span>
        </div>
        <div class="event-card">
          <header class="event-card__head">
            <div class="event-meta">
              <span class="role-chip role-chip--${this.roleTone(event.role)}">${event.role}</span>
              <span class="event-category">${event.category}</span>
            </div>
            <div class="event-actions">
              <button type="button" data-action="edit-event" data-id="${escapeHtml(event.id)}" aria-label="编辑 ${escapeHtml(event.title)}">
                ${icon('edit', 16)}<span>编辑</span>
              </button>
              <button type="button" data-action="delete-event" data-id="${escapeHtml(event.id)}" aria-label="删除 ${escapeHtml(event.title)}">
                ${icon('trash', 16)}<span>删除</span>
              </button>
            </div>
          </header>
          <h3>${escapeHtml(event.title)}</h3>
          <p class="event-detail">${escapeHtml(event.detail || '未填写现场描述。')}</p>
          <div class="conclusion-box">
            <div class="conclusion-box__label">${icon('note', 15)} 后续结论</div>
            <p>${escapeHtml(event.conclusion)}</p>
            <span class="status-pill status-pill--${this.statusClass(event.followUpStatus)}">${event.followUpStatus}</span>
          </div>
          <footer class="event-card__foot">
            <span>${icon('user', 14)} ${event.role}</span>
            <span>${icon('database', 14)} 本机保存</span>
          </footer>
        </div>
      </article>
    `;
  }

  private renderEmptyState(isFiltered: boolean): string {
    return `
      <div class="empty-state">
        <span class="empty-state__icon">${icon(isFiltered ? 'users' : 'target', 28)}</span>
        <h3>${isFiltered ? '该角色暂无观察记录' : '这一天还没有观察记录'}</h3>
        <p>${isFiltered ? '切换角色筛选，或为当前角色记录一条现场事件。' : '从一个清晰的时间标记开始，记录现场动作与后续结论。'}</p>
        ${isFiltered
          ? '<button class="button button--outline" data-action="filter-role" data-role="全部">查看全部记录</button>'
          : '<button class="button button--primary" data-action="add-event">' + icon('plus', 17) + ' 记录第一条事件</button>'}
      </div>
    `;
  }

  private renderInsight(day: DayView): string {
    const closedRate =
      day.entries.length === 0
        ? 0
        : Math.round((day.closedCount / day.entries.length) * 100);
    const maxRoleCount = Math.max(
      1,
      ...day.roleSummaries.map((summary) => summary.count),
    );
    const lastEntry = day.entries[day.entries.length - 1];
    return `
      <aside class="inspector">
        <section class="panel insight-panel">
          <div class="panel-head">
            <div>
              <span class="eyebrow">DAILY ANALYSIS</span>
              <h2>当日研判</h2>
            </div>
            <span class="auto-tag">${icon('spark', 13)} 自动汇总</span>
          </div>
          <div class="closure-summary">
            <div class="closure-ring" style="--rate:${closedRate}%">
              <div><strong>${closedRate}%</strong><span>闭环率</span></div>
            </div>
            <div class="closure-copy">
              <strong>${day.closedCount} 条已闭环</strong>
              <span>共 ${day.entries.length} 条观察记录</span>
              <div class="closure-track"><span style="width:${closedRate}%"></span></div>
            </div>
          </div>
          <div class="status-breakdown">
            <div><span class="status-dot status-dot--closed"></span><span>已闭环</span><strong>${day.closedCount}</strong></div>
            <div><span class="status-dot status-dot--pending"></span><span>待跟进</span><strong>${day.pendingCount}</strong></div>
            <div><span class="status-dot status-dot--review"></span><span>需复盘</span><strong>${day.reviewCount}</strong></div>
          </div>
          <div class="analysis-foot">
            <span>${icon('clock', 15)} 记录跨度</span>
            <strong>${formatDuration(day.totalDurationMs)}</strong>
          </div>
        </section>

        <section class="panel role-panel">
          <div class="panel-head panel-head--compact">
            <h2>角色分布</h2>
            <span>${day.roleSummaries.length} 个角色参与</span>
          </div>
          <div class="role-bars">
            ${day.roleSummaries.length > 0
              ? day.roleSummaries
                  .map(
                    (summary) => `
                      <div class="role-bar">
                        <div class="role-bar__label">
                          <span><i class="role-dot role-dot--${this.roleTone(summary.role)}"></i>${summary.role}</span>
                          <strong>${summary.count}</strong>
                        </div>
                        <div class="role-bar__track"><span class="role-bar__fill role-bar__fill--${this.roleTone(summary.role)}" style="width:${(summary.count / maxRoleCount) * 100}%"></span></div>
                      </div>
                    `,
                  )
                  .join('')
              : '<p class="sidebar-empty">记录事件后将生成角色分布。</p>'}
          </div>
        </section>

        <section class="observation-note">
          <span class="observation-note__icon">${icon('shield', 19)}</span>
          <div>
            <strong>观察提示</strong>
            <p>结论优先记录“观察到什么、如何处置、还缺什么”，便于回放时快速复核。</p>
          </div>
        </section>

        <div class="inspector-meta">
          <div><span>最后记录</span><strong>${lastEntry ? lastEntry.timeLabel : '--:--:--'}</strong></div>
          <div><span>存储状态</span><strong class="local-ok"><i></i>已保存本机</strong></div>
        </div>
      </aside>
    `;
  }

  private roleTone(role: EventRole): string {
    const tones: Record<EventRole, string> = {
      现场指挥: 'orange',
      安全评估: 'gold',
      搜索救援: 'green',
      医疗救护: 'red',
      通信保障: 'blue',
      后勤保障: 'slate',
    };
    return tones[role];
  }

  private statusClass(status: string): string {
    if (status === '已闭环') return 'closed';
    if (status === '需复盘') return 'review';
    return 'pending';
  }

  private handleClick = (event: Event): void => {
    const target = (event.target as Element).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const day = this.dayView;

    if (action === 'add-event') {
      const fallback = this.selectedDate === localDate(new Date(this.store.safeNow()))
        ? new Date(this.store.safeNow()).toISOString()
        : `${this.selectedDate}T09:00:00`;
      const options: EditorOpenOptions = {
        date: this.selectedDate,
        suggestedAt: nextSequenceTime(day.entries.map((entry) => entry.event), fallback),
      };
      this.editor?.open(options);
      return;
    }
    if (action === 'replay-day' && day.entries.length > 0) {
      this.replay?.open(day.entries, this.selectedDate);
      return;
    }
    if (action === 'filter-role') {
      this.roleFilter = (target.dataset.role ?? '全部') as RoleFilter;
      this.render();
      return;
    }
    if (action === 'prev-day' || action === 'next-day') {
      this.selectedDate = addDays(this.selectedDate, action === 'prev-day' ? -1 : 1);
      this.roleFilter = '全部';
      this.render();
      return;
    }
    if (action === 'today') {
      this.selectedDate = localDate(new Date(this.store.safeNow()));
      this.roleFilter = '全部';
      this.render();
      return;
    }
    if (action === 'edit-event' && target.dataset.id) {
      const entry = day.entries.find((item) => item.event.id === target.dataset.id);
      if (entry) {
        this.editor?.open({
          date: this.selectedDate,
          event: entry.event,
          suggestedAt: entry.event.occurredAt,
          sequenceLabel: `事件 ${String(entry.number).padStart(2, '0')}`,
        });
      }
      return;
    }
    if (action === 'delete-event' && target.dataset.id) {
      const entry = day.entries.find((item) => item.event.id === target.dataset.id);
      if (!entry) return;
      this.pendingDeleteId = entry.event.id;
      this.confirmDialog?.open({
        title: '删除这条观察记录？',
        description: `事件 ${String(entry.number).padStart(2, '0')}「${entry.event.title}」将从当日记录与回放中移除。`,
      });
      return;
    }
    if (action === 'reset-demo') {
      this.pendingDeleteId = '__reset__';
      this.confirmDialog?.open({
        title: '恢复示例观察数据？',
        description: '本机现有的观察记录将被示例数据替换，此操作无法撤销。',
        confirmLabel: '恢复数据',
      });
    }
  };

  private handleChange = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.role === 'date-picker' && target.value) {
      this.selectedDate = target.value;
      this.roleFilter = '全部';
      this.render();
    }
  };

  private handleConfirmAccept = (): void => {
    const id = this.pendingDeleteId;
    this.pendingDeleteId = null;
    if (!id) return;
    if (id === '__reset__') {
      this.store.resetToSeed();
      this.selectedDate = localDate(new Date(this.store.safeNow()));
      this.roleFilter = '全部';
      this.render();
      showToast('示例数据已恢复', 'success');
      return;
    }

    const before = this.dayView;
    const entry = before.entries.find((item) => item.event.id === id);
    this.store.deleteEvent(id);
    const after = this.dayView;
    showToast(
      `已删除事件 ${String(entry?.number ?? 0).padStart(2, '0')}，编号与总时长已重算为 ${formatDuration(after.totalDurationMs)}`,
      'success',
    );
  };

  private handleEditorSave = (event: Event): void => {
    const detail = (event as CustomEvent<EditorSaveEventDetail>).detail;
    if (!detail) return;
    this.roleFilter = '全部';

    if (detail.mode === 'create') {
      const created = this.store.addEvent(this.selectedDate, detail.draft);
      const updated = this.dayView;
      const entry = updated.entries.find((item) => item.event.id === created.id);
      showToast(
        `记录已保存为事件 ${String(entry?.number ?? updated.entries.length).padStart(2, '0')}`,
        'success',
      );
      this.scrollToEvent(created.id);
      return;
    }

    if (detail.eventId) {
      this.store.updateEvent(detail.eventId, this.selectedDate, detail.draft);
      showToast('观察记录已更新，编号与时长已重算', 'success');
      this.scrollToEvent(detail.eventId);
    }
  };

  private handleStoreChange = (): void => {
    const dates = this.store.availableDates();
    if (!dates.includes(this.selectedDate)) {
      this.selectedDate = dates[0] ?? localDate(new Date());
    }
    this.render();
  };

  private handleNetworkChange = (): void => {
    this.render();
    showToast(
      navigator.onLine
        ? '网络已恢复，本机记录仍保持离线可用'
        : '已进入离线模式，记录与编辑不受影响',
      navigator.onLine ? 'success' : 'warning',
    );
  };

  private scrollToEvent(id: string): void {
    window.setTimeout(() => {
      const row = [...this.querySelectorAll<HTMLElement>('[data-event-row]')].find(
        (element) => element.dataset.eventRow === id,
      );
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  private updateLiveClock(): void {
    const clock = this.querySelector<HTMLElement>('[data-live-clock]');
    if (!clock) return;
    clock.textContent = new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
  }
}

customElements.define('observation-app', ObservationAppElement);
