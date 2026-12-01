<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { ZONES } from '../lib/catalog-zones';
  import {
    RECT_STATUS_META,
    buildAggregate,
    checkAggregationIntegrity,
    formatDateTime,
  } from '../lib/checklist-core';
  import type { AggregateRow } from '../lib/types';

  type FilterKind = 'all' | 'abnormal' | 'issues';
  let filter = $state<FilterKind>('all');

  const rows = $derived(buildAggregate(store.responses));
  const integrity = $derived(checkAggregationIntegrity(rows));
  const activeRows = $derived(rows.filter((row) => row.active));
  const judgedRows = $derived(activeRows.filter((row) => row.response.verdict !== 'unset'));
  const abnormalRows = $derived(rows.filter((row) => row.response.verdict === 'abnormal'));
  const issueRows = $derived(rows.filter((row) => row.issues.length > 0));
  const photoTotal = $derived(rows.reduce((sum, row) => sum + row.response.photos.length, 0));

  const zoneCounts = $derived(
    ZONES.map((zone) => ({
      zone,
      total: rows.filter((row) => row.zone.id === zone.id).length,
      abnormal: rows.filter((row) => row.zone.id === zone.id && row.response.verdict === 'abnormal').length,
      issues: rows.filter((row) => row.zone.id === zone.id && row.issues.length > 0).length,
    })),
  );

  function visibleRows(zoneId: string): AggregateRow[] {
    const zoneRows = rows.filter((row) => row.zone.id === zoneId);
    if (filter === 'abnormal') return zoneRows.filter((row) => row.response.verdict === 'abnormal');
    if (filter === 'issues') return zoneRows.filter((row) => row.issues.length > 0);
    return zoneRows;
  }

  function verdictPillClass(row: AggregateRow): string {
    if (!row.active) return 'suppressed';
    return row.response.verdict;
  }

  function verdictLabel(row: AggregateRow): string {
    if (!row.active) return '未触发';
    if (row.response.verdict === 'abnormal') return '异常';
    if (row.response.verdict === 'normal') return '正常';
    return '未检查';
  }
</script>

<div class="summary-wrap" data-testid="summary-view">
  <div class="summary-hero">
    <div>
      <h2>两区域汇总核对</h2>
      <p>合并 A / B 两个区域标签页的检查结果，按全局唯一键 `区域::检查项` 口径汇总。</p>
    </div>
    <div class="integrity-badge" data-testid="integrity-badge" data-complete={integrity.complete}>
      <span class="integrity-check">{integrity.complete ? '✓' : '!'}</span>
      <span>
        目录 {integrity.catalogCount} 项 · 汇总 {integrity.rowCount} 行 · 唯一键 {integrity.uniqueKeyCount} 个<br />
        重复键 {integrity.duplicateKeys.length} · 遗漏 {integrity.missingKeys.length}
        {integrity.complete ? '（不重复、不遗漏）' : '（口径异常，请检查）'}
      </span>
    </div>
  </div>

  {#if store.submission}
    <div class="submitted-banner" data-testid="submitted-banner">
      <span style="font-size:18px;">✅</span>
      <span>
        已提交记录 {store.submission.id}（{formatDateTime(store.submission.submittedAt)}）：
        {store.submission.totalItems} 个检查项，异常 {store.submission.abnormalItems} 项，
        照片引用 {store.submission.photoCount} 张，复查人 {store.submission.reviewerCount} 人。
      </span>
    </div>
  {/if}

  <div class="summary-stats">
    <div class="summary-stat-card">
      <div class="num">{rows.length}</div>
      <div class="label">目录检查项总数</div>
    </div>
    <div class="summary-stat-card">
      <div class="num">{activeRows.length}</div>
      <div class="label">当前依赖展开应处理</div>
    </div>
    <div class="summary-stat-card">
      <div class="num" style="color:var(--success)">{judgedRows.length}</div>
      <div class="label">已判定</div>
    </div>
    <div class="summary-stat-card">
      <div class="num" style="color:var(--danger)">{abnormalRows.length}</div>
      <div class="label">异常项</div>
    </div>
    <div class="summary-stat-card">
      <div class="num" style="color:var(--warning)">{issueRows.length}</div>
      <div class="label">阻断问题</div>
    </div>
    <div class="summary-stat-card">
      <div class="num" style="color:var(--primary)">{photoTotal}</div>
      <div class="label">照片引用总数</div>
    </div>
  </div>

  <div class="summary-toolbar">
    <button type="button" class="btn btn-secondary btn-sm" data-testid="back-to-inspect"
      onclick={() => store.backToInspect()}>← 返回区域检查</button>
    <span style="width:8px"></span>
    <button type="button" class="filter-chip" aria-pressed={filter === 'all'} data-testid="filter-all"
      onclick={() => (filter = 'all')}>全部</button>
    <button type="button" class="filter-chip" aria-pressed={filter === 'abnormal'} data-testid="filter-abnormal"
      onclick={() => (filter = 'abnormal')}>仅异常（{abnormalRows.length}）</button>
    <button type="button" class="filter-chip" aria-pressed={filter === 'issues'} data-testid="filter-issues"
      onclick={() => (filter = 'issues')}>仅待处理（{issueRows.length}）</button>
    <span style="flex:1"></span>
    <button type="button" class="btn btn-secondary btn-sm" onclick={() => window.print()}>打印 / PDF</button>
    <button type="button" class="btn btn-primary btn-sm" data-testid="export-summary"
      onclick={() => store.exportSummary()}>导出汇总 JSON</button>
  </div>

  {#each zoneCounts as zoneInfo (zoneInfo.zone.id)}
    <section class="summary-table-card" data-testid={`summary-zone-${zoneInfo.zone.id}`}>
      <header class="summary-zone-title">
        <span class="zone-code" style="width:28px;height:28px;flex-basis:28px;font-size:13px;">{zoneInfo.zone.code}</span>
        {zoneInfo.zone.name}
        <span class="facility-count">共 {zoneInfo.total} 项 · 异常 {zoneInfo.abnormal} · 待处理 {zoneInfo.issues}</span>
      </header>
      <div class="table-scroll">
        <table class="summary-table">
          <thead>
            <tr>
              <th>编号 / 检查项</th>
              <th>判定</th>
              <th>异常条件</th>
              <th>照片引用</th>
              <th>复查人</th>
              <th>整改状态</th>
              <th>校验 / 操作</th>
            </tr>
          </thead>
          <tbody>
            {#each visibleRows(zoneInfo.zone.id) as row (row.key)}
              <tr
                class:row-suppressed={!row.active}
                class:row-has-issue={row.issues.length > 0}
                data-testid={`summary-row-${row.item.id}`}
              >
                <td>
                  <div class="cell-code">{row.item.code}</div>
                  <div class="cell-item">{row.item.title}</div>
                  <div class="cell-sub">{row.facility.name} · {row.facility.location}</div>
                </td>
                <td>
                  <span class={`mini-pill ${verdictPillClass(row)}`}>{verdictLabel(row)}</span>
                </td>
                <td>{row.response.verdict === 'abnormal' ? row.response.anomalyType || '—' : '—'}</td>
                <td>
                  {#if row.response.photos.length > 0}
                    <div class="photo-ref-list">
                      {#each row.response.photos as photo (photo.id)}<span>{photo.ref}</span>{/each}
                    </div>
                  {:else}<span style="color:var(--text-3)">—</span>{/if}
                </td>
                <td>
                  {#if row.response.reviewer.trim()}
                    {row.response.reviewer}
                  {:else if row.response.verdict === 'abnormal'}
                    <span class="issue-dot">缺复查人</span>
                  {:else}<span style="color:var(--text-3)">—</span>{/if}
                </td>
                <td>
                  <span class={`rect-pill tone-${RECT_STATUS_META[row.response.rectStatus].tone}`}>
                    {row.response.verdict === 'abnormal'
                      ? RECT_STATUS_META[row.response.rectStatus].label
                      : '—'}
                  </span>
                </td>
                <td>
                  {#if row.issues.length > 0}
                    <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start;">
                      <span class="issue-dot" title={row.issues.map((i) => i.message).join('\n')}>
                        {row.issues.length} 个阻断问题
                      </span>
                      <button type="button" class="btn btn-danger-ghost btn-sm"
                        data-testid={`summary-locate-${row.item.id}`}
                        onclick={() => store.locateIssue(row.issues[0])}>前往处理</button>
                    </div>
                  {:else if row.active && row.response.verdict !== 'unset'}
                    <span style="color:var(--success);font-weight:700;">✓ 通过</span>
                  {:else}
                    <span style="color:var(--text-3)">—</span>
                  {/if}
                </td>
              </tr>
            {/each}
            {#if visibleRows(zoneInfo.zone.id).length === 0}
              <tr><td colspan="7" style="text-align:center;color:var(--text-3);padding:22px;">当前筛选下没有检查项</td></tr>
            {/if}
          </tbody>
        </table>
      </div>
    </section>
  {/each}
</div>
