<script lang="ts">
  import { ui, setFilters } from './store';

  export let allTags: string[] = [];

  function toggleTag(tag: string): void {
    const tags = $ui.filters.tags.includes(tag)
      ? $ui.filters.tags.filter((t) => t !== tag)
      : [...$ui.filters.tags, tag];
    setFilters({ ...$ui.filters, tags });
  }

  function onQuery(event: Event): void {
    setFilters({ ...$ui.filters, query: (event.target as HTMLInputElement).value });
  }

  function onVerify(event: Event): void {
    setFilters({ ...$ui.filters, onlyNeedsVerify: (event.target as HTMLInputElement).checked });
  }
</script>

<div class="filters">
  <input
    type="search"
    placeholder="搜索内容或标签…"
    value={$ui.filters.query}
    on:input={onQuery}
  />
  <label class="verify">
    <input type="checkbox" checked={$ui.filters.onlyNeedsVerify} on:change={onVerify} />
    仅看待核实
  </label>
  {#if allTags.length > 0}
    <div class="tags">
      {#each allTags as tag (tag)}
        <button
          class="chip"
          class:on={$ui.filters.tags.includes(tag)}
          on:click={() => toggleTag(tag)}
        >
          #{tag}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid #e4e7eb;
    margin-bottom: 12px;
  }
  input[type='search'] {
    flex: 1;
    min-width: 180px;
    padding: 6px 10px;
    border: 1px solid #cbd2d9;
    border-radius: 6px;
  }
  .verify {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    white-space: nowrap;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    border: 1px solid #cbd2d9;
    background: #fff;
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 12px;
    cursor: pointer;
  }
  .chip.on {
    background: #2563eb;
    border-color: #2563eb;
    color: #fff;
  }
</style>
