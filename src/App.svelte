<script lang="ts">
  import { tick } from 'svelte';
  import { store } from './lib/store.svelte.ts';
  import { ZONES } from './lib/catalog-zones';
  import { focusByKey } from './lib/focus';
  import ZoneTabs from './components/ZoneTabs.svelte';
  import ZonePanel from './components/ZonePanel.svelte';
  import SummaryView from './components/SummaryView.svelte';
  import IssuesPanel from './components/IssuesPanel.svelte';
  import ChromeOverlays from './components/ChromeOverlays.svelte';

  /** 焦点委托：记录每个区域最近聚焦的字段，用于切回标签页时恢复 */
  function onFocusIn(event: FocusEvent): void {
    const target = event.target as HTMLElement | null;
    const key = target?.dataset?.focusKey;
    if (!key) return;
    const zoneId = key.split('|')[0];
    if (ZONES.some((zone) => zone.id === zoneId)) {
      store.rememberFocus(zoneId, key);
    }
  }

  /** 问题定位请求：等待 DOM 更新后聚焦目标字段并滚动到可视区 */
  $effect(() => {
    const request = store.focusRequest;
    if (!request) return;
    const nonce = request.nonce;
    void (async () => {
      await tick();
      const element = document.querySelector<HTMLElement>(`[data-focus-key="${request.key}"]`);
      if (element) {
        element.focus({ preventScroll: true });
        if (typeof element.scrollIntoView === 'function') {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        focusByKey(request.key);
      }
      void nonce;
    })();
  });

  function submit(): void {
    store.requestSubmit();
  }
</script>

<div class="app-shell" onfocusin={onFocusIn}>
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">检</div>
      <div>
        <h1>活动场地检查表</h1>
        <p>分区域 · 分设施 · 依赖动态展开 · 照片引用 / 复查人 / 整改状态（Svelte + TypeScript 纯前端）</p>
      </div>
    </div>
    <div class="top-actions">
      <span class="save-state" data-testid="save-state">
        <span class="save-dot"></span>
        {#if store.savedAt[store.activeZoneId]}
          草稿已保存 {new Date(store.savedAt[store.activeZoneId]).toLocaleTimeString('zh-CN', { hour12: false })}
        {:else}
          草稿自动保存已开启
        {/if}
      </span>
      <button type="button" class="btn btn-secondary" data-testid="summary-btn" onclick={() => store.openSummary()}>
        📊 汇总核对
      </button>
      <button type="button" class="btn btn-primary" data-testid="submit-btn" onclick={submit}>
        ✓ 提交最终检查
      </button>
    </div>
  </header>

  <ZoneTabs />

  <main class="content">
    {#each ZONES as zone (zone.id)}
      <ZonePanel {zone} />
    {/each}
    {#if store.view === 'summary'}
      <SummaryView />
    {/if}
  </main>

  <IssuesPanel />
  <ChromeOverlays />

  <datalist id="reviewer-roster">
    <option value="王建国"></option>
    <option value="李婉婷"></option>
    <option value="张海涛"></option>
    <option value="赵磊"></option>
    <option value="陈敏"></option>
  </datalist>
</div>
