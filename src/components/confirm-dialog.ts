import { icon } from './icons';

interface ConfirmDetail {
  title: string;
  description: string;
  confirmLabel?: string;
}

export class ConfirmDialogElement extends HTMLElement {
  private dialog: HTMLDialogElement | null = null;

  connectedCallback(): void {
    this.innerHTML = `
      <dialog class="confirm-dialog" aria-labelledby="confirm-title">
        <div class="confirm-body">
          <span class="confirm-icon">${icon('trash', 22)}</span>
          <div>
            <h2 id="confirm-title">删除观察记录？</h2>
            <p data-role="description"></p>
            <p class="confirm-note">删除后，事件编号与回放总时长会立即重新计算。</p>
          </div>
        </div>
        <div class="confirm-actions">
          <button type="button" class="button button--ghost" data-action="cancel">保留记录</button>
          <button type="button" class="button button--danger" data-action="confirm">
            ${icon('trash', 16)} <span data-role="confirm-label">确认删除</span>
          </button>
        </div>
      </dialog>
    `;
    this.dialog = this.querySelector('dialog');
    this.addEventListener('click', (event) => {
      const target = (event.target as Element).closest<HTMLElement>('[data-action]');
      if (target?.dataset.action === 'cancel') {
        this.dialog?.close();
        this.dispatchEvent(new CustomEvent('confirm-cancel'));
      }
      if (target?.dataset.action === 'confirm') {
        this.dialog?.close();
        this.dispatchEvent(new CustomEvent('confirm-accept'));
      }
    });
    this.dialog?.addEventListener('cancel', () => {
      this.dispatchEvent(new CustomEvent('confirm-cancel'));
    });
  }

  open(detail: ConfirmDetail): void {
    const title = this.querySelector<HTMLElement>('#confirm-title');
    const description = this.querySelector<HTMLElement>('[data-role="description"]');
    const label = this.querySelector<HTMLElement>('[data-role="confirm-label"]');
    if (title) title.textContent = detail.title;
    if (description) description.textContent = detail.description;
    if (label) label.textContent = detail.confirmLabel ?? '确认删除';
    this.dialog?.showModal();
  }
}

customElements.define('confirm-dialog', ConfirmDialogElement);
