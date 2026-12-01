import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  CONFLICT_META,
  STATUS_META,
  type ChainConflict,
  type HandoverPackage,
  type Sample,
  type SampleValidation,
  type TransferRecord,
  type TransferStatus,
  type ValidationResult,
  type ViewId,
  type Workspace,
} from '../core/types';
import {
  createHandoverPackage,
  formatFullDateTime,
  formatRange,
  mergePackages,
  validateWorkspace,
} from '../core/chain';
import { seedPackageLibrary, seedWorkspace } from '../data/seed';
import { icon, type IconName } from './icons';

const STORAGE_KEY = 'chainproof:workspace:v1';

type ConflictFilter = 'all' | 'critical' | 'warning';

interface StoredState {
  workspace: Workspace;
  packages: HandoverPackage[];
}

interface RecordDialog {
  type: 'record';
  mode: 'create' | 'edit';
  recordId?: string;
}

interface MergeDialog {
  type: 'merge';
}

type DialogState = RecordDialog | MergeDialog;

interface ToastState {
  message: string;
  tone: 'success' | 'warning' | 'danger';
}

interface RevalidationState {
  sampleId: string;
  fromSequence: number;
  count: number;
  conflictCount: number;
}

function fallbackState(): StoredState {
  return {
    workspace: structuredClone(seedWorkspace),
    packages: structuredClone(seedPackageLibrary),
  };
}

function loadState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallbackState();
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    if (
      !parsed.workspace?.samples ||
      !parsed.workspace.records ||
      !Array.isArray(parsed.packages)
    ) {
      return fallbackState();
    }
    return {
      workspace: parsed.workspace,
      packages: parsed.packages,
    };
  } catch {
    return fallbackState();
  }
}

function toDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Shanghai',
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}`;
}

function fromDateTimeInput(value: string): string {
  if (!value) return new Date().toISOString();
  return new Date(`${value}:00+08:00`).toISOString();
}

function avatarTone(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 5;
  return hash;
}

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Shanghai',
  }).format(date);
}

@customElement('chain-app')
export class ChainApp extends LitElement {
  @state() private workspace: Workspace;
  @state() private packages: HandoverPackage[];
  @state() private activeView: ViewId = 'chain';
  @state() private selectedSampleId = 'S-2401';
  @state() private search = '';
  @state() private dialog: DialogState | null = null;
  @state() private mergeSelection: string[] = [];
  @state() private conflictFilter: ConflictFilter = 'all';
  @state() private toast: ToastState | null = null;
  @state() private revalidation: RevalidationState | null = null;

  private validationCache: { source: Workspace; value: ValidationResult };
  private toastTimer: number | undefined;

  constructor() {
    super();
    const initial = loadState();
    this.workspace = initial.workspace;
    this.packages = initial.packages;
    this.validationCache = {
      source: this.workspace,
      value: validateWorkspace(this.workspace),
    };
  }

  override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.handleKeydown);
  }

  override disconnectedCallback(): void {
    window.removeEventListener('keydown', this.handleKeydown);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    super.disconnectedCallback();
  }

  private get validation(): ValidationResult {
    if (this.validationCache.source !== this.workspace) {
      this.validationCache = {
        source: this.workspace,
        value: validateWorkspace(this.workspace),
      };
    }
    return this.validationCache.value;
  }

  private get selectedSample(): Sample | undefined {
    return (
      this.workspace.samples.find((sample) => sample.id === this.selectedSampleId) ??
      this.workspace.samples[0]
    );
  }

  private get selectedValidation(): SampleValidation | undefined {
    const sample = this.selectedSample;
    return sample ? this.validation.sampleValidations[sample.id] : undefined;
  }

  private get selectedRecords(): TransferRecord[] {
    const sample = this.selectedSample;
    if (!sample) return [];
    return this.workspace.records
      .filter((record) => record.sampleId === sample.id)
      .sort((a, b) => a.sequence - b.sequence);
  }

  private get filteredSamples(): Sample[] {
    const query = this.search.trim().toLowerCase();
    if (!query) return this.workspace.samples;
    return this.workspace.samples.filter((sample) => {
      const custodianNames = this.workspace.records
        .filter((record) => record.sampleId === sample.id)
        .map((record) => record.custodian)
        .join(' ');
      return `${sample.code} ${sample.name} ${sample.origin} ${custodianNames}`
        .toLowerCase()
        .includes(query);
    });
  }

  private get mergeCandidates(): HandoverPackage[] {
    return this.mergeSelection
      .map((id) => this.packages.find((item) => item.id === id))
      .filter((item): item is HandoverPackage => Boolean(item));
  }

  private get visibleConflicts(): ChainConflict[] {
    if (this.conflictFilter === 'all') return this.validation.conflicts;
    return this.validation.conflicts.filter(
      (conflict) => conflict.severity === this.conflictFilter,
    );
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.dialog) this.closeDialog();
  };

  private persist(): void {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ workspace: this.workspace, packages: this.packages }),
      );
    } catch {
      this.notify('本地存储空间不足，当前修改仅在本次会话有效。', 'warning');
    }
  }

  private notify(message: string, tone: ToastState['tone'] = 'success'): void {
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toast = { message, tone };
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
    }, 3600);
  }

  private navigate(view: ViewId): void {
    this.activeView = view;
  }

  private selectSample(sampleId: string): void {
    this.selectedSampleId = sampleId;
    this.activeView = 'chain';
  }

  private closeDialog(): void {
    this.dialog = null;
    this.mergeSelection = [];
  }

  private openCreateRecord(): void {
    if (!this.selectedSample) return;
    this.dialog = { type: 'record', mode: 'create' };
  }

  private openEditRecord(recordId: string): void {
    this.dialog = { type: 'record', mode: 'edit', recordId };
  }

  private openMergeDialog(): void {
    this.dialog = { type: 'merge' };
    this.mergeSelection = [];
  }

  private toggleMergeSelection(packageId: string): void {
    if (this.mergeSelection.includes(packageId)) {
      this.mergeSelection = this.mergeSelection.filter((id) => id !== packageId);
      return;
    }
    if (this.mergeSelection.length >= 2) {
      this.notify('一次只能合并两个交接包。', 'warning');
      return;
    }
    this.mergeSelection = [...this.mergeSelection, packageId];
  }

  private handleWorkspaceRevalidated(sampleId: string, fromSequence: number): void {
    const result = validateWorkspace(this.workspace);
    this.validationCache = { source: this.workspace, value: result };
    const sampleRecords = this.workspace.records.filter(
      (record) => record.sampleId === sampleId,
    );
    this.revalidation = {
      sampleId,
      fromSequence,
      count: sampleRecords.filter((record) => record.sequence >= fromSequence).length,
      conflictCount: result.sampleValidations[sampleId]?.conflicts.length ?? 0,
    };
  }

  private saveRecord(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    const sample = this.selectedSample;
    if (!sample) return;
    const dialog = this.dialog;
    const existing =
      dialog?.type === 'record' && dialog.recordId
        ? this.workspace.records.find((record) => record.id === dialog.recordId)
        : undefined;
    const now = new Date().toISOString();
    const sequence =
      existing?.sequence ??
      Math.max(
        0,
        ...this.workspace.records
          .filter((record) => record.sampleId === sample.id)
          .map((record) => record.sequence),
      ) + 1;
    const record: TransferRecord = {
      id: existing?.id ?? `R-${Date.now().toString(36).toUpperCase()}`,
      sampleId: sample.id,
      sequence,
      custodian: String(data.get('custodian') ?? '').trim(),
      organization: String(data.get('organization') ?? '').trim(),
      occurredAt: fromDateTimeInput(String(data.get('occurredAt') ?? '')),
      location: String(data.get('location') ?? '').trim(),
      status: String(data.get('status') ?? 'pending') as TransferStatus,
      note: String(data.get('note') ?? '').trim(),
      sourcePackageId: existing?.sourcePackageId ?? 'local-workspace',
      updatedAt: now,
    };
    if (!record.custodian || !record.location) {
      this.notify('请填写保管方和交接地点。', 'warning');
      return;
    }
    const nextRecords = existing
      ? this.workspace.records.map((item) => (item.id === existing.id ? record : item))
      : [...this.workspace.records, record];
    this.workspace = {
      ...this.workspace,
      records: nextRecords,
      updatedAt: now,
    };
    this.handleWorkspaceRevalidated(sample.id, record.sequence);
    this.persist();
    this.dialog = null;
    this.activeView = 'chain';
    const conflicts = this.revalidation?.conflictCount ?? 0;
    this.notify(
      `${existing ? '已更新' : '已登记'}第 ${sequence} 次交接，后续 ${this.revalidation?.count ?? 0} 条链状态已重新校验${conflicts ? `，发现 ${conflicts} 项冲突` : ''}。`,
      conflicts ? 'warning' : 'success',
    );
  }

  private generatePackage(): void {
    const sample = this.selectedSample;
    if (!sample) return;
    const records = this.workspace.records.filter(
      (record) => record.sampleId === sample.id,
    );
    const packageItem = createHandoverPackage([sample], records, {
      name: `${sample.code} · 离线交接包`,
      createdBy: '本地操作员',
      notes: `从「${this.workspace.name}」生成的单样本交接包。`,
    });
    this.packages = [packageItem, ...this.packages];
    this.persist();
    this.downloadPackage(packageItem);
    this.notify(`${packageItem.id} 已生成并下载。`);
  }

  private downloadPackage(packageItem: HandoverPackage): void {
    const payload = JSON.stringify(packageItem, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${packageItem.id}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  private mergeSelectedPackages(): void {
    const [first, second] = this.mergeCandidates;
    if (!first || !second) return;
    const result = mergePackages(first, second);
    const overlapCount = result.validation.conflicts.filter(
      (conflict) =>
        conflict.kind === 'custody_overlap' && conflict.sourcePackageIds.length > 1,
    ).length;
    this.workspace = result.workspace;
    this.validationCache = {
      source: this.workspace,
      value: result.validation,
    };
    this.packages = [result.package, ...this.packages];
    this.selectedSampleId = result.workspace.samples[0]?.id ?? this.selectedSampleId;
    this.activeView = 'conflicts';
    this.conflictFilter = 'all';
    this.revalidation = null;
    this.dialog = null;
    this.mergeSelection = [];
    this.persist();
    this.notify(
      `合并完成：新增 ${result.addedRecordCount} 条记录，${overlapCount} 个同时段多保管人冲突已写入冲突清单。`,
      overlapCount > 0 ? 'warning' : 'success',
    );
  }

  private async importPackage(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as HandoverPackage;
      if (
        parsed.schema !== 'sample-chain-package/v1' ||
        !Array.isArray(parsed.samples) ||
        !Array.isArray(parsed.records)
      ) {
        throw new Error('invalid package');
      }
      this.packages = [parsed, ...this.packages.filter((item) => item.id !== parsed.id)];
      this.persist();
      this.notify(`已导入 ${parsed.name}。`);
    } catch {
      this.notify('交接包格式无效，未执行导入。', 'danger');
    } finally {
      input.value = '';
    }
  }

  private revalidateAll(): void {
    const result = validateWorkspace(this.workspace);
    this.validationCache = { source: this.workspace, value: result };
    this.requestUpdate();
    this.notify(
      `全量校验完成：${result.stats.conflictCount} 项冲突，覆盖 ${result.stats.affectedSamples} 个样本。`,
      result.stats.criticalCount > 0 ? 'warning' : 'success',
    );
  }

  override render(): TemplateResult {
    return html`
      <div class="app-shell">
        ${this.renderSidebar()}
        <div class="main-shell">
          ${this.renderTopbar()}
          <main class="page-content">
            ${this.activeView === 'chain' ? this.renderChainView() : nothing}
            ${this.activeView === 'conflicts' ? this.renderConflictsView() : nothing}
            ${this.activeView === 'packages' ? this.renderPackagesView() : nothing}
          </main>
        </div>
        ${this.dialog ? this.renderDialog() : nothing}
        ${this.toast ? this.renderToast() : nothing}
      </div>
    `;
  }

  private renderSidebar(): TemplateResult {
    const criticalCount = this.validation.stats.criticalCount;
    const navigation: Array<{ id: ViewId; label: string; icon: IconName; count?: number }> = [
      { id: 'chain', label: '样本链工作台', icon: 'dashboard' },
      { id: 'conflicts', label: '冲突中心', icon: 'alert', count: criticalCount },
      { id: 'packages', label: '交接包库', icon: 'package' },
    ];
    return html`
      <aside class="sidebar">
        <div class="brand">
          <span class="brand-mark">${icon('chain', 24)}</span>
          <span class="brand-copy">
            <strong>链证</strong>
            <small>CHAINPROOF</small>
          </span>
        </div>

        <button class="workspace-switcher" @click=${() => this.notify('当前为离线演示工作区。')}>
          <span class="workspace-emblem">${icon('sample', 17)}</span>
          <span>
            <small>当前工作区</small>
            <strong>${this.workspace.name}</strong>
          </span>
          ${icon('chevron', 15)}
        </button>

        <nav class="primary-nav" aria-label="主导航">
          <span class="nav-caption">追踪与归档</span>
          ${navigation.map(
            (item) => html`
              <button
                class="nav-item ${this.activeView === item.id ? 'is-active' : ''}"
                @click=${() => this.navigate(item.id)}
              >
                <span class="nav-icon">${icon(item.icon, 19)}</span>
                <span>${item.label}</span>
                ${item.count
                  ? html`<span class="nav-badge">${item.count}</span>`
                  : nothing}
              </button>
            `,
          )}
        </nav>

        <div class="sidebar-spacer"></div>
        <div class="offline-card">
          <div class="offline-title">
            <span class="offline-pulse"></span>
            离线数据舱
          </div>
          <p>记录仅保存在本机浏览器，不发起网络请求。</p>
          <div class="offline-meta">
            <span>${icon('shield', 13)} 本地校验</span>
            <span>v1.0</span>
          </div>
        </div>
        <div class="operator">
          <span class="operator-avatar">质</span>
          <span class="operator-copy">
            <strong>质量管理员</strong>
            <small>本地操作员 · QA-07</small>
          </span>
          ${icon('more', 18)}
        </div>
      </aside>
    `;
  }

  private renderTopbar(): TemplateResult {
    const titles: Record<ViewId, string> = {
      chain: '交接工作台',
      conflicts: '冲突中心',
      packages: '交接包库',
    };
    return html`
      <header class="topbar">
        <div class="breadcrumb">
          <span>样本链</span>
          ${icon('chevron', 14)}
          <strong>${titles[this.activeView]}</strong>
        </div>
        <div class="topbar-actions">
          <label class="global-search">
            ${icon('search', 17)}
            <input
              type="search"
              placeholder="搜索样本码、名称或保管方"
              .value=${this.search}
              @input=${(event: Event) => {
                this.search = (event.target as HTMLInputElement).value;
                if (this.activeView !== 'chain') this.activeView = 'chain';
              }}
            />
            <kbd>⌘ K</kbd>
          </label>
          <span class="connection-state"><i></i> 离线可用</span>
          <button class="icon-button" title="通知" @click=${() => this.notify('没有新的系统通知。')}>
            ${icon('bell', 19)}
            <span class="notification-dot"></span>
          </button>
          <span class="top-avatar">QA</span>
        </div>
      </header>
    `;
  }

  private renderToast(): TemplateResult {
    const toast = this.toast!;
    return html`
      <div class="toast toast-${toast.tone}" role="status">
        <span class="toast-icon">
          ${icon(toast.tone === 'success' ? 'check' : 'alert', 17)}
        </span>
        <span>${toast.message}</span>
        <button @click=${() => (this.toast = null)} aria-label="关闭提示">
          ${icon('close', 15)}
        </button>
      </div>
    `;
  }

  private renderChainView(): TemplateResult {
    const stats = this.validation.stats;
    const sample = this.selectedSample;
    const sampleValidation = this.selectedValidation;
    return html`
      <section class="page-heading">
        <div>
          <span class="eyebrow"><i></i> CHAIN OPERATIONS · 12.02</span>
          <h1>样本链交接记录</h1>
          <p>逐次记录保管方、交接时间、地点与状态，所有校验均在本机完成。</p>
        </div>
        <div class="heading-actions">
          <button class="button button-secondary" @click=${this.openMergeDialog}>
            ${icon('merge', 17)} 合并交接包
          </button>
          <button class="button button-primary" @click=${this.openCreateRecord}>
            ${icon('plus', 17)} 新建交接
          </button>
        </div>
      </section>

      <section class="metrics-grid" aria-label="样本链概览">
        ${this.renderMetric('sample', '样本在链', String(stats.sampleCount), '全部样本已建档', 'teal')}
        ${this.renderMetric('chain', '交接记录', String(stats.recordCount), `${stats.pendingCount} 条待接收`, 'blue')}
        ${this.renderMetric('alert', '待处理冲突', String(stats.conflictCount), `${stats.criticalCount} 严重 · ${stats.warningCount} 提醒`, 'red')}
        ${this.renderMetric('shield', '链路规范率', `${stats.complianceRate}%`, `${stats.sampleCount - stats.affectedSamples} / ${stats.sampleCount} 个样本无冲突`, 'amber')}
      </section>

      <div class="chain-layout">
        <section class="panel chain-panel">
          <div class="panel-topline">
            <div>
              <span class="section-kicker">样本视图</span>
              <h2>保管链追踪</h2>
            </div>
            <span class="sync-note">${icon('refresh', 14)} 本地实时复验</span>
          </div>

          <div class="sample-strip" role="tablist" aria-label="选择样本">
            ${this.filteredSamples.length
              ? this.filteredSamples.map((item) => this.renderSampleChip(item))
              : html`<div class="sample-empty">没有匹配“${this.search}”的样本</div>`}
          </div>

          ${sample ? this.renderSampleDetail(sample, sampleValidation) : nothing}
        </section>

        ${this.renderChainAside(stats)}
      </div>
    `;
  }

  private renderSampleDetail(
    sample: Sample,
    sampleValidation: SampleValidation | undefined,
  ): TemplateResult {
    return html`
      <div class="sample-summary">
        <span class="sample-big-icon">${icon('sample', 30)}</span>
        <div class="sample-summary-main">
          <div class="sample-code-line">
            <span>${sample.code}</span>
            <span class="mini-divider"></span>
            <span>${sample.category}</span>
          </div>
          <h2>${sample.name}</h2>
          <div class="sample-meta-inline">
            <span>${icon('pin', 13)} ${sample.origin}</span>
            <span>${icon('temp', 13)} ${sample.temperature}</span>
            <span>${icon('calendar', 13)} 采集于 ${formatFullDateTime(sample.collectedAt)}</span>
          </div>
        </div>
        <div class="health-gauge">
          <div
            class="health-ring ring-${sampleValidation?.status ?? 'healthy'}"
            style=${`--health:${sampleValidation?.health ?? 100}`}
          >
            <div>
              <strong>${sampleValidation?.health ?? 100}</strong>
              <small>%</small>
            </div>
          </div>
          <span>链路健康</span>
        </div>
      </div>

      <div class="sample-facts">
        <div>
          <span>标本类型</span>
          <strong>${sample.specimenType}</strong>
        </div>
        <div>
          <span>当前保管方</span>
          <strong>${this.selectedRecords.at(-1)?.custodian ?? '尚未交接'}</strong>
        </div>
        <div>
          <span>最大交接间隔</span>
          <strong>${sample.maxCustodyHours} 小时</strong>
        </div>
        <div>
          <span>样本量</span>
          <strong>${sample.volume}</strong>
        </div>
      </div>

      ${this.renderRevalidationBanner()}

      <div class="timeline-heading">
        <div>
          <h3>交接时间线</h3>
          <span>${this.selectedRecords.length} 次交接 · 按链路顺序排列</span>
        </div>
        <div class="timeline-legend">
          <span><i class="legend-dot clear"></i>正常</span>
          <span><i class="legend-dot warning"></i>待复核</span>
          <span><i class="legend-dot critical"></i>冲突</span>
        </div>
      </div>
      <div class="timeline">
        ${this.selectedRecords.length
          ? this.selectedRecords.map((record, index) =>
              this.renderTimelineRecord(
                record,
                index,
                this.selectedRecords.length,
                sampleValidation,
              ),
            )
          : html`
              <div class="empty-chain">
                ${icon('chain', 28)}
                <strong>这条样本链还没有交接记录</strong>
                <span>登记第一次交接后即可开始自动校验。</span>
                <button class="button button-secondary" @click=${this.openCreateRecord}>
                  登记首次交接
                </button>
              </div>
            `}
      </div>
    `;
  }

  private renderChainAside(stats: ValidationResult['stats']): TemplateResult {
    const sample = this.selectedSample;
    const sampleConflicts = this.selectedValidation?.conflicts ?? [];
    return html`
      <aside class="side-column">
        <section class="panel radar-card">
          <div class="panel-topline">
            <div>
              <span class="section-kicker">自动检测</span>
              <h2>冲突雷达</h2>
            </div>
            <span class="count-badge count-badge-danger">${stats.conflictCount}</span>
          </div>
          <div class="radar-overview">
            <div
              class="radar-ring"
              style=${`--critical-angle:${stats.conflictCount ? (stats.criticalCount / stats.conflictCount) * 100 : 0}%`}
            >
              <div>
                <strong>${stats.affectedSamples}</strong>
                <span>个样本需关注</span>
              </div>
            </div>
            <div class="radar-breakdown">
              <span><i class="severity-mark critical"></i><strong>${stats.criticalCount}</strong> 严重</span>
              <span><i class="severity-mark warning"></i><strong>${stats.warningCount}</strong> 提醒</span>
              <span><i class="severity-mark clear"></i><strong>${stats.sampleCount - stats.affectedSamples}</strong> 正常</span>
            </div>
          </div>

          <div class="conflict-preview">
            ${sampleConflicts.length
              ? html`
                  <div class="preview-caption">
                    <span>当前样本</span>
                    <span>${sample?.code}</span>
                  </div>
                  ${sampleConflicts.slice(0, 3).map((conflict) => this.renderConflictMini(conflict))}
                `
              : html`
                  <div class="mini-clear">
                    <span>${icon('check', 17)}</span>
                    <div>
                      <strong>当前样本链路正常</strong>
                      <small>未发现缺口、重叠或逆序。</small>
                    </div>
                  </div>
                `}
          </div>
          <button class="link-button" @click=${() => this.navigate('conflicts')}>
            查看全部冲突 ${icon('arrow', 15)}
          </button>
        </section>

        <section class="panel package-ready">
          <div class="package-art">
            <span class="package-art-glow"></span>
            ${icon('package', 32)}
            <span class="seal">${icon('shield', 13)}</span>
          </div>
          <span class="section-kicker">HANDOVER PACKAGE</span>
          <h3>生成可核验交接包</h3>
          <p>打包 ${sample?.code ?? '当前样本'} 的 ${this.selectedRecords.length} 条记录与冲突快照，可独立移交或再次合并。</p>
          <button class="button button-dark button-full" @click=${this.generatePackage}>
            ${icon('download', 16)} 生成并下载
          </button>
          <button class="link-button compact" @click=${() => this.navigate('packages')}>
            交接包库 ${icon('arrow', 14)}
          </button>
        </section>

        <section class="offline-hint">
          <span>${icon('shield', 18)}</span>
          <div>
            <strong>修改中间交接后自动复验</strong>
            <small>系统会从链路起点重新推导所有后续记录状态。</small>
          </div>
        </section>
      </aside>
    `;
  }

  private renderMetric(
    iconName: IconName,
    label: string,
    value: string,
    hint: string,
    tone: 'teal' | 'blue' | 'red' | 'amber',
  ): TemplateResult {
    return html`
      <article class="metric-card metric-${tone}">
        <span class="metric-icon">${icon(iconName, 20)}</span>
        <div class="metric-copy">
          <span>${label}</span>
          <strong>${value}</strong>
          <small>${hint}</small>
        </div>
        <span class="metric-spark" aria-hidden="true">
          <i></i><i></i><i></i><i></i><i></i><i></i>
        </span>
      </article>
    `;
  }

  private renderSampleChip(sample: Sample): TemplateResult {
    const validation = this.validation.sampleValidations[sample.id];
    const records = this.workspace.records.filter((record) => record.sampleId === sample.id);
    return html`
      <button
        class="sample-chip ${sample.id === this.selectedSample?.id ? 'is-active' : ''} status-${validation?.status ?? 'healthy'}"
        @click=${() => this.selectSample(sample.id)}
        role="tab"
        aria-selected=${sample.id === this.selectedSample?.id}
      >
        <span class="chip-topline">
          <span class="chip-code">${sample.code}</span>
          <i class="chain-status-dot"></i>
        </span>
        <strong>${sample.name}</strong>
        <span class="chip-foot">
          ${records.length} 次交接
          ${validation?.conflicts.length
            ? html`<em>${validation.conflicts.length} 项冲突</em>`
            : html`<em class="ok">链路正常</em>`}
        </span>
      </button>
    `;
  }

  private renderRevalidationBanner(): TemplateResult | typeof nothing {
    if (!this.revalidation || this.revalidation.sampleId !== this.selectedSample?.id) {
      return nothing;
    }
    return html`
      <div class="revalidation-banner">
        <span class="revalidation-icon">${icon('refresh', 18)}</span>
        <div>
          <strong>已重新校验 ${this.revalidation.count} 条链状态</strong>
          <span>第 ${this.revalidation.fromSequence} 次交接发生变更，后续记录已按时间与保管关系重新推导。</span>
        </div>
        <span class="revalidation-result ${this.revalidation.conflictCount ? 'has-conflict' : ''}">
          ${this.revalidation.conflictCount
            ? `${this.revalidation.conflictCount} 项冲突`
            : '校验通过'}
        </span>
        <button @click=${() => (this.revalidation = null)} aria-label="关闭重校验提示">
          ${icon('close', 14)}
        </button>
      </div>
    `;
  }

  private renderTimelineRecord(
    record: TransferRecord,
    index: number,
    total: number,
    validation: SampleValidation | undefined,
  ): TemplateResult {
    const audit = validation?.audit[record.id];
    const issueCount = audit?.conflictIds.length ?? 0;
    const revalidated =
      this.revalidation?.sampleId === record.sampleId &&
      record.sequence >= this.revalidation.fromSequence;
    const status = STATUS_META[record.status];
    return html`
      <article class="timeline-item audit-${audit?.state ?? 'clear'} ${revalidated ? 'is-revalidated' : ''}">
        <div class="timeline-node">
          <span class="sequence">${String(record.sequence).padStart(2, '0')}</span>
          ${index < total - 1 ? html`<span class="timeline-line"></span>` : nothing}
        </div>
        <div class="event-card">
          <div class="event-head">
            <div class="person">
              <span class="person-avatar tone-${avatarTone(record.custodian)}">
                ${record.custodian.slice(0, 1)}
              </span>
              <div>
                <strong>${record.custodian}</strong>
                <span>${record.organization}</span>
              </div>
            </div>
            <div class="event-tools">
              ${issueCount
                ? html`
                    <span class="audit-flag ${audit?.state === 'critical' ? 'is-critical' : ''}">
                      ${icon('alert', 13)} ${issueCount}
                    </span>
                  `
                : nothing}
              ${revalidated
                ? html`<span class="revalidated-tag">${icon('refresh', 12)} 已复核</span>`
                : nothing}
              <span class="status-pill tone-${status.tone}">${status.label}</span>
              <button
                class="edit-button"
                @click=${() => this.openEditRecord(record.id)}
                title="编辑第 ${record.sequence} 次交接"
              >
                ${icon('edit', 15)}
              </button>
            </div>
          </div>
          <div class="event-meta">
            <span>${icon('clock', 13)} ${formatFullDateTime(record.occurredAt)}</span>
            <span>${icon('pin', 13)} ${record.location}</span>
          </div>
          ${record.note ? html`<p class="event-note">${record.note}</p>` : nothing}
          <div class="event-foot">
            <span>记录 ${record.id}</span>
            ${index === total - 1 ? html`<span class="current-tag">当前保管</span>` : nothing}
          </div>
        </div>
      </article>
    `;
  }

  private renderConflictMini(conflict: ChainConflict): TemplateResult {
    const meta = CONFLICT_META[conflict.kind];
    return html`
      <button class="conflict-mini" @click=${() => this.navigate('conflicts')}>
        <span class="severity-mark ${conflict.severity}"></span>
        <span class="conflict-mini-copy">
          <span>${meta.label} · 第 ${conflict.sequenceNumbers.join(' / ')} 次</span>
          <strong>${conflict.title}</strong>
        </span>
        ${icon('chevron', 14)}
      </button>
    `;
  }

  private renderConflictsView(): TemplateResult {
    const stats = this.validation.stats;
    return html`
      <section class="page-heading">
        <div>
          <span class="eyebrow"><i></i> INTEGRITY CONSOLE · LOCAL</span>
          <h1>冲突中心</h1>
          <p>缺失交接、同时段多保管人与时间逆序均在此集中处理。</p>
        </div>
        <div class="heading-actions">
          <button class="button button-secondary" @click=${this.openMergeDialog}>
            ${icon('merge', 17)} 合并交接包
          </button>
          <button class="button button-primary" @click=${this.revalidateAll}>
            ${icon('refresh', 17)} 全量复验
          </button>
        </div>
      </section>

      <section class="conflict-overview">
        <div class="conflict-overview-main">
          <span class="section-kicker">校验状态</span>
          <div class="conflict-overview-count">
            <strong>${stats.conflictCount}</strong>
            <span>项待处理冲突</span>
          </div>
          <p>覆盖 ${stats.affectedSamples} 个样本，${stats.sampleCount - stats.affectedSamples} 个样本链路正常。</p>
        </div>
        <div class="conflict-overview-stat critical">
          <span>严重</span><strong>${stats.criticalCount}</strong><small>需立即修正</small>
        </div>
        <div class="conflict-overview-stat warning">
          <span>提醒</span><strong>${stats.warningCount}</strong><small>建议补充凭证</small>
        </div>
        <div class="conflict-overview-stat clear">
          <span>规范率</span><strong>${stats.complianceRate}%</strong><small>以样本计</small>
        </div>
      </section>

      <div class="conflict-page-layout">
        <section class="panel conflict-list-panel">
          <div class="panel-topline conflict-toolbar">
            <div>
              <span class="section-kicker">冲突清单</span>
              <h2>${this.conflictFilter === 'all' ? '全部问题' : this.conflictFilter === 'critical' ? '严重冲突' : '提醒项'}</h2>
            </div>
            <div class="filter-pills">
              ${(['all', 'critical', 'warning'] as ConflictFilter[]).map(
                (filter) => html`
                  <button
                    class=${this.conflictFilter === filter ? 'is-active' : ''}
                    @click=${() => (this.conflictFilter = filter)}
                  >
                    ${filter === 'all' ? '全部' : filter === 'critical' ? '严重' : '提醒'}
                    <span>
                      ${filter === 'all'
                        ? stats.conflictCount
                        : filter === 'critical'
                          ? stats.criticalCount
                          : stats.warningCount}
                    </span>
                  </button>
                `,
              )}
            </div>
          </div>

          <div class="conflict-list">
            ${this.visibleConflicts.length
              ? this.visibleConflicts.map((conflict) => this.renderConflictEntry(conflict))
              : html`
                  <div class="empty-conflicts">
                    <span>${icon('shield', 34)}</span>
                    <h3>这一筛选下没有冲突</h3>
                    <p>所有链状态均已通过本地校验。</p>
                  </div>
                `}
          </div>
        </section>

        <aside class="conflict-rules">
          <section class="panel">
            <div class="panel-topline">
              <div>
                <span class="section-kicker">校验引擎</span>
                <h2>规则覆盖率</h2>
              </div>
              <span class="live-chip"><i></i> 运行中</span>
            </div>
            <div class="rule-list">
              ${this.renderRule(
                'x-circle',
                '缺失交接',
                '检查采集至首次交接，以及相邻交接是否超过样本时限。',
                this.validation.conflicts.filter((item) => item.kind === 'missing_handover').length,
              )}
              ${this.renderRule(
                'users',
                '同一时段多保管人',
                '同一时刻与跨交接包的重叠保管区间均进入清单。',
                this.validation.conflicts.filter((item) => item.kind === 'custody_overlap').length,
              )}
              ${this.renderRule(
                'clock',
                '时间顺序冲突',
                '按链路序号比较交接时间，出现倒序时拦截。',
                this.validation.conflicts.filter((item) => item.kind === 'time_order').length,
              )}
              ${this.renderRule(
                'copy',
                '重复记录',
                '同一保管方在同一时刻存在多条记录时提醒。',
                this.validation.conflicts.filter((item) => item.kind === 'duplicate_record').length,
              )}
            </div>
          </section>
          <section class="validation-note">
            <span class="validation-note-icon">${icon('refresh', 19)}</span>
            <div>
              <strong>每次写入都会全链重算</strong>
              <p>修改中间一次交接后，后续所有记录的审计状态、健康度与冲突引用会一起刷新。</p>
            </div>
          </section>
          <section class="panel evidence-card">
            <span class="section-kicker">EVIDENCE</span>
            <h3>离线证据链</h3>
            <p>${this.workspace.records.length} 条记录与 ${this.packages.length} 个交接包保存在本机。</p>
            <div class="evidence-bar">
              <span style=${`width:${Math.min(100, 18 + this.workspace.records.length * 4)}%`}></span>
            </div>
            <small>本地存储 · 无网络依赖</small>
          </section>
        </aside>
      </div>
    `;
  }

  private renderConflictEntry(conflict: ChainConflict): TemplateResult {
    const meta = CONFLICT_META[conflict.kind];
    const crossPackage = conflict.sourcePackageIds.length > 1;
    return html`
      <article class="conflict-entry severity-${conflict.severity}">
        <div class="conflict-kind-icon">
          ${icon(meta.icon as IconName, 20)}
        </div>
        <div class="conflict-entry-body">
          <div class="conflict-entry-top">
            <span class="kind-chip">${meta.label}</span>
            <span class="severity-label ${conflict.severity}">
              ${conflict.severity === 'critical' ? '严重' : '提醒'}
            </span>
            ${crossPackage ? html`<span class="merge-chip">跨包</span>` : nothing}
            <span class="sample-ref">${conflict.sampleCode} · ${conflict.sampleName}</span>
          </div>
          <h3>${conflict.title}</h3>
          <p>${conflict.message}</p>
          <div class="conflict-meta-row">
            <span>${icon('chain', 13)} 第 ${conflict.sequenceNumbers.join(' / ') || '—'} 次交接</span>
            ${conflict.window
              ? html`<span>${icon('clock', 13)} ${formatRange(conflict.window)}</span>`
              : nothing}
            <span>${icon('file', 13)} ${conflict.recordIds.join(' · ') || '无记录'}</span>
          </div>
          <div class="source-row">
            <span>来源</span>
            ${conflict.sourcePackageIds.map(
              (packageId) => html`<code>${this.packageLabel(packageId)}</code>`,
            )}
          </div>
        </div>
        <button class="button button-quiet" @click=${() => this.locateConflict(conflict)}>
          定位链路 ${icon('arrow', 14)}
        </button>
      </article>
    `;
  }

  private renderRule(
    iconName: IconName,
    title: string,
    description: string,
    count: number,
  ): TemplateResult {
    return html`
      <div class="rule-item">
        <span class="rule-icon">${icon(iconName, 18)}</span>
        <div>
          <strong>${title}</strong>
          <p>${description}</p>
        </div>
        <span class="rule-count ${count ? 'has-issues' : ''}">${count}</span>
      </div>
    `;
  }

  private locateConflict(conflict: ChainConflict): void {
    this.selectedSampleId = conflict.sampleId;
    this.activeView = 'chain';
  }

  private packageLabel(packageId: string): string {
    if (packageId === 'local-workspace') return '本机工作区';
    return this.packages.find((item) => item.id === packageId)?.name ?? packageId;
  }

  private renderPackageCard(item: HandoverPackage): TemplateResult {
    const selected = this.mergeSelection.includes(item.id);
    const hasConflict = item.integrity.conflictCount > 0;
    return html`
      <article class="package-card ${selected ? 'is-selected' : ''}">
        <button
          class="package-select"
          @click=${() => this.toggleMergeSelection(item.id)}
          aria-label=${selected ? '取消选择' : '选择此交接包'}
        >
          <span>${selected ? icon('check', 14) : ''}</span>
        </button>
        <div class="package-card-top">
          <span class="package-type-icon">${icon('package', 21)}</span>
          <span class="package-health ${hasConflict ? 'has-conflict' : ''}">
            <i></i>
            ${hasConflict ? `${item.integrity.conflictCount} 项冲突` : '校验通过'}
          </span>
        </div>
        <span class="package-id">${item.id}</span>
        <h3>${item.name}</h3>
        <p class="package-note">${item.notes}</p>
        <div class="package-coverage">
          <span>${icon('calendar', 13)} ${shortDate(item.coverage.start)} — ${shortDate(item.coverage.end)}</span>
          ${item.parentPackageIds ? html`<span class="merged-mark">${icon('merge', 12)} 合并包</span>` : nothing}
        </div>
        <div class="package-metrics">
          <div><strong>${item.integrity.sampleCount}</strong><span>样本</span></div>
          <div><strong>${item.integrity.recordCount}</strong><span>交接</span></div>
          <div><strong>${item.integrity.complianceRate}%</strong><span>规范率</span></div>
        </div>
        <div class="package-progress">
          <span style=${`width:${item.integrity.complianceRate}%`}></span>
        </div>
        <div class="package-card-foot">
          <span>${formatFullDateTime(item.createdAt)}</span>
          <div>
            <button class="mini-action" title="载入工作区" @click=${() => this.loadPackage(item)}>
              ${icon('upload', 15)}
            </button>
            <button class="mini-action" title="下载交接包" @click=${() => this.downloadPackage(item)}>
              ${icon('download', 15)}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  private loadPackage(item: HandoverPackage): void {
    const workspace: Workspace = {
      version: 1,
      name: `载入包 · ${item.name}`,
      updatedAt: new Date().toISOString(),
      samples: structuredClone(item.samples),
      records: structuredClone(item.records),
    };
    const validation = validateWorkspace(workspace);
    this.workspace = workspace;
    this.validationCache = { source: workspace, value: validation };
    this.selectedSampleId = workspace.samples[0]?.id ?? this.selectedSampleId;
    this.activeView = 'chain';
    this.revalidation = null;
    this.persist();
    this.notify(`已将 ${item.name} 载入工作区。`, 'success');
  }

  private renderPackagesView(): TemplateResult {
    const packageList = [...this.packages].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
    return html`
      <section class="page-heading">
        <div>
          <span class="eyebrow"><i></i> OFFLINE ARCHIVE · PACKAGE</span>
          <h1>交接包库</h1>
          <p>生成、导入与合并可独立移交的样本链快照，合并时自动执行跨包区间校验。</p>
        </div>
        <div class="heading-actions">
          <label class="button button-secondary file-button">
            ${icon('upload', 17)} 导入 JSON
            <input type="file" accept=".json,application/json" @change=${this.importPackage} />
          </label>
          <button
            class="button button-primary"
            ?disabled=${this.mergeSelection.length !== 2}
            @click=${this.mergeSelectedPackages}
          >
            ${icon('merge', 17)} 合并所选
          </button>
        </div>
      </section>

      <section class="package-summary-bar">
        <div class="package-summary-icon">${icon('package', 24)}</div>
        <div>
          <span class="section-kicker">LOCAL PACKAGE LIBRARY</span>
          <strong>${this.packages.length} 个交接包已归档</strong>
          <small>全部保存在本机浏览器，可重复下载或参加合并。</small>
        </div>
        <div class="package-summary-stats">
          <span><strong>${this.packages.reduce((sum, item) => sum + item.records.length, 0)}</strong> 条记录</span>
          <span><strong>${this.packages.reduce((sum, item) => sum + item.samples.length, 0)}</strong> 个样本快照</span>
          <span><strong>${this.mergeSelection.length}</strong> / 2 已选择</span>
        </div>
      </section>

      <div class="package-grid">
        ${packageList.map((item) => this.renderPackageCard(item))}
      </div>

      ${this.mergeSelection.length
        ? html`
            <section class="merge-tray">
              <div class="merge-tray-copy">
                <span class="merge-tray-icon">${icon('merge', 21)}</span>
                <div>
                  <strong>${this.mergeSelection.length === 2 ? '可以开始合并' : '再选择一个交接包'}</strong>
                  <span>
                    ${this.mergeCandidates.map((item) => item.name).join('  +  ') ||
                    '选择两个快照后，系统会比对同一时段的保管关系。'}
                  </span>
                </div>
              </div>
              <button
                class="button button-dark"
                ?disabled=${this.mergeSelection.length !== 2}
                @click=${this.mergeSelectedPackages}
              >
                ${icon('merge', 16)} 合并并载入
              </button>
            </section>
          `
        : nothing}

      <div class="package-footnote">
        <span>${icon('shield', 16)}</span>
        <p>合并规则：分别还原两个交接包内部的保管区间，若同一时段出现不同保管方，冲突会写入“同一时段多保管人”清单。</p>
      </div>
    `;
  }

  private renderDialog(): TemplateResult {
    return this.dialog?.type === 'record' ? this.renderRecordDialog() : this.renderMergeDialog();
  }

  private renderRecordDialog(): TemplateResult {
    const dialog = this.dialog as RecordDialog;
    const existing = dialog.recordId
      ? this.workspace.records.find((record) => record.id === dialog.recordId)
      : undefined;
    const sample = this.selectedSample;
    if (!sample) return html``;
    const sequence =
      existing?.sequence ??
      Math.max(
        0,
        ...this.workspace.records
          .filter((record) => record.sampleId === sample.id)
          .map((record) => record.sequence),
      ) + 1;
    return html`
      <div class="dialog-layer" @click=${this.closeDialog}>
        <section
          class="dialog record-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-dialog-title"
          @click=${(event: Event) => event.stopPropagation()}
        >
          <header class="dialog-header">
            <div class="dialog-title-group">
              <span class="dialog-kicker">${existing ? 'EDIT HANDOVER' : 'NEW HANDOVER'}</span>
              <h2 id="record-dialog-title">${existing ? '编辑交接记录' : '登记新交接'}</h2>
              <p>${sample.code} · ${sample.name}</p>
            </div>
            <button class="dialog-close" @click=${this.closeDialog} aria-label="关闭">
              ${icon('close', 18)}
            </button>
          </header>

          <div class="record-context">
            <span class="record-sequence">${String(sequence).padStart(2, '0')}</span>
            <div>
              <strong>第 ${sequence} 次交接</strong>
              <span>${existing ? '修改后将重新校验本条及全部后续记录。' : '新记录将追加到当前保管链末尾。'}</span>
            </div>
            <span class="context-specimen">${icon('sample', 17)} ${sample.specimenType}</span>
          </div>

          <form class="record-form" @submit=${this.saveRecord}>
            <div class="form-grid">
              <label class="field">
                <span>保管方 <em>必填</em></span>
                <input
                  name="custodian"
                  required
                  autocomplete="off"
                  placeholder="例如：林嘉"
                  value=${existing?.custodian ?? ''}
                />
              </label>
              <label class="field">
                <span>所属机构</span>
                <input
                  name="organization"
                  autocomplete="off"
                  placeholder="例如：京北冷链转运中心"
                  value=${existing?.organization ?? ''}
                />
              </label>
              <label class="field">
                <span>交接时间 <em>必填</em></span>
                <input
                  type="datetime-local"
                  name="occurredAt"
                  required
                  value=${toDateTimeInput(existing?.occurredAt ?? new Date().toISOString())}
                />
              </label>
              <label class="field">
                <span>记录状态</span>
                <select name="status">
                  ${(['verified', 'pending', 'exception'] as TransferStatus[]).map(
                    (status) => html`
                      <option value=${status} ?selected=${(existing?.status ?? 'verified') === status}>
                        ${STATUS_META[status].label}
                      </option>
                    `,
                  )}
                </select>
              </label>
              <label class="field field-full">
                <span>交接地点 <em>必填</em></span>
                <input
                  name="location"
                  required
                  autocomplete="off"
                  placeholder="例如：样本交接区 · A-03 温控柜"
                  value=${existing?.location ?? ''}
                />
              </label>
              <label class="field field-full">
                <span>交接备注</span>
                <textarea
                  name="note"
                  rows="3"
                  placeholder="记录封条编号、温度、包装情况或其他凭证信息"
                  .value=${existing?.note ?? ''}
                ></textarea>
              </label>
            </div>

            <div class="form-tip">
              <span>${icon('refresh', 16)}</span>
              <p>保存时系统会重新计算整条样本链，第 ${sequence} 次及之后的记录会全部复核。</p>
            </div>

            <footer class="dialog-footer">
              <span>数据仅写入本机浏览器</span>
              <div>
                <button type="button" class="button button-secondary" @click=${this.closeDialog}>
                  取消
                </button>
                <button type="submit" class="button button-primary">
                  ${icon('check', 16)} 保存并复验
                </button>
              </div>
            </footer>
          </form>
        </section>
      </div>
    `;
  }

  private renderMergeDialog(): TemplateResult {
    const selection = this.mergeCandidates;
    return html`
      <div class="dialog-layer" @click=${this.closeDialog}>
        <section
          class="dialog merge-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="merge-dialog-title"
          @click=${(event: Event) => event.stopPropagation()}
        >
          <header class="dialog-header">
            <div class="dialog-title-group">
              <span class="dialog-kicker">MERGE PACKAGES</span>
              <h2 id="merge-dialog-title">合并两个交接包</h2>
              <p>系统将分别还原保管区间，并把同时段多保管人写入冲突清单。</p>
            </div>
            <button class="dialog-close" @click=${this.closeDialog} aria-label="关闭">
              ${icon('close', 18)}
            </button>
          </header>

          <div class="merge-selection-note">
            <span>${icon('merge', 18)}</span>
            <div>
              <strong>已选择 ${selection.length} / 2</strong>
              <small>${selection.length === 2 ? '可以执行合并；合并结果将载入工作区。' : '请选择两个交接包。'}</small>
            </div>
          </div>

          <div class="merge-options">
            ${this.packages.map(
              (item) => html`
                <button
                  class="merge-option ${this.mergeSelection.includes(item.id) ? 'is-selected' : ''}"
                  @click=${() => this.toggleMergeSelection(item.id)}
                >
                  <span class="merge-check">
                    ${this.mergeSelection.includes(item.id) ? icon('check', 14) : ''}
                  </span>
                  <span class="merge-option-icon">${icon('package', 19)}</span>
                  <span class="merge-option-copy">
                    <strong>${item.name}</strong>
                    <small>${item.id} · ${item.integrity.sampleCount} 样本 / ${item.integrity.recordCount} 交接</small>
                  </span>
                  <span class="package-health ${item.integrity.conflictCount ? 'has-conflict' : ''}">
                    <i></i>
                    ${item.integrity.conflictCount ? `${item.integrity.conflictCount} 冲突` : '正常'}
                  </span>
                </button>
              `,
            )}
          </div>

          ${selection.length === 2
            ? html`
                <div class="merge-preview">
                  <span>${selection[0].name}</span>
                  <span class="merge-preview-icon">${icon('merge', 15)}</span>
                  <span>${selection[1].name}</span>
                  <strong>将检查同一时段的保管方差异</strong>
                </div>
              `
            : nothing}

          <footer class="dialog-footer">
            <span>${icon('shield', 14)} 合并过程完全离线</span>
            <div>
              <button class="button button-secondary" @click=${this.closeDialog}>取消</button>
              <button
                class="button button-primary"
                ?disabled=${selection.length !== 2}
                @click=${this.mergeSelectedPackages}
              >
                ${icon('merge', 16)} 合并并载入
              </button>
            </div>
          </footer>
        </section>
      </div>
    `;
  }
}
