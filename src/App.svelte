<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import HistoryDrawer from './lib/HistoryDrawer.svelte';
  import Icon from './lib/Icon.svelte';
  import NotesPanel from './lib/NotesPanel.svelte';
  import ParagraphCard from './lib/ParagraphCard.svelte';
  import type { NewNoteInput } from './lib/operations';
  import {
    addWorkspaceNote,
    exportWorkspace,
    noteKindLabels,
    reanchorNote,
    removeNote,
    resetWorkspace,
    restoreSnapshot,
    reviewNote,
    saveSnapshot,
    selectParagraph,
    updateParagraph,
    workspaceStore
  } from './lib/store.svelte';
  import type { TextField } from './lib/types';

  type ToastTone = 'success' | 'warning' | 'info';

  let workspace = $derived(workspaceStore.current);
  let saveState = $derived(workspaceStore.saveState);
  let activeParagraph = $derived(
    workspace.paragraphs.find(
      (paragraph) => paragraph.id === workspace.activeParagraphId
    ) ?? workspace.paragraphs[0]
  );
  let activeNotes = $derived(
    workspace.notes.filter((note) => note.paragraphId === activeParagraph.id)
  );
  let reviewCount = $derived(
    workspace.notes.filter((note) => note.status === 'review').length
  );
  let reviewedCount = $derived(workspace.notes.length - reviewCount);
  let reviewPercent = $derived(
    workspace.notes.length === 0
      ? 100
      : Math.round((reviewedCount / workspace.notes.length) * 100)
  );
  let historyOpen = $state(false);
  let selectedNoteId = $state<string | null>(null);
  let toast = $state<{
    title: string;
    detail: string;
    tone: ToastTone;
  } | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  });

  function formatTime(value: string): string {
    return timeFormatter.format(new Date(value));
  }

  function showToast(
    title: string,
    detail: string,
    tone: ToastTone = 'success'
  ): void {
    if (toastTimer) clearTimeout(toastTimer);
    toast = { title, detail, tone };
    toastTimer = setTimeout(() => {
      toast = null;
    }, 4200);
  }

  function handleSelect(paragraphId: string): void {
    if (paragraphId !== activeParagraph.id) selectedNoteId = null;
    selectParagraph(paragraphId);
  }

  function jumpToParagraph(paragraphId: string): void {
    handleSelect(paragraphId);
    requestAnimationFrame(() => {
      document
        .getElementById(`paragraph-${paragraphId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function handleSaveParagraph(
    paragraphId: string,
    field: TextField,
    value: string
  ): void {
    const noteCount = workspace.notes.filter(
      (note) => note.paragraphId === paragraphId
    ).length;
    updateParagraph(paragraphId, field, value);
    handleSelect(paragraphId);
    showToast(
      '正文已更新',
      noteCount > 0
        ? `本段 ${noteCount} 条批注已标记为待复核`
        : '段落已自动保存在此设备',
      noteCount > 0 ? 'warning' : 'success'
    );
  }

  function handleFocusNote(noteId: string): void {
    const note = workspace.notes.find((item) => item.id === noteId);
    if (!note) return;
    selectParagraph(note.paragraphId);
    selectedNoteId = noteId;
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-note-id="${noteId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function handleAddNote(input: NewNoteInput): void {
    addWorkspaceNote(input);
    showToast(
      '批注已保存',
      `${noteKindLabels[input.kind]} · 已锚定到 ${activeParagraph.label}`,
      'success'
    );
  }

  function handleReviewNote(noteId: string): void {
    reviewNote(noteId);
    showToast('已标记复核', '锚点与当前段落文本一致', 'success');
  }

  function handleDeleteNote(noteId: string): void {
    removeNote(noteId);
    if (selectedNoteId === noteId) selectedNoteId = null;
    showToast('批注已删除', '本次操作已保存在本地', 'info');
  }

  function handleReanchorNote(noteId: string): void {
    reanchorNote(noteId);
    showToast('批注已重新锚定', '引文已更新为当前段首文本', 'success');
  }

  function handleSnapshot(): void {
    saveSnapshot(`修订 ${workspace.revision} 快照`);
    showToast(
      '快照已保存',
      `版本记录新增「修订 ${workspace.revision} 快照」`,
      'success'
    );
  }

  function handleRestore(versionId: string): void {
    const summary = restoreSnapshot(versionId);
    historyOpen = false;
    selectedNoteId = null;
    const detail = [
      `${summary.changedParagraphs} 段正文已替换`,
      `${summary.rematched} 个锚点已重匹配`
    ];
    if (summary.missing > 0) detail.push(`${summary.missing} 个锚点未找到`);
    showToast(
      `已恢复「${summary.versionLabel}」`,
      detail.join(' · '),
      summary.missing > 0 ? 'warning' : 'success'
    );
  }

  function handleReset(): void {
    if (
      window.confirm(
        '重新载入示例工作区？当前正文、批注和版本记录将被示例数据替换。'
      )
    ) {
      resetWorkspace();
      selectedNoteId = null;
      showToast('示例已重新载入', '所有数据仍只保存在本地', 'info');
    }
  }

  function firstReviewNoteId(): string | null {
    return workspace.notes.find((note) => note.status === 'review')?.id ?? null;
  }

  onMount(() => {
    const handleKeydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleSnapshot();
      }
      if (event.key === 'Escape') {
        historyOpen = false;
        toast = null;
      }
    };
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  });

  onDestroy(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });
</script>

<svelte:head>
  <title>{workspace.document.title} · 译边 MARGIN</title>
</svelte:head>

<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <span class="brand-seal">译</span>
      <div class="brand-copy">
        <span class="brand-cn">译边</span>
        <span class="brand-en">MARGIN</span>
      </div>
      <span class="brand-divider"></span>
      <span class="brand-tagline">翻译笔记工作区</span>
    </div>

    <nav class="main-nav" aria-label="主导航">
      <button class="active" type="button">
        <Icon name="book" size={14} />
        工作台
      </button>
      <button type="button" onclick={() => (historyOpen = true)}>
        <Icon name="history" size={14} />
        版本
        <span class="nav-count">{workspace.versions.length}</span>
      </button>
      <button type="button" onclick={exportWorkspace}>
        <Icon name="download" size={14} />
        导出
      </button>
    </nav>

    <div class="topbar-right">
      <span class="offline-badge">
        <Icon name="wifiOff" size={12} />
        离线
      </span>
      <span class="save-indicator" class:error={saveState === 'error'}>
        <span class="save-dot"></span>
        {saveState === 'saving' ? '保存中' : saveState === 'error' ? '保存失败' : '已存本地'}
      </span>
      <span class="avatar" title="译者：林岚">林</span>
    </div>
  </header>

  <main class="page">
    <section class="document-hero">
      <div class="hero-main">
        <div class="breadcrumb">
          <span>项目</span>
          <span class="crumb-line"></span>
          <span>{workspace.document.projectCode}</span>
          <span class="file-name">
            <Icon name="book" size={11} />
            {workspace.document.sourceFile}
          </span>
        </div>
        <h1>{workspace.document.title}</h1>
        <div class="doc-meta">
          <span>{workspace.document.client}</span>
          <span class="meta-dot"></span>
          <span class="language-pair">
            <span dir="rtl">{workspace.document.sourceLanguage.name}</span>
            <Icon name="arrowRight" size={12} />
            <span>{workspace.document.targetLanguage.name}</span>
          </span>
          <span class="meta-dot"></span>
          <span>{workspace.paragraphs.length} 个段落</span>
        </div>
      </div>

      <div class="hero-side">
        <div class="review-progress">
          <div class="progress-copy">
            <span>批注复核</span>
            <strong>{reviewedCount}<em>/{workspace.notes.length}</em></strong>
          </div>
          <div class="progress-track">
            <span style:width={`${reviewPercent}%`}></span>
          </div>
          <span class="progress-caption">
            {reviewCount > 0 ? `${reviewCount} 条需要复看` : '全部已复核'}
          </span>
        </div>
        <div class="hero-actions">
          <button class="ghost-button" type="button" onclick={() => (historyOpen = true)}>
            <Icon name="history" size={15} />
            版本
          </button>
          <button class="primary-button" type="button" onclick={handleSnapshot}>
            <Icon name="layers" size={15} />
            保存快照
          </button>
        </div>
      </div>
    </section>

    <div class="workspace-grid">
      <aside class="outline-panel">
        <div class="outline-head">
          <div>
            <span class="section-code">OUTLINE / 01</span>
            <h2>段落索引</h2>
          </div>
          <span class="outline-count">{workspace.paragraphs.length}</span>
        </div>

        <div class="document-card">
          <span class="doc-card-mark">BC</span>
          <div>
            <strong>{workspace.document.title}</strong>
            <span>{workspace.document.projectCode} · 工作稿</span>
          </div>
        </div>

        <div class="outline-list">
          {#each workspace.paragraphs as paragraph, index}
            {@const paragraphNotes = workspace.notes.filter(
              (note) => note.paragraphId === paragraph.id
            )}
            {@const paragraphReview = paragraphNotes.filter(
              (note) => note.status === 'review'
            ).length}
            <button
              class="outline-item"
              class:active={paragraph.id === activeParagraph.id}
              type="button"
              onclick={() => jumpToParagraph(paragraph.id)}
            >
              <span class="outline-number">{String(index + 1).padStart(2, '0')}</span>
              <span class="outline-copy">
                <strong>{paragraph.label}</strong>
                <span dir={paragraph.sourceDir}>
                  {paragraph.source.slice(0, 30)}…
                </span>
              </span>
              {#if paragraphNotes.length > 0}
                <span
                  class="outline-note-count"
                  class:warning={paragraphReview > 0}
                  title={`${paragraphNotes.length} 条批注`}
                >
                  {paragraphReview > 0 ? paragraphReview : paragraphNotes.length}
                </span>
              {/if}
            </button>
          {/each}
        </div>

        <div class="outline-footer">
          <div class="local-card">
            <span class="local-card-icon"><Icon name="lock" size={13} /></span>
            <div>
              <strong>仅存于本机</strong>
              <span>上次保存 {formatTime(workspace.lastSavedAt)}</span>
            </div>
          </div>
          <div class="outline-links">
            <button type="button" onclick={() => (historyOpen = true)}>
              查看版本记录
              <Icon name="chevronRight" size={11} />
            </button>
            <button type="button" onclick={handleReset}>重载示例数据</button>
          </div>
        </div>
      </aside>

      <section class="editor-column">
        <div class="editor-toolbar">
          <div class="editor-title">
            <span class="edit-mark"></span>
            <span>对照稿</span>
            <span class="toolbar-divider"></span>
            <span class="revision">R{workspace.revision}</span>
            <span class="auto-save">自动保存</span>
          </div>
          <div class="legend">
            <span class="legend-item term"><i></i>术语</span>
            <span class="legend-item question"><i></i>疑问</span>
            <span class="legend-item suggestion"><i></i>建议</span>
          </div>
        </div>

        {#if reviewCount > 0}
          <div class="review-banner">
            <span class="banner-icon"><Icon name="alert" size={15} /></span>
            <div>
              <strong>{reviewCount} 条批注待复核</strong>
              <span>段落正文变动后，相关锚点会保留并请求人工确认。</span>
            </div>
            <button
              type="button"
              onclick={() => {
                const noteId = firstReviewNoteId();
                if (noteId) handleFocusNote(noteId);
              }}
            >
              逐条查看
              <Icon name="arrowRight" size={12} />
            </button>
          </div>
        {/if}

        <div class="paragraph-list">
          {#each workspace.paragraphs as paragraph}
            {@const paragraphNotes = workspace.notes.filter(
              (note) => note.paragraphId === paragraph.id
            )}
            <div id={`paragraph-${paragraph.id}`} class="paragraph-wrap">
              <ParagraphCard
                {paragraph}
                notes={paragraphNotes}
                active={paragraph.id === activeParagraph.id}
                sourceLanguage={workspace.document.sourceLanguage}
                targetLanguage={workspace.document.targetLanguage}
                onSelect={() => handleSelect(paragraph.id)}
                onSave={(field, value) =>
                  handleSaveParagraph(paragraph.id, field, value)}
                onNoteFocus={handleFocusNote}
              />
            </div>
          {/each}
        </div>

        <footer class="editor-footer">
          <span><span class="footer-line"></span>正文结束</span>
          <span>{workspace.paragraphs.length} 段 · {workspace.notes.length} 条批注</span>
        </footer>
      </section>

      <div class="notes-column">
        <NotesPanel
          paragraph={activeParagraph}
          notes={activeNotes}
          {selectedNoteId}
          onFocus={handleFocusNote}
          onReview={handleReviewNote}
          onDelete={handleDeleteNote}
          onReanchor={handleReanchorNote}
          onAdd={handleAddNote}
        />
      </div>
    </div>
  </main>
</div>

<HistoryDrawer
  open={historyOpen}
  versions={workspace.versions}
  paragraphs={workspace.paragraphs}
  notes={workspace.notes}
  onClose={() => (historyOpen = false)}
  onRestore={handleRestore}
/>

{#if toast}
  <div
    class="toast {toast.tone}"
    role="status"
    aria-live="polite"
    transition:fly={{ y: 12, duration: 180 }}
  >
    <span class="toast-icon">
      <Icon
        name={toast.tone === 'warning'
          ? 'alert'
          : toast.tone === 'info'
            ? 'history'
            : 'check'}
        size={16}
      />
    </span>
    <div>
      <strong>{toast.title}</strong>
      <span>{toast.detail}</span>
    </div>
    <button type="button" onclick={() => (toast = null)} aria-label="关闭提示">
      <Icon name="x" size={13} />
    </button>
  </div>
{/if}

<style>
  .app-shell {
    min-height: 100vh;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 40;
    display: flex;
    align-items: center;
    height: 66px;
    padding: 0 28px;
    color: #f7f3e9;
    background:
      radial-gradient(circle at 15% -70%, rgba(132, 171, 152, 0.34), transparent 45%),
      linear-gradient(100deg, #17362f, #1b3b33 55%, #142f29);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    box-shadow: 0 4px 24px rgba(18, 40, 33, 0.15);
  }

  .topbar::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0.16;
    background-image: repeating-linear-gradient(
      90deg,
      transparent,
      transparent 48px,
      rgba(255, 255, 255, 0.045) 48px,
      rgba(255, 255, 255, 0.045) 49px
    );
  }

  .brand,
  .main-nav,
  .topbar-right,
  .offline-badge,
  .save-indicator,
  .main-nav button,
  .doc-meta,
  .language-pair,
  .breadcrumb,
  .breadcrumb .file-name {
    display: flex;
    align-items: center;
  }

  .brand {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    gap: 10px;
  }

  .brand-seal {
    display: grid;
    place-items: center;
    width: 35px;
    height: 35px;
    border: 1px solid rgba(228, 193, 158, 0.64);
    border-radius: 3px;
    color: #f4e5cc;
    font-family: var(--font-serif);
    font-size: 18px;
    font-weight: 600;
    transform: rotate(-2deg);
    box-shadow: inset 0 0 0 3px rgba(23, 54, 47, 0.8);
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
    line-height: 1;
  }

  .brand-cn {
    font-family: var(--font-serif);
    font-size: 16px;
    letter-spacing: 0.1em;
    font-weight: 650;
  }

  .brand-en {
    margin-top: 3px;
    color: rgba(239, 234, 219, 0.57);
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.28em;
  }

  .brand-divider {
    width: 1px;
    height: 22px;
    margin: 0 3px;
    background: rgba(255, 255, 255, 0.16);
  }

  .brand-tagline {
    color: rgba(236, 231, 216, 0.55);
    font-size: 9px;
    letter-spacing: 0.08em;
  }

  .main-nav {
    position: relative;
    z-index: 1;
    flex: 1;
    justify-content: center;
    gap: 3px;
  }

  .main-nav button {
    gap: 6px;
    padding: 8px 11px;
    border: 1px solid transparent;
    border-radius: 7px;
    color: rgba(244, 240, 228, 0.62);
    background: transparent;
    font: inherit;
    font-size: 10px;
    letter-spacing: 0.03em;
    cursor: pointer;
    transition:
      color 120ms ease,
      background 120ms ease;
  }

  .main-nav button:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.07);
  }

  .main-nav button.active {
    color: #f8f3e7;
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.07);
  }

  .nav-count {
    min-width: 15px;
    padding: 1px 4px;
    border-radius: 999px;
    color: rgba(244, 240, 228, 0.74);
    background: rgba(255, 255, 255, 0.1);
    font-family: var(--font-mono);
    font-size: 7px;
    text-align: center;
  }

  .topbar-right {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    gap: 11px;
  }

  .offline-badge {
    gap: 5px;
    padding: 4px 7px;
    border: 1px solid rgba(199, 221, 207, 0.17);
    border-radius: 999px;
    color: rgba(224, 235, 225, 0.66);
    font-size: 8.5px;
    letter-spacing: 0.06em;
  }

  .save-indicator {
    gap: 6px;
    color: rgba(237, 235, 221, 0.55);
    font-size: 8.5px;
  }

  .save-indicator.error {
    color: #f3b19d;
  }

  .save-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #76a88d;
    box-shadow: 0 0 0 3px rgba(118, 168, 141, 0.12);
  }

  .save-indicator.error .save-dot {
    background: #e28568;
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 29px;
    height: 29px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 50%;
    color: #f3e9d7;
    background: #315147;
    font-family: var(--font-serif);
    font-size: 11px;
  }

  .page {
    width: min(1580px, 100%);
    margin: 0 auto;
    padding: 23px 27px 55px;
  }

  .document-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 36px;
    margin-bottom: 20px;
    padding: 0 2px;
  }

  .hero-main {
    min-width: 0;
  }

  .breadcrumb {
    gap: 8px;
    margin-bottom: 8px;
    color: #8b8d84;
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.07em;
  }

  .crumb-line {
    width: 20px;
    height: 1px;
    background: #c7c2b5;
  }

  .breadcrumb .file-name {
    gap: 4px;
    margin-left: 7px;
    padding-left: 14px;
    border-left: 1px solid #d4cfc2;
    color: #a19e94;
  }

  .document-hero h1 {
    margin: 0 0 8px;
    color: #1c2b25;
    font-family: var(--font-serif);
    font-size: clamp(25px, 2.2vw, 34px);
    font-weight: 650;
    letter-spacing: -0.025em;
    line-height: 1.15;
  }

  .doc-meta {
    gap: 9px;
    color: #777d76;
    font-size: 10px;
  }

  .meta-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #b9b4a7;
  }

  .language-pair {
    gap: 6px;
    color: #44564d;
    font-weight: 600;
  }

  .hero-side {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    gap: 20px;
    padding-bottom: 2px;
  }

  .review-progress {
    width: 152px;
  }

  .progress-copy {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 5px;
    color: #7f837b;
    font-size: 8.5px;
  }

  .progress-copy strong {
    color: var(--forest);
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .progress-copy em {
    color: #999b92;
    font-size: 8px;
    font-style: normal;
  }

  .progress-track {
    height: 3px;
    border-radius: 99px;
    background: #ded9cc;
    overflow: hidden;
  }

  .progress-track span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #3b7963, #77a58e);
    transition: width 300ms ease;
  }

  .progress-caption {
    display: block;
    margin-top: 4px;
    color: #9b9b91;
    font-size: 8px;
  }

  .hero-actions {
    display: flex;
    gap: 7px;
  }

  .ghost-button,
  .primary-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 35px;
    padding: 0 12px;
    border-radius: 8px;
    font: inherit;
    font-size: 9.5px;
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .ghost-button {
    border: 1px solid #d3cec1;
    color: var(--ink-mid);
    background: rgba(255, 255, 252, 0.48);
  }

  .ghost-button:hover {
    background: #fffefa;
    border-color: #bcb6a8;
  }

  .primary-button {
    border: 1px solid var(--forest);
    color: #f9f3e6;
    background: var(--forest);
    box-shadow: 0 4px 12px rgba(24, 55, 46, 0.13);
  }

  .primary-button:hover {
    background: #20483d;
  }

  .workspace-grid {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr) 365px;
    gap: 16px;
    align-items: start;
  }

  .outline-panel {
    position: sticky;
    top: 86px;
    display: flex;
    flex-direction: column;
    height: calc(100vh - 104px);
    min-height: 560px;
    padding: 3px 0 0;
  }

  .outline-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 0 7px 12px;
  }

  .section-code {
    display: block;
    margin-bottom: 5px;
    color: #9a988e;
    font-family: var(--font-mono);
    font-size: 7px;
    letter-spacing: 0.14em;
  }

  .outline-head h2 {
    margin: 0;
    color: var(--ink);
    font-family: var(--font-serif);
    font-size: 16px;
    font-weight: 650;
  }

  .outline-count {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 1px solid #d5d0c3;
    border-radius: 50%;
    color: #777d76;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .document-card {
    display: flex;
    gap: 9px;
    margin-bottom: 12px;
    padding: 11px;
    border: 1px solid #d9d4c7;
    border-radius: 10px;
    background: rgba(255, 255, 252, 0.44);
  }

  .doc-card-mark {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 29px;
    height: 35px;
    border-radius: 2px;
    color: #f4ecdc;
    background:
      linear-gradient(rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.07)),
      #284d41;
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.08em;
  }

  .document-card div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .document-card strong {
    margin: 1px 0 5px;
    overflow: hidden;
    color: #33453c;
    font-family: var(--font-serif);
    font-size: 10.5px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .document-card span:last-child {
    color: #95948b;
    font-family: var(--font-mono);
    font-size: 7px;
  }

  .outline-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: none;
  }

  .outline-list::-webkit-scrollbar {
    display: none;
  }

  .outline-item {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    gap: 9px;
    margin-bottom: 3px;
    padding: 9px 8px;
    border: 1px solid transparent;
    border-radius: 8px;
    color: var(--ink-mid);
    background: transparent;
    text-align: left;
    font: inherit;
    cursor: pointer;
  }

  .outline-item:hover {
    background: rgba(255, 255, 252, 0.5);
  }

  .outline-item.active {
    border-color: #d8d3c6;
    background: rgba(255, 255, 252, 0.78);
    box-shadow: 0 3px 10px rgba(38, 54, 47, 0.04);
  }

  .outline-item.active::before {
    content: '';
    position: absolute;
    top: 11px;
    bottom: 11px;
    left: -1px;
    width: 2px;
    border-radius: 99px;
    background: var(--accent);
  }

  .outline-number {
    color: #a4a198;
    font-family: var(--font-mono);
    font-size: 7px;
  }

  .outline-copy {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .outline-copy strong {
    color: #43564c;
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 600;
  }

  .outline-copy > span {
    display: block;
    overflow: hidden;
    color: #7d827b;
    font-family: var(--font-source);
    font-size: 9px;
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .outline-note-count {
    display: grid;
    place-items: center;
    min-width: 16px;
    height: 16px;
    padding: 0 3px;
    border-radius: 999px;
    color: #4e7868;
    background: #e1ebe5;
    font-family: var(--font-mono);
    font-size: 7px;
  }

  .outline-note-count.warning {
    color: #9e452e;
    background: #f7e3da;
  }

  .outline-footer {
    padding-top: 12px;
  }

  .local-card {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px;
    border: 1px solid #dfdbcf;
    border-radius: 8px;
    background: rgba(255, 255, 252, 0.42);
  }

  .local-card-icon {
    display: grid;
    place-items: center;
    width: 25px;
    height: 25px;
    border-radius: 5px;
    color: #60796c;
    background: #e7ebe4;
  }

  .local-card div {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .local-card strong {
    color: #50645a;
    font-size: 8.5px;
    font-weight: 600;
  }

  .local-card span {
    color: #98968d;
    font-size: 7px;
  }

  .outline-links {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 7px;
    padding: 0 3px;
  }

  .outline-links button {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 0;
    border: 0;
    color: #81877f;
    background: transparent;
    font: inherit;
    font-size: 7.5px;
    cursor: pointer;
  }

  .outline-links button:hover {
    color: var(--accent);
  }

  .editor-column {
    min-width: 0;
  }

  .editor-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    min-height: 29px;
    margin-bottom: 10px;
    padding: 0 4px;
  }

  .editor-title,
  .legend,
  .legend-item {
    display: flex;
    align-items: center;
  }

  .editor-title {
    gap: 7px;
    color: #46584e;
    font-size: 9px;
    letter-spacing: 0.08em;
  }

  .edit-mark {
    width: 14px;
    height: 2px;
    margin-right: 2px;
    background: var(--accent);
  }

  .toolbar-divider {
    width: 1px;
    height: 11px;
    margin: 0 2px;
    background: #d2cdc0;
  }

  .revision {
    font-family: var(--font-mono);
    font-size: 7.5px;
    color: #777c75;
  }

  .auto-save {
    color: #9b998f;
    font-size: 7.5px;
  }

  .legend {
    gap: 10px;
    color: #898b83;
    font-size: 7.5px;
  }

  .legend-item {
    gap: 4px;
  }

  .legend-item i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #cdd8d2;
  }

  .legend-item.term i {
    background: #3e876f;
  }

  .legend-item.question i {
    background: #cda348;
  }

  .legend-item.suggestion i {
    background: #c26749;
  }

  .review-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
    padding: 9px 11px;
    border: 1px solid #eacfc3;
    border-radius: 10px;
    background:
      linear-gradient(90deg, rgba(248, 230, 220, 0.82), rgba(252, 246, 239, 0.78)),
      #fbf4ef;
  }

  .banner-icon {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 25px;
    height: 25px;
    border-radius: 50%;
    color: #a64d33;
    background: #f6ded3;
  }

  .review-banner div {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .review-banner strong {
    color: #7e3e2c;
    font-size: 9px;
    font-weight: 650;
  }

  .review-banner span {
    color: #9b786b;
    font-size: 8px;
  }

  .review-banner button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
    padding: 5px 8px;
    border: 1px solid rgba(166, 77, 51, 0.2);
    border-radius: 5px;
    color: #9b452e;
    background: rgba(255, 255, 255, 0.52);
    font: inherit;
    font-size: 8px;
    cursor: pointer;
  }

  .review-banner button:hover {
    background: #fff;
  }

  .paragraph-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .paragraph-wrap {
    scroll-margin-top: 88px;
  }

  .editor-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 4px 0;
    color: #a2a097;
    font-size: 7.5px;
    letter-spacing: 0.06em;
  }

  .editor-footer > span {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .footer-line {
    width: 20px;
    height: 1px;
    background: #d3cec2;
  }

  .notes-column {
    position: sticky;
    top: 86px;
    height: calc(100vh - 104px);
    min-height: 560px;
  }

  .toast {
    position: fixed;
    right: 27px;
    bottom: 25px;
    z-index: 80;
    display: flex;
    align-items: flex-start;
    width: min(360px, calc(100vw - 32px));
    gap: 10px;
    padding: 12px 12px 12px 13px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 11px;
    color: #f4efe2;
    background: #18372f;
    box-shadow: 0 15px 38px rgba(20, 40, 33, 0.25);
  }

  .toast.warning {
    color: #3f2d26;
    border-color: #e8c9bb;
    background: #fff7f1;
    box-shadow: 0 15px 38px rgba(99, 52, 38, 0.15);
  }

  .toast.info {
    color: #2c3b34;
    border-color: #d8d4c8;
    background: #fffdf7;
  }

  .toast-icon {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 27px;
    height: 27px;
    border-radius: 50%;
    color: #8ac1a6;
    background: rgba(255, 255, 255, 0.08);
  }

  .toast.warning .toast-icon {
    color: #ae4f32;
    background: #f8e6dc;
  }

  .toast.info .toast-icon {
    color: #5b7768;
    background: #edf1eb;
  }

  .toast > div {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
  }

  .toast strong {
    font-family: var(--font-serif);
    font-size: 11px;
    font-weight: 650;
  }

  .toast div span {
    color: rgba(242, 237, 224, 0.64);
    font-size: 8.5px;
    line-height: 1.5;
  }

  .toast.warning div span,
  .toast.info div span {
    color: #8d776d;
  }

  .toast.info div span {
    color: #898b82;
  }

  .toast > button {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    color: inherit;
    background: transparent;
    opacity: 0.55;
    cursor: pointer;
  }

  .toast > button:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.08);
  }

  @media (max-width: 1380px) {
    .workspace-grid {
      grid-template-columns: 205px minmax(0, 1fr) 342px;
      gap: 13px;
    }

    .page {
      padding-right: 20px;
      padding-left: 20px;
    }

    .brand-tagline {
      display: none;
    }

    .hero-side {
      gap: 13px;
    }
  }

  @media (max-width: 1160px) {
    .workspace-grid {
      grid-template-columns: minmax(0, 1fr) 342px;
    }

    .outline-panel {
      display: none;
    }

    .main-nav {
      justify-content: flex-end;
      margin-right: 18px;
    }
  }

  @media (max-width: 880px) {
    .workspace-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .notes-column {
      position: static;
      height: 620px;
      min-height: 0;
    }

    .document-hero {
      align-items: flex-start;
      flex-direction: column;
      gap: 16px;
    }

    .hero-side {
      width: 100%;
      justify-content: space-between;
    }

    .review-progress {
      width: min(230px, 48vw);
    }

    .main-nav button {
      padding: 8px;
    }

    .main-nav button span {
      display: none;
    }

    .save-indicator {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .topbar {
      height: 59px;
      padding: 0 15px;
    }

    .brand-divider,
    .brand-copy .brand-en {
      display: none;
    }

    .brand-seal {
      width: 31px;
      height: 31px;
      font-size: 16px;
    }

    .main-nav {
      margin-right: 8px;
    }

    .main-nav button {
      font-size: 0;
      gap: 0;
    }

    .nav-count {
      display: none !important;
    }

    .offline-badge {
      display: none;
    }

    .page {
      padding: 18px 13px 40px;
    }

    .document-hero h1 {
      font-size: 25px;
    }

    .doc-meta {
      flex-wrap: wrap;
      row-gap: 6px;
    }

    .hero-side {
      align-items: flex-end;
      gap: 10px;
    }

    .review-progress {
      width: 44vw;
    }

    .ghost-button {
      display: none;
    }

    .primary-button {
      height: 32px;
      padding: 0 9px;
    }

    .legend {
      display: none;
    }

    .review-banner span {
      display: none;
    }

    .review-banner button {
      padding: 4px 6px;
      font-size: 0;
    }

    .notes-column {
      height: 650px;
    }

    .toast {
      right: 16px;
      bottom: 16px;
    }
  }
</style>
