import type {
  EventCategory,
  EventDraft,
  EventRole,
  FollowUpStatus,
  ObservationEvent,
} from '../types';
import { CATEGORIES, FOLLOW_UP_STATUSES, ROLES } from '../types';
import {
  combineDateAndTime,
  formatShortClock,
  toDateTimeInputValue,
} from '../lib/time';
import { icon } from './icons';

export interface EditorOpenOptions {
  date: string;
  event?: ObservationEvent;
  suggestedAt: string;
  sequenceLabel?: string;
}

interface SaveDetail {
  mode: 'create' | 'edit';
  eventId?: string;
  draft: EventDraft;
}

export class EventEditorElement extends HTMLElement {
  private currentOptions: EditorOpenOptions | null = null;
  private dialog: HTMLDialogElement | null = null;

  connectedCallback(): void {
    this.innerHTML = `
      <dialog class="editor-dialog" aria-labelledby="editor-title">
        <form class="editor-form" novalidate>
          <header class="dialog-head">
            <div>
              <span class="eyebrow">OBSERVATION ENTRY</span>
              <h2 id="editor-title">记录观察事件</h2>
              <p class="dialog-subtitle">时间、角色与后续结论会进入当日回放。</p>
            </div>
            <button class="icon-button" type="button" data-action="close" aria-label="关闭">
              ${icon('close', 19)}
            </button>
          </header>

          <div class="editor-grid">
            <label class="field field--time">
              <span class="field__label">观察时间 <em>必填</em></span>
              <span class="input-shell">${icon('clock', 17)}<input name="time" type="time" step="1" required /></span>
            </label>
            <label class="field">
              <span class="field__label">观察角色 <em>必填</em></span>
              <span class="select-shell">
                <select name="role" required>
                  ${ROLES.map((role) => `<option value="${role}">${role}</option>`).join('')}
                </select>
                ${icon('chevronDown', 16)}
              </span>
            </label>
            <label class="field field--wide">
              <span class="field__label">事件标题 <em>必填</em></span>
              <input name="title" type="text" maxlength="80" placeholder="简述此刻发生了什么" required />
            </label>
            <label class="field">
              <span class="field__label">事件类型</span>
              <span class="select-shell">
                <select name="category">
                  ${CATEGORIES.map((category) => `<option value="${category}">${category}</option>`).join('')}
                </select>
                ${icon('chevronDown', 16)}
              </span>
            </label>
            <label class="field">
              <span class="field__label">结论状态</span>
              <span class="select-shell">
                <select name="followUpStatus">
                  ${FOLLOW_UP_STATUSES.map((status) => `<option value="${status}">${status}</option>`).join('')}
                </select>
                ${icon('chevronDown', 16)}
              </span>
            </label>
            <label class="field field--wide">
              <span class="field__label">现场描述</span>
              <textarea name="detail" maxlength="500" rows="3" placeholder="记录位置、人员、动作与现场变化"></textarea>
            </label>
            <label class="field field--wide">
              <span class="field__label">后续结论 <em>必填</em></span>
              <textarea name="conclusion" maxlength="300" rows="3" placeholder="记录处置结果、待办事项或复盘建议" required></textarea>
            </label>
          </div>

          <p class="form-message" data-role="message" aria-live="polite"></p>

          <footer class="dialog-foot">
            <span class="sequence-hint" data-role="sequence-hint">${icon('target', 16)} 保存后按观察时间自动编号</span>
            <div class="dialog-actions">
              <button type="button" class="button button--ghost" data-action="close">取消</button>
              <button type="submit" class="button button--primary">
                ${icon('check', 17)} <span data-role="save-label">保存记录</span>
              </button>
            </div>
          </footer>
        </form>
      </dialog>
    `;

    this.dialog = this.querySelector('dialog');
    this.addEventListener('click', (event) => {
      const target = (event.target as Element).closest<HTMLElement>('[data-action]');
      if (target?.dataset.action === 'close') this.close();
    });
    this.querySelector('form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.save();
    });
    this.dialog?.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close();
    });
  }

  open(options: EditorOpenOptions): void {
    this.currentOptions = options;
    const form = this.querySelector<HTMLFormElement>('form');
    const dialog = this.dialog;
    if (!form || !dialog) return;

    const title = form.elements.namedItem('title') as HTMLInputElement;
    const time = form.elements.namedItem('time') as HTMLInputElement;
    const role = form.elements.namedItem('role') as HTMLSelectElement;
    const category = form.elements.namedItem('category') as HTMLSelectElement;
    const status = form.elements.namedItem('followUpStatus') as HTMLSelectElement;
    const detail = form.elements.namedItem('detail') as HTMLTextAreaElement;
    const conclusion = form.elements.namedItem('conclusion') as HTMLTextAreaElement;
    const message = this.querySelector<HTMLElement>('[data-role="message"]');

    form.reset();
    if (message) message.textContent = '';
    title.value = options.event?.title ?? '';
    detail.value = options.event?.detail ?? '';
    conclusion.value = options.event?.conclusion ?? '';
    role.value = options.event?.role ?? '现场指挥';
    category.value = options.event?.category ?? '指挥调度';
    status.value = options.event?.followUpStatus ?? '待跟进';
    time.value = toDateTimeInputValue(
      options.event?.occurredAt ?? options.suggestedAt,
    );

    this.querySelector<HTMLElement>('#editor-title')!.textContent = options.event
      ? `编辑观察记录 · ${options.sequenceLabel ?? ''}`.trim()
      : '记录观察事件';
    const saveLabel = this.querySelector<HTMLElement>('[data-role="save-label"]');
    if (saveLabel) saveLabel.textContent = options.event ? '保存修改' : '保存记录';
    const hint = this.querySelector<HTMLElement>('[data-role="sequence-hint"]');
    if (hint) {
      hint.innerHTML = options.event
        ? `${icon('clock', 16)} 当前时间 ${formatShortClock(options.event.occurredAt)} · 修改后自动重排`
        : `${icon('target', 16)} 保存后按观察时间自动编号`;
    }

    dialog.showModal();
    window.setTimeout(() => title.focus(), 80);
  }

  close(): void {
    this.dialog?.close();
    this.currentOptions = null;
  }

  private save(): void {
    const form = this.querySelector<HTMLFormElement>('form');
    const options = this.currentOptions;
    if (!form || !options) return;
    const message = this.querySelector<HTMLElement>('[data-role="message"]');

    if (!form.reportValidity()) {
      if (message) message.textContent = '请补全必填字段后再保存。';
      return;
    }

    const data = new FormData(form);
    const time = String(data.get('time') ?? '00:00');
    const draft: EventDraft = {
      title: String(data.get('title') ?? '').trim(),
      detail: String(data.get('detail') ?? '').trim(),
      role: String(data.get('role')) as EventRole,
      category: String(data.get('category')) as EventCategory,
      conclusion: String(data.get('conclusion') ?? '').trim(),
      followUpStatus: String(data.get('followUpStatus')) as FollowUpStatus,
      occurredAt: combineDateAndTime(options.date, time),
    };

    if (!draft.title || !draft.conclusion) {
      if (message) message.textContent = '标题与后续结论不能为空。';
      return;
    }

    this.dispatchEvent(
      new CustomEvent<SaveDetail>('event-save', {
        bubbles: true,
        detail: {
          mode: options.event ? 'edit' : 'create',
          eventId: options.event?.id,
          draft,
        },
      }),
    );
    this.close();
  }
}

customElements.define('event-editor', EventEditorElement);
