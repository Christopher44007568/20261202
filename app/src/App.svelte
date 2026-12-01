<script lang="ts">
  import { onMount } from 'svelte';
  import {
    initStore,
    workspace,
    ui,
    conflicts,
    orphanDrafts,
    drafts,
    setUi,
    tabLabel
  } from './lib/store';
  import Sidebar from './lib/Sidebar.svelte';
  import FilterBar from './lib/FilterBar.svelte';
  import NoteEditor from './lib/NoteEditor.svelte';
  import ConflictDialog from './lib/ConflictDialog.svelte';
  import MergeDialog from './lib/MergeDialog.svelte';
  import RecoveryBanner from './lib/RecoveryBanner.svelte';
  import type { Note } from './lib/types';

  let mergeOpen = false;
  let listEl: HTMLElement;

  onMount(() => {
    const cleanup = initStore();
    const unsubscribe = ui.subscribe((state) => {
      if (listEl && Math.abs(listEl.scrollTop - state.scroll.list) > 4) {
        listEl.scrollTop = state.scroll.list;
      }
    });
    return () => {
      cleanup();
      unsubscribe();
    };
  });

  function onListScroll(): void {
    setUi({ scroll: { ...$ui.scroll, list: listEl.scrollTop } });
  }

  $: visibleNotes = filterNotes($workspace.notes, $ui.selectedInterviewId, $ui.filters, $drafts);

  function filterNotes(
    notes: Note[],
    interviewId: string | null,
    filters: typeof $ui.filters,
    currentDrafts: typeof $drafts
  ): Note[] {
    const query = filters.query.trim().toLowerCase();
    return notes
      .filter((n) => (interviewId ? n.interviewId === interviewId : true))
      .filter((n) => !filters.onlyNeedsVerify || n.needsVerify || currentDrafts[n.id]?.needsVerify)
      .filter((n) =>
        filters.tags.every(
          (t) => n.tags.includes(t) || (currentDrafts[n.id]?.tags ?? []).includes(t)
        )
      )
      .filter(
        (n) =>
          !query ||
          n.content.toLowerCase().includes(query) ||
          n.tags.some((t) => t.toLowerCase().includes(query))
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }
</script>

<div class="app">
  <header>
    <h1>采访笔记工作区</h1>
    <span class="tab-badge" title="每个标签页拥有独立草稿与界面状态">标签页 {tabLabel}</span>
    <span class="saved">已保存 {new Date($workspace.savedAt).toLocaleTimeString()}</span>
    <button on:click={() => (mergeOpen = true)} disabled={$workspace.interviews.length < 2}>
      合并采访
    </button>
  </header>

  <RecoveryBanner mirrors={$orphanDrafts} />

  <div class="body">
    <aside bind:this={listEl} on:scroll={onListScroll}>
      <Sidebar />
    </aside>
    <main>
      <FilterBar allTags={$workspace.allTags} />
      {#if $ui.selectedInterviewId}
        <div class="notes">
          {#each visibleNotes as note (note.id)}
            <NoteEditor {note} />
          {:else}
            <p class="empty">当前筛选条件下没有笔记。</p>
          {/each}
        </div>
      {:else}
        <p class="empty">请选择或新建一场采访。</p>
      {/if}
    </main>
  </div>

  {#if $conflicts.length > 0}
    <ConflictDialog conflicts={$conflicts} notes={$workspace.notes} />
  {/if}
  {#if mergeOpen}
    <MergeDialog interviews={$workspace.interviews} on:close={() => (mergeOpen = false)} />
  {/if}
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    font-family: system-ui, sans-serif;
    color: #1f2933;
  }
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 16px;
    border-bottom: 1px solid #d9dee3;
    background: #f7f9fa;
  }
  h1 {
    font-size: 18px;
    margin: 0;
    flex: 0 0 auto;
  }
  .tab-badge {
    background: #2563eb;
    color: #fff;
    border-radius: 10px;
    padding: 2px 10px;
    font-size: 12px;
  }
  .saved {
    color: #6b7280;
    font-size: 12px;
    flex: 1;
  }
  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  aside {
    width: 280px;
    border-right: 1px solid #d9dee3;
    overflow-y: auto;
    padding: 12px;
  }
  main {
    flex: 1;
    overflow-y: auto;
    padding: 12px 16px;
  }
  .notes {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .empty {
    color: #6b7280;
    padding: 24px;
    text-align: center;
  }
</style>
