import { store } from '../store-instance.ts';
import { collectConflicts, summarizeByRegion } from '../core/engine.ts';
import { ReactiveElement, esc } from './base.ts';
import type { ConflictKind } from '../core/types.ts';

const KIND_LABEL: Record<ConflictKind, string> = {
  'line-deleted': '线路已删除',
  'region-changed': '区域归属变更',
  'region-deleted': '区域已删除',
};

export class SummaryDashboard extends ReactiveElement {
  render(): void {
    const db = store.state;
    const summaries = summarizeByRegion(db);
    const conflicts = collectConflicts(db);
    const totals = summaries.reduce(
      (acc, item) => {
        acc.lines += item.lineCount;
        acc.deletedLines += item.deletedLineCount;
        acc.facilities += item.facilityCount;
        acc.investigations += item.investigationCount;
        acc.households += item.affectedHouseholds;
        return acc;
      },
      { lines: 0, deletedLines: 0, facilities: 0, investigations: 0, households: 0 },
    );

    this.innerHTML = `
      <section class="panel dashboard">
        <header class="panel-head">
          <h2>区域汇总与冲突摘要</h2>
          <span class="badge ${conflicts.length > 0 ? 'warn-badge' : ''}">
            冲突 ${conflicts.length}
          </span>
        </header>

        <div class="stat-grid">
          <div class="stat"><strong>${totals.lines}</strong><span>在用线路</span></div>
          <div class="stat"><strong>${totals.deletedLines}</strong><span>挂账删除线路</span></div>
          <div class="stat"><strong>${totals.facilities}</strong><span>受影响设施</span></div>
          <div class="stat"><strong>${totals.investigations}</strong><span>调查记录</span></div>
          <div class="stat"><strong>${totals.households}</strong><span>累计影响户数</span></div>
        </div>

        ${
          conflicts.length === 0
            ? '<p class="ok-note">当前没有冲突：所有调查的线路与区域归属均与主数据一致。</p>'
            : `
          <div class="conflict-overview">
            <h3>冲突明细（随归属修改即时刷新）</h3>
            <ul class="conflict-list">
              ${conflicts
                .map(
                  (conflict) => `
                <li class="conflict conflict-${esc(conflict.kind)}">
                  <span class="tag danger-tag">${esc(KIND_LABEL[conflict.kind])}</span>
                  <span>${esc(conflict.detail)}</span>
                  <em class="muted">摘要分组：${esc(conflict.regionName)}</em>
                </li>`,
                )
                .join('')}
            </ul>
          </div>`
        }

        <div class="table-wrap">
          <table class="summary-table">
            <thead>
              <tr>
                <th>区域</th><th>在用线路</th><th>挂账线路</th><th>设施</th>
                <th>设施数量</th><th>调查</th><th>影响户数</th><th>冲突</th>
              </tr>
            </thead>
            <tbody>
              ${
                summaries.length === 0
                  ? '<tr><td colspan="8" class="empty">暂无数据，录入后自动汇总</td></tr>'
                  : summaries
                      .map(
                        (row) => `
                    <tr class="${row.regionId === '' ? 'orphan-row' : ''} ${row.conflictCount > 0 ? 'has-conflict' : ''}">
                      <td>${esc(row.regionName)}</td>
                      <td>${row.lineCount}</td>
                      <td>${row.deletedLineCount}</td>
                      <td>${row.facilityCount}</td>
                      <td>${row.affectedFacilityUnits}</td>
                      <td>${row.investigationCount}</td>
                      <td>${row.affectedHouseholds}</td>
                      <td><strong class="${row.conflictCount > 0 ? 'danger-text' : ''}">${row.conflictCount}</strong></td>
                    </tr>`,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>`;
  }
}

customElements.define('summary-dashboard', SummaryDashboard);
