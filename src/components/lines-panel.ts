import { store } from '../store-instance.ts';
import { ReactiveElement, esc, notify } from './base.ts';

export class LinesPanel extends ReactiveElement {
  connectedCallback(): void {
    super.connectedCallback();

    this.on('form[data-role="line-form"]', 'submit', (_target, event) => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);
      const name = String(data.get('name') ?? '').trim();
      const regionId = String(data.get('regionId') ?? '');
      if (!name) {
        notify('线路名称不能为空', 'warn');
        return;
      }
      if (!regionId) {
        notify('请先选择所属区域', 'warn');
        return;
      }
      store.addLine({
        name,
        regionId,
        voltage: String(data.get('voltage') ?? '10kV'),
      });
      form.reset();
      notify(`已录入线路「${name}」`);
    });

    this.on('section', 'click', (target) => {
      if (target.dataset.action === 'delete-line') {
        const id = target.dataset.id!;
        const line = store.state.lines.find((item) => item.id === id);
        const result = store.deleteLine(id);
        if (result.softDeleted) {
          notify(
            `线路「${line?.name ?? ''}」存在 ${result.keptInvestigations} 条调查记录，` +
              `已改为软删除；调查与 ${result.keptFacilities} 项设施全部保留并在冲突摘要中挂账`,
            'warn',
          );
        } else {
          notify(
            `线路「${line?.name ?? ''}」已物理删除（无调查挂账），` +
              `关联的 ${result.keptFacilities} 项设施转入未归属`,
            'info',
          );
        }
      }
    });

    this.on('section', 'change', (target) => {
      if (target.dataset.action === 'reassign-line') {
        const id = target.dataset.id!;
        const regionId = (target as HTMLSelectElement).value;
        store.updateLine(id, { regionId });
        const line = store.state.lines.find((item) => item.id === id);
        notify(`线路「${line?.name ?? ''}」区域归属已更新，冲突摘要已同步刷新`);
      }
    });
  }

  private regionName(regionId: string): string {
    return store.state.regions.find((region) => region.id === regionId)?.name ?? '未归属 / 区域已删除';
  }

  render(): void {
    const { regions, lines } = store.state;
    this.innerHTML = `
      <section class="panel">
        <header class="panel-head">
          <h2>线路</h2>
          <span class="badge">${lines.filter((line) => !line.deleted).length}</span>
        </header>
        <form data-role="line-form" class="stack">
          <label>线路名称
            <input name="name" required placeholder="如：10kV 河东一线" />
          </label>
          <label>电压等级
            <input name="voltage" value="10kV" placeholder="10kV / 0.4kV" />
          </label>
          <label>所属区域
            <select name="regionId" required>
              <option value="">请选择区域</option>
              ${regions
                .map((region) => `<option value="${esc(region.id)}">${esc(region.name)}</option>`)
                .join('')}
            </select>
          </label>
          <button type="submit" class="btn primary" ${regions.length === 0 ? 'disabled' : ''}>
            新增线路
          </button>
        </form>
        <ul class="record-list">
          ${
            lines.length === 0
              ? '<li class="empty">暂无线路</li>'
              : lines
                  .map((line) => {
                    const investigationCount = store.state.investigations.filter(
                      (item) => item.lineId === line.id,
                    ).length;
                    return `
            <li class="record ${line.deleted ? 'is-deleted' : ''}">
              <div class="record-main">
                <strong>${esc(line.name)}
                  ${line.deleted ? '<span class="tag danger-tag">已删除（挂账）</span>' : ''}
                </strong>
                <small>${esc(line.voltage)} · 调查记录 ${investigationCount} 条</small>
                <label class="inline-edit">归属区域
                  <select data-action="reassign-line" data-id="${esc(line.id)}">
                    ${
                      line.regionId === ''
                        ? '<option value="" selected>未归属（原区域已删除）</option>'
                        : ''
                    }
                    ${regions
                      .map(
                        (region) => `
                      <option value="${esc(region.id)}" ${region.id === line.regionId ? 'selected' : ''}>
                        ${esc(region.name)}
                      </option>`,
                      )
                      .join('')}
                  </select>
                  <em class="muted">当前：${esc(this.regionName(line.regionId))}</em>
                </label>
              </div>
              <button class="btn ghost danger" data-action="delete-line"
                data-id="${esc(line.id)}">删除线路</button>
            </li>`;
                  })
                  .join('')
          }
        </ul>
      </section>`;
  }
}

customElements.define('lines-panel', LinesPanel);
