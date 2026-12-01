<script lang="ts">
  import { onMount } from 'svelte';
  import FilterBar from './lib/FilterBar.svelte';
  import QueueList from './lib/QueueList.svelte';
  import DetailPanel from './lib/DetailPanel.svelte';
  import DocPanel from './lib/DocPanel.svelte';
  import ConflictDialog from './lib/ConflictDialog.svelte';
  import {
    initStore,
    notice,
    detailId,
    cursorId,
    moveCursor,
    decideCursor,
    openDetail,
    closeDetail,
    undo,
    setNotice,
  } from './lib/store';

  let detail: DetailPanel | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    initStore();
  });

  $: if ($notice) {
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.set(null), 4000);
  }

  function isTyping(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement;
    return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA';
  }

  function onKeydown(e: KeyboardEvent) {
    if (isTyping(e)) {
      if (e.key === 'Escape') (e.target as HTMLElement).blur();
      return;
    }
    switch (e.key) {
      case 'j':
      case 'ArrowDown':
        e.preventDefault();
        moveCursor(1);
        break;
      case 'k':
      case 'ArrowUp':
        e.preventDefault();
        moveCursor(-1);
        break;
      case 'a':
        decideCursor('approved');
        moveCursor(1);
        break;
      case 'r':
        decideCursor('returned');
        moveCursor(1);
        break;
      case 'n':
        if ($detailId) detail?.focusAnnotation();
        break;
      case 'Enter':
        if ($cursorId && !$detailId) openDetail($cursorId);
        break;
      case 'u': {
        const entry = undo();
        setNotice(entry ? `已撤销：${entry.label}` : '没有可撤销的批量操作');
        break;
      }
      case 'Escape':
        closeDetail();
        break;
    }
  }
</script>

<svelte:window on:keydown={onKeydown} />

<main>
  <h1>离线审校队列</h1>
  <p class="hint">
    快捷键：J/K 或 ↑↓ 移动 · A 通过 · R 退回 · Enter 打开详情（双击亦可）· N 批注 · U 撤销批量操作 · Esc 关闭
  </p>
  <ConflictDialog />
  {#if $notice}
    <div class="notice">{$notice}</div>
  {/if}
  <FilterBar />
  <QueueList />
  <DocPanel />
  <DetailPanel bind:this={detail} />
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100vh;
    box-sizing: border-box;
    padding: 12px 16px;
    max-width: 1100px;
    margin: 0 auto;
  }
  h1 { font-size: 1.2em; margin: 0; }
  .hint { color: #8b949e; font-size: 0.8em; margin: 0; }
  .notice {
    border: 1px solid #1f6feb;
    background: #0d2240;
    border-radius: 6px;
    padding: 6px 12px;
  }
</style>
