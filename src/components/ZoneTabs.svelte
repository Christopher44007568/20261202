<script lang="ts">
  import { tick } from 'svelte';
  import { store } from '../lib/store.svelte.ts';
  import { ZONES } from '../lib/catalog-zones';
  import { zoneStats } from '../lib/checklist-core';
  import { focusByKey } from '../lib/focus';

  async function selectZone(zoneId: string): Promise<void> {
    if (store.activeZoneId === zoneId && store.view === 'inspect') return;
    store.switchZone(zoneId);
    await tick();
    // 切回该区域时恢复上一次聚焦的字段，草稿始终保留在 store 中
    const focusKey = store.lastFocusKey[zoneId];
    if (focusKey) focusByKey(focusKey);
  }
</script>

<div class="zone-tabs" role="tablist" aria-label="区域标签页">
  {#each ZONES as zone (zone.id)}
    {@const stats = zoneStats(zone.id, store.responses)}
    <button
      type="button"
      class="zone-tab"
      id={`tab-${zone.id}`}
      role="tab"
      aria-selected={store.activeZoneId === zone.id && store.view === 'inspect'}
      aria-controls={`panel-${zone.id}`}
      data-testid={`zone-tab-${zone.code.toLowerCase()}`}
      onclick={() => selectZone(zone.id)}
    >
      <span class="zone-code">{zone.code}</span>
      <span class="zone-tab-text">
        <strong>{zone.name}</strong>
        <small>{zone.subtitle}</small>
      </span>
      <span class="zone-tab-meta">
        <span class="progress-mini" aria-hidden="true">
          <i style={`width:${Math.round(stats.completionRatio * 100)}%`}></i>
        </span>
        <span>
          {stats.judged}/{stats.active} 已判
          {#if stats.abnormal > 0}<span class="tab-badge">{stats.abnormal} 异常</span>{/if}
        </span>
      </span>
    </button>
  {/each}
</div>
