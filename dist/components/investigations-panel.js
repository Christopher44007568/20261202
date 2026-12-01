import { store } from '../store-instance.js';
import { ReactiveElement, esc, formatTime, notify } from './base.js';
export class InvestigationsPanel extends ReactiveElement {
    connectedCallback() {
        super.connectedCallback();
        this.on('form[data-role="investigation-form"]', 'submit', (_target, event)=>{
            event.preventDefault();
            const form = event.target;
            const data = new FormData(form);
            const code = String(data.get('code') ?? '').trim();
            const lineId = String(data.get('lineId') ?? '');
            if (!code || !lineId) {
                notify('调查编号与线路必填', 'warn');
                return;
            }
            store.addInvestigation({
                code,
                lineId,
                outageStart: String(data.get('outageStart') ?? ''),
                outageEnd: String(data.get('outageEnd') ?? ''),
                cause: String(data.get('cause') ?? ''),
                households: Number(data.get('households') ?? 0),
                action: String(data.get('action') ?? ''),
                recorder: String(data.get('recorder') ?? '')
            });
            form.reset();
            form.querySelector('input[name="households"]').value = '0';
            notify(`调查「${code}」已保存到本地`);
        });
        this.on('section', 'click', (target)=>{
            const action = target.dataset.action;
            if (action === 'copy-baseline') {
                const draft = store.copyBaseline(target.dataset.id);
                if (!draft) {
                    notify('未找到源调查，无法复制', 'error');
                    return;
                }
                const form = this.querySelector('form[data-role="investigation-form"]');
                const set = (name, value)=>{
                    const field = form.elements.namedItem(name);
                    if (field) field.value = value;
                };
                set('lineId', draft.lineId);
                set('outageStart', draft.outageStart);
                set('outageEnd', draft.outageEnd);
                set('cause', draft.cause);
                set('action', draft.action);
                set('recorder', draft.recorder);
                set('households', String(draft.households));
                const codeField = form.elements.namedItem('code');
                codeField.value = '';
                codeField.focus();
                notify('已复制旧调查的基础信息，请重新填写编号并核实户数');
            }
            if (action === 'delete-investigation') {
                store.deleteInvestigation(target.dataset.id);
                notify('调查记录已删除');
            }
        });
    }
    lineLabel(lineId) {
        const line = store.state.lines.find((item)=>item.id === lineId);
        if (!line) return '关联线路已不存在';
        const region = store.state.regions.find((item)=>item.id === line.regionId);
        return `${region?.name ?? '未归属'} / ${line.name}`;
    }
    render() {
        const { investigations, lines } = store.state;
        this.innerHTML = `
      <section class="panel">
        <header class="panel-head">
          <h2>停电调查</h2>
          <span class="badge">${investigations.length}</span>
        </header>
        <form data-role="investigation-form" class="stack">
          <label>调查编号
            <input name="code" required placeholder="如：HD-20261120-01" />
          </label>
          <label>关联线路
            <select name="lineId" required>
              <option value="">请选择线路</option>
              ${lines.map((line)=>`
                <option value="${esc(line.id)}">
                  ${esc(line.name)}${line.deleted ? '（已删除挂账）' : ''}
                </option>`).join('')}
            </select>
          </label>
          <div class="form-grid">
            <label>停电开始
              <input name="outageStart" type="datetime-local" />
            </label>
            <label>恢复时间
              <input name="outageEnd" type="datetime-local" />
            </label>
          </div>
          <label>停电原因
            <input name="cause" placeholder="如：雷击断线、树障短路" />
          </label>
          <label>影响户数
            <input name="households" type="number" min="0" value="0" />
          </label>
          <label>处置与恢复
            <textarea name="action" rows="2" placeholder="抢修措施、恢复情况"></textarea>
          </label>
          <label>记录人
            <input name="recorder" placeholder="现场调查人姓名" />
          </label>
          <button type="submit" class="btn primary" ${lines.length === 0 ? 'disabled' : ''}>
            保存调查
          </button>
        </form>
        <ul class="record-list">
          ${investigations.length === 0 ? '<li class="empty">暂无调查记录</li>' : investigations.map((item)=>`
            <li class="record">
              <div class="record-main">
                <strong>${esc(item.code)}</strong>
                <small>${esc(this.lineLabel(item.lineId))} · 录入时归属「${esc(item.regionSnapshot.name)}」</small>
                <small>${formatTime(item.outageStart)} → ${formatTime(item.outageEnd)} · ${esc(item.cause) || '原因待补'}</small>
                <small>影响 ${item.households} 户 · 记录人：${esc(item.recorder) || '—'}</small>
              </div>
              <div class="record-actions">
                <button class="btn ghost" data-action="copy-baseline"
                  data-id="${esc(item.id)}" title="复制线路、时间、原因、处置等未变基础信息">
                  复制基础信息
                </button>
                <button class="btn ghost danger" data-action="delete-investigation"
                  data-id="${esc(item.id)}">删除</button>
              </div>
            </li>`).join('')}
        </ul>
      </section>`;
    }
}
customElements.define('investigations-panel', InvestigationsPanel);
