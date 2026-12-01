<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { ITEM_BY_ID } from '../lib/catalog';
  import { REVIEWER_ROSTER } from '../lib/catalog-zones';
  import { RECT_STATUS_META, validateItem } from '../lib/checklist-core';
  import { fieldFocusKey } from '../lib/focus';
  import type { CheckItemDef, RectStatus, Verdict } from '../lib/types';
  import QuestionField from './QuestionField.svelte';
  import PhotoField from './PhotoField.svelte';

  interface Props {
    zoneId: string;
    item: CheckItemDef;
  }

  let { zoneId, item }: Props = $props();

  const RECT_ORDER: RectStatus[] = ['open', 'rectifying', 'rectified', 'closed'];

  const response = $derived(store.responseFor(zoneId, item.id));
  const cardIssues = $derived(validateItem(zoneId, item.id, response, true));
  const highlighted = $derived(store.highlightItem === item.id);
  const parentItem = $derived(
    item.dependsOn && item.dependsOn.length > 0
      ? ITEM_BY_ID.get(item.dependsOn[0].parentId)
      : undefined,
  );

  let manualOpen = $state<boolean | null>(null);
  const isOpen = $derived(
    manualOpen === null ? response.verdict === 'abnormal' || highlighted : manualOpen,
  );

  $effect(() => {
    if (highlighted) manualOpen = true;
  });

  const verdictLabel = $derived(
    response.verdict === 'abnormal' ? '异常' : response.verdict === 'normal' ? '正常' : '未检查',
  );

  function chooseVerdict(verdict: Verdict): void {
    if (response.verdict === verdict) return;
    store.setVerdict(zoneId, item.id, verdict);
    if (verdict === 'abnormal') {
      manualOpen = true;
      if (!store.responseFor(zoneId, item.id).anomalyType) {
        store.setAnomalyType(zoneId, item.id, item.anomalyOptions[0] ?? '其他');
      }
    }
  }

  function resetVerdict(): void {
    store.setVerdict(zoneId, item.id, 'unset');
  }

  function onTextInput(event: Event, apply: (value: string) => void): void {
    apply((event.currentTarget as HTMLTextAreaElement | HTMLInputElement).value);
  }

  function onSelectChange(event: Event, apply: (value: string) => void): void {
    apply((event.currentTarget as HTMLSelectElement).value);
  }
</script>

<article
  class="item-card"
  class:is-dependent={Boolean(item.dependsOn && item.dependsOn.length > 0)}
  class:is-highlighted={highlighted}
  data-testid={`item-card-${item.id}`}
  data-item-id={item.id}
>
  <div class="item-head">
    <span class="item-code">{item.code}</span>
    <div class="item-title-wrap">
      <div class="item-title">
        <span>{item.title}</span>
        {#if item.critical}<span class="critical-flag">关键项</span>{/if}
        {#if item.dependsOn && item.dependsOn.length > 0}<span class="dep-tag">依赖补充项</span>{/if}
      </div>
      <p class="item-criterion">{item.criterion}</p>
      {#if parentItem}
        <p class="dep-hint">
          🔗 依赖「{parentItem.title}」判定为<span class="dep-hint-strong">异常</span>时动态展开；
          父项异常条件变化时，仅本依赖项及其下游会被联动重开。
        </p>
      {/if}
    </div>
    <div class="item-head-right">
      <span class={`status-pill status-${response.verdict}`} data-testid={`status-${item.id}`}>
        {verdictLabel}
      </span>
      <button
        type="button"
        class="icon-btn"
        aria-label={isOpen ? '收起检查项' : '展开检查项'}
        aria-expanded={isOpen}
        onclick={() => {
          manualOpen = !isOpen;
        }}
      >
        <svg class={`chevron ${isOpen ? 'open' : ''}`} width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
    </div>
  </div>

  <div class="verdict-row">
    <div class="segmented" role="group" aria-label={`${item.title} 判定`}>
      <button
        type="button"
        class="opt-normal"
        aria-pressed={response.verdict === 'normal'}
        data-testid={`verdict-normal-${item.id}`}
        onclick={() => chooseVerdict('normal')}
      >✓ 正常</button>
      <button
        type="button"
        class="opt-abnormal"
        aria-pressed={response.verdict === 'abnormal'}
        data-testid={`verdict-abnormal-${item.id}`}
        data-focus-key={fieldFocusKey(zoneId, item.id, 'verdict')}
        onclick={() => chooseVerdict('abnormal')}
      >⚠ 异常</button>
    </div>
    {#if response.verdict !== 'unset'}
      <button type="button" class="link-btn" data-testid={`verdict-reset-${item.id}`} onclick={resetVerdict}>
        清除判定
      </button>
    {/if}
    {#if cardIssues.length > 0}
      <span class="field-error-text" data-testid={`card-issue-count-${item.id}`}>
        {cardIssues.length} 项必填材料待处理
      </span>
    {/if}
  </div>

  <div class={`expand-wrap ${isOpen ? 'open' : ''}`}>
    <div class="expand-inner">
      {#if response.verdict === 'abnormal'}
        <div class="anomaly-body">
          <div class="field-grid">
            <div class="field">
              <label class="field-label" for={`anomaly-type-${item.id}`}>异常条件 / 类型</label>
              <select
                id={`anomaly-type-${item.id}`}
                class="field-control"
                value={response.anomalyType}
                data-focus-key={fieldFocusKey(zoneId, item.id, 'anomalyType')}
                onchange={(e) => onSelectChange(e, (v) => store.setAnomalyType(zoneId, item.id, v))}
              >
                <option value="">请选择异常类型</option>
                {#each item.anomalyOptions as option (option)}
                  <option value={option}>{option}</option>
                {/each}
              </select>
            </div>
            <div class="field col-span-2">
              <label class="field-label" for={`anomaly-note-${item.id}`}>异常情况描述</label>
              <textarea
                id={`anomaly-note-${item.id}`}
                class="field-control"
                rows="2"
                placeholder="记录异常部位、现象、影响范围等"
                value={response.anomalyNote}
                data-focus-key={fieldFocusKey(zoneId, item.id, 'anomalyNote')}
                oninput={(e) => onTextInput(e, (v) => store.setAnomalyNote(zoneId, item.id, v))}
              ></textarea>
            </div>
            {#each item.followUps as question (question.id)}
              <QuestionField
                {zoneId}
                itemId={item.id}
                question={question}
                value={response.answers[question.id] ?? ''}
              />
            {/each}
          </div>

          <PhotoField {zoneId} {item} response={response} />

          <div class="field">
            <span class="field-label">复查人 <span class="required-mark">*</span></span>
            <div class="reviewer-row">
              <input
                class="field-control"
                type="text"
                list="reviewer-roster"
                placeholder="输入或选择复查人姓名"
                value={response.reviewer}
                data-testid={`reviewer-input-${item.id}`}
                data-focus-key={fieldFocusKey(zoneId, item.id, 'reviewer')}
                oninput={(e) => onTextInput(e, (v) => store.setReviewer(zoneId, item.id, v))}
              />
              <div class="name-chips">
                {#each REVIEWER_ROSTER as name (name)}
                  <button
                    type="button"
                    class={`name-chip ${response.reviewer === name ? 'active' : ''}`}
                    data-testid={`reviewer-chip-${name}`}
                    onclick={() => store.setReviewer(zoneId, item.id, name)}
                  >{name}</button>
                {/each}
              </div>
            </div>
          </div>

          <div class="rect-row">
            <span class="field-label">整改状态</span>
            <div class="rect-options" role="group" aria-label="整改状态">
              {#each RECT_ORDER as status (status)}
                <button
                  type="button"
                  class="rect-option"
                  data-active={response.rectStatus === status ? 'true' : 'false'}
                  data-tone={RECT_STATUS_META[status].tone}
                  data-testid={`rect-${status}-${item.id}`}
                  onclick={() => store.setRectStatus(zoneId, item.id, status)}
                >{RECT_STATUS_META[status].label}</button>
              {/each}
            </div>
            <textarea
              class="field-control"
              rows="2"
              placeholder="整改措施 / 复查结论说明（可选）"
              value={response.rectNote}
              data-focus-key={fieldFocusKey(zoneId, item.id, 'rectNote')}
              oninput={(e) => onTextInput(e, (v) => store.setRectNote(zoneId, item.id, v))}
            ></textarea>
          </div>

          {#if cardIssues.length > 0}
            <div class="card-inline-errors" data-testid={`card-errors-${item.id}`}>
              {#each cardIssues as issue (issue.kind + issue.message)}
                <div class="card-error">{issue.message}</div>
              {/each}
            </div>
          {/if}
        </div>
      {:else if isOpen}
        <div class="anomaly-body info-hint-body">
          <p class="info-hint-text">
            当前判定为「{response.verdict === 'normal' ? '正常' : '未判定'}」。若发现异常，请点击上方「异常」，
            将动态展开异常类型、补充问题、必需照片引用，以及复查人与整改状态。
          </p>
        </div>
      {/if}
    </div>
  </div>
</article>
