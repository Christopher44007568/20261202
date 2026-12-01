<script lang="ts">
  import { quizStore } from './lib/store.svelte';
  import EditorBoard from './components/EditorBoard.svelte';
  import PreviewPanel from './components/PreviewPanel.svelte';
  import IssuePanel from './components/IssuePanel.svelte';
  import ToastStack from './components/ToastStack.svelte';

  let tab = $state<'editor' | 'preview'>('editor');

  const errors = $derived(quizStore.issues.filter((issue) => issue.level === 'error'));
  const warnings = $derived(quizStore.issues.filter((issue) => issue.level === 'warning'));

  function openPreview(): void {
    if (errors.length > 0) {
      quizStore.notify('error', '存在阻断错误，请先在「问题」面板中定位并修复');
      return;
    }
    tab = 'preview';
  }
</script>

<div class="shell">
  <header class="topbar">
    <div class="brand">
      <span class="logo">Q</span>
      <div>
        <h1>培训测验编排器</h1>
        <p>题型卡片 · 分组循环 · 分值 · 条件跳转 · 拖拽布局</p>
      </div>
    </div>
    <div class="toolbar">
      <button onclick={() => quizStore.undo()} disabled={!quizStore.canUndo}>↶ 撤销</button>
      <button onclick={() => quizStore.redo()} disabled={!quizStore.canRedo}>↷ 重做</button>
      <button onclick={() => quizStore.autoLayout()}>自动整理</button>
      <button onclick={() => quizStore.resetAll()}>重置示例</button>
      <nav class="tabs">
        <button class:active={tab === 'editor'} onclick={() => (tab = 'editor')}>编排配置</button>
        <button class:active={tab === 'preview'} class="primary" onclick={openPreview}>学员预览</button>
      </nav>
    </div>
  </header>

  <main class="content">
    {#if tab === 'editor'}
      <div class="editor-layout">
        <EditorBoard />
        <IssuePanel {errors} {warnings} />
      </div>
    {:else}
      <PreviewPanel onBack={() => (tab = 'editor')} />
    {/if}
  </main>
</div>

<ToastStack />

<style>
  .shell {
    max-width: 1500px;
    margin: 0 auto;
    padding: 20px 24px 48px;
  }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  .brand {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .logo {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--primary);
    color: #fff;
    display: grid;
    place-items: center;
    font-size: 22px;
    font-weight: 700;
  }
  h1 {
    margin: 0;
    font-size: 20px;
  }
  p {
    margin: 2px 0 0;
    color: var(--muted);
    font-size: 13px;
  }
  .toolbar {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin-left: 8px;
  }
  .tabs button.active {
    border-color: var(--primary);
    background: var(--primary-soft);
    color: var(--primary);
  }
  .editor-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 18px;
    align-items: start;
  }
  @media (max-width: 1080px) {
    .editor-layout {
      grid-template-columns: 1fr;
    }
  }
</style>
