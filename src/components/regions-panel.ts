import { store } from '../store-instance.ts';
import { ReactiveElement, esc, notify } from './base.ts';

export class RegionsPanel extends ReactiveElement {
  connectedCallback(): void {
    super.connectedCallback();
    this.on('form[data-role="region-form"]', 'submit', (_target, event) => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);
      const name = String(data.get('name') ?? '').trim();
      if (!name) {
        notify('区域名称不能为空', 'warn');
        return;
      }
      store.addRegion({ name, note: String(data.get('note') ?? '') });
      form.reset();
      notify(`已新增区域「${name}」`);
    });

    this.on('section', 'click', (target) => {
      const action = target.dataset.action;
      if (action === 'delete-region') {
        const id = target.dataset.id!;
        const region = store.state.regions.find((item) => item.id === id);
        const result = store.deleteRegion(id);
        notify(
          `区域「${region?.name ?? ''}」已删除：${result.movedLines} 条线路转为无主，` +
            `${result.keptInvestigations} 条历史调查全部保留`,
          result.keptInvestigations > 0 ? 'warn' : 'info',
        );
      }
    });
  }

  render(): void {
    const regions = store.state.regions;
    this.innerHTML = `
      <section class="panel">
        <header class="panel-head">
          <h2>区域</h2>
          <span class="badge">${regions.length}</span>
        </header>
        <form data-role="region-form" class="stack">
          <label>区域名称
            <input name="name" required placeholder="如：河东村 / 北塬供电片区" />
          </label>
          <label>备注
            <input name="note" placeholder="联系人、地形等（选填）" />
          </label>
          <button type="submit" class="btn primary">新增区域</button>
        </form>
        <ul class="record-list">
          ${
            regions.length === 0
              ? '<li class="empty">暂无区域，先在上方录入</li>'
              : regions
                  .map(
                    (region) => `
            <li class="record">
              <div class="record-main">
                <strong>${esc(region.name)}</strong>
                <small>${esc(region.note) || '无备注'}</small>
              </div>
              <button class="btn ghost danger" data-action="delete-region"
                data-id="${esc(region.id)}">删除</button>
            </li>`,
                  )
                  .join('')
          }
        </ul>
      </section>`;
  }
}

customElements.define('regions-panel', RegionsPanel);
