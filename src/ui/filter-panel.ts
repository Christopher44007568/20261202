import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ReviewController } from '../state/controller';
import { collectTags } from '../core/filters';
import type { Priority, ReviewStatus } from '../types';
import { PRIORITY_LABEL, STATUS_LABEL } from './format';
import { sharedStyles } from './styles';

const ALL_STATUSES: ReviewStatus[] = [
  'pending',
  'in-review',
  'approved',
  'rejected',
  'changes-requested',
];

const ALL_PRIORITIES: Priority[] = ['low', 'medium', 'high'];

@customElement('filter-panel')
export class FilterPanel extends LitElement {
  @property({ attribute: false })
  controller!: ReviewController;

  protected willUpdate(): void {
    this.controller?.registerHost(this);
  }

  static styles = [
    sharedStyles,
    css`
      .grid {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 10px;
        align-items: end;
      }
      .checks {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
      }
      label.check {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        font-size: 13px;
      }
      select,
      input[type='search'] {
        min-width: 120px;
      }
    `,
  ];

  private toggleInList<T extends string>(
    key: 'statuses' | 'priorities' | 'tags',
    value: T,
    checked: boolean,
  ): void {
    const current = this.controller.state.filters[key] as string[];
    const next = checked
      ? [...current, value]
      : current.filter((item) => item !== value);
    this.controller.setFilters({ [key]: next } as never);
  }

  render() {
    const filters = this.controller.state.filters;
    const tags = collectTags(this.controller.state.items);

    return html`
      <section class="panel">
        <h2>筛选条件 <span class="muted">（随快照一起保存）</span></h2>
        <div class="stack">
          <div class="grid">
            <input
              type="search"
              placeholder="搜索标题 / 作者 / 备注 / 标签"
              .value=${filters.text}
              @input=${(event: Event) =>
                this.controller.setFilters({
                  text: (event.target as HTMLInputElement).value,
                })}
            />
            <div class="row">
              <select
                @change=${(event: Event) =>
                  this.controller.setFilters({
                    sortBy: (event.target as HTMLSelectElement)
                      .value as typeof filters.sortBy,
                  })}
              >
                <option value="updatedAt" ?selected=${filters.sortBy === 'updatedAt'}>
                  按更新时间
                </option>
                <option value="title" ?selected=${filters.sortBy === 'title'}>
                  按标题
                </option>
                <option value="priority" ?selected=${filters.sortBy === 'priority'}>
                  按优先级
                </option>
              </select>
              <button
                @click=${() =>
                  this.controller.setFilters({
                    sortDir: filters.sortDir === 'asc' ? 'desc' : 'asc',
                  })}
              >
                ${filters.sortDir === 'asc' ? '升序 ↑' : '降序 ↓'}
              </button>
              <button @click=${() => this.controller.resetFilters()}>重置</button>
            </div>
          </div>

          <div class="checks">
            ${ALL_STATUSES.map(
              (status) => html`
                <label class="check">
                  <input
                    type="checkbox"
                    .checked=${filters.statuses.includes(status)}
                    @change=${(event: Event) =>
                      this.toggleInList(
                        'statuses',
                        status,
                        (event.target as HTMLInputElement).checked,
                      )}
                  />
                  ${STATUS_LABEL[status]}
                </label>
              `,
            )}
          </div>

          <div class="checks">
            ${ALL_PRIORITIES.map(
              (priority) => html`
                <label class="check">
                  <input
                    type="checkbox"
                    .checked=${filters.priorities.includes(priority)}
                    @change=${(event: Event) =>
                      this.toggleInList(
                        'priorities',
                        priority,
                        (event.target as HTMLInputElement).checked,
                      )}
                  />
                  优先级：${PRIORITY_LABEL[priority]}
                </label>
              `,
            )}
          </div>

          ${tags.length > 0
            ? html`
                <div class="checks">
                  ${tags.map(
                    (tag) => html`
                      <label class="check">
                        <input
                          type="checkbox"
                          .checked=${filters.tags.includes(tag)}
                          @change=${(event: Event) =>
                            this.toggleInList(
                              'tags',
                              tag,
                              (event.target as HTMLInputElement).checked,
                            )}
                        />
                        #${tag}
                      </label>
                    `,
                  )}
                </div>
              `
            : ''}
        </div>
      </section>
    `;
  }
}
