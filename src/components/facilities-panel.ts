import { store } from '../store-instance.ts';
import { ReactiveElement, esc, notify } from './base.ts';

export class FacilitiesPanel extends ReactiveElement {
  connectedCallback(): void {
    super.connectedCallback();

    this.on('form[data-role="facility-form"]', 'submit', (_target, event) => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const data = new FormData(form);
      const name = String(data.get('name') ?? '').trim();
      const lineId = String(data.get('lineId') ?? '');
      if (!name || !lineId) {
        notify('设施名称与所属线路必填', 'warn');
        return;
      }
      store.addFacility({
        name,
        lineId,
        facilityType: String(data.get('facilityType') ?? '其他'),
        affectedCount: Number(data.get('affectedCount') ?? 0),
        note: String(data.get('note') ?? ''),
      });
      form.reset();
      notify(`已登记受影响设施「${name}」`);
    });

    this.on('section', 'click', (target) => {
      if (target.dataset.action === 'delete-facility') {
        store.deleteFacility(target.dataset.id!);
        notify('设施记录已删除');
      }
    });
  }

  private lineLabel(lineId: string): string {
    const line = store.state.lines.find((item) => item.id === lineId);
    if (!line) return '线路已不存在';
    const region = store.state.regions.find((item) => item.id === line.regionId);
    return `${region?.name ?? '未归属'} / ${line.name}${line.deleted ? '（线路已删除）' : ''}`;
  }

  render(): void {
    const { facilities, lines } = store.state;
    const activeLines = lines;
    this.innerHTML = `
      <section class="panel">
        <header class="panel-head">
          <h2>受影响设施</h2>
          <span class="badge">${facilities.length}</span>
        </header>
        <form data-role="facility-form" class="stack">
          <label>设施名称
            <input name="name" required placeholder="如：河东村排灌站、村卫生室" />
          </label>
          <label>设施类型
            <select name="facilityType">
              <option>泵站</option>
              <option>学校</option>
              <option>卫生室</option>
              <option>供水站</option>
              <option>通信基站</option>
              <option>村民住宅</option>
              <option>其他</option>
            </select>
          </label>
          <label>所属线路
            <select name="lineId" required>
              <option value="">请选择线路</option>
              ${activeLines
                .map(
                  (line) => `
                <option value="${esc(line.id)}">
                  ${esc(line.name)}${line.deleted ? '（已删除挂账）' : ''}
                </option>`,
                )
                .join('')}
            </select>
          </label>
          <label>受影响数量（台 / 户）
            <input name="affectedCount" type="number" min="0" value="1" />
          </label>
          <label>情况说明
            <input name="note" placeholder="设备损坏、停电影响等（选填）" />
          </label>
          <button type="submit" class="btn primary" ${lines.length === 0 ? 'disabled' : ''}>
            登记设施
          </button>
        </form>
        <ul class="record-list">
          ${
            facilities.length === 0
              ? '<li class="empty">暂无设施记录</li>'
              : facilities
                  .map(
                    (facility) => `
            <li class="record">
              <div class="record-main">
                <strong>${esc(facility.name)} <span class="tag">${esc(facility.facilityType)}</span></strong>
                <small>${esc(this.lineLabel(facility.lineId))}</small>
                <small>受影响数量：${facility.affectedCount} · ${esc(facility.note) || '无说明'}</small>
              </div>
              <button class="btn ghost danger" data-action="delete-facility"
                data-id="${esc(facility.id)}">删除</button>
            </li>`,
                  )
                  .join('')
          }
        </ul>
      </section>`;
  }
}

customElements.define('facilities-panel', FacilitiesPanel);
