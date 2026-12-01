<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { itemsOfFacility } from '../lib/catalog';
  import { isItemActive } from '../lib/checklist-core';
  import type { FacilityDef } from '../lib/types';
  import CheckItemCard from './CheckItemCard.svelte';

  interface Props {
    zoneId: string;
    facility: FacilityDef;
  }

  let { zoneId, facility }: Props = $props();

  const allItems = $derived(itemsOfFacility(facility.id));
  const visibleItems = $derived(
    allItems.filter((item) => isItemActive(item.id, store.responses)),
  );
  const judgedCount = $derived(
    visibleItems.filter((item) => store.responseFor(zoneId, item.id).verdict !== 'unset').length,
  );
</script>

<section class="facility-group" data-testid={`facility-${facility.id}`}>
  <header class="facility-head">
    <span class="facility-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 21h18"></path>
        <path d="M5 21V7l7-4 7 4v14"></path>
        <path d="M9 21v-6h6v6"></path>
      </svg>
    </span>
    <div>
      <h3>{facility.name}</h3>
      <div class="facility-location">📍 {facility.location}</div>
    </div>
    <span class="facility-count" data-testid={`facility-count-${facility.id}`}>
      {judgedCount}/{visibleItems.length} 已判定 · 目录 {allItems.length} 项
    </span>
  </header>
  <div class="facility-items">
    {#each visibleItems as item (item.id)}
      <CheckItemCard {zoneId} {item} />
    {/each}
  </div>
</section>
