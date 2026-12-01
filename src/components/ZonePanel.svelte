<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { facilitiesOfZone } from '../lib/catalog';
  import { formatDateTime, zoneStats } from '../lib/checklist-core';
  import type { ZoneDef } from '../lib/types';
  import FacilityGroup from './FacilityGroup.svelte';

  interface Props {
    zone: ZoneDef;
  }

  let { zone }: Props = $props();

  const stats = $derived(zoneStats(zone.id, store.responses));
  const facilities = $derived(facilitiesOfZone(zone.id));
  const inspector = $derived(store.zoneInspectors[zone.id] ?? '');
  const savedAt = $derived(store.savedAt[zone.id]);
  const hidden = $derived(store.activeZoneId !== zone.id || store.view !== 'inspect');

  function onInspectorInput(event: Event): void {
    store.setInspector(zone.id, (event.currentTarget as HTMLInputElement).value);
  }

  function confirmReset(): void {
    if (window.confirm(`确定清空「${zone.name}」的全部检查草稿吗？此操作不可撤销。`)) {
      store.resetZone(zone.id);
    }
  }
</script>

<div class={`zone-panel ${hidden ? 'panel-hidden' : ''}`} id={`panel-${zone.id}`} role="tabpanel"
  aria-labelledby={`tab-${zone.id}`} data-testid={`zone-panel-${zone.id}`}>
  <div class="zone-header">
    <div class="zone-header-main">
      <h2>
        <span class="zone-code" style="width:32px;height:32px;flex-basis:32px;font-size:15px;">{zone.code}</span>
        {zone.name}
      </h2>
      <div class="zone-venue">场地：{zone.venue} · {zone.subtitle}</div>
    </div>

    <div class="zone-header-stats">
      <div class="stat-block">
        <div class="num" data-testid={`zone-judged-${zone.id}`}>{stats.judged}/{stats.active}</div>
        <div class="label">已判定 / 待处理项</div>
      </div>
      <div class="stat-block">
        <div class={`num ${stats.abnormal > 0 ? 'danger' : 'success'}`} data-testid={`zone-abnormal-${zone.id}`}>
          {stats.abnormal}
        </div>
        <div class="label">异常项</div>
      </div>
      <div class="stat-block">
        <div class={`num ${stats.missingPhotos > 0 ? 'danger' : ''}`}>{stats.missingPhotos}</div>
        <div class="label">缺照片</div>
      </div>
      <div class="stat-block">
        <div class={`num ${stats.missingReviewer > 0 ? 'danger' : ''}`}>{stats.missingReviewer}</div>
        <div class="label">缺复查人</div>
      </div>
    </div>

    <label class="inspector-field">
      <span>区域检查负责人（可选）</span>
      <input
        type="text"
        placeholder="填写检查人姓名"
        value={inspector}
        data-testid={`inspector-input-${zone.id}`}
        data-focus-key={`${zone.id}|inspector`}
        oninput={onInspectorInput}
      />
    </label>

    <button type="button" class="btn btn-danger-ghost btn-sm" onclick={confirmReset}
      data-testid={`reset-zone-${zone.id}`}>清空本区域草稿</button>

    <div class="zone-progress-bar" aria-label="区域完成进度">
      <i style={`width:${Math.round(stats.completionRatio * 100)}%`}></i>
    </div>
    <div class="zone-venue" style="flex-basis:100%;margin-top:-8px;">
      {#if savedAt}草稿已自动保存于 {formatDateTime(savedAt)}（浏览器本地）{:else}草稿将在填写后自动保存到浏览器本地{/if}
    </div>
  </div>

  {#each facilities as facility (facility.id)}
    <FacilityGroup zoneId={zone.id} {facility} />
  {/each}
</div>
